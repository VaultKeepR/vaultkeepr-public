#!/usr/bin/env node
// Regenerates packages/site-icons/src/generated.ts from pinned icon sources.
// Usage (offline build input, network used only by npm install outside this script):
//   npm install --prefix /tmp/vk-site-icons simple-icons@16.41.0 @iconify-json/fa6-brands@1.2.6 @iconify-json/cib@1.2.3 @iconify-json/logos@1.2.21
//   ICON_DEPS=/tmp/vk-site-icons/node_modules node scripts/generate-site-icons.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const deps = process.env.ICON_DEPS || "/tmp/vk-site-icons/node_modules";
const simpleDir = path.join(deps, "simple-icons");
const faDir = path.join(deps, "@iconify-json", "fa6-brands");
const cibDir = path.join(deps, "@iconify-json", "cib");
const logosDir = path.join(deps, "@iconify-json", "logos");

const CATALOG = [
  ["google", "google.com google.co.uk google.fr google.de google.ca google.com.au google.co.jp google.co.in google.com.br google.es google.it google.nl google.se google.ch google.be google.at google.pl google.pt google.ie google.co.nz google.com.mx google.com.ar google.cl google.co.kr google.com.sg google.com.hk google.com.tw google.ae google.com.sa google.co.za google.co.il google.com.tr google.com.ua google.ru google.cz google.dk google.fi google.no google.gr google.hu google.ro google.sk google.bg google.lt google.lv google.ee google.com.eg google.com.ng google.co.ke google.com.pk google.com.bd google.com.vn google.co.th google.co.id google.com.my google.com.ph gmail.com googlemail.com"],
  ["youtube", "youtube.com youtu.be youtube-nocookie.com"],
  ["gmail", "NOOP_DOMAIN"],
  ["facebook", "facebook.com fb.com fb.me messenger.com m.me facebook.net"],
  ["instagram", "instagram.com instagr.am"],
  ["whatsapp", "whatsapp.com wa.me whatsapp.net"],
  ["x", "x.com twitter.com t.co"],
  ["tiktok", "tiktok.com tiktokv.com"],
  ["linkedin", "linkedin.com lnkd.in linkedin.cn"],
  ["snapchat", "snapchat.com snap.com"],
  ["telegram", "telegram.org telegram.me t.me"],
  ["discord", "discord.com discord.gg discordapp.com discord.new"],
  ["reddit", "reddit.com redd.it redditmedia.com"],
  ["pinterest", "pinterest.com pin.it pinterest.co.uk pinterest.fr pinterest.de pinterest.jp pinterest.ca pinterest.com.au"],
  ["threads", "threads.net threads.com"],
  ["signal", "signal.org signal.me whispersystems.org"],
  ["viber", "viber.com"],
  ["wechat", "wechat.com qq.com"],
  ["line", "line.me line-apps.com"],
  ["kakaotalk", "kakaotalk.com kakao.com"],
  ["zoom", "zoom.us zoom.com zoomgov.com"],
  ["slack", "slack.com slack-edge.com slack-files.com"],
  ["notion", "notion.so notion.com notion.site"],
  ["trello", "trello.com"],
  ["asana", "asana.com"],
  ["mondaydotcom", "monday.com"],
  ["clickup", "clickup.com"],
  ["jira", "jira.com atlassian.com atlassian.net"],
  ["confluence", "confluence.com"],
  ["bitbucket", "bitbucket.org bitbucket.com"],
  ["github", "github.com github.io githubusercontent.com ghcr.io"],
  ["gitlab", "gitlab.com gitlab.io"],
  ["gitea", "gitea.com gitea.io"],
  ["sourceforge", "sourceforge.net"],
  ["stackoverflow", "stackoverflow.com stackoverflow.co"],
  ["devdotto", "dev.to"],
  ["medium", "medium.com"],
  ["substack", "substack.com"],
  ["wordpress", "wordpress.com wordpress.org wp.com"],
  ["blogger", "blogger.com blogspot.com"],
  ["wix", "wix.com wixsite.com"],
  ["squarespace", "squarespace.com"],
  ["shopify", "shopify.com myshopify.com shop.app"],
  ["woocommerce", "woocommerce.com"],
  ["etsy", "etsy.com"],
  ["ebay", "ebay.com ebay.co.uk ebay.fr ebay.de ebay.it ebay.es ebay.ca ebay.com.au"],
  ["amazon", "amazon.com amazon.co.uk amazon.fr amazon.de amazon.es amazon.it amazon.ca amazon.com.au amazon.co.jp amazon.in amazon.com.br amazon.com.mx amazon.nl amazon.se amazon.pl amazon.com.tr amazon.sg amazon.ae amazon.com.sa"],
  ["aws", "amazonaws.com amazonaws.com.cn"],
  ["aliexpress", "aliexpress.com aliexpress.us aliexpress.ru"],
  ["alibaba", "alibaba.com"],
  ["temu", "temu.com"],
  ["shein", "shein.com shein.co.uk shein.fr shein.de"],
  ["walmart", "walmart.com walmart.ca walmart.com.mx"],
  ["target", "target.com"],
  ["bestbuy", "bestbuy.com bestbuy.ca"],
  ["costco", "costco.com costco.co.uk costco.ca costco.com.mx costco.co.jp costco.com.au"],
  ["homedepot", "homedepot.com homedepot.ca homedepot.com.mx"],
  ["ikea", "ikea.com ikea.co.uk ikea.fr ikea.de ikea.es ikea.it ikea.nl ikea.se ikea.pl ikea.us ikea.ca ikea.cn ikea.jp ikea.com.au"],
  ["shopee", "shopee.com shopee.sg shopee.com.my shopee.co.id shopee.co.th shopee.ph shopee.vn shopee.tw shopee.com.br"],
  ["mercadolibre", "mercadolibre.com mercadolibre.com.ar mercadolibre.com.br mercadolibre.com.mx mercadolibre.com.co mercadolibre.cl mercadolibre.com.pe mercadolibre.com.uy"],
  ["rakuten", "rakuten.com rakuten.co.jp rakuten.fr rakuten.de rakuten.co.uk rakuten.com.tw"],
  ["flipkart", "flipkart.com"],
  ["taobao", "taobao.com tmall.com"],
  ["paypal", "paypal.com paypal.me paypalobjects.com paypal.co.uk paypal.fr paypal.de paypal.it paypal.es paypal.ca paypal.com.au"],
  ["stripe", "stripe.com stripe.network"],
  ["wise", "wise.com transferwise.com"],
  ["revolut", "revolut.com revolut.me"],
  ["venmo", "venmo.com"],
  ["cashapp", "cash.app cashapp.com squarecash.com"],
  ["klarna", "klarna.com klarna.se klarna.de klarna.co.uk klarna.us klarna.fi klarna.no klarna.dk klarna.nl klarna.at klarna.ch klarna.pl klarna.fr klarna.es klarna.it klarna.be klarna.pt"],
  ["afterpay", "afterpay.com afterpay.com.au clearpay.co.uk clearpay.com clearpay.fr clearpay.es clearpay.it"],
  ["square", "square.com squareup.com"],
  ["coinbase", "coinbase.com coinbase.co.uk coinbase.de coinbase.fr coinbase.com.br"],
  ["binance", "binance.com binance.us binance.org binance.cloud binance.info bnbchain.org"],
  ["kraken", "kraken.com"],
  ["metamask", "metamask.io"],
  ["trustwallet", "trustwallet.com"],
  ["phantom", "phantom.app phantom.com phantomwallet.com"],
  ["ledger", "ledger.com"],
  ["trezor", "trezor.io"],
  ["bitcoin", "bitcoin.org bitcoin.com bitcoin.network"],
  ["ethereum", "ethereum.org ethereum.com"],
  ["solana", "solana.com solana.org"],
  ["monero", "getmonero.org monero.org"],
  ["uniswap", "uniswap.org uniswap.com"],
  ["opensea", "opensea.io"],
  ["robinhood", "robinhood.com"],
  ["chase", "chase.com jpmorganchase.com jpmorgan.com"],
  ["visa", "visa.com"],
  ["mastercard", "mastercard.com mastercard.us mastercard.co.uk"],
  ["americanexpress", "americanexpress.com amex.com aexp.com"],
  ["spotify", "spotify.com spotify.me spotify.link"],
  ["youtubemusic", "NOOP_DOMAIN"],
  ["soundcloud", "soundcloud.com snd.sc"],
  ["deezer", "deezer.com deezer.fr"],
  ["tidal", "tidal.com"],
  ["audible", "audible.com audible.co.uk audible.fr audible.de audible.in audible.ca audible.com.au audible.co.jp audible.it audible.es"],
  ["netflix", "netflix.com netflix.net"],
  ["hulu", "hulu.com hulu.jp"],
  ["disneyplus", "disneyplus.com disney.com"],
  ["primevideo", "primevideo.com"],
  ["max", "max.com hbomax.com hbo.com maxgo.com"],
  ["paramountplus", "paramountplus.com paramount.com"],
  ["crunchyroll", "crunchyroll.com"],
  ["peacock", "peacocktv.com peacock.com"],
  ["twitch", "twitch.tv twitch.com ttvnw.net"],
  ["kick", "kick.com"],
  ["vimeo", "vimeo.com"],
  ["dailymotion", "dailymotion.com dai.ly"],
  ["steam", "steampowered.com steamcommunity.com steamgames.com steamstatic.com valve.com"],
  ["epicgames", "epicgames.com unrealengine.com fortnite.com"],
  ["riotgames", "riotgames.com riot.com"],
  ["leagueoflegends", "leagueoflegends.com"],
  ["valorant", "valorant.com"],
  ["minecraft", "minecraft.net minecraft.com"],
  ["roblox", "roblox.com rbx.com roblox.org"],
  ["playstation", "playstation.com playstation.net"],
  ["xbox", "xbox.com xboxlive.com"],
  ["nintendo", "nintendo.com nintendo.co.jp nintendo.co.uk nintendo.fr nintendo.de nintendo.es nintendo.it nintendo.net"],
  ["ea", "ea.com origin.com"],
  ["ubisoft", "ubisoft.com ubi.com"],
  ["gogdotcom", "gog.com gogalaxy.com"],
  ["itchdotio", "itch.io"],
  ["battledotnet", "battle.net"],
  ["airbnb", "airbnb.com airbnb.co.uk airbnb.fr airbnb.de airbnb.es airbnb.it airbnb.ca airbnb.com.au airbnb.co.jp airbnb.com.br airbnb.com.mx"],
  ["bookingdotcom", "booking.com"],
  ["expedia", "expedia.com expedia.co.uk expedia.fr expedia.de expedia.ca expedia.com.au expedia.co.jp"],
  ["trivago", "trivago.com trivago.co.uk trivago.fr trivago.de trivago.es trivago.it"],
  ["kayak", "kayak.com kayak.co.uk kayak.fr kayak.de kayak.es kayak.it kayak.ca kayak.com.au"],
  ["tripadvisor", "tripadvisor.com tripadvisor.co.uk tripadvisor.fr tripadvisor.de tripadvisor.es tripadvisor.it tripadvisor.ca tripadvisor.com.au"],
  ["uber", "uber.com"],
  ["lyft", "lyft.com"],
  ["doordash", "doordash.com"],
  ["grubhub", "grubhub.com"],
  ["ubereats", "ubereats.com"],
  ["deliveroo", "deliveroo.com deliveroo.co.uk deliveroo.fr deliveroo.de deliveroo.es deliveroo.it deliveroo.ie deliveroo.com.au"],
  ["justeat", "just-eat.com just-eat.co.uk just-eat.fr just-eat.es just-eat.it just-eat.dk just-eat.no just-eat.se just-eat.pl just-eat.be just-eat.nl just-eat.ie just-eat.ch just-eat.ca"],
  ["glovo", "glovoapp.com glovo.com"],
  ["instacart", "instacart.com"],
  ["opentable", "opentable.com opentable.co.uk opentable.fr opentable.de opentable.es opentable.it opentable.ca opentable.com.au"],
  ["yelp", "yelp.com yelp.ca yelp.co.uk"],
  ["tripdotcom", "trip.com ctrip.com"],
  ["agoda", "agoda.com"],
  ["skyscanner", "skyscanner.com skyscanner.co.uk skyscanner.fr skyscanner.de skyscanner.es skyscanner.it skyscanner.ca skyscanner.com.au skyscanner.net"],
  ["lufthansa", "lufthansa.com lufthansa.de"],
  ["airfrance", "airfrance.com airfrance.fr airfrance.us airfrance.de airfrance.co.uk"],
  ["ryanair", "ryanair.com ryanair.co.uk ryanair.de ryanair.fr ryanair.es ryanair.it"],
  ["easyjet", "easyjet.com easyjet.co.uk easyjet.fr easyjet.de easyjet.es easyjet.it"],
  ["delta", "delta.com"],
  ["unitedairlines", "united.com"],
  ["fitbit", "fitbit.com"],
  ["garmin", "garmin.com garmin.co.uk garmin.fr garmin.de garmin.es garmin.it"],
  ["strava", "strava.com"],
  ["myfitnesspal", "myfitnesspal.com"],
  ["peloton", "onepeloton.com peloton.com"],
  ["whoop", "whoop.com"],
  ["nike", "nike.com nike.co.uk nike.fr nike.de nike.es nike.it nike.ca nike.com.au nike.co.jp nike.com.br"],
  ["adidas", "adidas.com adidas.co.uk adidas.fr adidas.de adidas.es adidas.it adidas.ca adidas.com.au adidas.co.jp adidas.com.br"],
  ["puma", "puma.com puma.co.uk puma.fr puma.de puma.es puma.it puma.ca puma.com.au"],
  ["underarmour", "underarmour.com ua.com"],
  ["alltrails", "alltrails.com"],
  ["headspace", "headspace.com"],
  ["calm", "calm.com"],
  ["zara", "zara.com zara.co.uk zara.fr zara.de zara.es zara.it"],
  ["uniqlo", "uniqlo.com uniqlo.co.uk uniqlo.fr uniqlo.de uniqlo.jp uniqlo.com.cn"],
  ["hm", "hm.com h-m.com"],
  ["farfetch", "farfetch.com"],
  ["asos", "asos.com asos.fr asos.de asos.es asos.it asos.com.au asos.us"],
  ["zalando", "zalando.com zalando.co.uk zalando.fr zalando.de zalando.es zalando.it zalando.nl zalando.be zalando.at zalando.ch zalando.pl zalando.se zalando.dk zalando.no zalando.fi zalando.cz zalando.ie"],
  ["sephora", "sephora.com sephora.fr sephora.co.uk sephora.de sephora.es sephora.it sephora.ca sephora.com.au sephora.sg"],
  ["ulta", "ulta.com"],
  ["lush", "lush.com lush.co.uk lush.fr lush.de lush.com.au"],
  ["nordstrom", "nordstrom.com nordstromrack.com"],
  ["macys", "macys.com"],
  ["wayfair", "wayfair.com wayfair.co.uk wayfair.ca wayfair.de wayfair.ie"],
  ["lowes", "lowes.com"],
  ["nytimes", "nytimes.com nyti.ms"],
  ["washingtonpost", "washingtonpost.com wapo.st"],
  ["theguardian", "theguardian.com guardian.co.uk gu.com"],
  ["bbc", "bbc.com bbc.co.uk bbci.co.uk"],
  ["cnn", "cnn.com cnn.it cnnbr.com"],
  ["reuters", "reuters.com reuters.co.uk reuters.net"],
  ["bloomberg", "bloomberg.com bloomberg.net bloomberg.co.jp bloomberglinea.com"],
  ["wsj", "wsj.com dowjones.com"],
  ["economist", "economist.com"],
  ["forbes", "forbes.com"],
  ["techcrunch", "techcrunch.com"],
  ["theverge", "theverge.com"],
  ["wired", "wired.com wired.co.uk wired.it wired.jp wired.de"],
  ["arstechnica", "arstechnica.com"],
  ["engadget", "engadget.com engadget.jp"],
  ["ycombinator", "ycombinator.com"],
  ["wikipedia", "wikipedia.org wikipedia.com wikipedia.net wikipedia.de wikipedia.fr wikipedia.es wikipedia.it wikipedia.nl wikipedia.pl"],
  ["wikimedia", "wikimedia.org wikimediafoundation.org mediawiki.org"],
  ["quora", "quora.com"],
  ["goodreads", "goodreads.com"],
  ["patreon", "patreon.com"],
  ["kickstarter", "kickstarter.com kck.st"],
  ["gofundme", "gofundme.com gf.me"],
  ["changeorg", "change.org"],
  ["internetarchive", "archive.org archive-it.org openlibrary.org"],
  ["openai", "openai.com chatgpt.com chat.com sora.com"],
  ["anthropic", "anthropic.com"],
  ["claude", "claude.ai claude.com"],
  ["huggingface", "huggingface.co hf.co"],
  ["perplexity", "perplexity.ai"],
  ["bing", "bing.com"],
  ["duckduckgo", "duckduckgo.com ddg.gg duck.com"],
  ["yahoo", "yahoo.com yahoo.co.jp yahoo.co.uk yahoo.fr yahoo.de yahoo.com.au yahoo.com.br yahoo.com.mx yahoo.com.sg"],
  ["yandex", "yandex.com yandex.ru yandex.by yandex.kz yandex.ua yandex.net ya.ru"],
  ["baidu", "baidu.com baidu.cn"],
  ["naver", "naver.com"],
  ["ecosia", "ecosia.org ecosia.com"],
  ["mapbox", "mapbox.com"],
  ["openstreetmap", "openstreetmap.org osm.org"],
  ["waze", "waze.com"],
  ["dhl", "dhl.com dhl.de dhl.co.uk dhl.fr dhl.nl dhl.pl"],
  ["fedex", "fedex.com fedex.co.uk fedex.fr fedex.de fedex.es fedex.it fedex.ca fedex.com.au"],
  ["ups", "ups.com"],
  ["usps", "usps.com"],
  ["royalmail", "royalmail.com"],
  ["canadapost", "canadapost-postescanada.ca canadapost.ca"],
  ["postnl", "postnl.nl postnl.be"],
  ["laposte", "laposte.fr laposte.net"],
  ["chronopost", "chronopost.fr"],
  ["proton", "proton.me protonmail.com protonvpn.com proton.com pm.me"],
  ["tutanota", "tuta.com tutanota.com tutanota.de"],
  ["fastmail", "fastmail.com fastmail.fm fastmail.org"],
  ["zoho", "zoho.com zoho.eu zoho.in zohomail.com zohocorp.com"],
  ["mailchimp", "mailchimp.com mailchi.mp"],
  ["sendgrid", "sendgrid.com sendgrid.net"],
  ["mailgun", "mailgun.com mailgun.net"],
  ["dropbox", "dropbox.com dropboxusercontent.com getdropbox.com"],
  ["box", "box.com boxcdn.net"],
  ["googledrive", "NOOP_DOMAIN"],
  ["googledocs", "NOOP_DOMAIN"],
  ["googlesheets", "NOOP_DOMAIN"],
  ["googleslides", "NOOP_DOMAIN"],
  ["googlecalendar", "NOOP_DOMAIN"],
  ["googlemaps", "NOOP_DOMAIN"],
  ["googlemeet", "NOOP_DOMAIN"],
  ["googlephotos", "NOOP_DOMAIN"],
  ["googleplay", "NOOP_DOMAIN"],
  ["googlechat", "NOOP_DOMAIN"],
  ["googleforms", "NOOP_DOMAIN"],
  ["googletranslate", "NOOP_DOMAIN"],
  ["googlekeep", "NOOP_DOMAIN"],
  ["googleclassroom", "NOOP_DOMAIN"],
  ["googlecloud", "NOOP_DOMAIN"],
  ["googlechrome", "NOOP_DOMAIN"],
  ["appstore", "NOOP_DOMAIN"],
  ["applemusic", "NOOP_DOMAIN"],
  ["applepodcasts", "NOOP_DOMAIN"],
  ["appletv", "NOOP_DOMAIN"],
  ["evernote", "evernote.com"],
  ["obsidian", "obsidian.md"],
  ["todoist", "todoist.com"],
  ["ticktick", "ticktick.com"],
  ["miro", "miro.com"],
  ["figma", "figma.com"],
  ["sketch", "sketch.com"],
  ["canva", "canva.com"],
  ["adobe", "adobe.com adobe.io"],
  ["blender", "blender.org"],
  ["autodesk", "autodesk.com"],
  ["docker", "docker.com docker.io"],
  ["kubernetes", "kubernetes.io k8s.io"],
  ["linux", "linux.org linux.com kernel.org"],
  ["ubuntu", "ubuntu.com"],
  ["debian", "debian.org"],
  ["fedora", "fedoraproject.org fedora.org"],
  ["archlinux", "archlinux.org"],
  ["nvidia", "nvidia.com"],
  ["amd", "amd.com"],
  ["intel", "intel.com"],
  ["cloudflare", "cloudflare.com cloudflare.net"],
  ["digitalocean", "digitalocean.com digitaloceanspaces.com"],
  ["heroku", "heroku.com herokuapp.com"],
  ["vercel", "vercel.com vercel.app"],
  ["netlify", "netlify.com netlify.app"],
  ["railway", "railway.app railway.com"],
  ["supabase", "supabase.com supabase.co"],
  ["firebase", "firebaseio.com firebaseapp.com"],
  ["mysql", "mysql.com"],
  ["postgresql", "postgresql.org postgresql.com"],
  ["mongodb", "mongodb.com mongodb.org"],
  ["redis", "redis.io redis.com"],
  ["sqlite", "sqlite.org"],
  ["mariadb", "mariadb.org mariadb.com"],
  ["prisma", "prisma.io"],
  ["npm", "npmjs.com npmjs.org npm.im"],
  ["yarn", "yarnpkg.com"],
  ["pnpm", "pnpm.io"],
  ["nodedotjs", "nodejs.org"],
  ["deno", "deno.land deno.com"],
  ["bun", "bun.sh"],
  ["python", "python.org python.com"],
  ["django", "djangoproject.com"],
  ["flask", "NOOP_DOMAIN"],
  ["fastapi", "NOOP_DOMAIN"],
  ["ruby", "ruby-lang.org"],
  ["rubyonrails", "rubyonrails.org"],
  ["php", "php.net"],
  ["laravel", "laravel.com"],
  ["symfony", "symfony.com"],
  ["openjdk", "openjdk.org"],
  ["spring", "spring.io"],
  ["kotlin", "kotlinlang.org"],
  ["swift", "swift.org"],
  ["go", "go.dev golang.org"],
  ["rust", "rust-lang.org"],
  ["typescript", "typescriptlang.org"],
  ["javascript", "javascript.com"],
  ["react", "react.dev reactjs.org"],
  ["nextdotjs", "nextjs.org"],
  ["angular", "angular.dev angular.io"],
  ["svelte", "svelte.dev"],
  ["tailwindcss", "tailwindcss.com"],
  ["bootstrap", "getbootstrap.com"],
  ["vite", "vite.dev vitejs.dev"],
  ["webpack", "NOOP_DOMAIN"],
  ["eslint", "eslint.org"],
  ["prettier", "prettier.io"],
  ["jest", "jestjs.io"],
  ["vitest", "vitest.dev"],
  ["cypress", "cypress.io"],
  ["playwright", "playwright.dev"],
  ["storybook", "NOOP_DOMAIN"],
  ["microsoft", "microsoft.com microsoftonline.com live.com outlook.com hotmail.com msn.com office.com office365.com onedrive.com sharepoint.com microsoftstore.com microsoft365.com"],
  ["skype", "skype.com"],
  ["apple", "apple.com icloud.com me.com mac.com apple.co appstore.com"],
  ["1password", "1password.com 1password.ca 1password.eu"],
  ["bitwarden", "bitwarden.com bitwarden.eu"],
  ["dashlane", "dashlane.com"],
  ["keepassxc", "keepassxc.org"],
  ["ente", "ente.io"],
  ["mullvad", "mullvad.net"],
  ["nordvpn", "nordvpn.com"],
  ["expressvpn", "expressvpn.com"],
  ["surfshark", "surfshark.com"],
  ["windscribe", "windscribe.com"],
  ["torproject", "torproject.org torproject.net"],
  ["brave", "brave.com"],
  ["opera", "opera.com"],
  ["vivaldi", "vivaldi.com"],
  ["firefox", "mozilla.org firefox.com"],
  ["duolingo", "duolingo.com"],
  ["coursera", "coursera.org"],
  ["udemy", "udemy.com"],
  ["khanacademy", "khanacademy.org"],
  ["wolframalpha", "wolframalpha.com"],
  ["raspberrypi", "raspberrypi.com raspberrypi.org"],
  ["arduino", "arduino.cc"],
  ["homeassistant", "home-assistant.io"],
  ["nextcloud", "nextcloud.com"],
  ["synology", "synology.com"],
  ["plex", "plex.tv"],
  ["jellyfin", "jellyfin.org"],
  ["kodi", "kodi.tv"],
  ["obsstudio", "obsproject.com"],
  ["letsencrypt", "letsencrypt.org"],
  ["archiveofourown", "archiveofourown.org"],
  ["vlc", "videolan.org vlc.org"],
  ["sentry", "sentry.io"],
  ["datadog", "datadoghq.com"],
  ["grafana", "grafana.com"],
  ["prometheus", "prometheus.io"],
  ["elastic", "elastic.co"],
  ["auth0", "auth0.com"],
  ["okta", "okta.com"],
  ["keycloak", "keycloak.org"],
  ["tailscale", "tailscale.com"],
  ["wireguard", "wireguard.com"],
  ["openvpn", "openvpn.net"],
  ["anydesk", "anydesk.com"],
  ["teamviewer", "teamviewer.com"],
  ["cloudinary", "cloudinary.com"],
  ["railway", "NOOP_DOMAIN"]
].filter(([slug, d]) => d !== "NOOP_DOMAIN" || slug !== "railway");

const HOST_ALIASES = {
  "accounts.google.com": "google",
  "mail.google.com": "google",
  "drive.google.com": "googledrive",
  "docs.google.com": "googledocs",
  "sheets.google.com": "googlesheets",
  "slides.google.com": "googleslides",
  "calendar.google.com": "googlecalendar",
  "maps.google.com": "googlemaps",
  "maps.app.goo.gl": "googlemaps",
  "meet.google.com": "googlemeet",
  "photos.google.com": "googlephotos",
  "play.google.com": "googleplay",
  "chat.google.com": "googlechat",
  "forms.google.com": "googleforms",
  "translate.google.com": "googletranslate",
  "keep.google.com": "googlekeep",
  "classroom.google.com": "googleclassroom",
  "cloud.google.com": "googlecloud",
  "chrome.google.com": "googlechrome",
  "music.youtube.com": "youtubemusic",
  "tv.youtube.com": "youtubemusic",
  "music.apple.com": "applemusic",
  "podcasts.apple.com": "applepodcasts",
  "tv.apple.com": "appletv",
  "apps.apple.com": "appstore",
  "news.ycombinator.com": "ycombinator",
  "search.brave.com": "brave",
  "firebase.google.com": "firebase",
  "fastapi.tiangolo.com": "fastapi",
  "flask.palletsprojects.com": "flask",
  "aws.amazon.com": "aws",
  "jira.atlassian.com": "jira",
  "confluence.atlassian.com": "confluence"
};

const SIMPLE_EXTRA = {
  linkedin: { name: "linkedin", title: "LinkedIn", hex: "#0A66C2" },
  slack: { name: "slack", title: "Slack", hex: "#4A154B" },
  amazon: { name: "amazon", title: "Amazon", hex: "#FF9900" },
  aws: { name: "aws", title: "AWS", hex: "#FF9900" },
  microsoft: { name: "microsoft", title: "Microsoft", hex: "#5E5E5E" },
  xbox: { name: "xbox", title: "Xbox", hex: "#107C10" },
  yahoo: { name: "yahoo", title: "Yahoo", hex: "#6001D2" },
  yandex: { name: "yandex", title: "Yandex", hex: "#FC3F1D" },
  skype: { name: "skype", title: "Skype", hex: "#00AFF0" },
  chrome: { name: "chrome", title: "Chrome", hex: "#4285F4" },
  adobe: { name: "adobe", title: "Adobe", hex: "#FA0F00" },
  openai: { name: "openai", title: "OpenAI", hex: "#412991" },
  bing: { name: "bing", title: "Bing", hex: "#008373" },
  hulu: { name: "hulu", title: "Hulu", hex: "#1CE783" },
  canva: { name: "canva", title: "Canva", hex: "#00C4CC" },
  nintendo: { name: "nintendo", title: "Nintendo", hex: "#E60012" },
  heroku: { name: "heroku", title: "Heroku", hex: "#430098" },
  vlc: { name: "vlc", title: "VLC", hex: "#FF8800" },
  kraken: { name: "kraken", title: "Kraken", hex: "#5741D9" },
  metamask: { name: "metamask", title: "MetaMask", hex: "#F6851B" },
  playwright: { name: "playwright", title: "Playwright", hex: "#2EAD33" },
  sendgrid: { name: "sendgrid", title: "SendGrid", hex: "#1A82E2" }
};

const ICON_SETS = [
  { key: "fa6-brands", dir: faDir, license: "CC-BY-4.0", prefix: "fa6" },
  { key: "cib", dir: cibDir, license: "CC0-1.0", prefix: "cib" },
  { key: "logos", dir: logosDir, license: "CC0-1.0", prefix: "logos" }
];

function readJson(p) { return JSON.parse(fs.readFileSync(p, "utf8")); }
const simpleData = readJson(path.join(simpleDir, "data", "simple-icons.json"));
const simpleBySlug = new Map(simpleData.map((i) => [i.slug, i]));
const sets = ICON_SETS.map((s) => ({ ...s, json: readJson(path.join(s.dir, "icons.json")) }));

function kebab(s) { return s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/_/g, "-"); }
function findAlt(slug, explicitName) {
  // Defense in depth: a Simple Icons entry carrying a non-CC0 per-icon license
  // is excluded from the bundle entirely, even if another set has the mark.
  const simpleLicense = simpleBySlug.get(slug)?.license?.type || simpleBySlug.get(slug)?.license?.[0]?.type;
  if (simpleLicense && simpleLicense !== "CC0-1.0") return null;
  const names = [explicitName, slug, kebab(slug)].filter(Boolean);
  for (const s of sets) {
    for (const name of names) {
      const icon = s.json.icons[name] || (s.json.aliases?.[name] && s.json.icons[s.json.aliases[name].parent]);
      if (!icon) continue;
      const tags = [...new Set([...icon.body.matchAll(/<([a-zA-Z0-9]+)/g)].map((m) => m[1]))];
      if (tags.some((t) => t !== "path")) continue;
      const parts = [];
      for (const m of icon.body.matchAll(/<path\b([^>]*?)\/?>/g)) {
        const attrs = m[1];
        const d = (/\bd=(?:"([^"]*)"|'([^']*)')/.exec(attrs) || []).slice(1).find(Boolean);
        if (!d) continue;
        const fillMatch = /\bfill=(?:"([^"]*)"|'([^']*)')/.exec(attrs);
        let fill = fillMatch ? (fillMatch[1] || fillMatch[2]) : null;
        if (!fill || fill === "currentColor") fill = SIMPLE_EXTRA[slug]?.hex || "#4B5563";
        parts.push([d, fill]);
      }
      if (!parts.length) continue;
      const w = icon.width ?? s.json.width ?? 512;
      const h = icon.height ?? s.json.height ?? 512;
      const left = icon.left ?? 0;
      const top = icon.top ?? 0;
      return {
        source: s.key,
        title: SIMPLE_EXTRA[slug]?.title || icon.title || simpleBySlug.get(slug)?.title || slug,
        viewBox: `${left} ${top} ${w} ${h}`,
        parts
      };
    }
  }
  return null;
}

const icons = {};
const domainMap = {};
const stats = {
  simple: 0,
  alt: 0,
  altBySource: { "fa6-brands": 0, cib: 0, logos: 0 },
  excludedNonCC0: [],
  skipped: []
};

for (const [slug, domainsRaw] of CATALOG) {
  const domains = domainsRaw.split(/\s+/).filter((domain) => domain && domain !== "NOOP_DOMAIN");
  const meta = simpleBySlug.get(slug);
  const licenseType = meta?.license?.type || meta?.license?.[0]?.type;
  // Retained license policy: only CC0 Simple Icons entries are accepted.
  // A non-CC0 per-icon license excludes the brand and its mappings completely;
  // it must not be re-added through another icon set.
  if (licenseType && licenseType !== "CC0-1.0") {
    stats.excludedNonCC0.push(`${slug}(${licenseType})`);
    continue;
  }
  const simpleSvg = path.join(simpleDir, "icons", `${slug}.svg`);
  let entry = null;
  if (fs.existsSync(simpleSvg)) {
    const svg = fs.readFileSync(simpleSvg, "utf8");
    const d = (/\bd=(?:"([^"]*)"|'([^']*)')/.exec(svg) || []).slice(1).find(Boolean);
    if (d) {
      const hex = `#${meta?.hex || "4B5563"}`;
      entry = { source: "simple", title: meta?.title || slug, viewBox: "0 0 24 24", parts: [[d, hex]] };
      stats.simple++;
    }
  }
  if (!entry) {
    const altInfo = SIMPLE_EXTRA[slug];
    const alt = findAlt(slug, altInfo?.name);
    if (alt) {
      if (alt.title === slug) alt.title = meta?.title || slug;
      entry = alt;
      stats.alt++;
      stats.altBySource[alt.source]++;
    }
  }
  if (!entry) { stats.skipped.push(`${slug}(not-found)`); continue; }
  icons[slug] = [entry.title, entry.viewBox, entry.parts];
  for (const domain of domains) {
    if (domainMap[domain] && domainMap[domain] !== slug) throw new Error(`Duplicate domain ${domain}: ${domainMap[domain]} vs ${slug}`);
    domainMap[domain] = slug;
  }
}

const hostMap = {};
for (const [host, slug] of Object.entries(HOST_ALIASES)) {
  if (icons[slug]) hostMap[host] = slug;
}

const esc = (v) => JSON.stringify(v);
const lines = [
  "// AUTO-GENERATED by scripts/generate-site-icons.mjs. Do not edit by hand.",
  "// Sources (pinned): Simple Icons 16.41.0 (CC0-1.0 entries only; non-CC0 per-icon licenses excluded, no fallback),",
  "// @iconify-json/fa6-brands 1.2.6 (CC-BY-4.0), @iconify-json/cib 1.2.3 (CC0-1.0),",
  "// @iconify-json/logos 1.2.21 (CC0-1.0). See NOTICE.md. Bundled data: no network at runtime.",
  "export type SiteIconPart = readonly [d: string, fill: string];",
  "export type SiteIconEntry = readonly [title: string, viewBox: string, parts: readonly SiteIconPart[]];",
  `export const SITE_ICONS: Record<string, SiteIconEntry> = {`,
  ...Object.entries(icons).sort(([a], [b]) => a.localeCompare(b)).map(([slug, v]) => `  ${esc(slug)}: ${esc(v)},`),
  "};",
  `export const DOMAIN_TO_ICON: Record<string, string> = {`,
  ...Object.entries(domainMap).sort(([a], [b]) => a.localeCompare(b)).map(([d, s]) => `  ${esc(d)}: ${esc(s)},`),
  "};",
  `export const HOST_TO_ICON: Record<string, string> = {`,
  ...Object.entries(hostMap).sort(([a], [b]) => a.localeCompare(b)).map(([h, s]) => `  ${esc(h)}: ${esc(s)},`),
  "};",
  ""
];
fs.writeFileSync(path.join(root, "packages/site-icons/src/generated.ts"), lines.join("\n"));
console.log(JSON.stringify({ icons: Object.keys(icons).length, domains: Object.keys(domainMap).length, hosts: Object.keys(hostMap).length, simple: stats.simple, alt: stats.alt, altBySource: stats.altBySource, excludedNonCC0: stats.excludedNonCC0, skipped: stats.skipped }, null, 1));
