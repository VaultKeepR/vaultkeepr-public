# Bundled site icons: sources and licenses

This package ships a local, bundled subset of brand icons used to identify
sites in entry lists, quick search and entry detail screens. Icons are rendered
from the committed data in `src/generated.ts`; **no network request** (DNS,
HTTP, favicon service or third-party API) is made at runtime. Unknown or
missing domains fall back to the existing colored initial avatar.

Current bundle: **303 icons** (283 Simple Icons CC0 + 9 Font Awesome Brands
CC BY 4.0 + 7 CoreUI Icons Brands CC0 + 4 SVG Logos CC0), **784 registrable
domains** and **33 explicit host aliases**.

## Sources (pinned for regeneration)

| Source | Version | Usage / license |
| --- | --- | --- |
| [Simple Icons](https://github.com/simple-icons/simple-icons) | 16.41.0 | **CC0 1.0 Universal** entries only (283 icons). Any entry whose Simple Icons per-icon license is non-CC0 is excluded completely, including from domain/host mappings, even if another set contains the mark. |
| [Font Awesome Free Brands](https://fontawesome.com) via `@iconify-json/fa6-brands` | 1.2.6 | **CC BY 4.0** (attribution below), used for 9 included brands with no CC0 Simple Icons entry. |
| [CoreUI Icons Brands](https://github.com/coreui/coreui-icons) via `@iconify-json/cib` | 1.2.3 | **CC0 1.0 Universal** (package metadata), used for 7 included brands with no CC0 Simple Icons entry. |
| [SVG Logos](https://github.com/gilbarbara/logos) via `@iconify-json/logos` | 1.2.21 | **CC0 1.0 Universal** (package metadata), used for 4 included brands with no CC0 Simple Icons entry. |

### Font Awesome attribution (required by CC BY 4.0)

Font Awesome Free by @fontawesome - https://fontawesome.com
License - https://fontawesome.com/license/free (Icons: CC BY 4.0).

This attribution applies only to the 9 included `fa6-brands` icons. Excluded
brands below are not present in the bundle and are not attributed to Font
Awesome or any other source.

### Excluded non-CC0 Simple Icons brands

The generator rejects every Simple Icons entry whose per-icon metadata declares
a license other than `CC0-1.0`, before any fallback lookup. The rejected brand
is excluded from `SITE_ICONS`, `DOMAIN_TO_ICON`, `HOST_TO_ICON` and runtime
matching; it renders the colored initial avatar instead.

The following 17 Simple Icons slugs are excluded:

| Slug | Brand | Simple Icons per-icon license |
| --- | --- | --- |
| `angular` | Angular | CC-BY-4.0 |
| `bootstrap` | Bootstrap | MIT |
| `debian` | Debian | CC-BY-SA-3.0 |
| `deno` | Deno | MIT |
| `fedora` | Fedora | custom |
| `javascript` | JavaScript | MIT |
| `keycloak` | Keycloak | custom |
| `letsencrypt` | Let's Encrypt | CC-BY-NC-4.0 |
| `monero` | Monero | CC-BY-SA-4.0 |
| `openjdk` | OpenJDK | BSD-3-Clause |
| `php` | PHP | CC-BY-SA-4.0 |
| `ruby` | Ruby | CC-BY-SA-2.5 |
| `rust` | Rust | CC-BY-SA-4.0 |
| `storybook` | Storybook | MIT |
| `vivaldi` | Vivaldi | CC-BY-4.0 |
| `webpack` | Webpack | custom |
| `yarn` | Yarn | CC-BY-4.0 |

Of these, 14 were present in an earlier draft and have been removed from the
generated data and mappings: Angular, Bootstrap, Debian, Deno, Fedora,
JavaScript, Let's Encrypt, Monero, PHP, Ruby, Rust, Storybook, Webpack, Yarn.
Vivaldi, OpenJDK and Keycloak were already absent and remain excluded.

## Trademarks

Brand names, logos and trademarks are the property of their respective owners.
They are used here solely to identify the corresponding service in a password
manager, without any affiliation, sponsorship or endorsement claim. Only a
small subset of well-known services is included. The bundled set is generated
from the pinned sources above; brand owners may request removal of an icon in a
future release.

## Regeneration

The generated file is committed, so normal builds need no network access.
To regenerate (network only needed to install the pinned source packages):

```bash
npm install --prefix /tmp/vk-site-icons \
  simple-icons@16.41.0 \
  @iconify-json/fa6-brands@1.2.6 \
  @iconify-json/cib@1.2.3 \
  @iconify-json/logos@1.2.21
ICON_DEPS=/tmp/vk-site-icons/node_modules node scripts/generate-site-icons.mjs
```

The curated domain-to-icon mapping and host aliases live in
`scripts/generate-site-icons.mjs`. Matching is done at runtime against the
exact registrable domain (eTLD+1 via the bundled `tldts` public suffix list)
or explicit host aliases, never by substring/suffix tricks.
