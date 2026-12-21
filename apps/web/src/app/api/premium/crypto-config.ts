




export const CRYPTO_PRICES: Record<string, bigint> = {
  month: BigInt("2240000"),
  year: BigInt("13490000"),
  lifetime: BigInt("99000000")
};

export type CryptoPlan = keyof typeof CRYPTO_PRICES;
export const VALID_PLANS = Object.keys(CRYPTO_PRICES) as CryptoPlan[];


export const USDC_CONTRACTS: Record<number, string> = {
  1: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  8453: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  10: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
  42161: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
  137: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359"
};


export const CHAINS: Record<number, {name: string;rpcEnv: string;explorer: string;}> = {
  8453: { name: "Base", rpcEnv: "CRYPTO_RPC_BASE", explorer: "https://basescan.org/tx/" },
  10: { name: "Optimism", rpcEnv: "CRYPTO_RPC_OPTIMISM", explorer: "https://optimistic.etherscan.io/tx/" },
  42161: { name: "Arbitrum", rpcEnv: "CRYPTO_RPC_ARBITRUM", explorer: "https://arbiscan.io/tx/" },
  137: { name: "Polygon", rpcEnv: "CRYPTO_RPC_POLYGON", explorer: "https://polygonscan.com/tx/" },
  1: { name: "Ethereum", rpcEnv: "CRYPTO_RPC_ETH", explorer: "https://etherscan.io/tx/" }
};

export const SUPPORTED_CHAINS = Object.keys(CHAINS).map(Number);
export const DEFAULT_CHAIN = 8453;


export const DEFAULT_RPCS: Record<number, string> = {
  8453: "https://mainnet.base.org",
  10: "https://mainnet.optimism.io",
  42161: "https://arb1.arbitrum.io/rpc",
  137: "https://polygon-rpc.com",
  1: "https://eth.llamarpc.com"
};


export function getReceiverAddress(): string {
  const addr = process.env.CRYPTO_RECEIVER_ADDRESS?.trim();
  if (!addr) throw new Error("CRYPTO_RECEIVER_ADDRESS is not configured");
  return addr;
}


export function getRpcUrl(chainId: number): string {
  const chain = CHAINS[chainId];
  if (!chain) throw new Error(`Unsupported chain: ${chainId}`);
  return process.env[chain.rpcEnv]?.trim() || DEFAULT_RPCS[chainId] || "";
}


export const ERC20_TRANSFER_ABI = [
"event Transfer(address indexed from, address indexed to, uint256 value)"];



export const INVOICE_EXPIRY_MS = 30 * 60 * 1000;
export const INVOICE_POLL_BLOCKS = 100;