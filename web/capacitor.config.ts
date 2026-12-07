import type { CapacitorConfig } from '@capacitor/cli'

// The Android app loads the deployed Frequencies site so the website and the APK are
// always the same product on the same backend and accounts. Native plugins (share,
// files, status bar, back button, splash) are bridged into that page by Capacitor.
const SERVER_URL = process.env.FREQ_SERVER_URL || 'https://frequencies-music.onrender.com'

const config: CapacitorConfig = {
  appId: 'com.frequencies.music',
  appName: 'Frequencies',
  webDir: 'dist',
  server: {
    url: SERVER_URL,
    cleartext: false,
    errorPath: 'offline.html',
    allowNavigation: ['*.onrender.com', 'accounts.google.com', '*.youtube.com', '*.google.com'],
  },
  android: { backgroundColor: '#05070b', allowMixedContent: false },
  plugins: {
    SplashScreen: { launchShowDuration: 1500, backgroundColor: '#05070b', showSpinner: false, androidScaleType: 'CENTER_INSIDE', launchAutoHide: true },
    StatusBar: { style: 'DARK', backgroundColor: '#05070b', overlaysWebView: false },
  },
}
export default config
