/**
 * Brand banner for the terminal client.
 *
 * The wordmark IS the logo: a figlet **"doh"** rendering of `vaultkeepr`,
 * baked below as a string constant (generated once with pyfiglet —
 * `python3 -c "import pyfiglet; print(pyfiglet.figlet_format('vaultkeepr', font='doh', width=200))"`
 * — no figlet dependency at runtime, no image dependency). The thin figlet
 * "standard" font it replaced was not recognisable as the logo.
 *
 * The banner is responsive: a four-step size ladder picks the largest
 * wordmark that fits the terminal width (see {@link BANNER_TIERS}). Scaling
 * only ever swaps the whole wordmark for a smaller one — glyphs are never
 * wrapped or truncated mid-stroke.
 *
 * Colour is optional: with `colors: false` (piped stdout, NO_COLOR, TERM=dumb)
 * the banner carries no ANSI at all (the mid tier uses Unicode block glyphs,
 * all other tiers are pure ASCII). `--json` output never contains the banner
 * nor ANSI — callers must not render it on that path.
 */

type RGB = [number, number, number];

/** Palette drawn from the shield SVG gradient (#F8304A -> #C1122F) + house accent. */
const CRIMSON_TOP: RGB = [248, 48, 74];
const CRIMSON_BOTTOM: RGB = [193, 18, 47];
/** House accent `#e55757` (crimson-coral), as used across the web app. */
export const ACCENT_CORAL: RGB = [229, 87, 87];

const RESET = "\u001b[0m";

function fg([r, g, b]: RGB, text: string): string {
  return `\u001b[38;2;${r};${g};${b}m${text}${RESET}`;
}

function bold(text: string): string {
  return `\u001b[1m${text}${RESET}`;
}

function mix(from: RGB, to: RGB, ratio: number): RGB {
  const clamp = Math.min(1, Math.max(0, ratio));
  return [
    Math.round(from[0] + (to[0] - from[0]) * clamp),
    Math.round(from[1] + (to[1] - from[1]) * clamp),
    Math.round(from[2] + (to[2] - from[2]) * clamp)
  ];
}

/**
 * figlet "doh" font, `pyfiglet.figlet_format("vaultkeepr", font="doh", width=200)`,
 * blank rows dropped, trailing blanks stripped: 22 rows, 184 columns.
 * Regenerate the same way if the letterforms must change; the tests pin these
 * exact rows.
 */
export const WORDMARK: readonly string[] = [
  "                                                          lllllll         tttt          kkkkkkkk",
  "                                                          l:::::l      ttt:::t          k::::::k",
  "                                                          l:::::l      t:::::t          k::::::k",
  "                                                          l:::::l      t:::::t          k::::::k",
  "vvvvvvv           vvvvvvvaaaaaaaaaaaaa  uuuuuu    uuuuuu   l::::lttttttt:::::ttttttt     k:::::k    kkkkkkk eeeeeeeeeeee        eeeeeeeeeeee    ppppp   ppppppppp   rrrrr   rrrrrrrrr",
  " v:::::v         v:::::v a::::::::::::a u::::u    u::::u   l::::lt:::::::::::::::::t     k:::::k   k:::::kee::::::::::::ee    ee::::::::::::ee  p::::ppp:::::::::p  r::::rrr:::::::::r",
  "  v:::::v       v:::::v  aaaaaaaaa:::::au::::u    u::::u   l::::lt:::::::::::::::::t     k:::::k  k:::::ke::::::eeeee:::::ee e::::::eeeee:::::eep:::::::::::::::::p r:::::::::::::::::r",
  "   v:::::v     v:::::v            a::::au::::u    u::::u   l::::ltttttt:::::::tttttt     k:::::k k:::::ke::::::e     e:::::ee::::::e     e:::::epp::::::ppppp::::::prr::::::rrrrr::::::r",
  "    v:::::v   v:::::v      aaaaaaa:::::au::::u    u::::u   l::::l      t:::::t           k::::::k:::::k e:::::::eeeee::::::ee:::::::eeeee::::::e p:::::p     p:::::p r:::::r     r:::::r",
  "     v:::::v v:::::v     aa::::::::::::au::::u    u::::u   l::::l      t:::::t           k:::::::::::k  e:::::::::::::::::e e:::::::::::::::::e  p:::::p     p:::::p r:::::r     rrrrrrr",
  "      v:::::v:::::v     a::::aaaa::::::au::::u    u::::u   l::::l      t:::::t           k:::::::::::k  e::::::eeeeeeeeeee  e::::::eeeeeeeeeee   p:::::p     p:::::p r:::::r",
  "       v:::::::::v     a::::a    a:::::au:::::uuuu:::::u   l::::l      t:::::t    tttttt k::::::k:::::k e:::::::e           e:::::::e            p:::::p    p::::::p r:::::r",
  "        v:::::::v      a::::a    a:::::au:::::::::::::::uul::::::l     t::::::tttt:::::tk::::::k k:::::ke::::::::e          e::::::::e           p:::::ppppp:::::::p r:::::r",
  "         v:::::v       a:::::aaaa::::::a u:::::::::::::::ul::::::l     tt::::::::::::::tk::::::k  k:::::ke::::::::eeeeeeee   e::::::::eeeeeeee   p::::::::::::::::p  r:::::r",
  "          v:::v         a::::::::::aa:::a uu::::::::uu:::ul::::::l       tt:::::::::::ttk::::::k   k:::::kee:::::::::::::e    ee:::::::::::::e   p::::::::::::::pp   r:::::r",
  "           vvv           aaaaaaaaaa  aaaa   uuuuuuuu  uuuullllllll         ttttttttttt  kkkkkkkk    kkkkkkk eeeeeeeeeeeeee      eeeeeeeeeeeeee   p::::::pppppppp     rrrrrrr",
  "                                                                                                                                                 p:::::p",
  "                                                                                                                                                 p:::::p",
  "                                                                                                                                                p:::::::p",
  "                                                                                                                                                p:::::::p",
  "                                                                                                                                                p:::::::p",
  "                                                                                                                                                ppppppppp"
];

/** Widest wordmark row in columns (the gradient is mapped against it). */
export const WORDMARK_WIDTH = WORDMARK.reduce((max, line) => Math.max(max, line.length), 0);

/**
 * Mid-size wordmark: pyfiglet "ansi_shadow",
 * `pyfiglet.figlet_format("vaultkeepr", font="ansi_shadow", width=200)`,
 * blank rows dropped, trailing blanks stripped: 6 rows, 80 columns.
 * Unicode block glyphs (the font's design); coloured the same gradient.
 */
export const WORDMARK_MID: readonly string[] = [
  "██╗   ██╗ █████╗ ██╗   ██╗██╗  ████████╗██╗  ██╗███████╗███████╗██████╗ ██████╗",
  "██║   ██║██╔══██╗██║   ██║██║  ╚══██╔══╝██║ ██╔╝██╔════╝██╔════╝██╔══██╗██╔══██╗",
  "██║   ██║███████║██║   ██║██║     ██║   █████╔╝ █████╗  █████╗  ██████╔╝██████╔╝",
  "╚██╗ ██╔╝██╔══██║██║   ██║██║     ██║   ██╔═██╗ ██╔══╝  ██╔══╝  ██╔═══╝ ██╔══██╗",
  " ╚████╔╝ ██║  ██║╚██████╔╝███████╗██║   ██║  ██╗███████╗███████╗██║     ██║  ██║",
  "  ╚═══╝  ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝   ╚═╝  ╚═╝╚══════╝╚══════╝╚═╝     ╚═╝  ╚═╝"
];

/** Widest {@link WORDMARK_MID} row in columns. */
export const WORDMARK_MID_WIDTH = WORDMARK_MID.reduce(
  (max, line) => Math.max(max, line.length),
  0
);

/**
 * Small wordmark: pyfiglet "small",
 * `pyfiglet.figlet_format("vaultkeepr", font="small", width=200)`,
 * blank rows dropped, trailing blanks stripped: 5 rows, 42 columns. Pure ASCII.
 */
export const WORDMARK_SMALL: readonly string[] = [
  "               _ _   _",
  "__ ____ _ _  _| | |_| |_____ ___ _ __ _ _",
  "\\ V / _` | || | |  _| / / -_) -_) '_ \\ '_|",
  " \\_/\\__,_|\\_,_|_|\\__|_\\_\\___\\___| .__/_|",
  "                                |_|"
];

/** Widest {@link WORDMARK_SMALL} row in columns. */
export const WORDMARK_SMALL_WIDTH = WORDMARK_SMALL.reduce(
  (max, line) => Math.max(max, line.length),
  0
);

/**
 * One rung of the size ladder. `minColumns` is the narrowest terminal on which
 * the wordmark is used (each wordmark is strictly wider than the rung below,
 * so the largest one that fits wins).
 */
export interface BannerTier {
  readonly name: "full" | "mid" | "small";
  readonly minColumns: number;
  readonly rows: readonly string[];
  readonly width: number;
}

/**
 * Size ladder, widest first. The "doh" wordmark is 184 columns wide (190 leaves
 * a 6-column margin), the "ansi_shadow" one 80 (120 leaves plenty of air), the
 * "small" one 42 (70 ditto). Below {@link MIN_SMALL_BANNER_COLUMNS} the banner
 * becomes the compact one-line header: segments are never wrapped or truncated.
 */
export const BANNER_TIERS: readonly BannerTier[] = [
  { name: "full", minColumns: 190, rows: WORDMARK, width: WORDMARK_WIDTH },
  { name: "mid", minColumns: 120, rows: WORDMARK_MID, width: WORDMARK_MID_WIDTH },
  { name: "small", minColumns: 70, rows: WORDMARK_SMALL, width: WORDMARK_SMALL_WIDTH }
];

/** Narrowest terminal still showing the full "doh" wordmark. */
export const MIN_FULL_BANNER_COLUMNS = 190;
/** Narrowest terminal still showing the mid-size "ansi_shadow" wordmark. */
export const MIN_MID_BANNER_COLUMNS = 120;
/** Narrowest terminal still showing the small wordmark (below: compact header). */
export const MIN_SMALL_BANNER_COLUMNS = 70;

/**
 * Terminal width used to pick a rung: the TTY's own width when known
 * (`process.stdout.columns`), then the `COLUMNS` environment variable (shells
 * export it, and it survives `| cat`), else undefined = unknown, assume wide.
 */
export function resolveBannerColumns(
  columns: number | undefined,
  env: NodeJS.ProcessEnv = process.env
): number | undefined {
  if (columns !== undefined && Number.isFinite(columns) && columns > 0) {
    return Math.floor(columns);
  }
  const raw = env.COLUMNS;
  if (raw === undefined || raw === "") return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/** Official slogan — verbatim from apps/web/src/lib/branding.ts (APP_SLOGAN). */
export const APP_SLOGAN = "The password manager that doesn't ask you to trust it.";

/** Small one-line mark for the compact header (no color, pure ASCII). */
export const MINI_MARK = "[#]";

export interface BannerOptions {
  version: string;
  /** ANSI colour; false when piped, NO_COLOR or TERM=dumb. */
  colors: boolean;
  /** Terminal width in columns; undefined = resolve from COLUMNS, else assume wide. */
  columns?: number;
}

/**
 * Colour one wordmark row with the crimson gradient, sampled left to right
 * across the full wordmark width so vertical strokes share one colour.
 * Blank cells stay uncoloured (nothing to paint) and consecutive characters
 * of the same colour share a single escape sequence.
 */
function gradientRow(line: string, wordmarkWidth: number): string {
  const span = Math.max(1, wordmarkWidth - 1);
  let out = "";
  let run = "";
  let runColor: RGB | null = null;

  const flush = (): void => {
    if (run !== "" && runColor) out += fg(runColor, run);
    run = "";
    runColor = null;
  };

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === " ") {
      flush();
      out += char;
      continue;
    }
    const color = mix(CRIMSON_TOP, CRIMSON_BOTTOM, i / span);
    if (
      runColor &&
      (color[0] !== runColor[0] || color[1] !== runColor[1] || color[2] !== runColor[2])
    ) {
      flush();
    }
    runColor = color;
    run += char;
  }
  flush();
  return out;
}

/**
 * Compact one-line brand header (`vaultkeepr · v0.2.0`): the narrow-terminal
 * fallback of the banner, and the body of the status mini-header.
 */
export function renderCompactHeader(options: BannerOptions): string {
  const { version, colors } = options;
  const name = colors ? bold(fg(ACCENT_CORAL, "vaultkeepr")) : "vaultkeepr";
  const suffix = colors ? fg(ACCENT_CORAL, `v${version}`) : `v${version}`;
  return `${name} · ${suffix}`;
}

/**
 * Full banner: the largest wordmark fitting the terminal width, then the
 * official slogan + version on the line below it. Falls back to the compact
 * one-line header below {@link MIN_SMALL_BANNER_COLUMNS}.
 */
export function renderBanner(options: BannerOptions): string {
  const { version, colors, columns } = options;
  const width = resolveBannerColumns(columns);
  const tier =
    width === undefined ? BANNER_TIERS[0] : BANNER_TIERS.find((rung) => width >= rung.minColumns);
  if (!tier) {
    return `${renderCompactHeader(options)}\n`;
  }

  const wordmark = tier.rows.map((line) => (colors ? gradientRow(line, tier.width) : line)).join("\n");
  const footer = colors
    ? `${fg(CRIMSON_BOTTOM, APP_SLOGAN)} · ${fg(ACCENT_CORAL, `v${version}`)}`
    : `${APP_SLOGAN} · v${version}`;
  return `${wordmark}\n${footer}\n`;
}

/**
 * Compact one-line header for `status`: small mark + wordmark + version.
 * Same plain-ASCII rule when colour is disabled.
 */
export function renderMiniHeader(options: BannerOptions): string {
  const { colors } = options;
  const mark = colors ? fg(CRIMSON_TOP, MINI_MARK) : MINI_MARK;
  return `${mark} ${renderCompactHeader(options)}`;
}