





let webcryptoInstance = null;
function getWebcrypto() {
  if (!webcryptoInstance) {
    const { Crypto } = require("@peculiar/webcrypto");
    if (typeof Crypto !== "function") throw new Error("crypto-shim: Crypto not a constructor");
    webcryptoInstance = new Crypto();
  }
  return webcryptoInstance;
}
module.exports = {
  get webcrypto() {
    return getWebcrypto();
  }
};