import { useState, useEffect } from "react";

const IS_DEV = typeof chrome === "undefined" || !chrome?.tabs?.query;

export function useCurrentTabUrl(): string {
  const [url, setUrl] = useState(IS_DEV ? "https://github.com" : "");

  useEffect(() => {
    if (IS_DEV) return;
    let cancelled = false;
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
      if (!cancelled) setUrl(tab?.url ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return url;
}