#!/usr/bin/env node




















import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));


const argv = process.argv.slice(2);
const HELP = argv.includes("--help") || argv.includes("-h");
const WRITE_TO_FILE = argv.includes("--write");
const inputPath = argv.find((a) => !a.startsWith("--")) || path.resolve(__dirname, "captured-training-data.json");
const outputPath = path.resolve(__dirname, "captured-analysis.md");

if (HELP) {
  console.log(`VaultKeepR Captured Data Analyzer

Usage:
  node scripts/analyze-captured-data.mjs [input] [flags]

Input:
  Defaults to scripts/captured-training-data.json
  Also accepts .mjs files (legacy format) — entries are parsed via regex.

Flags:
  --write    Write report to scripts/captured-analysis.md
  --help     Show this help

Output:
  Markdown report on stdout (or written to file with --write)
  Identifies TODO entries, recurring patterns, honeypots, and
  suggests website-rules entries to add to website-rules.json.
`);
  process.exit(0);
}







function loadEntries(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`❌ File not found: ${filePath}`);
    process.exit(1);
  }
  const content = fs.readFileSync(filePath, "utf8");

  if (filePath.endsWith(".json")) {
    try {
      const data = JSON.parse(content);
      if (!data.bySite) {
        console.error("❌ JSON file missing `bySite` key — wrong format");
        process.exit(1);
      }

      const entries = [];
      for (const [site, info] of Object.entries(data.bySite)) {
        for (let i = 0; i < info.labels.length; i++) {
          entries.push({
            site,
            label: info.labels[i],
            expected: Object.keys(info.expectedCounts)[i] || "TODO",
            attrs: info.fields[i] || {}
          });
        }
      }
      return entries;
    } catch (e) {
      console.error(`❌ JSON parse error: ${e.message}`);
      process.exit(1);
    }
  }

  if (filePath.endsWith(".mjs")) {



    const labels = [...content.matchAll(/label:\s*"([^"]+)"/g)].map((m) => m[1]);
    const expected = [...content.matchAll(/expected:\s*"([^"]+)"/g)].map((m) => m[1]);
    const attrs = [...content.matchAll(/attrs:\s*(\{[^}]+\})/g)].map((m) => {
      try {
        return JSON.parse(m[1].replace(/'/g, '"'));
      } catch {
        return {};
      }
    });
    return labels.map((label, i) => {

      const colonIdx = label.indexOf(":");
      const site = colonIdx > 0 ? label.slice(0, colonIdx).trim() : "(unknown)";
      return {
        site,
        label,
        expected: expected[i] || "",
        attrs: attrs[i] || {}
      };
    });
  }

  console.error(`❌ Unsupported file extension: ${filePath}`);
  process.exit(1);
}







function findHoneypotCandidates(entries) {
  const honeypotNames = /email_url|website|fax|address2|phone2|second_email|company_url/i;
  const out = [];
  for (const e of entries) {
    const a = e.attrs;
    if (a.tagName === "input" && a.type === "hidden") {

      if (honeypotNames.test(a.name || "")) {
        out.push({ ...e, reason: "hidden input with honeypot-suspicious name" });
      }
      continue;
    }
    if (honeypotNames.test((a.name || "") + " " + (a.id || ""))) {
      out.push({ ...e, reason: "suspicious name in login form" });
    }
  }
  return out;
}






function findAutocompleteIssues(entries) {
  const out = [];
  for (const e of entries) {
    const a = e.attrs;
    if (a.autocomplete === "on") {
      out.push({ ...e, reason: 'autocomplete="on" is deprecated — should be explicit "off"' });
    }
    if (a.type === "password" && a.autocomplete && !/current-password|new-password/.test(a.autocomplete)) {
      out.push({ ...e, reason: `password with non-standard autocomplete="${a.autocomplete}"` });
    }
  }
  return out;
}






function findRecurringPatterns(entries) {
  const byKey = {};
  for (const e of entries) {
    const a = e.attrs;
    if (!a.name && !a.id) continue;
    const key = `${a.type || "?"}::${a.name || ""}::${a.id || ""}`;
    if (!byKey[key]) byKey[key] = { type: a.type, name: a.name, id: a.id, sites: new Set() };
    byKey[key].sites.add(e.site);
  }
  return Object.values(byKey).
  filter((p) => p.sites.size >= 2).
  sort((a, b) => b.sites.size - a.sites.size);
}








/**
 * Escapes a selector for a single-quoted JS literal in the generated
 * Markdown: the backslash first (otherwise `\'` would re-open the literal),
 * then the quote.
 */
function escapeSingleQuoted(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function suggestWebsiteRules(entries) {
  const bySite = {};
  for (const e of entries) {
    if (!bySite[e.site]) {
      bySite[e.site] = { entries: [], hasPassword: false, hasSearch: false };
    }
    bySite[e.site].entries.push(e);
    if (e.attrs.type === "password") bySite[e.site].hasPassword = true;
    if (e.attrs.type === "search" || /search|recherche/i.test(`${e.attrs.name} ${e.attrs.id}`)) {
      bySite[e.site].hasSearch = true;
    }
  }

  const suggestions = [];
  for (const [site, info] of Object.entries(bySite)) {
    if (info.hasPassword && !hasExistingRule(site)) {

      const pwField = info.entries.find((e) => e.attrs.type === "password");
      const formId = pwField?.attrs.id ? `form:has(#${pwField.attrs.id})` : "form";
      suggestions.push({
        site,
        type: "include",
        reason: `site has ${info.entries.length} fields, ${info.hasPassword ? "1+ password" : "no password"} — needs rule`,
        selector: formId,
        fieldType: "LOGIN"
      });
    }
    if (info.hasSearch) {
      suggestions.push({
        site,
        type: "exclude",
        reason: "site has search/filter input — should be excluded from login detection",
        selector: 'input[type="search"]'
      });
    }
  }
  return suggestions;
}





function hasExistingRule(hostname) {
  const rulesPath = path.resolve(__dirname, "..", "content-src", "v3", "detection", "website-rules.json");
  if (!fs.existsSync(rulesPath)) return false;
  try {
    const data = JSON.parse(fs.readFileSync(rulesPath, "utf8"));
    return !!data.rules?.[hostname];
  } catch {
    return false;
  }
}



function buildMarkdownReport(entries, honeypots, autocompleteIssues, patterns, suggestions) {
  const lines = [];
  const stats = {
    total: entries.length,
    sites: new Set(entries.map((e) => e.site)).size,
    todos: entries.filter((e) => e.expected === "TODO").length
  };

  lines.push(`# Captured Data Analysis Report`);
  lines.push("");
  lines.push(`Generated: ${new Date().toISOString().split("T")[0]}`);
  lines.push(`Source: \`${path.basename(inputPath)}\``);
  lines.push("");
  lines.push(`## Summary`);
  lines.push("");
  lines.push(`- **Total entries**: ${stats.total}`);
  lines.push(`- **Unique sites**: ${stats.sites}`);
  lines.push(`- **TODO (needs review)**: ${stats.todos} (${Math.round(stats.todos / stats.total * 100)}%)`);
  lines.push(`- **Honeypot candidates**: ${honeypots.length}`);
  lines.push(`- **Autocomplete issues**: ${autocompleteIssues.length}`);
  lines.push(`- **Recurring patterns**: ${patterns.length}`);
  lines.push(`- **Suggested rules**: ${suggestions.length}`);
  lines.push("");


  if (stats.todos > 0) {
    const bySite = {};
    for (const e of entries) {
      if (e.expected === "TODO") {
        bySite[e.site] = (bySite[e.site] || 0) + 1;
      }
    }
    const top = Object.entries(bySite).sort((a, b) => b[1] - a[1]).slice(0, 10);
    lines.push(`## Sites with most TODO entries (top 10)`);
    lines.push("");
    lines.push(`| Site | TODO count |`);
    lines.push(`|------|-----------:|`);
    for (const [site, count] of top) {
      lines.push(`| \`${site}\` | ${count} |`);
    }
    lines.push("");
  }


  if (honeypots.length > 0) {
    lines.push(`## Honeypot candidates (${honeypots.length})`);
    lines.push("");
    lines.push(`Hidden or suspiciously-named inputs that should NOT be filled:`);
    lines.push("");
    lines.push(`| Site | Field | Reason |`);
    lines.push(`|------|-------|--------|`);
    for (const h of honeypots.slice(0, 20)) {
      const fname = h.attrs.name || h.attrs.id || "(unnamed)";
      lines.push(`| \`${h.site}\` | \`${fname}\` | ${h.reason} |`);
    }
    if (honeypots.length > 20) {
      lines.push(`\n_…and ${honeypots.length - 20} more._`);
    }
    lines.push("");
  }


  if (autocompleteIssues.length > 0) {
    lines.push(`## Autocomplete issues (${autocompleteIssues.length})`);
    lines.push("");
    lines.push(`| Site | Field | Issue |`);
    lines.push(`|------|-------|-------|`);
    for (const a of autocompleteIssues.slice(0, 20)) {
      const fname = a.attrs.name || a.attrs.id || "(unnamed)";
      lines.push(`| \`${a.site}\` | \`${fname}\` | ${a.reason} |`);
    }
    if (autocompleteIssues.length > 20) {
      lines.push(`\n_…and ${autocompleteIssues.length - 20} more._`);
    }
    lines.push("");
  }


  if (patterns.length > 0) {
    lines.push(`## Recurring patterns across sites (${patterns.length})`);
    lines.push("");
    lines.push(`Field combinations appearing on multiple sites — candidates for Fathom rules:`);
    lines.push("");
    lines.push(`| Sites | Type | Name | ID |`);
    lines.push(`|------:|------|------|----|`);
    for (const p of patterns.slice(0, 15)) {
      lines.push(`| ${p.sites.size} | \`${p.type || "?"}\` | \`${p.name || ""}\` | \`${p.id || ""}\` |`);
    }
    if (patterns.length > 15) {
      lines.push(`\n_…and ${patterns.length - 15} more._`);
    }
    lines.push("");
  }


  if (suggestions.length > 0) {
    lines.push(`## Suggested website-rules entries (${suggestions.length})`);
    lines.push("");
    lines.push(`Add these to \`content-src/v3/detection/website-rules.json\`:`);
    lines.push("");
    lines.push("```json");
    const groupedBySite = {};
    for (const s of suggestions) {
      if (!groupedBySite[s.site]) groupedBySite[s.site] = [];
      groupedBySite[s.site].push(s);
    }
    for (const [site, rules] of Object.entries(groupedBySite).slice(0, 20)) {
      lines.push(`"${site}": {`);
      const incs = rules.filter((r) => r.type === "include");
      const excs = rules.filter((r) => r.type === "exclude");
      if (incs.length > 0) {
        lines.push(`  "include": [`);
        for (const r of incs) {

          lines.push(`    { "selector": '${escapeSingleQuoted(r.selector)}', "formType": "${r.fieldType}" }, // ${r.reason}`);
        }
        lines.push(`  ],`);
      }
      if (excs.length > 0) {
        lines.push(`  "exclude": [`);
        for (const r of excs) {
          lines.push(`    '${escapeSingleQuoted(r.selector)}', // ${r.reason}`);
        }
        lines.push(`  ]`);
      }
      lines.push(`},`);
    }
    lines.push("```");
    lines.push("");
  }

  return lines.join("\n");
}



function main() {
  console.log(`📊 Analyzing: ${path.relative(path.resolve(__dirname, ".."), inputPath)}\n`);
  const entries = loadEntries(inputPath);

  if (entries.length === 0) {
    console.log("No entries found.");
    return;
  }

  const honeypots = findHoneypotCandidates(entries);
  const autocompleteIssues = findAutocompleteIssues(entries);
  const patterns = findRecurringPatterns(entries);
  const suggestions = suggestWebsiteRules(entries);

  const report = buildMarkdownReport(entries, honeypots, autocompleteIssues, patterns, suggestions);

  if (WRITE_TO_FILE) {
    fs.writeFileSync(outputPath, report);
    console.log(`💾 Report written to ${path.relative(path.resolve(__dirname, ".."), outputPath)}`);
  } else {
    console.log(report);
  }
}

main();