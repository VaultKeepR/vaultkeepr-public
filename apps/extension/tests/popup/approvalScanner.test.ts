


import { describe, it, expect, vi, beforeEach } from "vitest";
import { installChromeMock } from "../helpers/chrome-mock";

beforeEach(() => {
  installChromeMock();
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe("popup-src/src/lib/approvalScanner.ts", () => {
  describe("getEtherscanApiKey / setEtherscanApiKey", () => {
    it("returns empty string when chrome is unavailable", async () => {
      const origChrome = (globalThis as any).chrome;
      (globalThis as any).chrome = undefined;
      const { getEtherscanApiKey } = await import("../../popup-src/src/lib/approvalScanner");
      expect(await getEtherscanApiKey()).toBe("");
      (globalThis as any).chrome = origChrome;
    });

    it("saves and retrieves API key from storage", async () => {
      const { getEtherscanApiKey, setEtherscanApiKey } = await import("../../popup-src/src/lib/approvalScanner");
      await setEtherscanApiKey("  my-api-key  ");
      const key = await getEtherscanApiKey();
      expect(key).toBe("my-api-key");
    });

    it("returns empty string when key not set", async () => {
      const { getEtherscanApiKey } = await import("../../popup-src/src/lib/approvalScanner");
      expect(await getEtherscanApiKey()).toBe("");
    });
  });

  describe("SUPPORTED_CHAINS", () => {
    it("contains expected chains", async () => {
      const { SUPPORTED_CHAINS } = await import("../../popup-src/src/lib/approvalScanner");
      expect(SUPPORTED_CHAINS.length).toBeGreaterThanOrEqual(5);
      const ethereum = SUPPORTED_CHAINS.find((c) => c.id === 1);
      expect(ethereum?.name).toBe("ethereum");
    });
  });

  describe("scanTokenApprovals", () => {
    it("parses approval logs and returns TokenApproval[]", async () => {
      const USDC_ADDR = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
      const spenderAddr = "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45";
      const logData = "0x" + "0".repeat(64) + "f".repeat(64);
      const log = {
        address: USDC_ADDR,
        topics: [
        "0x8c5be1e5ebf13c4adef0b4fcf58c6dad306bcead39ef411d5ee1fe37d9e8b430",
        "0x000000000000000000000000" + "a".repeat(40),
        "0x000000000000000000000000" + spenderAddr.slice(2)],

        data: logData,
        blockNumber: "0x1234",
        transactionHash: "0xtx1"
      };

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: "1", message: "OK", result: [log] })
      }));

      const { scanTokenApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      const approvals = await scanTokenApprovals("0x" + "a".repeat(40), 1, "test-key");
      expect(approvals.length).toBe(1);
      expect(approvals[0].tokenSymbol).toBe("USDC");
      expect(approvals[0].isUnlimited).toBe(true);
      expect(approvals[0].spenderName).toBe("Uniswap V3 Router");
      expect(approvals[0].chainName).toBe("Ethereum");
    });

    it("handles revoked approval (amount=0)", async () => {
      const log = {
        address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
        topics: [
        "0x8c5be1e5ebf13c4adef0b4fcf58c6dad306bcead39ef411d5ee1fe37d9e8b430",
        "0x000000000000000000000000" + "a".repeat(40),
        "0x000000000000000000000000" + "b".repeat(40)],

        data: "0x" + "0".repeat(64),
        blockNumber: "0x100",
        transactionHash: "0xtx2"
      };

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: "1", message: "OK", result: [log] })
      }));

      const { scanTokenApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      const approvals = await scanTokenApprovals("0x" + "a".repeat(40), 1, "key");
      expect(approvals.length).toBe(0);
    });

    it("returns empty array for 'No records found'", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: "0", message: "No records found", result: [] })
      }));

      const { scanTokenApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      const approvals = await scanTokenApprovals("0x" + "a".repeat(40), 1, "key");
      expect(approvals).toEqual([]);
    });

    it("throws on HTTP error", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: false,
        status: 403
      }));

      const { scanTokenApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      await expect(scanTokenApprovals("0x" + "a".repeat(40), 1, "key")).rejects.toThrow("403");
    });

    it("throws on API error response", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: "0", message: "NOTOK", result: [{ some: "data" }] })
      }));

      const { scanTokenApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      await expect(scanTokenApprovals("0x" + "a".repeat(40), 1, "key")).rejects.toThrow("NOTOK");
    });

    it("sorts unlimited first, then by block number desc", async () => {
      const USDC = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
      const DAI = "0x6b175474e89094c44da98b954eedeac495271d0f";
      const spender = "0x" + "b".repeat(40);

      const log1 = {
        address: USDC,
        topics: [
        "0x8c5be1e5ebf13c4adef0b4fcf58c6dad306bcead39ef411d5ee1fe37d9e8b430",
        "0x000000000000000000000000" + "a".repeat(40),
        "0x000000000000000000000000" + spender.slice(2)],

        data: "0x" + "0".repeat(63) + "1",
        blockNumber: "0x200",
        transactionHash: "0xtx1"
      };

      const log2 = {
        address: DAI,
        topics: [
        "0x8c5be1e5ebf13c4adef0b4fcf58c6dad306bcead39ef411d5ee1fe37d9e8b430",
        "0x000000000000000000000000" + "a".repeat(40),
        "0x000000000000000000000000" + spender.slice(2)],

        data: "0x" + "f".repeat(64),
        blockNumber: "0x100",
        transactionHash: "0xtx2"
      };

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: "1", message: "OK", result: [log1, log2] })
      }));

      const { scanTokenApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      const approvals = await scanTokenApprovals("0x" + "a".repeat(40), 1, "key");
      expect(approvals.length).toBe(2);

      expect(approvals[0].isUnlimited).toBe(true);
      expect(approvals[0].tokenSymbol).toBe("DAI");
      expect(approvals[0].blockNumber).toBe(256);

      expect(approvals[1].isUnlimited).toBe(false);
      expect(approvals[1].tokenSymbol).toBe("USDC");
      expect(approvals[1].blockNumber).toBe(512);
    });
  });

  describe("scanMultiChainApprovals", () => {
    it("throws ETHERSCAN_NO_KEY when no API key stored", async () => {
      const { scanMultiChainApprovals } = await import("../../popup-src/src/lib/approvalScanner");
      await expect(scanMultiChainApprovals("0x" + "a".repeat(40), [1, 137])).
      rejects.toThrow("ETHERSCAN_NO_KEY");
    });
  });
});