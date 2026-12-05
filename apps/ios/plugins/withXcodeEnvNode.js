const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");





function withXcodeEnvNode(config) {
  return withDangerousMod(config, [
  "ios",
  async (config) => {
    const root = config.modRequest.platformProjectRoot;
    const envPath = path.join(root, ".xcode.env");
    if (fs.existsSync(envPath)) {
      let content = fs.readFileSync(envPath, "utf8");
      const fallback = "export NODE_BINARY=${NODE_BINARY:-$(command -v node)}";
      if (!content.includes("NODE_BINARY=${NODE_BINARY:-")) {
        content = content.replace(
          /export NODE_BINARY=\$\(command -v node\)/,
          fallback
        );
        fs.writeFileSync(envPath, content);
      }
    }
    return config;
  }]
  );
}

module.exports = withXcodeEnvNode;