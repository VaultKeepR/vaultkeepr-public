const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const EXT_GROUP = "VaultKeeperCredentialProvider";
const EXT_NAME = "VaultKeeperCredentialProvider";
const MAIN_TARGET_NAME_DEFAULT = "VaultKeeper";

function getMainTargetName(config, platformRoot) {
  const fromConfig = config?.exp?.name ?? config?.expo?.name;
  if (fromConfig) return fromConfig;

  if (platformRoot && fs.existsSync(platformRoot)) {
    const entries = fs.readdirSync(platformRoot);
    const proj = entries.find(
      (e) => e.endsWith(".xcodeproj") && !e.toLowerCase().includes("credentialprovider")
    );
    if (proj) return proj.replace(".xcodeproj", "");
  }
  return MAIN_TARGET_NAME_DEFAULT;
}
const KEYCHAIN_GROUP = "group.com.vaultkeeper.app";
const KEYCHAIN_GROUP_ENTITLEMENT = "$(AppIdentifierPrefix)group.com.vaultkeeper.app";

function generateId(existingIds) {
  let id;
  do {
    id = crypto.randomBytes(12).toString("hex").toUpperCase().substring(0, 24);
  } while (existingIds.has(id));
  existingIds.add(id);
  return id;
}

function patchMainEntitlements(entitlementsPath) {
  if (!fs.existsSync(entitlementsPath)) return;
  let content = fs.readFileSync(entitlementsPath, "utf8");
  if (content.includes("keychain-access-groups")) {
    content = content.replace(/<key>keychain-access-groups<\/key>\s*<array>[\s\S]*?<\/array>\s*/g, "");
    fs.writeFileSync(entitlementsPath, content);
  }
}

function copyExtensionFiles(pluginDir, iosExtDir) {
  if (!fs.existsSync(iosExtDir)) fs.mkdirSync(iosExtDir, { recursive: true });
  const files = [
  "CredentialProviderViewController.swift",
  "Info.plist",
  "VaultKeeperCredentialProvider.entitlements"];

  for (const f of files) {
    const src = path.join(pluginDir, f);
    const dest = path.join(iosExtDir, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, dest);
  }



  for (const lang of ["en", "fr"]) {
    const srcDir = path.join(pluginDir, `${lang}.lproj`);
    const destDir = path.join(iosExtDir, `${lang}.lproj`);
    if (!fs.existsSync(srcDir)) continue;
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    const stringsSrc = path.join(srcDir, "Localizable.strings");
    if (fs.existsSync(stringsSrc)) {
      fs.copyFileSync(stringsSrc, path.join(destDir, "Localizable.strings"));
    }
  }
}

function copyNativeModuleToMainApp(pluginDir, mainAppDir) {
  if (!fs.existsSync(mainAppDir)) fs.mkdirSync(mainAppDir, { recursive: true });
  const files = ["CredentialIdentityStoreModule.m", "CredentialIdentityStoreModule.h"];
  for (const f of files) {
    const src = path.join(pluginDir, f);
    const dest = path.join(mainAppDir, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, dest);
  }
}

function addNativeModuleToPbxproj(platformRoot, mainTargetName) {
  const pbxPath = path.join(platformRoot, `${mainTargetName}.xcodeproj`, "project.pbxproj");
  if (!fs.existsSync(pbxPath)) return;
  let content = fs.readFileSync(pbxPath, "utf8");


  if (content.includes("CredentialIdentityStoreModule.m in Sources")) return;

  const existingIds = new Set();
  const idRegex = /[A-F0-9]{24}/gi;
  let m;
  while ((m = idRegex.exec(content)) !== null) existingIds.add(m[0].toUpperCase());
  const id = () => generateId(existingIds);


  const existingFileRefMatch = content.match(/([A-F0-9]{24})\s*\/\*\s*CredentialIdentityStoreModule\.m\s*\*\/\s*=\s*\{isa\s*=\s*PBXFileReference/i);
  const mid = existingFileRefMatch ? existingFileRefMatch[1] : id();
  const hid = id();
  const bfid = id();


  if (!content.includes(`${bfid} /* CredentialIdentityStoreModule.m in Sources */`)) {
    content = content.replace(
      "/* End PBXBuildFile section */",
      `\t\t${bfid} /* CredentialIdentityStoreModule.m in Sources */ = {isa = PBXBuildFile; fileRef = ${mid} /* CredentialIdentityStoreModule.m */; };\n/* End PBXBuildFile section */`
    );
  }


  if (!existingFileRefMatch) {
    content = content.replace(
      "/* End PBXFileReference section */",
      `\t\t${mid} /* CredentialIdentityStoreModule.m */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.objc; path = "${mainTargetName}/CredentialIdentityStoreModule.m"; sourceTree = "<group>"; };\n\t\t${hid} /* CredentialIdentityStoreModule.h */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.c.h; path = "${mainTargetName}/CredentialIdentityStoreModule.h"; sourceTree = "<group>"; };\n/* End PBXFileReference section */`
    );
  }


  const mainGroupRegex = new RegExp(
    `(13B07FAE1A68108700A75B9A /\\\\* ${mainTargetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\\\*/ = \\{\\s*isa = PBXGroup;[\\s\\S]*?children = \\(\\s*\\n)(\\s+)([^\\n]+)`
  );
  if (mainGroupRegex.test(content) && !content.includes(`${mid} /* CredentialIdentityStoreModule.m */`)) {
    content = content.replace(mainGroupRegex, `$1$2${mid} /* CredentialIdentityStoreModule.m */,\n$2$3`);
  }


  const sourcesRegex = /(13B07F871A680F5B00A75B9A\s*\/\*\s*Sources\s*\*\/\s*=\s*\{[^}]*files\s*=\s*\(\s*\n)(\s*F11748422D0307B40044C1D9)/;
  if (sourcesRegex.test(content)) {
    content = content.replace(sourcesRegex, `$1\t\t\t\t${bfid} /* CredentialIdentityStoreModule.m in Sources */,\n$2`);
  }

  fs.writeFileSync(pbxPath, content);
}

function getMainTargetDevelopmentTeam(pbxContent) {
  const m = pbxContent.match(/DEVELOPMENT_TEAM\s*=\s*([A-Z0-9]{10})\s*;/);
  return m ? m[1] : "";
}

function addExtensionTargetViaPbxproj(platformRoot, mainTargetName) {
  const pbxPath = path.join(
    platformRoot,
    `${mainTargetName}.xcodeproj`,
    "project.pbxproj"
  );
  if (!fs.existsSync(pbxPath)) return;

  let content = fs.readFileSync(pbxPath, "utf8");
  if (content.includes(EXT_NAME + ".appex")) return;

  const developmentTeam = getMainTargetDevelopmentTeam(content);

  const existingIds = new Set();
  const idRegex = /[A-F0-9]{24}/gi;
  let m;
  while ((m = idRegex.exec(content)) !== null) existingIds.add(m[0].toUpperCase());

  const id = () => generateId(existingIds);
  const ids = {
    buildFileSwift: id(),
    fileRefAppex: id(),
    fileRefSwift: id(),
    fileRefEnt: id(),
    fileRefPlist: id(),
    groupExt: id(),
    phaseSources: id(),
    phaseFrameworks: id(),
    phaseResources: id(),
    phasePatchPlist: id(),
    nativeTarget: id(),
    configList: id(),
    buildConfigDebug: id(),
    buildConfigRelease: id(),
    embedPhase: id(),
    phaseFixPlist: id(),
    embedBuildFile: id(),
    containerProxy: id(),
    targetDep: id(),
    fileRefAuth: id(),
    fileRefSec: id(),
    fileRefLA: id(),
    buildFileAuth: id(),
    buildFileSec: id(),
    buildFileLA: id(),
    groupLproj: id(),
    fileRefLprojEn: id(),
    fileRefLprojFr: id(),
    variantStrings: id(),
    buildStrEn: id(),
    buildStrFr: id()
  };

  const nl = (s) => "\n\t\t" + s;

  const buildFileLines = [
  `${ids.buildFileSwift} /* CredentialProviderViewController.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${ids.fileRefSwift} /* CredentialProviderViewController.swift */; };`,
  `${ids.buildFileAuth} /* AuthenticationServices.framework in Frameworks */ = {isa = PBXBuildFile; fileRef = ${ids.fileRefAuth} /* AuthenticationServices.framework */; };`,
  `${ids.buildFileSec} /* Security.framework in Frameworks */ = {isa = PBXBuildFile; fileRef = ${ids.fileRefSec} /* Security.framework */; };`,
  `${ids.buildFileLA} /* LocalAuthentication.framework in Frameworks */ = {isa = PBXBuildFile; fileRef = ${ids.fileRefLA} /* LocalAuthentication.framework */; };`,
  `${ids.embedBuildFile} /* ${EXT_NAME}.appex in Embed Foundation Extensions */ = {isa = PBXBuildFile; fileRef = ${ids.fileRefAppex} /* ${EXT_NAME}.appex */; settings = {ATTRIBUTES = (RemoveHeadersOnCopy); }; };`].
  map((s) => nl(s)).join("");
  content = content.replace("/* End PBXBuildFile section */", buildFileLines + "\n/* End PBXBuildFile section */");

  const fileRefLines = [
  `${ids.fileRefAppex} /* ${EXT_NAME}.appex */ = {isa = PBXFileReference; explicitFileType = "wrapper.app-extension"; includeInIndex = 0; path = "${EXT_NAME}.appex"; sourceTree = BUILT_PRODUCTS_DIR; };`,
  `${ids.fileRefSwift} /* CredentialProviderViewController.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = CredentialProviderViewController.swift; sourceTree = "<group>"; };`,
  `${ids.fileRefEnt} /* VaultKeeperCredentialProvider.entitlements */ = {isa = PBXFileReference; lastKnownFileType = text.plist.entitlements; path = VaultKeeperCredentialProvider.entitlements; sourceTree = "<group>"; };`,
  `${ids.fileRefPlist} /* Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = Info.plist; sourceTree = "<group>"; };`,
  `${ids.fileRefAuth} /* AuthenticationServices.framework */ = {isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = AuthenticationServices.framework; path = System/Library/Frameworks/AuthenticationServices.framework; sourceTree = SDKROOT; };`,
  `${ids.fileRefSec} /* Security.framework */ = {isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = Security.framework; path = System/Library/Frameworks/Security.framework; sourceTree = SDKROOT; };`,
  `${ids.fileRefLA} /* LocalAuthentication.framework */ = {isa = PBXFileReference; lastKnownFileType = wrapper.framework; name = LocalAuthentication.framework; path = System/Library/Frameworks/LocalAuthentication.framework; sourceTree = SDKROOT; };`,
  `${ids.groupLproj} /* en.lproj */ = {isa = PBXFileReference; lastKnownFileType = folder; path = en.lproj; sourceTree = "<group>"; };`,
  `${ids.fileRefLprojEn} /* en.lproj */ = {isa = PBXFileReference; lastKnownFileType = text.plist.strings; path = en.lproj/Localizable.strings; sourceTree = "<group>"; };`,
  `${ids.fileRefLprojFr} /* fr.lproj */ = {isa = PBXFileReference; lastKnownFileType = text.plist.strings; path = fr.lproj/Localizable.strings; sourceTree = "<group>"; };`].
  map((s) => nl(s)).join("");
  content = content.replace("/* End PBXFileReference section */", fileRefLines + "\n/* End PBXFileReference section */");

  const variantGroupBlock = `
		${ids.variantStrings} /* Localizable.strings */ = {
			isa = PBXVariantGroup;
			children = (
				${ids.fileRefLprojEn} /* en */,
				${ids.fileRefLprojFr} /* fr */,
			);
			name = Localizable.strings;
			sourceTree = "<group>";
		};`;
  content = content.replace("/* End PBXVariantGroup section */", variantGroupBlock + "\n/* End PBXVariantGroup section */");

  const extPath = EXT_GROUP;
  const extGroupBlock = `
		${ids.groupExt} /* ${EXT_GROUP} */ = {
			isa = PBXGroup;
			children = (
				${ids.fileRefSwift} /* CredentialProviderViewController.swift */,
				${ids.fileRefEnt} /* VaultKeeperCredentialProvider.entitlements */,
				${ids.fileRefPlist} /* Info.plist */,
				${ids.groupLproj} /* en.lproj */,
				${ids.variantStrings} /* Localizable.strings */,
			);
			path = ${extPath};
			sourceTree = "<group>";
		};`;
  content = content.replace("/* End PBXGroup section */", extGroupBlock + "\n/* End PBXGroup section */");

  content = content.replace(
    `13B07FAE1A68108700A75B9A /* ${mainTargetName} */,\n\t\t\t\t832341AE1AAA6A7D00B99B32 /* Libraries */`,
    `13B07FAE1A68108700A75B9A /* ${mainTargetName} */,\n\t\t\t\t${ids.groupExt} /* ${EXT_GROUP} */,\n\t\t\t\t832341AE1AAA6A7D00B99B32 /* Libraries */`
  );

  content = content.replace(
    "83CBBA001A601CBA00E9B192 /* Products */ = {\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n\t\t\t\t13B07F961A680F5B00A75B9A /* VaultKeeper.app */,\n\t\t\t);",
    `83CBBA001A601CBA00E9B192 /* Products */ = {\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n\t\t\t\t${ids.fileRefAppex} /* ${EXT_NAME}.appex */,\n\t\t\t\t13B07F961A680F5B00A75B9A /* VaultKeeper.app */,\n\t\t\t);`
  );

  const phaseSourcesExt = `
		${ids.phaseSources} /* Sources */ = {
			isa = PBXSourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				${ids.buildFileSwift} /* CredentialProviderViewController.swift in Sources */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		};`;
  const phaseFrameworksExt = `
		${ids.phaseFrameworks} /* Frameworks */ = {
			isa = PBXFrameworksBuildPhase;
			buildActionMask = 2147483647;
			files = (
				${ids.buildFileAuth} /* AuthenticationServices.framework in Frameworks */,
				${ids.buildFileSec} /* Security.framework in Frameworks */,
				${ids.buildFileLA} /* LocalAuthentication.framework in Frameworks */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		};`;
  const phaseResourcesExt = `
		${ids.phaseResources} /* Resources */ = {
			isa = PBXResourcesBuildPhase;
			buildActionMask = 2147483647;
			files = (
				${ids.buildStrEn} /* Localizable.strings in Resources */,
				${ids.buildStrFr} /* Localizable.strings in Resources */,
			);
			runOnlyForDeploymentPostprocessing = 0;
		};`;
  // Best effort: the capabilities are already declared in credential-provider-extension/Info.plist, so this phase
  // only restates them. It must never fail the build (Xcode 27 failed it on an unexplained PlistBuddy error).
  const patchPlistScript = [
  'set +e',
  'PLIST="${TARGET_BUILD_DIR}/${INFOPLIST_PATH}"',
  'if [ ! -f "$PLIST" ]; then exit 0; fi',
  '/usr/libexec/PlistBuddy -c "Delete :RCTNewArchEnabled" "$PLIST" 2>/dev/null || true',
  '/usr/libexec/PlistBuddy -c "Delete :NSExtension:NSExtensionAttributes" "$PLIST" 2>/dev/null || true',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes dict" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities dict" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities:ProvidesPasswords bool true" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities:ProvidesPasskeys bool false" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities:ProvidesOneTimeCodes bool true" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionShowsConfigurationUI bool true" "$PLIST"',
  'exit 0'].
  join("\n");
  const phasePatchPlistExt = `
		${ids.phasePatchPlist} /* Patch Extension NSExtensionAttributes */ = {
			isa = PBXShellScriptBuildPhase;
			buildActionMask = 2147483647;
			files = (
			);
			inputFileListPaths = (
			);
			inputPaths = (
			);
			name = "Patch Extension NSExtensionAttributes";
			outputFileListPaths = (
			);
			outputPaths = (
			);
			runOnlyForDeploymentPostprocessing = 0;
			shellPath = /bin/sh;
			shellScript = "${patchPlistScript.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}";
		};`;

  content = content.replace("/* End PBXSourcesBuildPhase section */", phaseSourcesExt + "\n/* End PBXSourcesBuildPhase section */");
  content = content.replace("/* End PBXFrameworksBuildPhase section */", phaseFrameworksExt + "\n/* End PBXFrameworksBuildPhase section */");
  content = content.replace("/* End PBXResourcesBuildPhase section */", phaseResourcesExt + "\n/* End PBXResourcesBuildPhase section */");
  // Removed (C7 Mac build): this phase rewrote the appex Info.plist after signing, which breaks the
  // signature (0xe8008001). The capabilities it sets are already declared in
  // credential-provider-extension/Info.plist (ProvidesPasswords, ProvidesOneTimeCodes, ShowsConfigurationUI).

  const nativeTargetBlock = `
		${ids.nativeTarget} /* ${EXT_NAME} */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = ${ids.configList} /* Build configuration list for PBXNativeTarget "${EXT_NAME}" */;
			buildPhases = (
				${ids.phaseSources} /* Sources */,
				${ids.phaseFrameworks} /* Frameworks */,
				${ids.phaseResources} /* Resources */,
			);
			buildRules = (
			);
			dependencies = (
			);
			name = ${EXT_NAME};
			productName = ${EXT_NAME};
			productReference = ${ids.fileRefAppex} /* ${EXT_NAME}.appex */;
			productType = "com.apple.product-type.app-extension";
		};`;

  content = content.replace(
    "/* End PBXNativeTarget section */",
    nativeTargetBlock + "\n/* End PBXNativeTarget section */"
  );

  const targetAttributesRegex = /(attributes = \{[^{}]*TargetAttributes = \{)/;
  content = content.replace(targetAttributesRegex, `$1\n\t\t\t\t\t${ids.nativeTarget} = {\n\t\t\t\t\t\tDevelopmentTeam = ${developmentTeam ? developmentTeam : '""'};\n\t\t\t\t\t\tProvisioningStyle = Automatic;\n\t\t\t\t\t};`);

  const escaped = mainTargetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const targetsRegex = new RegExp(
    `(targets = \\(\\s*)(13B07F861A680F5B00A75B9A /\\* ${escaped} \\*/,?)(\\s*\\);)`
  );
  content = content.replace(targetsRegex, (_, pre, target, suf) => {
    const t = target.replace(/,\s*$/, "");
    return `${pre}${t},\n\t\t\t\t${ids.nativeTarget} /* ${EXT_NAME} */${suf}`;
  });

  const embedPhaseBlock = `
		${ids.embedPhase} /* Embed Foundation Extensions */ = {
			isa = PBXCopyFilesBuildPhase;
			buildActionMask = 2147483647;
			dstPath = "";
			dstSubfolderSpec = 13;
			files = (
				${ids.embedBuildFile} /* ${EXT_NAME}.appex in Embed Foundation Extensions */,
			);
			name = "Embed Foundation Extensions";
			runOnlyForDeploymentPostprocessing = 0;
		};`;

  const fixPlistScript = [
  'PLIST="${BUILT_PRODUCTS_DIR}/${WRAPPER_NAME}/PlugIns/' + EXT_NAME + '.appex/Info.plist"',
  'if [ ! -f "$PLIST" ]; then exit 0; fi',
  '/usr/libexec/PlistBuddy -c "Delete :RCTNewArchEnabled" "$PLIST" 2>/dev/null || true',
  '/usr/libexec/PlistBuddy -c "Delete :NSExtension:NSExtensionAttributes" "$PLIST" 2>/dev/null || true',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes dict" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities dict" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities:ProvidesPasswords bool true" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities:ProvidesPasskeys bool false" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionCapabilities:ProvidesOneTimeCodes bool true" "$PLIST"',
  '/usr/libexec/PlistBuddy -c "Add :NSExtension:NSExtensionAttributes:ASCredentialProviderExtensionShowsConfigurationUI bool true" "$PLIST"',
  'echo "Fixed NSExtensionAttributes in $PLIST"'].
  join("\n");
  const phaseFixPlistMain = `
		${ids.phaseFixPlist} /* Fix Extension Info.plist */ = {
			isa = PBXShellScriptBuildPhase;
			buildActionMask = 2147483647;
			files = (
			);
			inputFileListPaths = (
			);
			inputPaths = (
			);
			name = "Fix Extension Info.plist";
			outputFileListPaths = (
			);
			outputPaths = (
			);
			runOnlyForDeploymentPostprocessing = 0;
			shellPath = /bin/sh;
			shellScript = "${fixPlistScript.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}";
		};`;
  content = content.replace(
    "/* End PBXShellScriptBuildPhase section */",
    phaseFixPlistMain + "\n/* End PBXShellScriptBuildPhase section */"
  );

  content = content.replace(
    "/* End PBXShellScriptBuildPhase section */",
    "/* End PBXShellScriptBuildPhase section */\n\n/* Begin PBXCopyFilesBuildPhase section */" + embedPhaseBlock + "\n/* End PBXCopyFilesBuildPhase section */"
  );

  content = content.replace(
    `13B07F861A680F5B00A75B9A /* ${mainTargetName} */ = {\n\t\t\tisa = PBXNativeTarget;\n\t\t\tbuildConfigurationList = 13B07F931A680F5B00A75B9A /* Build configuration list for PBXNativeTarget "${mainTargetName}" */;\n\t\t\tbuildPhases = (`,
    `13B07F861A680F5B00A75B9A /* ${mainTargetName} */ = {\n\t\t\tisa = PBXNativeTarget;\n\t\t\tbuildConfigurationList = 13B07F931A680F5B00A75B9A /* Build configuration list for PBXNativeTarget "${mainTargetName}" */;\n\t\t\tbuildPhases = (\n\t\t\t\t${ids.embedPhase} /* Embed Foundation Extensions */,\n\t\t\t\t${ids.phaseFixPlist} /* Fix Extension Info.plist */,`
  );

  const configExt = `
		${ids.buildConfigDebug} /* Debug */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_ENTITLEMENTS = "${extPath}/VaultKeeperCredentialProvider.entitlements";
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = 1;
				DEBUG_INFORMATION_FORMAT = dwarf;
				DEVELOPMENT_TEAM = ${developmentTeam ? developmentTeam : '""'};
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = "${extPath}/Info.plist";
				IPHONEOS_DEPLOYMENT_TARGET = 15.0;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/Frameworks",
					"@executable_path/../../Frameworks",
				);
				MARKETING_VERSION = 1.0;
				PRODUCT_BUNDLE_IDENTIFIER = "com.vaultkeeper.app.CredentialProvider";
				PRODUCT_NAME = "${EXT_NAME}";
				SKIP_INSTALL = YES;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";
			};
			name = Debug;
		};
		${ids.buildConfigRelease} /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				CODE_SIGN_ENTITLEMENTS = "${extPath}/VaultKeeperCredentialProvider.entitlements";
				CODE_SIGN_STYLE = Automatic;
				COPY_PHASE_STRIP = NO;
				CURRENT_PROJECT_VERSION = 1;
				DEVELOPMENT_TEAM = ${developmentTeam ? developmentTeam : '""'};
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = "${extPath}/Info.plist";
				IPHONEOS_DEPLOYMENT_TARGET = 15.0;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/Frameworks",
					"@executable_path/../../Frameworks",
				);
				MARKETING_VERSION = 1.0;
				PRODUCT_BUNDLE_IDENTIFIER = "com.vaultkeeper.app.CredentialProvider";
				PRODUCT_NAME = "${EXT_NAME}";
				SKIP_INSTALL = YES;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";
			};
			name = Release;
		};`;

  content = content.replace(
    "/* End XCBuildConfiguration section */",
    configExt + "\n/* End XCBuildConfiguration section */"
  );

  const configListExt = `
		${ids.configList} /* Build configuration list for PBXNativeTarget "${EXT_NAME}" */ = {
			isa = XCConfigurationList;
			buildConfigurations = (
				${ids.buildConfigDebug} /* Debug */,
				${ids.buildConfigRelease} /* Release */,
			);
			defaultConfigurationIsVisible = 0;
			defaultConfigurationName = Release;
		};`;

  content = content.replace(
    "/* End XCConfigurationList section */",
    configListExt + "\n/* End XCConfigurationList section */"
  );


  content = content.replace(/(buildSettings\s*=\s*\{)/g, "$1\n\t\t\t\tCODE_SIGN_ALLOW_ENTITLEMENTS_MODIFICATION = YES;");

  fs.writeFileSync(pbxPath, content);
}



function ensureExtensionLocalization(platformRoot, mainTargetName) {
  const pbxPath = path.join(
    platformRoot, `${mainTargetName}.xcodeproj`, "project.pbxproj"
  );
  if (!fs.existsSync(pbxPath)) return;
  let content = fs.readFileSync(pbxPath, "utf8");
  if (content.includes("PBXVariantGroup")) return;

  const existingIds = new Set();
  const idRegex = /[A-F0-9]{24}/gi;
  let m;
  while ((m = idRegex.exec(content)) !== null) existingIds.add(m[0].toUpperCase());
  const id = () => generateId(existingIds);

  const variantStringsId = id();
  const fileRefEn = id();
  const fileRefFr = id();
  const buildEn = id();
  const buildFr = id();


  const buildFiles =
  `\t\t${buildEn} /* Localizable.strings in Resources */ = {isa = PBXBuildFile; fileRef = ${variantStringsId} /* Localizable.strings */; };\n` +
  `\t\t${buildFr} /* Localizable.strings in Resources */ = {isa = PBXBuildFile; fileRef = ${variantStringsId} /* Localizable.strings */; };\n` +
  "/* End PBXBuildFile section */";
  if (content.includes("/* End PBXBuildFile section */")) {
    content = content.replace("/* End PBXBuildFile section */", buildFiles);
  }


  const fileRefs =
  `\t\t${fileRefEn} /* en */ = {isa = PBXFileReference; lastKnownFileType = text.plist.strings; name = en; path = en.lproj/Localizable.strings; sourceTree = "<group>"; };\n` +
  `\t\t${fileRefFr} /* fr */ = {isa = PBXFileReference; lastKnownFileType = text.plist.strings; name = fr; path = fr.lproj/Localizable.strings; sourceTree = "<group>"; };\n` +
  "/* End PBXFileReference section */";
  if (content.includes("/* End PBXFileReference section */")) {
    content = content.replace("/* End PBXFileReference section */", fileRefs);
  }


  const variantGroup =
  `\t\t${variantStringsId} /* Localizable.strings */ = {\n\t\t\tisa = PBXVariantGroup;\n\t\t\tchildren = (\n\t\t\t\t${fileRefEn} /* en */,\n\t\t\t\t${fileRefFr} /* fr */,\n\t\t\t);\n\t\t\tname = Localizable.strings;\n\t\t\tsourceTree = "<group>";\n\t\t};\n`;
  if (content.includes("/* End PBXVariantGroup section */")) {
    content = content.replace("/* End PBXVariantGroup section */", variantGroup + "/* End PBXVariantGroup section */");
  } else if (content.includes("/* End PBXFileReference section */")) {

    content = content.replace(
      "/* Begin PBXFileReference section */",
      "/* Begin PBXVariantGroup section */\n" + variantGroup + "/* End PBXVariantGroup section */\n/* Begin PBXFileReference section */"
    );
  }


  const reExtGroup = new RegExp(
    `(\\/\\* ${EXT_GROUP} \\*\\/ = \\{\\s*isa = PBXGroup;\\s*children = \\(\\s*\\n)([\\s\\S]*?)(\\);\\s*path = ${EXT_GROUP};)`
  );
  if (reExtGroup.test(content) && !content.includes(`${variantStringsId} /* Localizable.strings */,`)) {
    content = content.replace(reExtGroup, `$1$2\t\t\t\t${variantStringsId} /* Localizable.strings */,\n$3`);
  }


  const resourcesInsert =
  `\t\t\t\t${buildEn} /* Localizable.strings in Resources */,\n` +
  `\t\t\t\t${buildFr} /* Localizable.strings in Resources */,`;


  const targetRe = new RegExp(
    `([A-F0-9]{24}) \\/\\* ${EXT_NAME} \\*\\/ = \\{\\s*isa = PBXNativeTarget;[\\s\\S]*?buildPhases = \\(([\\s\\S]*?)\\);`
  );
  const tmatch = content.match(targetRe);
  if (tmatch) {
    const phaseIds = tmatch[2].match(/[A-F0-9]{24}/g) || [];
    for (const pid of phaseIds) {
      const phaseRe = new RegExp(
        `(${pid} \\/\\* Resources \\*\\/ = \\{[\\s\\S]*?isa = PBXResourcesBuildPhase;[\\s\\S]*?files = \\(\\s*\\n)([\\s\\S]*?)(\\);\\s*runOnlyForDeploymentPostprocessing)`
      );
      const pmatch = content.match(phaseRe);
      if (!pmatch) continue;
      content = content.replace(phaseRe, `$1${resourcesInsert}\n$2$3`);
      break;
    }
  }

  fs.writeFileSync(pbxPath, content);
}

function withCredentialProviderExtension(config) {
  return withDangerousMod(config, [
  "ios",
  async (config) => {
    const root = config.modRequest.platformProjectRoot;
    const mainTargetName = getMainTargetName(config, root);
    const entitlementsPath = path.join(root, mainTargetName, `${mainTargetName}.entitlements`);
    patchMainEntitlements(entitlementsPath);

    const pluginDir = path.join(__dirname, "credential-provider-extension");
    const iosExtDir = path.join(root, EXT_GROUP);
    copyExtensionFiles(pluginDir, iosExtDir);


    const extInfoPlistPath = path.join(iosExtDir, "Info.plist");
    let extInfoPlistContent = fs.readFileSync(path.join(pluginDir, "Info.plist"), "utf8");
    const appVersion = config.version || "1.0.0";
    const buildNumber = config.ios?.buildNumber || "1";
    extInfoPlistContent = extInfoPlistContent.replace(/<key>CFBundleShortVersionString<\/key>\s*<string>.*?<\/string>/, `<key>CFBundleShortVersionString</key>\n\t<string>${appVersion}</string>`);
    extInfoPlistContent = extInfoPlistContent.replace(/<key>CFBundleVersion<\/key>\s*<string>.*?<\/string>/, `<key>CFBundleVersion</key>\n\t<string>${buildNumber}</string>`);
    fs.writeFileSync(extInfoPlistPath, extInfoPlistContent);

    const mainAppDir = path.join(root, mainTargetName);
    copyNativeModuleToMainApp(pluginDir, mainAppDir);
    addNativeModuleToPbxproj(root, mainTargetName);
    try {
      addExtensionTargetViaPbxproj(root, mainTargetName);
    } catch (e) {
      console.warn("[withCredentialProviderExtension] addExtensionTargetViaPbxproj failed (extension may already exist via appExtensions):", e);
    }


    try {
      ensureExtensionLocalization(root, mainTargetName);
    } catch (e) {
      console.warn("[withCredentialProviderExtension] ensureExtensionLocalization failed:", e);
    }
    return config;
  }]
  );
}

module.exports = withCredentialProviderExtension;