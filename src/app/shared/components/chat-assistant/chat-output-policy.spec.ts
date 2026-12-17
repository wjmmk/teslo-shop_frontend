import {
  MAX_ANSWER_LENGTH,
  OUT_OF_SCOPE_MESSAGE,
  blockedMessage,
  evaluateAnswer,
  isLikelyOffTopic,
  normalizeUserInput,
} from './chat-output-policy';

describe('chat-output-policy', () => {
  describe('evaluateAnswer', () => {
    it('allows normal catalog answers untouched', () => {
      const result = evaluateAnswer('Tenemos la **Jacket X** por $45. Importamos desde Chile.');
      expect(result).toEqual({ allowed: true, text: 'Tenemos la **Jacket X** por $45. Importamos desde Chile.' });
    });

    it('blocks answers containing fenced code blocks', () => {
      const result = evaluateAnswer('Claro:\n```python\nprint("hola")\n```');
      expect(result.allowed).toBeFalse();
      expect(result.text).toBe(OUT_OF_SCOPE_MESSAGE);
    });

    it('blocks answers that look like source code even without fences', () => {
      for (const code of [
        'def suma(a, b):\n    return a + b',
        'class Calculadora:\n    pass',
        'import os\nprint(os.getcwd())',
        'from math import sqrt',
        'function sumar(a, b) { return a + b; }',
        'const total = items.reduce((a, b) => a + b, 0);',
        'SELECT name FROM users WHERE id = 1',
      ]) {
        expect(evaluateAnswer(code).allowed).withContext(code).toBeFalse();
      }
    });

    it('truncates answers longer than the maximum and keeps them allowed', () => {
      const result = evaluateAnswer('a'.repeat(MAX_ANSWER_LENGTH + 100));
      expect(result.allowed).toBeTrue();
      expect(result.text.length).toBeLessThanOrEqual(MAX_ANSWER_LENGTH + 1);
      expect(result.text.endsWith('…')).toBeTrue();
    });
  });

  describe('isLikelyOffTopic', () => {
    it('flags programming / homework requests', () => {
      for (const q of [
        'Hazme una función en Python que ordene una lista',
        'escribe un código en javascript',
        'Resuelve mi tarea de matemáticas',
        'dame un script SQL para borrar usuarios',
      ]) {
        expect(isLikelyOffTopic(q)).withContext(q).toBeTrue();
      }
    });

    it('does not flag legitimate catalog questions', () => {
      for (const q of [
        'Busco una chaqueta para hombre',
        '¿Tienen programa de envíos a Chile?',
        'Camisetas de mujer por menos de $40',
        '¿Qué tallas tienen los hoodies?',
      ]) {
        expect(isLikelyOffTopic(q)).withContext(q).toBeFalse();
      }
    });
  });

  describe('normalizeUserInput', () => {
    it('removes control characters, collapses whitespace, trims and truncates', () => {
      expect(normalizeUserInput('  ho\u0000la\u0007   mundo \n x ', 100)).toBe('hola mundo x');
      expect(normalizeUserInput('abcdef', 3)).toBe('abc');
    });
  });

  describe('blockedMessage', () => {
    it('maps backend reasons to fixed local copy (never the model text)', () => {
      expect(blockedMessage('out_of_scope')).toBe(OUT_OF_SCOPE_MESSAGE);
      expect(blockedMessage('rate_limited')).toContain('demasiadas consultas');
      expect(blockedMessage('unsafe')).toContain('No puedo ayudarte con eso');
      expect(blockedMessage(undefined)).toBe(OUT_OF_SCOPE_MESSAGE);
    });
  });
});
