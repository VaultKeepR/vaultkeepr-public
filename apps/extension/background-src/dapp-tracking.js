












import { logger } from "@vaultkeepr/logger";
import { encryptWithDeviceKey, decryptWithDeviceKey } from "./storage.js";
const VK_DAPP_STORAGE_KEY = "vk_dapp_visits";


const _KNOWN_DAPP_DOMAINS = new Map();
const _KNOWN_DAPP_LIST = [
{
  id: "uniswap",
  name: "Uniswap",
  icon: "🦄",
  domains: ["app.uniswap.org", "uniswap.org"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "base"]
},
{
  id: "sushiswap",
  name: "SushiSwap",
  icon: "🍣",
  domains: ["app.sushi.com", "sushi.com", "sushiswap.fi"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum", "avalanche"]
},
{
  id: "pancakeswap",
  name: "PancakeSwap",
  icon: "🥞",
  domains: ["pancakeswap.finance"],
  type: "dex",
  chains: ["bsc", "ethereum", "arbitrum"]
},
{
  id: "1inch",
  name: "1inch",
  icon: "🦊",
  domains: ["app.1inch.io", "1inch.io"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "curve",
  name: "Curve Finance",
  icon: "🔵",
  domains: ["curve.fi"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum", "avalanche"]
},
{
  id: "balancer",
  name: "Balancer",
  icon: "⚖️",
  domains: ["app.balancer.fi", "balancer.fi"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum"]
},
{
  id: "dydx",
  name: "dYdX",
  icon: "📊",
  domains: ["trade.dydx.exchange", "dydx.exchange"],
  type: "dex",
  chains: ["ethereum"]
},
{
  id: "gmx",
  name: "GMX",
  icon: "💎",
  domains: ["app.gmx.io", "gmx.io"],
  type: "dex",
  chains: ["arbitrum", "avalanche"]
},
{
  id: "trader-joe",
  name: "Trader Joe",
  icon: "🎩",
  domains: ["traderjoexyz.com", "app.traderjoexyz.com"],
  type: "dex",
  chains: ["avalanche", "arbitrum"]
},
{
  id: "raydium",
  name: "Raydium",
  icon: "☀️",
  domains: ["raydium.io"],
  type: "dex",
  chains: ["solana"]
},
{
  id: "orca",
  name: "Orca",
  icon: "🐋",
  domains: ["orca.so", "app.orca.so"],
  type: "dex",
  chains: ["solana"]
},
{
  id: "jupiter",
  name: "Jupiter",
  icon: "🪐",
  domains: ["jup.ag"],
  type: "dex",
  chains: ["solana"]
},
{
  id: "paraswap",
  name: "ParaSwap",
  icon: "🔄",
  domains: ["app.paraswap.io", "paraswap.io"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "kyberswap",
  name: "KyberSwap",
  icon: "💧",
  domains: ["kyberswap.com"],
  type: "dex",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "camelot",
  name: "Camelot",
  icon: "⚔️",
  domains: ["app.camelot.exchange", "camelot.exchange"],
  type: "dex",
  chains: ["arbitrum"]
},
{
  id: "velodrome",
  name: "Velodrome",
  icon: "🚴",
  domains: ["app.velodrome.finance", "velodrome.finance"],
  type: "dex",
  chains: ["optimism"]
},
{
  id: "aerodrome",
  name: "Aerodrome",
  icon: "✈️",
  domains: ["aerodrome.finance"],
  type: "dex",
  chains: ["base"]
},
{
  id: "hyperliquid",
  name: "Hyperliquid",
  icon: "💹",
  domains: ["app.hyperliquid.xyz", "hyperliquid.xyz"],
  type: "dex",
  chains: ["arbitrum"]
},
{
  id: "aave",
  name: "Aave",
  icon: "👻",
  domains: ["app.aave.com", "aave.com"],
  type: "lending",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche"]
},
{
  id: "compound",
  name: "Compound",
  icon: "🏦",
  domains: ["app.compound.finance", "compound.finance"],
  type: "lending",
  chains: ["ethereum"]
},
{
  id: "maker",
  name: "MakerDAO / Sky",
  icon: "🏛️",
  domains: ["app.sky.money", "sky.money", "oasis.app"],
  type: "lending",
  chains: ["ethereum"]
},
{
  id: "spark",
  name: "Spark",
  icon: "✨",
  domains: ["app.spark.fi", "spark.fi"],
  type: "lending",
  chains: ["ethereum"]
},
{
  id: "morpho",
  name: "Morpho",
  icon: "🦋",
  domains: ["app.morpho.org", "morpho.org"],
  type: "lending",
  chains: ["ethereum", "base"]
},
{
  id: "benqi",
  name: "BENQI",
  icon: "❄️",
  domains: ["app.benqi.fi", "benqi.fi"],
  type: "lending",
  chains: ["avalanche"]
},
{
  id: "radiant",
  name: "Radiant Capital",
  icon: "💫",
  domains: ["app.radiant.capital", "radiant.capital"],
  type: "lending",
  chains: ["arbitrum", "bsc"]
},
{
  id: "lido",
  name: "Lido",
  icon: "🌊",
  domains: ["stake.lido.fi", "lido.fi"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "rocketpool",
  name: "Rocket Pool",
  icon: "🚀",
  domains: ["stake.rocketpool.net", "rocketpool.net"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "eigenlayer",
  name: "EigenLayer",
  icon: "🔮",
  domains: ["app.eigenlayer.xyz", "eigenlayer.xyz"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "pendle",
  name: "Pendle",
  icon: "⏳",
  domains: ["app.pendle.finance", "pendle.finance"],
  type: "yield",
  chains: ["ethereum", "arbitrum"]
},
{
  id: "yearn",
  name: "Yearn Finance",
  icon: "🔷",
  domains: ["yearn.fi", "yearn.finance"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "convex",
  name: "Convex Finance",
  icon: "🔺",
  domains: ["convexfinance.com", "frax.convexfinance.com"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "beefy",
  name: "Beefy Finance",
  icon: "🐄",
  domains: ["app.beefy.com", "beefy.com", "beefy.finance"],
  type: "yield",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "etherfi",
  name: "Ether.fi",
  icon: "🌐",
  domains: ["app.ether.fi", "ether.fi"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "kelp",
  name: "Kelp DAO",
  icon: "🌿",
  domains: ["kelpdao.xyz"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "frax",
  name: "Frax Finance",
  icon: "🔵",
  domains: ["app.frax.finance", "frax.finance"],
  type: "yield",
  chains: ["ethereum"]
},
{
  id: "opensea",
  name: "OpenSea",
  icon: "🚢",
  domains: ["opensea.io"],
  type: "nft",
  chains: ["ethereum", "polygon", "arbitrum", "avalanche", "base"]
},
{
  id: "blur",
  name: "Blur",
  icon: "🟠",
  domains: ["blur.io"],
  type: "nft",
  chains: ["ethereum", "blast"]
},
{
  id: "magiceden",
  name: "Magic Eden",
  icon: "🧙",
  domains: ["magiceden.io", "magiceden.us"],
  type: "nft",
  chains: ["solana", "ethereum", "polygon", "bitcoin"]
},
{
  id: "rarible",
  name: "Rarible",
  icon: "🎨",
  domains: ["rarible.com"],
  type: "nft",
  chains: ["ethereum", "polygon"]
},
{
  id: "foundation",
  name: "Foundation",
  icon: "🖼️",
  domains: ["foundation.app"],
  type: "nft",
  chains: ["ethereum"]
},
{
  id: "zora",
  name: "Zora",
  icon: "🌈",
  domains: ["zora.co"],
  type: "nft",
  chains: ["ethereum", "base", "optimism", "zora"]
},
{
  id: "tensor",
  name: "Tensor",
  icon: "📐",
  domains: ["tensor.trade"],
  type: "nft",
  chains: ["solana"]
},
{
  id: "looksrare",
  name: "LooksRare",
  icon: "💀",
  domains: ["looksrare.org"],
  type: "nft",
  chains: ["ethereum"]
},
{
  id: "manifold",
  name: "Manifold",
  icon: "🎭",
  domains: ["manifold.xyz", "studio.manifold.xyz"],
  type: "nft",
  chains: ["ethereum", "base", "optimism"]
},
{
  id: "stargate",
  name: "Stargate Finance",
  icon: "🌌",
  domains: ["stargate.finance"],
  type: "bridge",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "hop",
  name: "Hop Protocol",
  icon: "🐇",
  domains: ["app.hop.exchange", "hop.exchange"],
  type: "bridge",
  chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "across",
  name: "Across Protocol",
  icon: "🌉",
  domains: ["app.across.to", "across.to"],
  type: "bridge",
  chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "synapse",
  name: "Synapse Protocol",
  icon: "🧬",
  domains: ["synapseprotocol.com"],
  type: "bridge",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "orbiter",
  name: "Orbiter Finance",
  icon: "🛸",
  domains: ["orbiter.finance"],
  type: "bridge",
  chains: ["ethereum", "arbitrum", "optimism", "base", "zksync"]
},
{
  id: "wormhole",
  name: "Wormhole",
  icon: "🕳️",
  domains: ["wormhole.com", "portalbridge.com"],
  type: "bridge",
  chains: ["ethereum", "solana", "polygon", "avalanche", "bsc"]
},
{
  id: "snapshot",
  name: "Snapshot",
  icon: "📸",
  domains: ["snapshot.org"],
  type: "dao",
  chains: ["ethereum"]
},
{
  id: "tally",
  name: "Tally",
  icon: "🗳️",
  domains: ["tally.xyz"],
  type: "dao",
  chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "revoke-cash",
  name: "Revoke.cash",
  icon: "🔐",
  domains: ["revoke.cash"],
  type: "wallet",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "debank",
  name: "DeBank",
  icon: "📊",
  domains: ["debank.com"],
  type: "wallet",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "zapper",
  name: "Zapper",
  icon: "⚡",
  domains: ["zapper.xyz", "zapper.fi"],
  type: "wallet",
  chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "zerion",
  name: "Zerion",
  icon: "🟣",
  domains: ["app.zerion.io", "zerion.io"],
  type: "wallet",
  chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "safe",
  name: "Safe (Gnosis Safe)",
  icon: "🔒",
  domains: ["app.safe.global", "safe.global"],
  type: "wallet",
  chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "ens",
  name: "ENS Domains",
  icon: "📛",
  domains: ["app.ens.domains", "ens.domains"],
  type: "other",
  chains: ["ethereum"]
},
{
  id: "farcaster",
  name: "Warpcast (Farcaster)",
  icon: "💬",
  domains: ["warpcast.com"],
  type: "social",
  chains: ["optimism"]
},
{
  id: "lens",
  name: "Lens Protocol",
  icon: "🌿",
  domains: ["lens.xyz", "hey.xyz"],
  type: "social",
  chains: ["polygon"]
},
{
  id: "polymarket",
  name: "Polymarket",
  icon: "📈",
  domains: ["polymarket.com"],
  type: "other",
  chains: ["polygon"]
},
{
  id: "chainlink",
  name: "Chainlink",
  icon: "🔗",
  domains: ["staking.chain.link", "chain.link"],
  type: "other",
  chains: ["ethereum"]
}];



(function _buildDAppIndex() {
  for (const dapp of _KNOWN_DAPP_LIST) {
    for (const d of dapp.domains) {
      _KNOWN_DAPP_DOMAINS.set(d.toLowerCase(), dapp);
    }
  }
})();

function _matchDApp(hostname) {
  const h = hostname.toLowerCase().replace(/^www\./, "");
  return _KNOWN_DAPP_DOMAINS.get(h) ?? null;
}


async function _recordDAppVisit(dapp, hostname) {
  try {
    const data = await chrome.storage.local.get(VK_DAPP_STORAGE_KEY);

    const envelope = data[VK_DAPP_STORAGE_KEY];
    let visits = {};
    if (envelope && typeof envelope === "string") {
      const decrypted = await decryptWithDeviceKey(envelope);
      if (decrypted) {
        try {visits = JSON.parse(decrypted);} catch {}
      }
    }
    const now = Date.now();


    const existing = visits[dapp.id];
    if (existing && now - existing.lastVisit < 5 * 60 * 1000) return;


    let wallet = null;
    try {
      const sigData = await chrome.storage.session.get(
        "vaultKeeperCachedSignature"
      );
      wallet = sigData?.vaultKeeperCachedSignature?.address ?? null;
    } catch {}

    visits[dapp.id] = {
      id: dapp.id,
      name: dapp.name,
      icon: dapp.icon,
      type: dapp.type,
      chains: dapp.chains,
      domain: hostname,
      firstVisit: existing?.firstVisit ?? now,
      lastVisit: now,
      visitCount: (existing?.visitCount ?? 0) + 1,
      wallet: wallet || existing?.wallet || null
    };

    const sealed = await encryptWithDeviceKey(JSON.stringify(visits));
    if (sealed) {
      await chrome.storage.local.set({ [VK_DAPP_STORAGE_KEY]: sealed });
    }
    logger.debug(
      `[VK-dapp] ✅ Recorded visit: ${dapp.name} (${hostname}) — ${visits[dapp.id].visitCount} visits`
    );
  } catch (e) {
    logger.warn("[VK-dapp] Failed to record visit:", e?.message);
  }
}





export function setupDappTracking() {


  chrome.webNavigation.onCompleted.addListener(async (details) => {
    if (details.frameId !== 0) return;
    try {
      const url = new URL(details.url);
      if (
      url.protocol === "chrome-extension:" ||
      url.protocol === "chrome:" ||
      url.protocol === "about:")

      return;
      const dapp = _matchDApp(url.hostname);
      if (dapp) {
        _recordDAppVisit(dapp, url.hostname);
      }
    } catch {}
  });




  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "GET_DAPP_VISITS") {
      getDappVisits().then((visits) => sendResponse({ ok: true, visits }));
      return true;
    }
    if (message?.type === "CLEAR_DAPP_VISITS") {
      clearDappVisits().
      then(() => sendResponse({ ok: true })).
      catch((e) => sendResponse({ ok: false, error: e?.message }));
      return true;
    }
    return false;
  });

  logger.debug("[VK-dapp] dApp tracking initialized");
}





export async function getDappVisits() {
  try {
    const data = await chrome.storage.local.get(VK_DAPP_STORAGE_KEY);
    const envelope = data[VK_DAPP_STORAGE_KEY];
    if (!envelope || typeof envelope !== "string") return {};

    const decrypted = await decryptWithDeviceKey(envelope);
    if (!decrypted) return {};
    try {return JSON.parse(decrypted) || {};} catch {return {};}
  } catch {
    return {};
  }
}





export async function clearDappVisits() {
  try {
    await chrome.storage.local.remove(VK_DAPP_STORAGE_KEY);
  } catch (e) {
    logger.warn("[VK-dapp] Failed to clear visits:", e?.message);
  }
}