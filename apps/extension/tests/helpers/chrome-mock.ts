





import { vi } from "vitest";

export interface StorageArea {
  _store: Record<string, unknown>;
  get(keys: string | string[] | Record<string, unknown> | null, callback?: (result: Record<string, unknown>) => void): any;
  set(items: Record<string, unknown>, callback?: () => void): any;
  remove(keys: string | string[], callback?: () => void): any;
  clear(callback?: () => void): any;
}

function createStorageArea(): StorageArea {
  const store: Record<string, unknown> = {};
  return {
    _store: store,
    get(keys: any, callback?: (result: Record<string, unknown>) => void): any {
      const resolve = (result: Record<string, unknown>) => {
        if (callback) callback(result);
        return result;
      };
      let result: Record<string, unknown>;
      if (keys === null || keys === undefined) {
        result = { ...store };
      } else if (typeof keys === "string") {
        result = { [keys]: store[keys] };
      } else if (Array.isArray(keys)) {
        result = {};
        for (const k of keys) {
          if (k in store) result[k] = store[k];
        }
      } else {
        result = {};
        for (const k of Object.keys(keys)) {
          result[k] = k in store ? store[k] : keys[k];
        }
      }
      if (callback) {
        callback(result);
        return undefined;
      }
      return Promise.resolve(result);
    },
    set(items: Record<string, unknown>, callback?: () => void): any {
      Object.assign(store, items);
      if (callback) {callback();return undefined;}
      return Promise.resolve();
    },
    remove(keys: string | string[], callback?: () => void): any {
      const keyList = typeof keys === "string" ? [keys] : keys;
      for (const k of keyList) {
        delete store[k];
      }
      if (callback) {callback();return undefined;}
      return Promise.resolve();
    },
    clear(callback?: () => void): any {
      for (const k of Object.keys(store)) {
        delete store[k];
      }
      if (callback) {callback();return undefined;}
      return Promise.resolve();
    }
  };
}

export interface MockChrome {
  storage: {
    local: StorageArea;
    session: StorageArea;
    onChanged: {
      addListener: ReturnType<typeof vi.fn>;
      removeListener: ReturnType<typeof vi.fn>;
      hasListener: ReturnType<typeof vi.fn>;
    };
  };
  runtime: {
    id: string;
    sendMessage: ReturnType<typeof vi.fn>;
    onMessage: {
      addListener: ReturnType<typeof vi.fn>;
      removeListener: ReturnType<typeof vi.fn>;
    };
    getURL: ReturnType<typeof vi.fn>;
    lastError: null | {message: string;};
  };
  tabs: {
    query: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    sendMessage: ReturnType<typeof vi.fn>;
    onUpdated: {
      addListener: ReturnType<typeof vi.fn>;
      removeListener: ReturnType<typeof vi.fn>;
    };
    onActivated: {
      addListener: ReturnType<typeof vi.fn>;
      removeListener: ReturnType<typeof vi.fn>;
    };
  };
  alarms: {
    create: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
    onAlarm: {
      addListener: ReturnType<typeof vi.fn>;
      removeListener: ReturnType<typeof vi.fn>;
    };
  };
  webNavigation: {
    onCommitted: {
      addListener: ReturnType<typeof vi.fn>;
      removeListener: ReturnType<typeof vi.fn>;
    };
  };
}

export function createMockChrome(): MockChrome {
  const local = createStorageArea();
  const session = createStorageArea();

  return {
    storage: {
      local,
      session,
      onChanged: {
        addListener: vi.fn(),
        removeListener: vi.fn(),
        hasListener: vi.fn(() => false)
      }
    },
    runtime: {
      id: "test-extension-id",
      sendMessage: vi.fn(),
      onMessage: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      },
      getURL: vi.fn((path: string) => `chrome-extension://test-extension-id/${path}`),
      lastError: null
    },
    tabs: {
      query: vi.fn(async () => []),
      get: vi.fn(async (_tabId?: number) => ({ id: _tabId })),
      sendMessage: vi.fn(async () => {}),
      onUpdated: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      },
      onActivated: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      }
    },
    alarms: {
      create: vi.fn(),
      clear: vi.fn(),
      onAlarm: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      }
    },
    webNavigation: {
      onCommitted: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      }
    }
  };
}





export function installChromeMock(): MockChrome {
  const mock = createMockChrome();
  (globalThis as any).chrome = mock;
  return mock;
}




export function resetChromeMock(mock: MockChrome) {
  vi.clearAllMocks();

  for (const k of Object.keys(mock.storage.local._store)) {
    delete mock.storage.local._store[k];
  }
  for (const k of Object.keys(mock.storage.session._store)) {
    delete mock.storage.session._store[k];
  }
  mock.runtime.lastError = null;
}