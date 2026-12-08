import { afterEach, describe, expect, it, vi } from "vitest";

const { exportSpy } = vi.hoisted(() => ({ exportSpy: vi.fn(async (_vault: unknown) => {}) }));

vi.mock("../storage/autofillStorage", () => ({
  exportCredentialsToAutofill: exportSpy
}));

import { exportPqTestCredentials } from "./pqAutofillExport";

const globals = globalThis as any;

afterEach(() => {
  globals.__DEV__ = true;
  exportSpy.mockClear();
});

describe("pqAutofillExport", () => {
  it("publishes one disposable identity in a development build", async () => {
    globals.__DEV__ = true;
    const result = await exportPqTestCredentials();

    expect(result.identities).toBe(1);
    expect(exportSpy).toHaveBeenCalledTimes(1);
    const vault = exportSpy.mock.calls[0][0] as unknown as {
      entries: { title: string; username: string; password: string }[];
    };
    expect(vault.entries).toHaveLength(1);
    expect(vault.entries[0].title).toBe("PQ self-test");
    expect(vault.entries[0].username).toBe("pq-selftest-user");
  });

  it("never writes outside a development build", async () => {
    globals.__DEV__ = false;
    await expect(exportPqTestCredentials()).rejects.toThrow(/development build/);
    expect(exportSpy).not.toHaveBeenCalled();

    globals.__DEV__ = undefined;
    await expect(exportPqTestCredentials()).rejects.toThrow(/development build/);
    expect(exportSpy).not.toHaveBeenCalled();
  });
});
