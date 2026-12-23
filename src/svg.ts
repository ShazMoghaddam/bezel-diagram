/** Small helpers shared by everything that writes SVG. */

export const NAME_FONT = "Figtree, 'Segoe UI', Helvetica, Arial, sans-serif";
export const SMALL_FONT = "'IBM Plex Mono', Menlo, Consolas, monospace";

/** Text from the YAML is never trusted: anything that could act as markup is made harmless here. */
export const safe = (text: string) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** One decimal place is plenty for a picture, and keeps the file small. */
export const n = (value: number) => String(Math.round(value * 10) / 10);
