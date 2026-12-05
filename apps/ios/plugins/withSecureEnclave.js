// Adds VKSecureEnclaveModule.m (C7: vault secrets wrapped by a Secure Enclave key) to the main app target.
// Uses the Expo xcode API instead of regex edits of project.pbxproj, so it survives prebuild.
const { withDangerousMod, withXcodeProject } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const FILE = "VKSecureEnclaveModule.m";

module.exports = function withSecureEnclave(config) {
  config = withDangerousMod(config, [
    "ios",
    (config) => {
      const { projectRoot, platformProjectRoot, projectName } = config.modRequest;
      const src = path.join(projectRoot, "plugins", "secure-enclave", FILE);
      const destDir = path.join(platformProjectRoot, projectName);
      if (!fs.existsSync(src)) {
        throw new Error(`withSecureEnclave: missing ${src}`);
      }
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(src, path.join(destDir, FILE));
      return config;
    },
  ]);

  config = withXcodeProject(config, (config) => {
    const project = config.modResults;
    const { projectName } = config.modRequest;
    const targetKey = project.findTargetKey(projectName);
    if (!targetKey) {
      throw new Error(`withSecureEnclave: target ${projectName} not found`);
    }
    const group = project.findPBXGroupKey({ name: projectName });
    const filePath = `${projectName}/${FILE}`;
    const already = project.hasFile(filePath);
    if (!already) {
      project.addSourceFile(filePath, { target: targetKey }, group);
    }
    return config;
  });

  return config;
};
