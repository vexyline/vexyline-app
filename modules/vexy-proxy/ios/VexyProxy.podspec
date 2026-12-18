Pod::Spec.new do |s|
  s.name           = 'VexyProxy'
  s.version        = '1.0.0'
  s.summary        = 'HTTP / SOCKS5 proxy for all of the app networking (URLSession).'
  s.license        = 'MIT'
  s.author         = 'Vexyline'
  s.homepage       = 'https://example.invalid/vexyline'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'React-Core'
  s.source_files   = '**/*.{h,m,swift}'
end
