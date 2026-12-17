/**
 * Política de alcance del asistente (defensa en profundidad en el cliente).
 *
 * IMPORTANTE: nada de lo que vive en el navegador es un control de seguridad
 * autoritativo; el usuario puede saltárselo. La garantía de alcance DEBE estar
 * en el backend (system prompt cerrado, gate de intención, filtro de salida).
 * Estas funciones solo: (1) evitan renderizar contenido claramente fuera de
 * dominio, (2) ahorran peticiones inútiles y (3) fijan expectativas al usuario.
 */

export type ChatBlockReason = 'out_of_scope' | 'unsafe' | 'rate_limited';

export const MAX_ANSWER_LENGTH = 1500;

export const OUT_OF_SCOPE_MESSAGE =
  'Solo puedo ayudarte con productos, tallas, precios y envíos de Teslo Shop. ¿Buscas algo del catálogo?';

const UNSAFE_MESSAGE = 'No puedo ayudarte con eso. Pregúntame por el catálogo de Teslo Shop.';
const RATE_LIMITED_MESSAGE =
  'Has hecho demasiadas consultas. Espera un momento antes de volver a intentarlo.';

/** Un asistente de catálogo jamás debe devolver código fuente. */
const CODE_PATTERNS: RegExp[] = [
  /```/,
  /^\s*def\s+\w+\s*\(.*\)\s*:/m,
  /^\s*class\s+\w+\s*[:({]/m,
  /^\s*import\s+[\w.*{}, ]+(\s+from\s+['"][^'"]+['"]|\s*;?\s*$)/m,
  /^\s*from\s+[\w.]+\s+import\s+/m,
  /\bfunction\s*\w*\s*\([^)]*\)\s*\{/,
  /\b(?:const|let|var)\s+\w+\s*=\s*.+(?:=>|\(|\[|\{)/,
  /\bSELECT\b[\s\S]+\bFROM\b[\s\S]+/,
];

export interface AnswerEvaluation {
  allowed: boolean;
  /** Texto seguro para renderizar (el original, truncado o el rechazo local). */
  text: string;
}

export function evaluateAnswer(answer: string): AnswerEvaluation {
  if (CODE_PATTERNS.some((pattern) => pattern.test(answer))) {
    return { allowed: false, text: OUT_OF_SCOPE_MESSAGE };
  }
  if (answer.length > MAX_ANSWER_LENGTH) {
    return { allowed: true, text: `${answer.slice(0, MAX_ANSWER_LENGTH).trimEnd()}…` };
  }
  return { allowed: true, text: answer };
}

const LANGUAGES = /\b(python|javascript|typescript|sql|php|c\+\+|c#)\b/i;
const ASK_FOR_WORK =
  /\b(escribe|hazme|haz|crea|genera|resuelve|resuélveme|resuelveme|dame|programa)\b[\s\S]{0,40}\b(c[oó]digo|script|funci[oó]n|algoritmo|programa|tarea|ejercicio|deberes)\b/i;
const HOMEWORK = /\b(mi tarea|mis deberes|mi ejercicio)\b/i;

/**
 * Heurística de UX (NO de seguridad): corta peticiones obvias de programación o
 * tareas antes de gastar una llamada al backend.
 */
export function isLikelyOffTopic(question: string): boolean {
  return LANGUAGES.test(question) || ASK_FOR_WORK.test(question) || HOMEWORK.test(question);
}

/** Elimina caracteres de control (salvo \t \n \r, que cuentan como espacio), colapsa espacios y limita la longitud. */
export function normalizeUserInput(raw: string, maxLength: number): string {
  return raw
    // eslint-disable-next-line no-control-regex -- eliminar caracteres de control es justo el objetivo
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/** Copy fijo para respuestas bloqueadas por el backend: nunca se muestra el texto del modelo. */
export function blockedMessage(reason: ChatBlockReason | undefined): string {
  switch (reason) {
    case 'rate_limited':
      return RATE_LIMITED_MESSAGE;
    case 'unsafe':
      return UNSAFE_MESSAGE;
    default:
      return OUT_OF_SCOPE_MESSAGE;
  }
}
