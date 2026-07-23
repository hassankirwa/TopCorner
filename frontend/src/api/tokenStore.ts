import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const KEY = 'topcorner.tokens';
const isWeb = Platform.OS === 'web';

/** Persisted auth tokens: SecureStore on native, localStorage on web. */
export async function getTokens(): Promise<Tokens | null> {
  const raw = isWeb
    ? globalThis.localStorage?.getItem(KEY)
    : await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Tokens;
  } catch {
    return null;
  }
}

export async function setTokens(tokens: Tokens): Promise<void> {
  const raw = JSON.stringify(tokens);
  if (isWeb) globalThis.localStorage?.setItem(KEY, raw);
  else await SecureStore.setItemAsync(KEY, raw);
}

export async function clearTokens(): Promise<void> {
  if (isWeb) globalThis.localStorage?.removeItem(KEY);
  else await SecureStore.deleteItemAsync(KEY);
}
