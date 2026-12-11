import AsyncStorage from '@react-native-async-storage/async-storage';
import { PHOTO_PREFIX } from './storage';

/** Photo bytes (base64 JPEG) live under one key per photo; only the small metadata list is loaded at startup. */
export const savePhotoData = (id: string, base64: string) => AsyncStorage.setItem(PHOTO_PREFIX + id, base64);
export const loadPhotoData = (id: string) => AsyncStorage.getItem(PHOTO_PREFIX + id);
export const deletePhotoData = (id: string) => AsyncStorage.removeItem(PHOTO_PREFIX + id);
export const hasPhotoData = async (id: string) => (await AsyncStorage.getItem(PHOTO_PREFIX + id)) !== null;
