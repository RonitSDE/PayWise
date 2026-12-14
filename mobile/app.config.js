// Expo config. Merges the official template's app.json and layers PAYWISE identity, permissions and plugins on top.
// Optional plugins are build-time switches:
//   PAYWISE_ENABLE_WIDGET=1     adds the Android home-screen widget
//   PAYWISE_KEYSTORE_PATH=...   signs release builds with your keystore (see scripts/build-release-apk.sh)
const VERSION = '0.7.3'
const DEFAULT_VERSION_CODE = 730

/** Plugins this file configures itself; the template's copies are dropped to avoid duplicates. */
const MANAGED_PLUGINS = ['expo-router', 'expo-camera', 'expo-notifications', 'expo-splash-screen']
const pluginName = (plugin) => (Array.isArray(plugin) ? plugin[0] : plugin)

module.exports = ({ config }) => ({
  ...config,
  name: 'PAYWISE',
  slug: 'paywise',
  version: VERSION,
  scheme: 'paywise',
  orientation: 'portrait',
  icon: './assets-paywise/icon.png',
  userInterfaceStyle: 'light',
  android: {
    ...config.android,
    package: 'app.paywise.mobile',
    versionCode: Number(process.env.PAYWISE_VERSION_CODE || DEFAULT_VERSION_CODE),
    adaptiveIcon: { foregroundImage: './assets-paywise/icon.png', backgroundColor: '#0B1B16' },
    permissions: ['CAMERA', 'POST_NOTIFICATIONS'],
  },
  plugins: [
    ...(config.plugins || []).filter((plugin) => !MANAGED_PLUGINS.includes(pluginName(plugin))),
    [
      'expo-splash-screen',
      { image: './assets-paywise/splash.png', imageWidth: 180, resizeMode: 'contain', backgroundColor: '#0B1B16', dark: { image: './assets-paywise/splash.png', backgroundColor: '#0B1B16' } },
    ],
    ['expo-camera', { cameraPermission: 'Scan a PAYWISE offer QR code.', recordAudioAndroid: false }],
    ['expo-notifications', { color: '#0A8F62' }],
    ...(process.env.PAYWISE_ENABLE_WIDGET === '1' ? ['./widget/withPaywiseWidget'] : []),
    ...(process.env.PAYWISE_KEYSTORE_PATH ? ['./signing/withReleaseSigning'] : []),
  ],
  extra: { ...config.extra },
})
