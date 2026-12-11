import type { CapacitorConfig } from '@capacitor/cli';

// The phone apps bundle the built game from dist/ (no server URL), so they work offline and ship as a
// self-contained app. appId becomes the iOS bundle ID and the Google Play package name: it cannot change
// after the first upload to either store.
const config: CapacitorConfig = {
  appId: 'dev.startswithakshay.species',
  appName: 'Species',
  webDir: 'dist',
  backgroundColor: '#14161f',
  ios: { contentInset: 'never' },
  android: { backgroundColor: '#14161f' },
};

export default config;
