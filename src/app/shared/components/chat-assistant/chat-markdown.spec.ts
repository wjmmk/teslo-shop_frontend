import { parseInline, parseMarkdown } from './chat-markdown';

describe('chat-markdown', () => {
  it('parses bold segments', () => {
    expect(parseInline('a **b** c')).toEqual([
      { text: 'a ', bold: false },
      { text: 'b', bold: true },
      { text: ' c', bold: false },
    ]);
  });

  it('keeps plain text without bold', () => {
    expect(parseInline('hola')).toEqual([{ text: 'hola', bold: false }]);
  });

  it('groups lines into paragraphs and lists', () => {
    const blocks = parseMarkdown('Intro\nlinea 2\n\n- uno\n* **dos**\n\nFin');
    expect(blocks.length).toBe(3);
    expect(blocks[0]).toEqual({
      type: 'paragraph',
      segments: [{ text: 'Intro\nlinea 2', bold: false }],
    });
    expect(blocks[1]).toEqual({
      type: 'list',
      items: [[{ text: 'uno', bold: false }], [{ text: 'dos', bold: true }]],
    });
    expect(blocks[2].type).toBe('paragraph');
  });

  it('never emits HTML: tags stay as literal text', () => {
    const blocks = parseMarkdown('<img src=x onerror=alert(1)>');
    expect(blocks).toEqual([
      { type: 'paragraph', segments: [{ text: '<img src=x onerror=alert(1)>', bold: false }] },
    ]);
  });

  it('returns no blocks for empty input', () => {
    expect(parseMarkdown('')).toEqual([]);
  });
});
