import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mindloop.app',
  appName: 'MindLoop',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  backgroundColor: '#090909',
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#090909',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#090909',
      overlaysWebView: false,
    },
  },
};

export default config;
