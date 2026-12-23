/** The Warm colours, in light and dark. Shape says what a thing is; colour only says which group it's in. */

/** One colour per group, given out in this order. */
export const GROUP_COLOURS = ["#2563C9", "#1F8A5B", "#B96A06", "#C93A63", "#0C8290", "#7A4CC2"] as const;

/** Amber needs to be darker behind white text, so the dark version has its own. */
const DARK_GROUP_COLOURS = GROUP_COLOURS.map((colour) => (colour === "#B96A06" ? "#A35B00" : colour));

/** Every colour one group (or the outside boxes) needs. */
export interface Paint {
  panel: string;
  panelEdge: string;
  title: string;
  top: string;
  bottom: string;
  side: string;
  edge: string;
  name: string;
  path: string;
}

export interface Theme {
  page: string;
  text: string;
  line: string;
  mainLine: string;
  shadow: string;
  shadowStrength: number;
  card: string;
  cardEdge: string;
  cardQuiet: string;
  outside: Paint;
  groups: Paint[];
}

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

/** Blends two colours. An amount of 0 gives the first and 1 gives the second. */
export function mix(first: string, second: string, amount: number): string {
  const b = channels(second);
  const mixed = channels(first).map((value, i) => Math.round(value + ((b[i] ?? 0) - value) * amount));
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** The WCAG contrast ratio between two colours. Text needs at least 4.5. */
export function contrast(first: string, second: string): number {
  const light = (hex: string) => {
    const [r = 0, g = 0, b = 0] = channels(hex)
      .map((value) => value / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [light(first), light(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const PAGE = "#FAF5EA";
const lightPaint = (colour: string): Paint => ({
  panel: mix(PAGE, colour, 0.13),
  panelEdge: mix(PAGE, colour, 0.32),
  title: mix(colour, "#141A26", 0.3),
  top: mix("#FFFFFF", colour, 0.08),
  bottom: mix("#FFFFFF", colour, 0.27),
  side: mix("#FFFFFF", colour, 0.58),
  edge: mix("#FFFFFF", colour, 0.55),
  name: "#1E2430",
  path: mix(colour, "#141A26", 0.5),
});

const DARK_PAGE = "#1B1A17";
const darkPaint = (colour: string): Paint => ({
  panel: mix(DARK_PAGE, colour, 0.17),
  panelEdge: mix(DARK_PAGE, colour, 0.5),
  title: mix(colour, "#FFFFFF", 0.55),
  top: mix(colour, "#10131A", 0.03),
  bottom: mix(colour, "#10131A", 0.2),
  side: mix(colour, "#000000", 0.5),
  edge: mix(colour, "#FFFFFF", 0.25),
  name: "#FFFFFF",
  path: "#FFFFFF",
});

export const THEMES = {
  light: {
    page: PAGE,
    text: "#1E2430",
    line: "#5B6473",
    mainLine: "#1E2430",
    shadow: "#2A3040",
    shadowStrength: 0.17,
    card: "#FFFFFF",
    cardEdge: mix(PAGE, "#1E2430", 0.22),
    cardQuiet: mix(PAGE, "#1E2430", 0.74),
    outside: lightPaint("#8A8478"),
    groups: GROUP_COLOURS.map(lightPaint),
  },
  dark: {
    page: DARK_PAGE,
    text: "#F5F0E6",
    line: "#A49E92",
    mainLine: "#F5F0E6",
    shadow: "#000000",
    shadowStrength: 0.45,
    card: mix(DARK_PAGE, "#FFFFFF", 0.08),
    cardEdge: mix(DARK_PAGE, "#F5F0E6", 0.22),
    cardQuiet: mix(DARK_PAGE, "#F5F0E6", 0.74),
    outside: darkPaint("#6A655C"),
    groups: DARK_GROUP_COLOURS.map(darkPaint),
  },
} satisfies Record<string, Theme>;

export type ThemeName = keyof typeof THEMES;
