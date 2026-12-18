# The Rust core is linked only when its xcframework has been built
# (`npm run rust:ios`). Without it the pod still compiles, with a stub
# bridge, and the app falls back to the JS indexer — a build never breaks
# because Rust wasn't run first.
framework = File.join(__dir__, 'VexylineCore.xcframework')
linked = File.exist?(framework)

Pod::Spec.new do |s|
  s.name           = 'VexylineCore'
  s.version        = '0.2.0'
  s.summary        = 'Native code indexer for Vexyline project maps (Rust).'
  s.license        = 'MIT'
  s.author         = 'Vexyline'
  s.homepage       = 'https://example.invalid/vexyline'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.preserve_paths = 'include/**/*'
  if linked
    s.source_files = 'VexylineCoreModule.swift', 'CoreBridgeLinked.swift'
    s.vendored_frameworks = 'VexylineCore.xcframework'
    s.pod_target_xcconfig = { 'SWIFT_INCLUDE_PATHS' => '$(PODS_TARGET_SRCROOT)/include' }
  else
    s.source_files = 'VexylineCoreModule.swift', 'CoreBridgeStub.swift'
  end
end
