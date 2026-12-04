/**
 * Lucide red shim (mobile).
 * Product-wide decision: every lucide icon renders in the red accent,
 * regardless of the color/stroke passed at the call site.
 * Wired via metro.config.js resolveRequest: requires of `lucide-react-native`
 * are redirected HERE, except the one coming from this file (guarded by
 * originatingPath in metro.config.js), which resolves to the real package.
 */
const React = require("react");

const L = require("lucide-react-native");

const RED = "#f87171";

function wrap(name, Icon) {
  const Wrapped = React.forwardRef(function LucideRed(props, ref) {
    return React.createElement(Icon, Object.assign({}, props, { color: RED, ref }));
  });
  Wrapped.displayName = `LucideRed(${name})`;
  return Wrapped;
}

const out = {};
for (const key of Object.keys(L)) {
  out[key] = wrap(key, L[key]);
}
module.exports = out;
