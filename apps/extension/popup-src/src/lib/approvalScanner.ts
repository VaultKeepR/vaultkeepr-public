











import { logger } from "@vaultkeepr/logger";

const MAX_UINT256 = "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";

const APPROVAL_TOPIC = "0x8c5be1e5ebf13c4adef0b4fcf58c6dad306bcead39ef411d5ee1fe37d9e8b430";


const ETHERSCAN_V2_BASE = "https://api.etherscan.io/v2/api";


const VK_ETHERSCAN_KEY = "vk_etherscan_api_key";


export async function getEtherscanApiKey(): Promise<string> {
  if (typeof chrome === "undefined" || !chrome?.storage?.local) return "";
  return new Promise((resolve) => {
    chrome.storage.local.get(VK_ETHERSCAN_KEY, (r: Record<string, string>) => {
      resolve(r[VK_ETHERSCAN_KEY] || "");
    });
  });
}


export async function setEtherscanApiKey(key: string): Promise<void> {
  if (typeof chrome === "undefined" || !chrome?.storage?.local) return;
  await chrome.storage.local.set({ [VK_ETHERSCAN_KEY]: key.trim() });
}


export interface SupportedChain {
  id: number;
  name: string;
  label: string;
}

export const SUPPORTED_CHAINS: SupportedChain[] = [
{ id: 1, name: "ethereum", label: "Ethereum" },
{ id: 137, name: "polygon", label: "Polygon" },
{ id: 42161, name: "arbitrum", label: "Arbitrum" },
{ id: 10, name: "optimism", label: "Optimism" },
{ id: 8453, name: "base", label: "Base" },
{ id: 56, name: "bsc", label: "BNB Chain" },
{ id: 43114, name: "avalanche", label: "Avalanche" }];



const KNOWN_TOKENS: Record<string, {symbol: string;name: string;decimals: number;}> = {
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { symbol: "USDC", name: "USD Coin", decimals: 6 },
  "0xdac17f958d2ee523a2206206994597c13d831ec7": { symbol: "USDT", name: "Tether USD", decimals: 6 },
  "0x6b175474e89094c44da98b954eedeac495271d0f": { symbol: "DAI", name: "Dai Stablecoin", decimals: 18 },
  "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2": { symbol: "WETH", name: "Wrapped Ether", decimals: 18 },
  "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599": { symbol: "WBTC", name: "Wrapped Bitcoin", decimals: 8 },
  "0x514910771af9ca656af840dff83e8264ecf986ca": { symbol: "LINK", name: "Chainlink", decimals: 18 },
  "0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9": { symbol: "AAVE", name: "Aave", decimals: 18 },
  "0x1f9840a85d5af5bf1d1762f925bdaddc4201f984": { symbol: "UNI", name: "Uniswap", decimals: 18 },
  "0xae7ab96520de3a18e5e111b5eaab095312d7fe84": { symbol: "stETH", name: "Lido Staked ETH", decimals: 18 },
  "0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0": { symbol: "wstETH", name: "Wrapped stETH", decimals: 18 },
  "0xd533a949740bb3306d119cc777fa900ba034cd52": { symbol: "CRV", name: "Curve DAO", decimals: 18 },
  "0x4e3fbd56cd56c3e72c1403e103b45db9da5b9d2b": { symbol: "CVX", name: "Convex", decimals: 18 },
  "0x853d955acef822db058eb8505911ed77f175b99e": { symbol: "FRAX", name: "Frax", decimals: 18 },
  "0x5a98fcbea516cf06857215779fd812ca3bef1b32": { symbol: "LDO", name: "Lido DAO", decimals: 18 },
  "0xbe9895146f7af43049ca1c1ae358b0541ea49704": { symbol: "cbETH", name: "Coinbase Wrapped Staked ETH", decimals: 18 }
};


const KNOWN_SPENDERS: Record<string, string> = {

  "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": "Uniswap V3 Router",
  "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": "Uniswap V2 Router",
  "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3 Router (old)",
  "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad": "Uniswap Universal Router",

  "0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f": "SushiSwap Router",

  "0x1111111254eeb25477b68fb85ed929f73a960582": "1inch V5 Router",
  "0x1111111254fb6c44bac0bed2854e76f90643097d": "1inch V4 Router",

  "0xdef1c0ded9bec7f1a1670819833240f027b25eff": "0x Exchange Proxy",

  "0x881d40237659c251811cec9c364ef91dc08d300c": "MetaMask Swap Router",

  "0x7d2768de32b0b80b7a3454c06bdac94a69ddc7a9": "Aave V2 Lending Pool",
  "0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2": "Aave V3 Pool",

  "0x00000000006c3852cbef3e08e8df289169ede581": "OpenSea Seaport 1.1",
  "0x00000000000000adc04c56bf30ac9d3c0aaf14dc": "OpenSea Seaport 1.5",

  "0x000000000000ad05ccc4f10045630fb830b95127": "Blur Marketplace",

  "0x000000000022d473030f116ddee9f6b43ac78ba3": "Uniswap Permit2"
};

export interface TokenApproval {
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  spenderAddress: string;
  spenderName: string;
  isUnlimited: boolean;
  amount: string;
  blockNumber: number;
  txHash: string;
  chainId: number;
  chainName: string;
}









export async function scanTokenApprovals(
walletAddress: string,
chainId: number = 1,
apiKey?: string)
: Promise<TokenApproval[]> {
  const wallet = walletAddress.toLowerCase().replace("0x", "");
  const paddedWallet = "0x" + wallet.padStart(64, "0");

  const chain = SUPPORTED_CHAINS.find((c) => c.id === chainId);
  const chainName = chain?.label ?? `Chain ${chainId}`;


  const params = new URLSearchParams({
    chainid: String(chainId),
    module: "logs",
    action: "getLogs",
    fromBlock: "0",
    toBlock: "latest",
    topic0: APPROVAL_TOPIC,
    topic1: paddedWallet,
    page: "1",
    offset: "200"
  });


  if (apiKey) params.set("apikey", apiKey);

  const url = `${ETHERSCAN_V2_BASE}?${params.toString()}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Etherscan API error: ${res.status}`);

  const json = await res.json();

  if (json.status !== "1" || !Array.isArray(json.result)) {

    if (json.message === "No records found" || json.result?.length === 0) return [];
    throw new Error(json.message || "Etherscan V2 API error");
  }


  const approvalMap = new Map<string, TokenApproval>();

  for (const log of json.result) {
    const tokenAddr = log.address?.toLowerCase();
    const spenderRaw = log.topics?.[2];
    if (!tokenAddr || !spenderRaw) continue;

    const spenderAddr = "0x" + spenderRaw.slice(26).toLowerCase();
    const amountHex = (log.data || "").replace("0x", "");
    const strippedAmount = amountHex.replace(/^0+/, "");

    const isRevoked = strippedAmount === "" || strippedAmount === "0";
    const isUnlimited = !isRevoked && (
    strippedAmount === MAX_UINT256 ||
    strippedAmount.length > 50);


    const key = `${tokenAddr}-${spenderAddr}`;
    const token = KNOWN_TOKENS[tokenAddr];
    const spenderName = KNOWN_SPENDERS[spenderAddr] ?? "";

    if (isRevoked) {

      approvalMap.delete(key);
    } else {
      approvalMap.set(key, {
        tokenAddress: tokenAddr,
        tokenSymbol: token?.symbol ?? tokenAddr.slice(0, 6) + "…",
        tokenName: token?.name ?? "Unknown Token",
        spenderAddress: spenderAddr,
        spenderName,
        isUnlimited,
        amount: amountHex,
        blockNumber: parseInt(log.blockNumber, 16) || 0,
        txHash: log.transactionHash || "",
        chainId,
        chainName
      });
    }
  }


  return Array.from(approvalMap.values()).sort((a, b) => {
    if (a.isUnlimited && !b.isUnlimited) return -1;
    if (!a.isUnlimited && b.isUnlimited) return 1;
    return b.blockNumber - a.blockNumber;
  });
}






export async function scanMultiChainApprovals(
walletAddress: string,
chainIds: number[] = [1])
: Promise<TokenApproval[]> {

  const apiKey = await getEtherscanApiKey();
  if (!apiKey) {
    throw new Error("ETHERSCAN_NO_KEY");
  }

  const results: TokenApproval[] = [];

  for (let i = 0; i < chainIds.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 250));
    try {
      const approvals = await scanTokenApprovals(walletAddress, chainIds[i], apiKey);
      results.push(...approvals);
    } catch (e) {
      logger.warn(`[VK-approvals] Scan failed for chain ${chainIds[i]}:`, e);
    }
  }

  return results.sort((a, b) => {
    if (a.isUnlimited && !b.isUnlimited) return -1;
    if (!a.isUnlimited && b.isUnlimited) return 1;
    return b.blockNumber - a.blockNumber;
  });
}