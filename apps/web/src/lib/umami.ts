declare global {
  interface Window {
    umami?: {
      track: (eventName: string, props?: Record<string, unknown>) => void;
    };
  }
}

export function trackEvent(name: string, props?: Record<string, unknown>): void {
  if (typeof window !== "undefined" && window.umami?.track) {
    window.umami.track(name, props);
  }
}

export function trackStoreClick(platform: "chrome" | "ios" | "android"): void {
  trackEvent("store_click", { platform });
}
