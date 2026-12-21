import { HDNodeWallet } from "ethers";
import { privateKeyToAccount } from "viem/accounts";
import nacl from "tweetnacl";





import { mnemonicToSeedSync } from "@scure/bip39";
import { HDKey } from "@scure/bip32";
import * as bitcoin from "bitcoinjs-lib";
import { derivePath } from "ed25519-hd-key";
import bs58 from "bs58";


export function getMasterMnemonic(): string {
  const mnemonic = process.env.CRYPTO_MASTER_MNEMONIC?.trim();
  if (!mnemonic) {
    throw new Error("CRYPTO_MASTER_MNEMONIC is not defined in environment variables. Please add a 12-word seed phrase.");
  }
  return mnemonic;
}

export function generateDepositAddress(currency: "USDC" | "ETH" | "BTC" | "SOL", index: number): string {
  const mnemonic = getMasterMnemonic();
  const seed = mnemonicToSeedSync(mnemonic);

  if (currency === "ETH" || currency === "USDC") {

    const hdkey = HDKey.fromMasterSeed(seed);
    const derived = hdkey.derive(`m/44'/60'/0'/0/${index}`);
    if (!derived.privateKey) throw new Error("Derivation failed");



    const account = privateKeyToAccount(`0x${Buffer.from(derived.privateKey).toString('hex')}`);
    return account.address;
  }

  if (currency === "BTC") {

    const hdkey = HDKey.fromMasterSeed(seed);
    const derived = hdkey.derive(`m/84'/0'/0'/0/${index}`);

    const { address } = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(derived.publicKey!),
      network: bitcoin.networks.bitcoin
    });
    return address!;
  }

  if (currency === "SOL") {

    const derivedSeed = derivePath(`m/44'/501'/${index}'/0'`, Buffer.from(seed).toString('hex')).key;




    const keypair = nacl.sign.keyPair.fromSeed(derivedSeed);
    return bs58.encode(keypair.publicKey);
  }

  throw new Error(`Unsupported currency: ${currency}`);
}