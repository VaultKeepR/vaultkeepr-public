# VaultKeepR — Detection Scripts

Dev-only scripts for maintaining the **per-site detection rules** that complement the generic Fathom ruleset.

## Overview

| Script | Purpose | Output |
|--------|---------|--------|
| `capture-top-sites.mjs` | Visit 71 top login/signup sites across 13 categories via Playwright, capture form fields | `captured-training-data.mjs` + `.json` |
| `scrape-fields.py` | Python scraper (legacy) — uses requests + BeautifulSoup | `scraped-training-data.mjs` |
| `analyze-captured-data.mjs` | Analyze captured data, identify patterns, suggest website-rules | Markdown report on stdout (or `.md` file) |
| `validate-fathom.mjs` | Run Fathom against the training set, report accuracy | Stdout |

## Quick start

```bash
# 1. Build the extension (capture script needs dist/)
node build.js

# 2. Capture form fields from 60+ sites (requires Playwright)
npm install playwright  # one-time
node scripts/capture-top-sites.mjs           # full run
node scripts/capture-top-sites.mjs --dry-run # list sites only

# 3. Analyze the captured data
node scripts/analyze-captured-data.mjs scripts/captured-training-data.json
node scripts/analyze-captured-data.mjs scripts/scraped-training-data.mjs --write

# 4. Validate Fathom accuracy
npx tsx scripts/validate-fathom.mjs
```

## capture-top-sites.mjs

**Phase 4 Fix #8a** — extends the per-site detection rules by capturing real-world login/signup forms from the top 60+ sites in 13 categories.

### Sites covered (71 total)

| Category | Sites | Why |
|----------|------:|-----|
| tech | 12 | Dev platforms (GitHub, GitLab, Slack, Notion…) |
| bigtech | 8 | Google, Microsoft, Apple, AWS, Facebook, Instagram |
| ecommerce-global | 6 | Amazon, eBay, PayPal, Stripe |
| ecommerce-fr | 5 | Cdiscount, Fnac, Darty, Boulanger, Carrefour |
| **banking-fr** | **6** | BNP, Société Générale, Crédit Agricole, LCL… |
| admin-fr | 8 | Impots, Ameli, Service Public, URSSAF, OVH… |
| healthcare | 3 | Doctolib, Maiia, Ameli Santé |
| streaming | 4 | Netflix, Disney+, Spotify, Deezer |
| gaming | 4 | Steam, Epic, PlayStation, Xbox |
| crypto | 3 | Coinbase, Binance, Kraken |
| education | 3 | ENT, Pix, Université |
| change-pw | 4 | Settings pages of major platforms |
| signup | 5 | Signup flows of major platforms |

### Features

- **Shadow DOM support** — recurses into `element.shadowRoot` to find fields inside Web Components.
- **Same-origin iframe support** — walks iframes whose `contentDocument` is accessible (Stripe, Apple ID patterns).
- **Retry with exponential backoff** — 3 attempts by default (`CAPTURE_RETRY` env var).
- **Deduplication** — against existing entries in `captured-training-data.mjs`.
- **Per-category stats** — success rate, fields captured, retry count.
- **Dual output** — `.mjs` (training entries) + `.json` (structured report for the analyzer).
- **CLI flags** — `--dry-run` lists sites without navigating.
- **Env vars** — `CAPTURE_RETRY`, `CAPTURE_NAV_TIMEOUT`, `CAPTURE_WAIT_AFTER_LOAD`.

### Adding a new site

```js
// In scripts/capture-top-sites.mjs SITES array:
{ url: "https://example.com/login", label: "Example Login", category: "tech" },
```

Categories help spot patterns — if 3 FR banks all use the same field name, that's a Fathom rule opportunity.

## analyze-captured-data.mjs

Reads `captured-training-data.json` (or legacy `.mjs`) and produces a Markdown report identifying:

- **TODO entries by site** — fields the heuristic couldn't classify (e.g. fiscal number on impots.gouv.fr).
- **Honeypot candidates** — hidden inputs or fields with honeypot-suspicious names.
- **Autocomplete issues** — `autocomplete="on"` (deprecated), passwords without `current-password`/`new-password`.
- **Recurring patterns** — same `name`/`id` on 2+ sites → candidate for Fathom rules.
- **Suggested website-rules** — JSON snippets ready to paste into `website-rules.json`.

### Usage

```bash
# Print to stdout
node scripts/analyze-captured-data.mjs

# Write to file
node scripts/analyze-captured-data.mjs --write

# Custom input file
node scripts/analyze-captured-data.mjs scripts/legacy-training-data.mjs
```

### Example output

```markdown
## Sites with most TODO entries (top 10)

| Site | TODO count |
|------|-----------:|
| `impots.gouv.fr` | 11 |
| `github.com` | 3 |

## Suggested website-rules entries (4)

```json
"impots.gouv.fr": {
  "include": [
    { "selector": 'form:has(#pwd_tmp)', "formType": "LOGIN" },
  ],
},
```
```

## Workflow

```
1. capture-top-sites.mjs  →  captured-training-data.{mjs,json}
2. analyze-captured-data  →  identify TODO / honeypots / patterns
3. Manually classify TODO entries
4. Add suggested website-rules to website-rules.json
5. validate-fathom.mjs    →  ensure accuracy still 100%
6. Commit & ship
```

## Why per-site rules?

The generic Fathom ruleset covers ~95% of sites, but some have specific DOM that fools generic heuristics:

- **GitHub** uses `form.js-login-form` with `#login_field` (not `input[name=username]`).
- **Apple ID** renders the password field inside a same-origin iframe.
- **FR banks** use `input[name='codcli']` (client code) which generic rules see as a non-login text field.
- **Stripe checkout** wraps the card form in `iframe[name^='__privateStripeFrame']`.

For these, we ship per-hostname rules in `website-rules.json` that take priority over Fathom.

## Related

- `content-src/v3/detection/website-rules.ts` — rule loader + applier.
- `content-src/v3/detection/website-rules.json` — bundled rules (7 sites covered: GitHub, Stripe, Google, Amazon, Twitter, Microsoft, Facebook).
- `content-src/v3/detection/website-rules.test.ts` — loader tests.
- `scripts/validate-fathom.mjs` — Fathom accuracy validator.
