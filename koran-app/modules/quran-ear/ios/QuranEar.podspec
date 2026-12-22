Pod::Spec.new do |s|
  s.name           = 'QuranEar'
  s.version        = '1.0.0'
  s.summary        = 'Buchstaben-Modell für die Koran-App.'
  s.description    = 'Mel-Merkmale und ONNX-Modell, nativ im Hintergrund.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # Gleiche Version wie auf Android (android/build.gradle)
  s.dependency 'onnxruntime-objc', '1.28.0'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
