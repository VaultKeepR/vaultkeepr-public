





const ALLOWED_SVG_TAGS = new Set([
"svg", "rect", "circle", "ellipse", "path", "line", "polyline",
"polygon", "g", "defs", "use", "text", "tspan", "clippath",
"lineargradient", "radialgradient", "stop", "mask", "pattern",
"image", "title", "desc"]
);

const ALLOWED_ATTRS = new Set([
"viewbox", "width", "height", "fill", "stroke", "d", "x", "y",
"x1", "y1", "x2", "y2", "rx", "ry", "cx", "cy", "r", "points",
"transform", "stroke-width", "stroke-linecap", "stroke-linejoin",
"stroke-dasharray", "stroke-dashoffset", "opacity", "fill-opacity",
"stroke-opacity", "xmlns", "xmlns:xlink", "id", "class", "style",
"clip-path", "clip-rule", "fill-rule", "font-size", "font-family",
"font-weight", "text-anchor", "dominant-baseline", "offset",
"stop-color", "stop-opacity", "gradient-units", "gradienttransform",
"patternunits", "patterntransform",


"preserveaspectratio", "shape-rendering"]
);

function sanitizeNode(node: Element): void {
  const tag = node.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(tag)) {
    node.remove();
    return;
  }

  for (const attr of [...node.attributes]) {
    const name = attr.name.toLowerCase();
    if (name.startsWith("on") || !ALLOWED_ATTRS.has(name)) {
      node.removeAttribute(attr.name);
    }
  }

  for (const child of [...node.children]) {
    sanitizeNode(child);
  }
}

export function sanitizeSvg(svgString: string): string {
  if (!svgString || !svgString.trim().startsWith("<")) return "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, "image/svg+xml");

    const parseError = doc.querySelector("parsererror");
    if (parseError) return "";
    const svg = doc.querySelector("svg");
    if (!svg) return "";
    sanitizeNode(svg);
    return new XMLSerializer().serializeToString(svg);
  } catch {
    return "";
  }
}