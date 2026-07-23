import Constants from 'expo-constants';

/**
 * Base URL of the NestJS API.
 *
 * On a device we can't use `localhost` (that's the phone), so by default we
 * reuse the LAN IP that Metro is already serving from — the API just runs on a
 * different port (3000). Override with EXPO_PUBLIC_API_URL when the API lives
 * elsewhere (staging, a tunnel, etc.).
 */
const API_PORT = 3000;

function metroHost(): string | undefined {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    // Expo Go / dev-client fallbacks
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost;
  return hostUri?.split(':')[0];
}

export const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ??
  (metroHost() ? `http://${metroHost()}:${API_PORT}` : `http://localhost:${API_PORT}`);

if (__DEV__) {
  // eslint-disable-next-line no-console
  console.log('[TopCorner] API base URL:', API_BASE_URL, '| metroHost:', metroHost());
}
