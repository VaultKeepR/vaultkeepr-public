import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

type XmlNode = {
  tag: string;
  props: Record<string, string>;
  parent: XmlNode | null;
  children: XmlNode[];
};

function makeNode(
  tag: string,
  props: Record<string, string> = {},
  children: XmlNode[] = []
): XmlNode {
  const self: XmlNode = { tag, props, parent: null, children };
  for (const child of children) child.parent = self;
  return self;
}

// Resolve the dependency chain exactly from react-native-svg, as the app does.
const testRequire = createRequire(import.meta.url);
const svgRequire = createRequire(testRequire.resolve("react-native-svg"));
const cssSelectRequire = createRequire(svgRequire.resolve("css-select"));
const cssSelect = cssSelectRequire("css-select") as {
  selectAll: (
    query: string,
    elems: XmlNode[],
    options: { adapter: unknown }
  ) => XmlNode[];
};
const cssWhat = cssSelectRequire("css-what") as {
  parse: (selector: string) => unknown;
};
const cssWhatVersion = (
  cssSelectRequire("css-what/package.json") as { version: string }
).version;

const adapter = {
  isTag: (node: XmlNode) => typeof node === "object",
  getParent: (node: XmlNode) => node.parent,
  getChildren: (node: XmlNode) => node.children,
  getSiblings: (node: XmlNode) =>
    node.parent ? node.parent.children : [node],
  getName: (node: XmlNode) => node.tag,
  getAttributeValue: (node: XmlNode, name: string) =>
    node.props[name] ?? null,
  hasAttrib: (node: XmlNode, name: string) =>
    Object.prototype.hasOwnProperty.call(node.props, name),
  getText: () => "",
  prevElementSibling: (node: XmlNode) => {
    if (!node.parent) return null;
    const siblings = node.parent.children;
    const index = siblings.indexOf(node);
    return index > 0 ? siblings[index - 1] : null;
  },
  existsOne: (predicate: (node: XmlNode) => boolean, elems: XmlNode[]): boolean =>
    elems.some(
      (elem) => predicate(elem) || adapter.existsOne(predicate, elem.children)
    ),
  findAll: (predicate: (node: XmlNode) => boolean, elems: XmlNode[]): XmlNode[] => {
    const matches: XmlNode[] = [];
    for (const elem of elems) {
      if (predicate(elem)) matches.push(elem);
      matches.push(...adapter.findAll(predicate, elem.children));
    }
    return matches;
  },
  findOne: (predicate: (node: XmlNode) => boolean, elems: XmlNode[]): XmlNode | null => {
    for (const elem of elems) {
      if (predicate(elem)) return elem;
      const child = adapter.findOne(predicate, elem.children);
      if (child) return child;
    }
    return null;
  },
  removeSubsets: (nodes: XmlNode[]) => nodes,
};

describe("css-select -> css-what dependency chain", () => {
  it("resolves css-what 8.1.0 or newer through react-native-svg", () => {
    const [major, minor] = cssWhatVersion.split(".").map(Number);
    expect(major > 8 || (major === 8 && minor >= 1)).toBe(true);
  });

  it("parses and applies a simple CSS selector via css-select", () => {
    const root = makeNode("svg", {}, [
      makeNode("g", { class: "row" }, [
        makeNode("rect", { width: "10" }),
        makeNode("rect", { width: "20" }),
      ]),
    ]);

    expect(Array.isArray(cssWhat.parse('rect[width="10"]'))).toBe(true);

    const matches = cssSelect.selectAll(
      'svg > g.row rect[width="10"]',
      [root],
      { adapter }
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].props.width).toBe("10");
  });
});
