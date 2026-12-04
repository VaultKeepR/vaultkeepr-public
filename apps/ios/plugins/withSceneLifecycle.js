// Adopts the UIScene lifecycle required by the iOS 27 SDK ("UIScene life cycle is required for apps built with this SDK").
// The window stays created by AppDelegate (React Native is already attached to it at launch); the scene only takes it over.
const { withInfoPlist, withAppDelegate } = require("@expo/config-plugins");

const MARK = "// [vk-scene-lifecycle]";
const SCENE_DELEGATE = `
${MARK}
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
    guard let windowScene = scene as? UIWindowScene else { return }
    let window = (UIApplication.shared.delegate as? AppDelegate)?.window ?? UIWindow(windowScene: windowScene)
    window.windowScene = windowScene
    window.makeKeyAndVisible()
    self.window = window
  }
}
`;

function withSceneManifest(config) {
  return withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: "Default Configuration",
            UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
          },
        ],
      },
    };
    return cfg;
  });
}

function withSceneDelegate(config) {
  return withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== "swift") return cfg;
    if (!cfg.modResults.contents.includes(MARK)) {
      cfg.modResults.contents += `\n${SCENE_DELEGATE}`;
    }
    return cfg;
  });
}

module.exports = (config) => withSceneDelegate(withSceneManifest(config));
