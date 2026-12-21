import { describe, expect, it } from "vitest";
import { renderBlogMarkdown } from "@/lib/blogRender";

describe("renderBlogMarkdown", () => {
  it("renders headings, links, code and tables", () => {
    const html = renderBlogMarkdown(
      "## The facts\n\n[Link](/blog/other)\n\n`code`\n\n| a | b |\n|---|---|\n| 1 | 2 |"
    );
    expect(html).toContain("<h2>");
    expect(html).toContain('href="/blog/other"');
    expect(html).toContain("<code>code</code>");
    expect(html).toContain("<table>");
  });

  it("drops the body H1: the page template already renders the article title", () => {
    const html = renderBlogMarkdown("# Argon2id Expliqué\n\nIntro paragraph.");
    expect(html).not.toContain("<h1");
    expect(html).toContain("Intro paragraph.");
  });

  it("drops it even when the body starts with an HTML comment", () => {
    const html = renderBlogMarkdown(
      "<!-- Cible SEO -->\n\n# The title\n\n## First section\n\nBody."
    );
    expect(html.match(/<h1/g)).toBeNull();
    expect(html).toContain("<h2>First section</h2>");
  });

  it("keeps the rest of the document intact when no body H1 exists", () => {
    const html = renderBlogMarkdown("## The short answer\n\nBody.");
    expect(html).toContain("<h2>The short answer</h2>");
  });

  it("strips active content from the rendered HTML", () => {
    const html = renderBlogMarkdown(
      'Hello <script>alert(1)</script> <iframe src="https://x"></iframe> ' +
        '<img src="/ok.png" onerror="steal()"> [x](javascript:alert(1))'
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("/ok.png");
  });

  it("wraps every table in the scroll container", () => {
    const html = renderBlogMarkdown(
      "| a | b |\n|---|---|\n| 1 | 2 |\n\nText.\n\n| c | d |\n|---|---|\n| 3 | 4 |"
    );
    const wraps = html.match(/<div class="vk-table-wrap"/g) ?? [];
    expect(wraps).toHaveLength(2);
    expect(html).toContain('role="region"');
    expect(html).toContain('tabindex="0"');
    expect(html).toMatch(
      /<div class="vk-table-wrap"[^>]*><table>[\s\S]*?<\/table><\/div>/
    );
  });

  it("labels the table region in the article language", () => {
    const table = "| a | b |\n|---|---|\n| 1 | 2 |";
    expect(renderBlogMarkdown(table)).toContain('aria-label="Data table"');
    expect(renderBlogMarkdown(table, "fr")).toContain(
      'aria-label="Tableau de données"'
    );
  });

  it("keeps stripping dangerous markup around wrapped tables", () => {
    const html = renderBlogMarkdown(
      '| a | b |\n|---|---|\n| <script>alert(1)</script> | 2 |\n\n' +
        '<object data="x"></object><embed src="y"><form action="/z"></form>' +
        '<span onclick=\'steal()\'>x</span>'
    );
    expect(html).toContain('class="vk-table-wrap"');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<object");
    expect(html).not.toContain("<embed");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("onclick");
  });
});
