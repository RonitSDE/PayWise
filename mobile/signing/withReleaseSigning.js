// Signs the Android release build with your own keystore, read from environment variables at build time.
// Enabled by app.config.js only when PAYWISE_KEYSTORE_PATH is set during `expo prebuild`.
// Without it Expo's template signs release builds with the public debug key, which is not acceptable for a published APK.
const { withAppBuildGradle } = require('@expo/config-plugins')

const MARK = '// PAYWISE release signing'
const SIGNING = `        release {
            ${MARK}
            def ksPath = System.getenv('PAYWISE_KEYSTORE_PATH')
            if (!ksPath) throw new GradleException('PAYWISE_KEYSTORE_PATH is not set')
            storeFile file(ksPath)
            storePassword System.getenv('PAYWISE_KEYSTORE_PASSWORD')
            keyAlias System.getenv('PAYWISE_KEY_ALIAS')
            keyPassword System.getenv('PAYWISE_KEY_PASSWORD') ?: System.getenv('PAYWISE_KEYSTORE_PASSWORD')
        }
`

module.exports = function withPaywiseReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let s = c.modResults.contents
    if (s.includes(MARK)) return c
    const block = /signingConfigs\s*\{\n/
    const buildTypes = s.indexOf('buildTypes {')
    const release = buildTypes < 0 ? -1 : s.indexOf('release {', buildTypes)
    const debugUse = release < 0 ? -1 : s.indexOf('signingConfig signingConfigs.debug', release)
    if (!block.test(s) || debugUse < 0)
      throw new Error('PAYWISE signing: the template build.gradle changed. Add the release signingConfig by hand.')
    s = s.slice(0, debugUse) + 'signingConfig signingConfigs.release' + s.slice(debugUse + 'signingConfig signingConfigs.debug'.length)
    s = s.replace(block, (m) => m + SIGNING)
    c.modResults.contents = s
    return c
  })
}
