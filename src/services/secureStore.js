import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { STORAGE_KEYS } from '../constants/app';

export async function getOrCreateDeviceSalt() {
  const existing = await SecureStore.getItemAsync(STORAGE_KEYS.DEVICE_SALT);
  if (existing) return existing;

  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(STORAGE_KEYS.DEVICE_SALT, salt);
  return salt;
}
