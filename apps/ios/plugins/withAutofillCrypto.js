const { withAppDelegate } = require("expo/config-plugins");
const fs = require("fs");









module.exports = function withAutofillCrypto(config) {
  return withAppDelegate(config, (config) => {
    const swift = `

@objc public class AutofillCrypto: NSObject {
    @objc public static func encryptGCM(_ plain: Data, key: Data) -> [String: Data]? {
        guard let symKey = try? SymmetricKey(data: key) else { return nil }
        do {
            let sealed = try AES.GCM.seal(plain, using: symKey)
            let nonce = sealed.nonce.withUnsafeBytes { Data($0) }
            let combined = sealed.ciphertext + sealed.tag
            return ["iv": nonce, "data": combined]
        } catch { return nil }
    }
    @objc public static func decryptGCM(_ combined: Data, key: Data, iv: Data) -> Data? {
        guard let symKey = try? SymmetricKey(data: key) else { return nil }
        guard let nonce = try? AES.GCM.Nonce(data: iv) else { return nil }
        let tagLen = 16
        guard combined.count > tagLen else { return nil }
        let cipher = combined.prefix(combined.count - tagLen)
        let tag = combined.suffix(tagLen)
        do {
            let sealed = try AES.GCM.SealedBox(nonce: nonce, ciphertext: cipher, tag: tag)
            return try AES.GCM.open(sealed, using: symKey)
        } catch { return nil }
    }
}
`;

    if (config.modResults.contents) {
      if (config.modResults.contents.includes("AutofillCrypto")) return config;
      config.modResults.contents = config.modResults.contents.replace(
        "import CryptoKit\n",
        ""
      );
      if (!config.modResults.contents.includes("import CryptoKit")) {
        config.modResults.contents = config.modResults.contents.replace(
          "internal import Expo",
          "internal import Expo\nimport CryptoKit"
        );
      }
      if (config.modResults.contents.endsWith("\n")) {
        config.modResults.contents += swift;
      } else {
        config.modResults.contents += "\n" + swift;
      }
    }
    return config;
  });
};