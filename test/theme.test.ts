import { describe, expect, it } from "vitest";
import { THEMES, contrast } from "../src/theme.js";

const TEXT = 4.5; // WCAG AA for normal text
const LINES = 3; // WCAG AA for lines and shapes

describe.each(Object.entries(THEMES))("%s colours", (_, theme) => {
  it("keeps text on the page readable", () => {
    expect(contrast(theme.text, theme.page)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(theme.text, theme.card)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(theme.cardQuiet, theme.card)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each([...theme.groups, theme.outside].map((paint, i) => [i, paint] as const))("keeps colour %i readable", (_, paint) => {
    for (const background of [paint.top, paint.bottom]) {
      expect(contrast(paint.name, background)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(paint.path, background)).toBeGreaterThanOrEqual(TEXT);
    }
    expect(contrast(paint.title, paint.panel)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(theme.text, paint.panel)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(theme.line, paint.panel)).toBeGreaterThanOrEqual(LINES);
  });
});
