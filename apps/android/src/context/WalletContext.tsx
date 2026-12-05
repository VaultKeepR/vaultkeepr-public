








import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useLocale } from "./LocaleContext";
import { setStoredWalletAddress, getStoredWalletAddress } from "../storage/syncStorage";
import { getHiddenWalletFromPassword, getHiddenWalletFromSecretKey, getChecksumAddress } from "@vaultkeepr/core";
import { getStoredSecretKey, getOrCreateSecretKey } from "../storage/secretKeyStorage";
import { subscribeIdentity, getIdentityAddress, getIdentitySnapshot, getIdentityOwner } from "@vaultkeepr/smart-account";

export interface WalletContextValue {
  address: string | null;

  sessionTopic: string | null;
  setAddress: (addr: string | null) => Promise<void>;
  signMessage: (message: string) => Promise<string>;
  sendTransaction: (txParams: {to: string;data: string;value?: bigint;gasLimit?: string;}) => Promise<string>;
  connect: () => Promise<string | null>;
  connectWithNfcSeed: (seed: string) => void;
  connectWithPassword: (password: string) => Promise<string>;
  disconnect: () => Promise<void>;
  error: string | null;
  isReady: boolean;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}

export function WalletProvider({ children }: {children: ReactNode;}) {
  const { t } = useLocale();
  const [localWallet, setLocalWallet] = useState<any | null>(null);
  const [address, _setAddress] = useState<string | null>(null);


  useEffect(() => {

    const idAddress = getIdentityAddress();
    if (idAddress) {
      _setAddress(idAddress);
    } else {
      getStoredWalletAddress().then((stored) => {
        if (stored) _setAddress(stored);
      }).catch(() => {});
    }


    const unsub = subscribeIdentity((state) => {
      if (state.owner) {
        const checksum = getChecksumAddress(state.owner.address);
        _setAddress(checksum);
      } else {
        _setAddress(null);
      }
    });
    return unsub;
  }, []);


  useEffect(() => {
    if (address) setStoredWalletAddress(address).catch(() => {});
  }, [address]);

  const effectiveAddress = localWallet ?
  getChecksumAddress(localWallet.address) :
  address;

  const setAddress = useCallback(async (addr: string | null) => {
    _setAddress(addr);
    await setStoredWalletAddress(addr);
  }, []);





  const connectWithPassword = useCallback(async (password: string): Promise<string> => {
    const secretKey = await getOrCreateSecretKey();
    const hw = secretKey ? await getHiddenWalletFromSecretKey(secretKey) : await getHiddenWalletFromPassword(password);
    setLocalWallet(hw);
    const addr = getChecksumAddress(hw.address);
    _setAddress(addr);
    await setStoredWalletAddress(addr);
    return addr;
  }, []);

  const signMessage = useCallback(
    async (message: string): Promise<string> => {
      if (localWallet) return localWallet.signMessage({ message });
      const owner = getIdentityOwner();
      if (owner) return owner.signMessage({ message });
      throw new Error(t("syncAlerts.enterPassword"));
    },
    [localWallet, t]
  );

  const sendTransaction = useCallback(
    async (_txParams: {to: string;data: string;value?: bigint;gasLimit?: string;}) => {

      throw new Error("Transactions are handled via Smart Account (AA). Use useSmartAccount hook.");
    },
    []
  );

  const connectWithNfcSeed = useCallback(async (seed: string) => {
    const hw = await getHiddenWalletFromPassword(seed);
    setLocalWallet(hw);
    const addr = getChecksumAddress(hw.address);
    _setAddress(addr);
  }, []);

  const disconnect = useCallback(async () => {
    setLocalWallet(null);
    _setAddress(null);
    await setStoredWalletAddress(null);
  }, []);


  const connect = useCallback(async () => null, []);

  const value: WalletContextValue = {
    address: effectiveAddress,
    sessionTopic: null,
    setAddress,
    signMessage,
    sendTransaction,
    connect,
    connectWithPassword,
    connectWithNfcSeed,
    disconnect,
    error: null,
    isReady: true
  };

  return (
    <WalletContext.Provider value={value}>
      {children}
    </WalletContext.Provider>);
}