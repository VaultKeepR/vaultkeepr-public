import { describe, it, expect, vi, afterEach } from "vitest";

/**
 * C1 regression guard for the prebuild plugin.
 *
 * The ticket asks for pinning to be enforced in production builds while an
 * escape hatch keeps on-device debugging possible. In this plugin the switch is
 * `VK_PINNING_ENFORCE` rather than `__DEV__`, because expo config plugins run at
 * prebuild time and never see the runtime `__DEV__` flag.
 *
 * The plugin registers mods (`config.mods.ios.infoPlist` / `.podfile`) that expo
 * invokes during prebuild. This suite invokes those same mods directly: each one
 * mutates the config it is handed, so the assertions read back the mutated
 * object rather than the return value. That keeps the test on the real plugin
 * rather than on a mock of it.
 *
 * Scope: the generated configuration only. The end-to-end check (mitmproxy with
 * a self-signed certificate, on a real device) still needs macOS and hardware,
 * and remains open on the ticket.
 */

const PLUGIN = "../../plugins/withCertPinning.js";

const APEX_HOSTS = ["app.vaultkeepr.xyz", "vaultkeepr.xyz"];
const LEAF_HOSTS = ["secret.vaultkeepr.xyz", "cloud.vaultkeepr.xyz"];
const ALL_HOSTS = [...APEX_HOSTS, ...LEAF_HOSTS];

type Mod = (config: any) => any;

/**
 * The plugin captures VK_PINNING_ENFORCE when it is first evaluated, so every
 * environment variant needs a fresh module instance.
 */
async function loadMods(env?: string): Promise<{ infoPlist: Mod; podfile: Mod }> {
  vi.resetModules();
  if (env === undefined) {
    delete process.env.VK_PINNING_ENFORCE;
  } else {
    process.env.VK_PINNING_ENFORCE = env;
  }
  const mod = await import(PLUGIN);
  const plugin = (mod.default ?? mod) as (config: any) => any;
  const config = plugin({ modResults: {}, ios: {}, mods: {} });
  return config.mods.ios;
}

/** Run the Info.plist mod and return the TSKConfiguration it produced. */
async function buildTsk(env?: string) {
  const { infoPlist } = await loadMods(env);
  const arg: any = { modResults: {} };
  infoPlist(arg);
  return arg.modResults.TSKConfiguration as any;
}

/** Run the Podfile mod and return the resulting file contents. */
async function buildPodfile(contents: string, env?: string): Promise<string> {
  const { podfile } = await loadMods(env);
  const arg: any = { modResults: { contents } };
  podfile(arg);
  return arg.modResults.contents;
}

afterEach(() => {
  delete process.env.VK_PINNING_ENFORCE;
});

describe("withCertPinning — production defaults (C1)", () => {
  it("enforces pinning on every first-party host by default", async () => {
    const tsk = await buildTsk();

    expect(tsk.TSKSwizzleNetworkDelegates).toBe(true);
    expect(Object.keys(tsk.TSKPinnedDomains).sort()).toEqual([...ALL_HOSTS].sort());
    for (const host of ALL_HOSTS) {
      expect(tsk.TSKPinnedDomains[host].TSKEnforcePinning, `${host} not enforced`).toBe(true);
    }
  });

  it("ships more than one hash per host, so a rotation cannot brick the app", async () => {
    const tsk = await buildTsk();

    for (const host of ALL_HOSTS) {
      const hashes = tsk.TSKPinnedDomains[host].TSKPublicKeyHashes;
      expect(Array.isArray(hashes), `${host} has no hashes`).toBe(true);
      expect(hashes.length, `${host} has a single hash`).toBeGreaterThan(1);
      for (const hash of hashes) {
        expect(typeof hash).toBe("string");
        expect(hash.length).toBeGreaterThan(20);
      }
    }
  });

  it("gives every host the same hash set, so a rotated pin is never half-applied", async () => {
    const tsk = await buildTsk();
    const reference = tsk.TSKPinnedDomains[ALL_HOSTS[0]].TSKPublicKeyHashes.join(",");

    for (const host of ALL_HOSTS.slice(1)) {
      expect(tsk.TSKPinnedDomains[host].TSKPublicKeyHashes.join(",")).toBe(reference);
    }
  });

  it("carries an expiry so a stale pin set is caught rather than trusted forever", async () => {
    const tsk = await buildTsk();

    for (const host of ALL_HOSTS) {
      expect(tsk.TSKPinnedDomains[host].TSKExpirationDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("covers subdomains on the apex hosts only", async () => {
    const tsk = await buildTsk();

    for (const host of APEX_HOSTS) {
      expect(tsk.TSKPinnedDomains[host].TSKIncludeSubdomains).toBe(true);
    }
    for (const host of LEAF_HOSTS) {
      expect(tsk.TSKPinnedDomains[host].TSKIncludeSubdomains).toBeUndefined();
    }
  });
});

describe("withCertPinning — the debugging escape hatch", () => {
  it("stays enforced for any value other than the literal '0'", async () => {
    for (const value of ["1", "true", "", "no"]) {
      const tsk = await buildTsk(value);
      for (const host of ALL_HOSTS) {
        expect(tsk.TSKPinnedDomains[host].TSKEnforcePinning, `VK_PINNING_ENFORCE=${value}`).toBe(true);
      }
    }
  });

  it("relaxes only when VK_PINNING_ENFORCE=0 is set explicitly", async () => {
    const tsk = await buildTsk("0");

    for (const host of ALL_HOSTS) {
      expect(tsk.TSKPinnedDomains[host].TSKEnforcePinning).toBe(false);
    }
  });

  it("keeps the hashes listed even when enforcement is relaxed", async () => {
    const tsk = await buildTsk("0");

    for (const host of ALL_HOSTS) {
      expect(tsk.TSKPinnedDomains[host].TSKPublicKeyHashes.length).toBeGreaterThan(1);
    }
  });
});

describe("withCertPinning — TrustKit pod wiring", () => {
  const PODFILE = "target 'VaultKeepR' do\n  use_expo_modules!\nend\n";

  it("adds the TrustKit pod to the target", async () => {
    const contents = await buildPodfile(PODFILE);

    expect(contents).toContain("pod 'TrustKit'");
    expect(contents).toContain("use_expo_modules!");
  });

  it("adds the pod inside the target block, not after the final end", async () => {
    const contents = await buildPodfile(PODFILE);
    const podAt = contents.indexOf("pod 'TrustKit'");
    const lastEnd = contents.lastIndexOf("end");

    expect(podAt).toBeGreaterThan(-1);
    expect(podAt).toBeLessThan(lastEnd);
  });

  it("is idempotent, so a second prebuild does not duplicate the pod", async () => {
    const once = await buildPodfile(PODFILE);
    const twice = await buildPodfile(once);

    expect(twice).toBe(once);
    expect(twice.match(/pod 'TrustKit'/g)?.length).toBe(1);
  });

  it("leaves a Podfile without a target block untouched", async () => {
    const contents = await buildPodfile("# empty\n");

    expect(contents).toBe("# empty\n");
  });
});
