/** Makes text from the YAML or the repo plain in Markdown, so it can't turn into links, tables, HTML or formatting. */
export const plain = (text: string) =>
  text
    .replace(/[&<>"'|*_`~[\]\\@#$]/g, (letter) => `&#${letter.charCodeAt(0)};`)
    .replaceAll("://", "&#58;//")
    .replace(/\s+/g, " ");
