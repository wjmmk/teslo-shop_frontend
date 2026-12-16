/**
 * Renderizador de Markdown básico y SEGURO para las respuestas del asistente.
 *
 * No produce HTML: devuelve una estructura de bloques que la plantilla pinta con
 * interpolación (`{{ }}`), por lo que Angular escapa cualquier contenido.
 * Soporta: párrafos con saltos de línea, listas (`- ` / `* `) y negritas (`**x**`).
 */
export interface MarkdownSegment {
  text: string;
  bold: boolean;
}

export type MarkdownBlock =
  | { type: 'paragraph'; segments: MarkdownSegment[] }
  | { type: 'list'; items: MarkdownSegment[][] };

const LIST_ITEM = /^\s*[-*]\s+(.*)$/;

export function parseInline(text: string): MarkdownSegment[] {
  const segments: MarkdownSegment[] = [];
  // Al dividir con grupo de captura, los índices impares son el contenido en negrita.
  text.split(/\*\*(.+?)\*\*/g).forEach((part, index) => {
    if (part) segments.push({ text: part, bold: index % 2 === 1 });
  });
  return segments;
}

export function parseMarkdown(text: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: MarkdownSegment[][] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', segments: parseInline(paragraph.join('\n')) });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      blocks.push({ type: 'list', items: list });
      list = [];
    }
  };

  for (const line of text.split(/\r?\n/)) {
    const item = LIST_ITEM.exec(line);
    if (item) {
      flushParagraph();
      list.push(parseInline(item[1]));
    } else if (line.trim() === '') {
      flushParagraph();
      flushList();
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();

  return blocks;
}
