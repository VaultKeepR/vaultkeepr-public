














export type DAppType = "dex" | "lending" | "nft" | "bridge" | "yield" | "dao" | "wallet" | "gaming" | "social" | "other";

export interface KnownDApp {
  id: string;
  name: string;
  domains: string[];
  type: DAppType;
  chains: string[];
  icon: string;
  contracts?: string[];
}



const TYPE_LABELS: Record<DAppType, {en: string;fr: string;}> = {
  dex: { en: "DEX", fr: "DEX" },
  lending: { en: "Lending", fr: "Prêt" },
  nft: { en: "NFT", fr: "NFT" },
  bridge: { en: "Bridge", fr: "Bridge" },
  yield: { en: "Yield", fr: "Rendement" },
  dao: { en: "DAO", fr: "DAO" },
  wallet: { en: "Wallet", fr: "Wallet" },
  gaming: { en: "Gaming", fr: "Gaming" },
  social: { en: "Social", fr: "Social" },
  other: { en: "Other", fr: "Autre" }
};

export function getDAppTypeLabel(type: DAppType, locale: "en" | "fr" = "en"): string {
  return TYPE_LABELS[type]?.[locale] ?? type;
}



export const KNOWN_DAPPS: KnownDApp[] = [

{
  id: "uniswap", name: "Uniswap", icon: "🦄",
  domains: ["app.uniswap.org", "uniswap.org"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum", "optimism", "base"]
},
{
  id: "sushiswap", name: "SushiSwap", icon: "🍣",
  domains: ["app.sushi.com", "sushi.com", "sushiswap.fi"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum", "avalanche"]
},
{
  id: "pancakeswap", name: "PancakeSwap", icon: "🥞",
  domains: ["pancakeswap.finance"],
  type: "dex", chains: ["bsc", "ethereum", "arbitrum"]
},
{
  id: "1inch", name: "1inch", icon: "🦊",
  domains: ["app.1inch.io", "1inch.io"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "curve", name: "Curve Finance", icon: "🔵",
  domains: ["curve.fi"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum", "avalanche"]
},
{
  id: "balancer", name: "Balancer", icon: "⚖️",
  domains: ["app.balancer.fi", "balancer.fi"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum"]
},
{
  id: "dydx", name: "dYdX", icon: "📊",
  domains: ["trade.dydx.exchange", "dydx.exchange"],
  type: "dex", chains: ["ethereum"]
},
{
  id: "gmx", name: "GMX", icon: "💎",
  domains: ["app.gmx.io", "gmx.io"],
  type: "dex", chains: ["arbitrum", "avalanche"]
},
{
  id: "trader-joe", name: "Trader Joe", icon: "🎩",
  domains: ["traderjoexyz.com", "app.traderjoexyz.com"],
  type: "dex", chains: ["avalanche", "arbitrum"]
},
{
  id: "raydium", name: "Raydium", icon: "☀️",
  domains: ["raydium.io"],
  type: "dex", chains: ["solana"]
},
{
  id: "orca", name: "Orca", icon: "🐋",
  domains: ["orca.so", "app.orca.so"],
  type: "dex", chains: ["solana"]
},
{
  id: "jupiter", name: "Jupiter", icon: "🪐",
  domains: ["jup.ag"],
  type: "dex", chains: ["solana"]
},
{
  id: "paraswap", name: "ParaSwap", icon: "🔄",
  domains: ["app.paraswap.io", "paraswap.io"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "kyberswap", name: "KyberSwap", icon: "💧",
  domains: ["kyberswap.com"],
  type: "dex", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "camelot", name: "Camelot", icon: "⚔️",
  domains: ["app.camelot.exchange", "camelot.exchange"],
  type: "dex", chains: ["arbitrum"]
},
{
  id: "velodrome", name: "Velodrome", icon: "🚴",
  domains: ["app.velodrome.finance", "velodrome.finance"],
  type: "dex", chains: ["optimism"]
},
{
  id: "aerodrome", name: "Aerodrome", icon: "✈️",
  domains: ["aerodrome.finance"],
  type: "dex", chains: ["base"]
},


{
  id: "aave", name: "Aave", icon: "👻",
  domains: ["app.aave.com", "aave.com"],
  type: "lending", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche"]
},
{
  id: "compound", name: "Compound", icon: "🏦",
  domains: ["app.compound.finance", "compound.finance"],
  type: "lending", chains: ["ethereum"]
},
{
  id: "maker", name: "MakerDAO / Sky", icon: "🏛️",
  domains: ["app.sky.money", "sky.money", "oasis.app"],
  type: "lending", chains: ["ethereum"]
},
{
  id: "spark", name: "Spark", icon: "✨",
  domains: ["app.spark.fi", "spark.fi"],
  type: "lending", chains: ["ethereum"]
},
{
  id: "morpho", name: "Morpho", icon: "🦋",
  domains: ["app.morpho.org", "morpho.org"],
  type: "lending", chains: ["ethereum", "base"]
},
{
  id: "benqi", name: "BENQI", icon: "❄️",
  domains: ["app.benqi.fi", "benqi.fi"],
  type: "lending", chains: ["avalanche"]
},
{
  id: "radiant", name: "Radiant Capital", icon: "💫",
  domains: ["app.radiant.capital", "radiant.capital"],
  type: "lending", chains: ["arbitrum", "bsc"]
},


{
  id: "lido", name: "Lido", icon: "🌊",
  domains: ["stake.lido.fi", "lido.fi"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "rocketpool", name: "Rocket Pool", icon: "🚀",
  domains: ["stake.rocketpool.net", "rocketpool.net"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "eigenlayer", name: "EigenLayer", icon: "🔮",
  domains: ["app.eigenlayer.xyz", "eigenlayer.xyz"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "pendle", name: "Pendle", icon: "⏳",
  domains: ["app.pendle.finance", "pendle.finance"],
  type: "yield", chains: ["ethereum", "arbitrum"]
},
{
  id: "yearn", name: "Yearn Finance", icon: "🔷",
  domains: ["yearn.fi", "yearn.finance"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "convex", name: "Convex Finance", icon: "🔺",
  domains: ["convexfinance.com", "frax.convexfinance.com"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "beefy", name: "Beefy Finance", icon: "🐄",
  domains: ["app.beefy.com", "beefy.com", "beefy.finance"],
  type: "yield", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "etherfi", name: "Ether.fi", icon: "🌐",
  domains: ["app.ether.fi", "ether.fi"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "kelp", name: "Kelp DAO", icon: "🌿",
  domains: ["kelpdao.xyz"],
  type: "yield", chains: ["ethereum"]
},


{
  id: "opensea", name: "OpenSea", icon: "🚢",
  domains: ["opensea.io"],
  type: "nft", chains: ["ethereum", "polygon", "arbitrum", "avalanche", "base"]
},
{
  id: "blur", name: "Blur", icon: "🟠",
  domains: ["blur.io"],
  type: "nft", chains: ["ethereum", "blast"]
},
{
  id: "magiceden", name: "Magic Eden", icon: "🧙",
  domains: ["magiceden.io", "magiceden.us"],
  type: "nft", chains: ["solana", "ethereum", "polygon", "bitcoin"]
},
{
  id: "rarible", name: "Rarible", icon: "🎨",
  domains: ["rarible.com"],
  type: "nft", chains: ["ethereum", "polygon"]
},
{
  id: "foundation", name: "Foundation", icon: "🖼️",
  domains: ["foundation.app"],
  type: "nft", chains: ["ethereum"]
},
{
  id: "zora", name: "Zora", icon: "🌈",
  domains: ["zora.co"],
  type: "nft", chains: ["ethereum", "base", "optimism", "zora"]
},
{
  id: "tensor", name: "Tensor", icon: "📐",
  domains: ["tensor.trade"],
  type: "nft", chains: ["solana"]
},


{
  id: "stargate", name: "Stargate Finance", icon: "🌌",
  domains: ["stargate.finance"],
  type: "bridge", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "hop", name: "Hop Protocol", icon: "🐇",
  domains: ["app.hop.exchange", "hop.exchange"],
  type: "bridge", chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "across", name: "Across Protocol", icon: "🌉",
  domains: ["app.across.to", "across.to"],
  type: "bridge", chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "synapse", name: "Synapse Protocol", icon: "🧬",
  domains: ["synapseprotocol.com"],
  type: "bridge", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "orbiter", name: "Orbiter Finance", icon: "🛸",
  domains: ["orbiter.finance"],
  type: "bridge", chains: ["ethereum", "arbitrum", "optimism", "base", "zksync"]
},
{
  id: "layerswap", name: "Layerswap", icon: "🔀",
  domains: ["layerswap.io"],
  type: "bridge", chains: ["ethereum", "arbitrum", "optimism", "base", "polygon", "zksync"]
},
{
  id: "wormhole", name: "Wormhole", icon: "🕳️",
  domains: ["wormhole.com", "portalbridge.com"],
  type: "bridge", chains: ["ethereum", "solana", "polygon", "avalanche", "bsc"]
},


{
  id: "snapshot", name: "Snapshot", icon: "📸",
  domains: ["snapshot.org"],
  type: "dao", chains: ["ethereum"]
},
{
  id: "tally", name: "Tally", icon: "🗳️",
  domains: ["tally.xyz"],
  type: "dao", chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},


{
  id: "revoke-cash", name: "Revoke.cash", icon: "🔐",
  domains: ["revoke.cash"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "debank", name: "DeBank", icon: "📊",
  domains: ["debank.com"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "zapper", name: "Zapper", icon: "⚡",
  domains: ["zapper.xyz", "zapper.fi"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "zerion", name: "Zerion", icon: "🟣",
  domains: ["app.zerion.io", "zerion.io"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "rabby", name: "Rabby", icon: "🐰",
  domains: ["rabby.io"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism"]
},
{
  id: "safe", name: "Safe (Gnosis Safe)", icon: "🔒",
  domains: ["app.safe.global", "safe.global"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche", "bsc"]
},
{
  id: "etherscan", name: "Etherscan", icon: "🔍",
  domains: ["etherscan.io"],
  type: "other", chains: ["ethereum"]
},
{
  id: "polygonscan", name: "PolygonScan", icon: "🔍",
  domains: ["polygonscan.com"],
  type: "other", chains: ["polygon"]
},
{
  id: "arbiscan", name: "Arbiscan", icon: "🔍",
  domains: ["arbiscan.io"],
  type: "other", chains: ["arbitrum"]
},
{
  id: "basescan", name: "BaseScan", icon: "🔍",
  domains: ["basescan.org"],
  type: "other", chains: ["base"]
},


{
  id: "ens", name: "ENS Domains", icon: "📛",
  domains: ["app.ens.domains", "ens.domains"],
  type: "other", chains: ["ethereum"]
},
{
  id: "unstoppable", name: "Unstoppable Domains", icon: "🌐",
  domains: ["unstoppabledomains.com"],
  type: "other", chains: ["ethereum", "polygon"]
},
{
  id: "friend-tech", name: "friend.tech", icon: "👥",
  domains: ["friend.tech"],
  type: "social", chains: ["base"]
},
{
  id: "farcaster", name: "Warpcast (Farcaster)", icon: "💬",
  domains: ["warpcast.com"],
  type: "social", chains: ["optimism"]
},
{
  id: "lens", name: "Lens Protocol", icon: "🌿",
  domains: ["lens.xyz", "hey.xyz"],
  type: "social", chains: ["polygon"]
},
{
  id: "worldcoin", name: "Worldcoin", icon: "🌍",
  domains: ["worldcoin.org"],
  type: "other", chains: ["optimism"]
},
{
  id: "chainlink", name: "Chainlink", icon: "🔗",
  domains: ["staking.chain.link", "chain.link"],
  type: "other", chains: ["ethereum"]
},
{
  id: "looksrare", name: "LooksRare", icon: "💀",
  domains: ["looksrare.org"],
  type: "nft", chains: ["ethereum"]
},
{
  id: "x2y2", name: "X2Y2", icon: "❌",
  domains: ["x2y2.io"],
  type: "nft", chains: ["ethereum"]
},
{
  id: "frax", name: "Frax Finance", icon: "🔵",
  domains: ["app.frax.finance", "frax.finance"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "sommelier", name: "Sommelier Finance", icon: "🍷",
  domains: ["app.sommelier.finance", "sommelier.finance"],
  type: "yield", chains: ["ethereum"]
},
{
  id: "instadapp", name: "Instadapp", icon: "⚙️",
  domains: ["defi.instadapp.io", "instadapp.io"],
  type: "other", chains: ["ethereum", "polygon", "arbitrum", "optimism", "avalanche"]
},
{
  id: "polymarket", name: "Polymarket", icon: "📈",
  domains: ["polymarket.com"],
  type: "other", chains: ["polygon"]
},
{
  id: "manifold", name: "Manifold", icon: "🎭",
  domains: ["manifold.xyz", "studio.manifold.xyz"],
  type: "nft", chains: ["ethereum", "base", "optimism"]
},
{
  id: "highlight", name: "Highlight", icon: "✨",
  domains: ["highlight.xyz"],
  type: "nft", chains: ["ethereum", "base", "optimism", "arbitrum", "polygon", "zora"]
},
{
  id: "hyperliquid", name: "Hyperliquid", icon: "💹",
  domains: ["app.hyperliquid.xyz", "hyperliquid.xyz"],
  type: "dex", chains: ["arbitrum"]
},
{
  id: "blast", name: "Blast", icon: "💥",
  domains: ["blast.io"],
  type: "other", chains: ["blast"]
},
{
  id: "scroll", name: "Scroll", icon: "📜",
  domains: ["scroll.io"],
  type: "other", chains: ["scroll"]
},
{
  id: "linea", name: "Linea", icon: "🔵",
  domains: ["linea.build"],
  type: "other", chains: ["linea"]
},
{
  id: "zksync", name: "zkSync", icon: "🔷",
  domains: ["zksync.io", "portal.zksync.io"],
  type: "other", chains: ["zksync"]
},
{
  id: "coinbase-wallet", name: "Coinbase Wallet", icon: "🔵",
  domains: ["wallet.coinbase.com"],
  type: "wallet", chains: ["ethereum", "polygon", "arbitrum", "optimism", "base"]
},
{
  id: "phantom", name: "Phantom", icon: "👻",
  domains: ["phantom.app"],
  type: "wallet", chains: ["solana", "ethereum", "polygon"]
}];




let _domainIndex: Map<string, KnownDApp> | null = null;

function _buildIndex(): Map<string, KnownDApp> {
  const map = new Map<string, KnownDApp>();
  for (const dapp of KNOWN_DAPPS) {
    for (const domain of dapp.domains) {
      map.set(domain.toLowerCase(), dapp);
    }
  }
  return map;
}





export function matchKnownDApp(hostname: string): KnownDApp | null {
  if (!_domainIndex) _domainIndex = _buildIndex();
  const host = hostname.toLowerCase().replace(/^www\./, "");
  return _domainIndex.get(host) ?? null;
}




export function getAllKnownDApps(): KnownDApp[] {
  return KNOWN_DAPPS;
}