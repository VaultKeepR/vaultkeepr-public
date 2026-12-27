import { describe, it, expect } from "vitest";
import { en } from "./translations";
import { fr } from "./fr";

describe("fragmented extension on-chain wording", () => {
  for (const [locale, dict] of [["en", en], ["fr", fr]] as const) {
    it(`contains no wallet wording in fragmented strings (${locale})`, () => {
      for (const [key, value] of Object.entries(dict.fragmented)) {
        expect(key, key).not.toMatch(/wallet/i);
        expect(value, key).not.toMatch(/wallet/i);
      }
    });

    it(`describes on-chain storage as available through the signed relay (${locale})`, () => {
      expect(dict.fragmented.tooltipStoreOnChain).toMatch(/relay|relais/i);
      expect(dict.fragmented.tooltipStoreOnChain).not.toMatch(
        /no longer|plus proposé|deprecated|obsolète|wallet/i
      );
      expect(dict.fragmented.storeNonceUnavailable).toBeTruthy();
      expect(dict.fragmented.storeRelayFailed).toBeTruthy();
      expect(dict.fragmented).not.toHaveProperty("onChainDeprecated");
    });
  }
});
