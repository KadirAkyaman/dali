import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.use({
  gfm: true,
  breaks: true,
});

export function renderMarkdownSafe(markdown: string): string {
  const rawHtml = marked.parse(markdown || '', { async: false }) as string;
  const sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['data-checkbox-index', 'checked', 'disabled', 'type'],
  });

  // Annotate task list checkboxes with deterministic index and remove disabled attribute
  let checkboxIdx = 0;
  return sanitized.replace(/<input\b([^>]*type=["']checkbox["'][^>]*)>/gi, (_match, attrs: string) => {
    const cleaned = attrs.replace(/\s*disabled(=["'][^"']*["'])?/gi, '');
    const currentIdx = checkboxIdx++;
    return `<input data-checkbox-index="${currentIdx}" ${cleaned.trim()} />`;
  });
}

export function toggleMarkdownCheckboxAtIndex(markdown: string, targetIndex: number): string {
  const lines = markdown.split('\n');
  let currentIndex = 0;
  let inCodeFence = false;

  const updatedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      return line;
    }
    if (inCodeFence) {
      return line;
    }

    const match = line.match(/^(\s*(?:[-*+]|\d+\.)?\s*\[)([ xX])(\]\s.*)$/);
    if (!match) {
      return line;
    }

    if (currentIndex === targetIndex) {
      currentIndex += 1;
      const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
      return `${match[1]}${nextMark}${match[3]}`;
    }

    currentIndex += 1;
    return line;
  });

  return updatedLines.join('\n');
}
