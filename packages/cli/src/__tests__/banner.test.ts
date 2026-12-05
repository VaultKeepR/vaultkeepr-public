import { describe, expect, it } from "vitest";
import {
  APP_SLOGAN,
  BANNER_TIERS,
  MIN_FULL_BANNER_COLUMNS,
  MIN_MID_BANNER_COLUMNS,
  MIN_SMALL_BANNER_COLUMNS,
  renderBanner,
  renderCompactHeader,
  renderMiniHeader,
  resolveBannerColumns,
  WORDMARK,
  WORDMARK_MID,
  WORDMARK_MID_WIDTH,
  WORDMARK_SMALL,
  WORDMARK_SMALL_WIDTH,
  WORDMARK_WIDTH
} from "../banner";
import { runStatus } from "../commands";
import { saveIdentity } from "../identity";
import { VERSION } from "../version";
import { plainPrompter } from "../prompts";
import { captureIO, fakeIdentity, fakeTransport, tempPaths } from "./helpers";

const ANSI = /\u001b\[[0-9;]*m/;
const ANSI_ALL = /\u001b\[[0-9;]*m/g;
const COLOR = /\u001b\[38;2;(\d+);(\d+);(\d+)m/g;

/**
 * `pyfiglet.figlet_format("vaultkeepr", font="doh", width=200)`, blank rows
 * dropped, trailing blanks stripped: 22 rows, 184 columns.
 */
const DOH_WORDMARK = [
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

/**
 * `pyfiglet.figlet_format("vaultkeepr", font="ansi_shadow", width=200)`,
 * blank rows dropped, trailing blanks stripped: 6 rows, 80 columns.
 */
const MID_WORDMARK = [
  "██╗   ██╗ █████╗ ██╗   ██╗██╗  ████████╗██╗  ██╗███████╗███████╗██████╗ ██████╗",
  "██║   ██║██╔══██╗██║   ██║██║  ╚══██╔══╝██║ ██╔╝██╔════╝██╔════╝██╔══██╗██╔══██╗",
  "██║   ██║███████║██║   ██║██║     ██║   █████╔╝ █████╗  █████╗  ██████╔╝██████╔╝",
  "╚██╗ ██╔╝██╔══██║██║   ██║██║     ██║   ██╔═██╗ ██╔══╝  ██╔══╝  ██╔═══╝ ██╔══██╗",
  " ╚████╔╝ ██║  ██║╚██████╔╝███████╗██║   ██║  ██╗███████╗███████╗██║     ██║  ██║",
  "  ╚═══╝  ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝   ╚═╝  ╚═╝╚══════╝╚══════╝╚═╝     ╚═╝  ╚═╝"
];

/**
 * `pyfiglet.figlet_format("vaultkeepr", font="small", width=200)`,
 * blank rows dropped, trailing blanks stripped: 5 rows, 42 columns.
 */
const SMALL_WORDMARK = [
  "               _ _   _",
  "__ ____ _ _  _| | |_| |_____ ___ _ __ _ _",
  "\\ V / _` | || | |  _| / / -_) -_) '_ \\ '_|",
  " \\_/\\__,_|\\_,_|_|\\__|_\\_\\___\\___| .__/_|",
  "                                |_|"
];

function colorsOf(text: string): Array<[number, number, number]> {
  return Array.from(text.matchAll(COLOR), (match) => [
    Number(match[1]),
    Number(match[2]),
    Number(match[3])
  ]);
}

/** Which rung of the ladder a rendered banner came from. */
function tierOf(banner: string): "full" | "mid" | "small" | "compact" {
  const head = banner.split("\n")[0] ?? "";
  if (head.startsWith("vaultkeepr ·")) return "compact";
  if (banner.includes("l:::::l")) return "full";
  if (banner.includes("██╗")) return "mid";
  if (banner.includes("__ ____")) return "small";
  throw new Error(`unrecognised banner tier: ${head}`);
}

describe("brand banner", () => {
  it("bakes Justin's validated pyfiglet \"doh\" wordmark as the logo", () => {
    expect(WORDMARK).toEqual(DOH_WORDMARK);
    expect(WORDMARK).toHaveLength(22);
    expect(WORDMARK_WIDTH).toBe(184);
    expect(MIN_FULL_BANNER_COLUMNS).toBe(190);
    // Filled letterforms, not the thin figlet-standard strokes.
    expect(WORDMARK[4]).toContain("vvvvvvv");
    expect(WORDMARK[5]).toContain("v:::::v");
    expect(APP_SLOGAN).toBe("The password manager that doesn't ask you to trust it.");
  });

  it("renders the wordmark then the slogan line, plain ASCII when colour is off", () => {
    const banner = renderBanner({ version: "0.2.0", colors: false, columns: 200 });
    expect(banner).not.toMatch(ANSI);
    const lines = banner.split("\n");
    expect(lines.slice(0, WORDMARK.length)).toEqual([...WORDMARK]);
    expect(lines.filter((line) => line.trim() !== "").at(-1)).toBe(
      `${APP_SLOGAN} · v0.2.0`
    );
    // The old shield pictogram is gone for good.
    expect(banner).not.toContain("__________");
    expect(banner).not.toContain("( )");
    // No trailing whitespace on any wordmark row.
    for (const line of lines.slice(0, WORDMARK.length)) {
      expect(line).toBe(line.replace(/[ \t]+$/, ""));
    }
  });

  it("applies a left-to-right crimson gradient (#F8304A -> #C1122F) across the letters", () => {
    const banner = renderBanner({ version: "0.2.0", colors: true, columns: 200 });
    expect(banner).toMatch(ANSI);
    const rows = banner.split("\n").slice(0, WORDMARK.length);

    // Colour never changes the letterforms: stripping ANSI gives the wordmark back.
    expect(rows.map((row) => row.replace(ANSI_ALL, ""))).toEqual([...WORDMARK]);
    // Blanks carry no escape sequence at all.
    for (const row of rows) {
      expect(row).not.toMatch(/\u001b\[[0-9;]*m \u001b\[0m/);
    }

    const widest = rows.reduce(
      (max, row) =>
        row.replace(ANSI_ALL, "").length > max.replace(ANSI_ALL, "").length ? row : max,
      ""
    );
    const widestColors = colorsOf(widest);
    // The widest row ends on its last glyph column (184 wide): the gradient's bottom stop.
    expect(widestColors.at(-1)).toEqual([193, 18, 47]);
    // The first row that starts at column 0 begins on the gradient's crimson top.
    const flushRow = rows.find((row) => !row.replace(ANSI_ALL, "").startsWith(" "));
    expect(flushRow).toBeDefined();
    expect(colorsOf(flushRow as string)[0]).toEqual([248, 48, 74]);

    // Every sampled colour stays inside the gradient and darkens left to right.
    for (const row of rows) {
      let previous = 248;
      for (const [r, g, b] of colorsOf(row)) {
        expect(r).toBeLessThanOrEqual(previous);
        expect(r).toBeGreaterThanOrEqual(193);
        expect(g).toBeGreaterThanOrEqual(18);
        expect(g).toBeLessThanOrEqual(48);
        expect(b).toBeGreaterThanOrEqual(47);
        expect(b).toBeLessThanOrEqual(74);
        previous = r;
      }
    }

    // Slogan in #C1122F, version in coral #e55757.
    const footer = banner.split("\n").at(-2) ?? "";
    expect(footer).toContain("\u001b[38;2;193;18;47m" + APP_SLOGAN);
    expect(footer).toContain("\u001b[38;2;229;87;87mv0.2.0");
  });

  it("bakes the mid (ansi_shadow) and small (small) pyfiglet wordmarks", () => {
    expect(WORDMARK_MID).toEqual(MID_WORDMARK);
    expect(WORDMARK_MID).toHaveLength(6);
    expect(WORDMARK_MID_WIDTH).toBe(80);
    expect(WORDMARK_SMALL).toEqual(SMALL_WORDMARK);
    expect(WORDMARK_SMALL).toHaveLength(5);
    expect(WORDMARK_SMALL_WIDTH).toBe(42);
    // The ladder only ever shrinks: full 184 > mid 80 > small 42.
    expect(WORDMARK_WIDTH).toBeGreaterThan(WORDMARK_MID_WIDTH);
    expect(WORDMARK_MID_WIDTH).toBeGreaterThan(WORDMARK_SMALL_WIDTH);
    expect(BANNER_TIERS.map((rung) => rung.name)).toEqual(["full", "mid", "small"]);
    expect(BANNER_TIERS.map((rung) => rung.minColumns)).toEqual([
      MIN_FULL_BANNER_COLUMNS,
      MIN_MID_BANNER_COLUMNS,
      MIN_SMALL_BANNER_COLUMNS
    ]);
  });

  it("renders the largest ladder rung that fits, keyed on COLUMNS fixtures", () => {
    const fixtures = [
      { columns: 60, tier: "compact" as const },
      { columns: 80, tier: "small" as const },
      { columns: 130, tier: "mid" as const },
      { columns: 200, tier: "full" as const }
    ];
    for (const { columns, tier } of fixtures) {
      // COLUMNS is the fallback when process.stdout.columns is unknown.
      expect(resolveBannerColumns(undefined, { COLUMNS: String(columns) })).toBe(columns);
      const banner = renderBanner({
        version: "0.2.0",
        colors: false,
        columns: resolveBannerColumns(undefined, { COLUMNS: String(columns) })
      });
      expect(tierOf(banner)).toBe(tier);
      if (tier === "compact") {
        expect(banner).toBe(`${renderCompactHeader({ version: "0.2.0", colors: false })}\n`);
        for (const fragment of ["vvvvvvv", "l:::::l", "██╗", "__ ____", APP_SLOGAN]) {
          expect(banner).not.toContain(fragment);
        }
      } else {
        const rows =
          tier === "full" ? WORDMARK : tier === "mid" ? WORDMARK_MID : WORDMARK_SMALL;
        expect(banner.split("\n").slice(0, rows.length)).toEqual([...rows]);
        expect(banner).toContain(APP_SLOGAN);
      }
    }
  });

  it("switches rung exactly at each breakpoint, never mid-glyph", () => {
    const boundaries: Array<[number, "full" | "mid" | "small" | "compact"]> = [
      [MIN_FULL_BANNER_COLUMNS + 40, "full"],
      [MIN_FULL_BANNER_COLUMNS, "full"],
      [MIN_FULL_BANNER_COLUMNS - 1, "mid"],
      [MIN_MID_BANNER_COLUMNS, "mid"],
      [MIN_MID_BANNER_COLUMNS - 1, "small"],
      [MIN_SMALL_BANNER_COLUMNS, "small"],
      [MIN_SMALL_BANNER_COLUMNS - 1, "compact"],
      [1, "compact"]
    ];
    for (const [columns, expected] of boundaries) {
      const banner = renderBanner({ version: "0.2.0", colors: false, columns });
      expect(tierOf(banner), `columns=${columns}`).toBe(expected);
    }
    // Every rung fits inside the narrowest terminal that shows it.
    for (const rung of BANNER_TIERS) {
      for (const row of rung.rows) {
        expect(row.length).toBeLessThanOrEqual(rung.minColumns);
      }
    }
  });

  it("applies the crimson gradient (#F8304A -> #C1122F) at every wordmark tier", () => {
    for (const rung of BANNER_TIERS) {
      const banner = renderBanner({ version: "0.2.0", colors: true, columns: rung.minColumns });
      const rows = banner.split("\n").slice(0, rung.rows.length);
      // Colour never changes the letterforms.
      expect(rows.map((row) => row.replace(ANSI_ALL, ""))).toEqual([...rung.rows]);
      for (const row of rows) {
        expect(row).not.toMatch(/\u001b\[[0-9;]*m \u001b\[0m/);
      }

      const widest = rows.reduce(
        (max, row) =>
          row.replace(ANSI_ALL, "").length > max.replace(ANSI_ALL, "").length ? row : max,
        ""
      );
      // The widest row ends on its last glyph column: the gradient's bottom stop.
      expect(colorsOf(widest).at(-1), `${rung.name} widest row`).toEqual([193, 18, 47]);
      // The first row starting at column 0 begins on the gradient's crimson top.
      const flushRow = rows.find((row) => !row.replace(ANSI_ALL, "").startsWith(" "));
      expect(flushRow).toBeDefined();
      expect(colorsOf(flushRow as string)[0], `${rung.name} flush row`).toEqual([248, 48, 74]);
      // Every sampled colour stays inside the gradient and darkens left to right.
      for (const row of rows) {
        let previous = 248;
        for (const [r, g, b] of colorsOf(row)) {
          expect(r).toBeLessThanOrEqual(previous);
          expect(r).toBeGreaterThanOrEqual(193);
          expect(g).toBeGreaterThanOrEqual(18);
          expect(g).toBeLessThanOrEqual(48);
          expect(b).toBeGreaterThanOrEqual(47);
          expect(b).toBeLessThanOrEqual(74);
          previous = r;
        }
      }

      // Same slogan (#C1122F) + version (#e55757) line under every tier.
      const footer = banner.split("\n").at(-2) ?? "";
      expect(footer).toContain("\u001b[38;2;193;18;47m" + APP_SLOGAN);
      expect(footer).toContain("\u001b[38;2;229;87;87mv0.2.0");
    }
  });

  it("emits no ANSI at any tier under NO_COLOR (colours off)", () => {
    for (const columns of [60, MIN_SMALL_BANNER_COLUMNS, 80, MIN_MID_BANNER_COLUMNS, 130, 200]) {
      const banner = renderBanner({ version: "0.2.0", colors: false, columns });
      expect(banner, `columns=${columns}`).not.toMatch(ANSI);
    }
  });

  it("resolves width from stdout columns first, then COLUMNS, never absurd values", () => {
    expect(resolveBannerColumns(133, { COLUMNS: "80" })).toBe(133);
    expect(resolveBannerColumns(133.9, {})).toBe(133);
    expect(resolveBannerColumns(undefined, { COLUMNS: "130" })).toBe(130);
    expect(resolveBannerColumns(undefined, {})).toBeUndefined();
    expect(resolveBannerColumns(undefined, { COLUMNS: "" })).toBeUndefined();
    expect(resolveBannerColumns(undefined, { COLUMNS: "wide" })).toBeUndefined();
    expect(resolveBannerColumns(undefined, { COLUMNS: "0" })).toBeUndefined();
    expect(resolveBannerColumns(0, { COLUMNS: "85" })).toBe(85);
    expect(resolveBannerColumns(-4, { COLUMNS: "85" })).toBe(85);

    // End to end: an inherited COLUMNS drives the rung when stdout has no width.
    const saved = process.env.COLUMNS;
    try {
      process.env.COLUMNS = "80";
      const banner = renderBanner({ version: "0.2.0", colors: false });
      expect(tierOf(banner)).toBe("small");
      process.env.COLUMNS = "200";
      expect(tierOf(renderBanner({ version: "0.2.0", colors: false }))).toBe("full");
    } finally {
      if (saved === undefined) delete process.env.COLUMNS;
      else process.env.COLUMNS = saved;
    }
  });

  it("keeps the status mini-header on one line without the slogan", () => {
    const plain = renderMiniHeader({ version: "0.2.0", colors: false });
    expect(plain).toBe("[#] vaultkeepr · v0.2.0");
    expect(plain).not.toContain("\n");
    expect(plain).not.toMatch(ANSI);
    const coloured = renderMiniHeader({ version: "0.2.0", colors: true });
    expect(coloured).toMatch(ANSI);
    expect(coloured).not.toContain("password manager");
  });
});

describe("branding never pollutes machine output", () => {
  async function paired() {
    const paths = await tempPaths();
    await saveIdentity(paths.identityPath, fakeIdentity());
    return paths;
  }

  it("never puts ANSI nor the banner in status --json", async () => {
    const paths = await paired();
    const io = captureIO();
    const code = await runStatus({
      paths,
      io,
      colors: false,
      json: true,
      offline: true,
      transport: fakeTransport()
    });
    expect(code).toBe(0);
    const out = io.outText.join("");
    expect(out).not.toMatch(ANSI);
    expect(out).not.toContain("vaultkeepr");
    expect(() => JSON.parse(out)).not.toThrow();
  });

  it("puts the compact brand line atop plain status output", async () => {
    const paths = await paired();
    const io = captureIO();
    const code = await runStatus({
      paths,
      io,
      colors: false,
      offline: true,
      transport: fakeTransport()
    });
    expect(code).toBe(0);
    const out = io.outText.join("");
    expect(out.split("\n")[0]).toBe(`[#] vaultkeepr · v${VERSION}`);
    expect(out).not.toMatch(ANSI);
    expect(out).not.toContain("The password manager");
  });
});

describe("plain prompter", () => {
  it("never emits ANSI and offers no menu without a TTY", async () => {
    const io = captureIO();
    const prompter = plainPrompter(io, async () => "answer");
    expect(prompter.interactive).toBe(false);
    expect(await prompter.select({ message: "Pick", choices: [{ value: "a", label: "A" }] })).toBeNull();
    const spin = prompter.spinner();
    spin.start("Working");
    spin.stop("Done");
    expect(io.outText.join("")).not.toMatch(ANSI);
    expect(io.errText.join("")).not.toMatch(ANSI);
  });
});