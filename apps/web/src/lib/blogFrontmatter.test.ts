import { describe, expect, it } from "vitest";
import { serializeBlogFrontmatter } from "./blogFrontmatter";

describe("serializeBlogFrontmatter", () => {
  it("escapes quotes, backslashes and newlines in YAML string values", () => {
    const title = 'Title "quoted" \\ path\nnext: true';
    const out = serializeBlogFrontmatter({
      title,
      description: "line1\nline2",
      tags: ['a"b', "c\\d"],
      maybeInjectedKey: "ignored",
      draft: false
    });
    const lines = out.split("\n");
    expect(lines[0]).toBe("---");
    expect(lines).toContain(`title: ${JSON.stringify(title)}`);
    expect(lines).toContain(`description: ${JSON.stringify("line1\nline2")}`);
    expect(lines).toContain(`tags: [${JSON.stringify('a"b')}, ${JSON.stringify("c\\d")}]`);
    expect(lines).toContain("draft: false");
    expect(out).not.toContain("maybeInjectedKey");
  });

  it("serializes faq and howTo object lists with quoted values", () => {
    const out = serializeBlogFrontmatter({
      faq: [{ question: 'Q "1"', answer: "A\\B" }],
      howTo: [{ step: "Step", description: "Desc" }]
    });
    expect(out).toContain('  - question: "Q \\"1\\""');
    expect(out).toContain('    answer: "A\\\\B"');
    expect(out).toContain('  - step: "Step"');
  });
});
