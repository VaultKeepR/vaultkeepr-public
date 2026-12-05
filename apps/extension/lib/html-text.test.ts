import { describe, it, expect } from "vitest";
import { stripMarkup } from "./html-text";

describe("stripMarkup", () => {
  it("keeps text and drops tags", () => {
    expect(stripMarkup("<p>Hello <b>world</b></p>")).toBe("Hello world");
  });

  it("drops script and style bodies", () => {
    const html = '<div>a<script>var x = "<p>";</script>b<style>.c{}</style>d</div>';
    expect(stripMarkup(html)).toBe("a b d");
  });

  it("drops navigation, header and footer sections", () => {
    const html = "<header>menu</header><main>keep</main><footer>legal</footer>";
    expect(stripMarkup(html)).toBe("keep");
  });

  it("does not let a crafted tag reopen markup", () => {
    const text = stripMarkup("<scr<script>ipt>alert(1)</scr<script>ipt>");
    expect(text).not.toContain("<");
    expect(text).toContain("alert(1)");
  });

  it("ignores a closing tag with a space", () => {
    expect(stripMarkup("<script>x</script >visible")).toBe("visible");
  });

  it("handles a quoted attribute containing '>'", () => {
    expect(stripMarkup('<a title="a > b">link</a>')).toBe("link");
  });

  it("drops an unterminated comment as markup", () => {
    expect(stripMarkup("text<!-- hidden")).toBe("text");
  });

  it("treats a lone '<' as text", () => {
    expect(stripMarkup("2 < 3 and 4 > 1")).toBe("2 < 3 and 4 > 1");
  });

  it("collapses whitespace", () => {
    expect(stripMarkup("<p>a\n\n   b</p>")).toBe("a b");
  });

  it("returns an empty string for empty input", () => {
    expect(stripMarkup("")).toBe("");
  });
});
