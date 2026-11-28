import { describe, it, expect } from 'vitest';
import {
  renderMarkdownSafe,
  toggleMarkdownCheckboxAtIndex,
} from './markdownEngine';

describe('markdownEngine (GFM + DOMPurify + Interactive Checkbox Sync)', () => {
  it('renders GFM tables, checklists, code blocks and strips XSS', () => {
    const md = [
      '# Proje Notu',
      '',
      '| Alan | Durum |',
      '| --- | --- |',
      '| API | Hazır |',
      '',
      '- [ ] Tasarımı kontrol et',
      '- [x] Testleri çalıştır',
      '',
      '```ts',
      'const x = 1;',
      '```',
      '',
      '<img src="x" onerror="alert(1)" /><script>window.evil=true</script>',
    ].join('\n');

    const html = renderMarkdownSafe(md);
    expect(html).toContain('<h1>Proje Notu</h1>');
    expect(html).toContain('<table>');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('const x = 1;');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
  });

  it('toggles target checkbox index back into raw markdown cleanly', () => {
    const src = `# Liste\n\n- [ ] İlk adım\n- [x] İkinci adım\n- [ ] Üçüncü adım`;
    const step1 = toggleMarkdownCheckboxAtIndex(src, 0);
    expect(step1).toContain('- [x] İlk adım');
    expect(step1).toContain('- [x] İkinci adım');
    expect(step1).toContain('- [ ] Üçüncü adım');

    const step2 = toggleMarkdownCheckboxAtIndex(step1, 1);
    expect(step2).toContain('- [ ] İkinci adım');
  });
});
