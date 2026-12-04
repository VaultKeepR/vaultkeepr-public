import React, {
  useRef,
  useCallback,
  useState,
  createContext,
  useContext,
  type ReactNode } from
"react";
import { View, StyleSheet } from "react-native";
import WebView, { type WebViewMessageEvent } from "react-native-webview";

import { HASH_WASM_UMD_SOURCE } from "./hashWasmSource";

const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<script>
${HASH_WASM_UMD_SOURCE}
function run(d){
  return hashwasm.argon2id({
    password:new Uint8Array(d.i),
    salt:new Uint8Array(d.s),
    parallelism:d.p,iterations:d.t,memorySize:d.m,
    hashLength:d.dkLen,outputType:'binary'
  }).then(function(r){return Array.from(new Uint8Array(r));});
}
Promise.resolve()
  .then(function(){window.ReactNativeWebView.postMessage(JSON.stringify({t:'r'}));})
  .catch(function(e){window.ReactNativeWebView.postMessage(JSON.stringify({t:'ie',e:String(e)}));});
</script></body></html>`;

type Pending = {
  resolve: (v: Uint8Array) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

import {createSerialQueue} from "./serialQueue";

export interface Argon2Opts {
  t: number;
  m: number;
  p: number;
  dkLen: number;
}

const DEFAULT_OPTS: Argon2Opts = { t: 3, m: 65536, p: 4, dkLen: 32 };
const COMPUTE_TIMEOUT_MS = 120_000;

export type ComputeArgon2Fn = (
input: Uint8Array,
salt: Uint8Array,
opts?: Argon2Opts)
=> Promise<Uint8Array>;

interface Argon2ContextValue {
  computeArgon2: ComputeArgon2Fn;
  ready: boolean;
}

const Argon2Context = createContext<Argon2ContextValue | null>(null);

export function useArgon2() {
  const ctx = useContext(Argon2Context);
  if (!ctx) throw new Error("useArgon2 must be inside <Argon2Provider>");
  return ctx;
}

export function Argon2Provider({ children }: {children: ReactNode;}) {
  const wvRef = useRef<WebView>(null);
  const pending = useRef<Pending | null>(null);
  const [ready, setReady] = useState(false);
  const [runSerial] = useState(() => createSerialQueue());

  const cleanup = useCallback(() => {
    if (pending.current) {
      clearTimeout(pending.current.timer);
      pending.current = null;
    }
  }, []);

  const rejectPending = useCallback((err: Error) => {
    if (pending.current) {
      const p = pending.current;
      cleanup();
      p.reject(err);
    }
  }, [cleanup]);

  const onMessage = useCallback(
    (ev: WebViewMessageEvent) => {



      let d: unknown;
      try {
        d = JSON.parse(ev.nativeEvent.data);
      } catch {
        return rejectPending(new Error("Argon2 WebView invalid message"));
      }

      if (!d || typeof d !== "object") {
        return rejectPending(new Error("Argon2 WebView invalid message"));
      }
      const msg = d as {t?: unknown;r?: unknown;e?: unknown;};

      if (msg.t === "r" && !pending.current) {
        setReady(true);
        return;
      }
      if (msg.t === "ok" && pending.current) {
        if (!Array.isArray(msg.r)) {
          return rejectPending(new Error("Argon2 WebView invalid result"));
        }
        const p = pending.current;
        cleanup();
        p.resolve(new Uint8Array(msg.r as number[]));
      } else if (msg.t === "err" && pending.current) {
        const p = pending.current;
        cleanup();
        p.reject(new Error(typeof msg.e === "string" && msg.e ? msg.e : "Argon2 WebView error"));
      } else if (pending.current) {

        rejectPending(new Error("Argon2 WebView unexpected message"));
      }
    },
    [cleanup]
  );

  const computeArgon2: ComputeArgon2Fn = useCallback(
    (input, salt, opts = DEFAULT_OPTS) => {
      return runSerial<Uint8Array>(() => new Promise<Uint8Array>((resolve, reject) => {
        if (!wvRef.current)
        return reject(new Error("Argon2 WebView non montée"));

        cleanup();

        const timer = setTimeout(() => {
          pending.current = null;
          reject(new Error("Argon2 WebView timeout"));
        }, COMPUTE_TIMEOUT_MS);

        pending.current = { resolve, reject, timer };

        const payload = JSON.stringify({
          i: Array.from(input),
          s: Array.from(salt),
          ...opts
        });

        wvRef.current.injectJavaScript(`
          run(${payload})
            .then(function(r){window.ReactNativeWebView.postMessage(JSON.stringify({t:'ok',r:r}));})
            .catch(function(e){window.ReactNativeWebView.postMessage(JSON.stringify({t:'err',e:String(e)}));});
          true;
        `);
      }));
    },
    [cleanup, runSerial]
  );

  return (
    <Argon2Context.Provider value={{ computeArgon2, ready }}>
      <View style={styles.wrapper} pointerEvents="none">
        <WebView
          ref={wvRef}
          source={{ html: HTML }}
          style={styles.hidden}
          onMessage={onMessage}
          javaScriptEnabled
          originWhitelist={[]}
          allowFileAccess={false}
          mixedContentMode="never"
          allowsLinkPreview={false}
          setSupportMultipleWindows={false}
          pointerEvents="none" />
        
      </View>
      {children}
    </Argon2Context.Provider>);

}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    width: 0,
    height: 0,
    overflow: "hidden",
    opacity: 0
  },
  hidden: {
    width: 1,
    height: 1
  }
});