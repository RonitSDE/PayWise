// MWA-only native build: PAYWISE_EXCLUDE_SEEKER_CONNECT=1 at prebuild/build time unlinks the Seeker Connect native
// module, so a Gradle failure in that module cannot block the APK. The app then falls back to Mobile Wallet Adapter.
module.exports = {
  dependencies:
    process.env.PAYWISE_EXCLUDE_SEEKER_CONNECT === '1'
      ? { '@solana-mobile/seeker-connect-react-native': { platforms: { android: null, ios: null } } }
      : {},
}
