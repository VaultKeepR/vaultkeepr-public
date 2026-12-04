

















const _SafeHTMLElement: typeof HTMLElement =
HTMLElement === HTMLElement.prototype.constructor ?
HTMLElement :
HTMLElement.prototype.constructor as typeof HTMLElement;

export const SafeHTMLElement = _SafeHTMLElement;