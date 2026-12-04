






export type OverlayKind =
"login" |
"signup" |
"changePassword" |
"card" |
"identity" |
"totp" |
"totpHint" |
"savePrompt" |
"locked" |
"phishing" |
"phishingBlock" |
"tos" |
"toast" |
"generate" |
"passkey";

export type OverlaySlot = "card" | "floater" | "banner" | "toast" | "block";

export interface OverlayPosition {

  anchor?: HTMLElement | null;

  align?: "below" | "above" | "top";

  topOffset?: number;
















  precomputedRect?: {top: number;left: number;width: number;height: number;};
}

export interface OverlayOpenOptions<TProps = unknown> {

  key?: string;

  position?: OverlayPosition;

  props?: TProps;

  priority?: number;






  bypassJustClosed?: boolean;
}

export interface OverlaySpec<TProps = unknown> {
  kind: OverlayKind;
  slot: OverlaySlot;
  props: TProps;
  position?: OverlayPosition;
  priority: number;
  openedAt: number;







  sourceFrameId?: number | null;
}

export interface OverlayState {

  active: Map<OverlayKind, OverlaySpec<unknown>>;






  topmost: OverlayKind | null;







  topmostBySlot: Record<OverlaySlot, OverlayKind | null>;
}