/**
 * Flatten Readability's article HTML to plain text for TOS analysis.
 *
 * `article.textContent` concatenates block elements with no separator, so a
 * heading and the paragraph after it fuse into one clause ("Third-party
 * servicesThe Service relies..."). Insert a space after each block element
 * before collapsing whitespace.
 */
const BLOCK_SELECTOR =
  "p,h1,h2,h3,h4,h5,h6,li,div,section,article,blockquote,pre,tr,td,th,dt,dd,br";

export function readableArticleText(contentHtml: string): string {
  const doc = new DOMParser().parseFromString(`<body>${contentHtml}</body>`, "text/html");
  doc.body.querySelectorAll(BLOCK_SELECTOR).forEach((el) => el.after(" "));
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}
