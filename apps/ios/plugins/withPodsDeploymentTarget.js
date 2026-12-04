// Config plugin: Xcode 27 rejects pod targets whose deployment target is below 15.0.
// Pods ship resource bundle targets at 9.0-13.4; they live in the generated projects, not only in pods_project.
// `expo prebuild` regenerates ios/Podfile in the EAS build copy, so the fix must be a config plugin:
// a hand edit of ios/Podfile never reaches the build.
const { withPodfile } = require("expo/config-plugins");

const MARKER = "# [vk-deployment-target-floor]";

const FLOOR_BLOCK = `
    ${MARKER} Xcode 27+ minimum 15.0 for every pod target, resource bundles included.
    vk_raise_deployment_target = lambda do |container|
      container.targets.each do |t|
        t.build_configurations.each do |config|
          current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
          config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0' if current.nil? || current.to_f < 15.0
        end
      end
    end
    vk_raise_deployment_target.call(installer.pods_project)
    installer.generated_projects.each { |project| vk_raise_deployment_target.call(project) }
    # RCTSwiftUI is pure Objective-C (no Swift sources): its "Copy generated compatibility header" phase has nothing
    # to copy and fails under Xcode 27. Keep that target's script phases best effort.
    installer.pods_project.targets.each do |t|
      next unless t.name == 'RCTSwiftUI'
      t.build_phases.each do |phase|
        next unless phase.respond_to?(:shell_script) && phase.shell_script && !phase.shell_script.start_with?('set +e')
        phase.shell_script = "set +e\\n" + phase.shell_script + "\\nexit 0"
      end
    end
`;

function applyFloor(contents) {
  if (contents.includes(MARKER)) return contents;
  const anchor = /post_install do \|installer\|\n/;
  if (!anchor.test(contents)) {
    throw new Error("withPodsDeploymentTarget: no post_install block in the Podfile");
  }
  return contents.replace(anchor, (match) => match + FLOOR_BLOCK);
}

const withPodsDeploymentTarget = (config) =>
  withPodfile(config, (cfg) => {
    cfg.modResults.contents = applyFloor(cfg.modResults.contents);
    return cfg;
  });

module.exports = withPodsDeploymentTarget;
module.exports.applyFloor = applyFloor;
