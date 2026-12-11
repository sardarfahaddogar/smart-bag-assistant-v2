import * as ImagePicker from 'expo-image-picker';
import { ImageError, prepareBase64Image, PreparedImage } from '../logic/image';

export type PickResult =
  | { status: 'ok'; image: PreparedImage; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied'; canAskAgain: boolean; source: 'camera' | 'library' };

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read failed')));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

async function readUriAsBase64(uri: string): Promise<string> {
  const res = await fetch(uri);
  const blob = await res.blob();
  return blobToDataUrl(blob);
}

/**
 * Picker -> compressed JPEG -> base64. quality 0.6 keeps a 12 MP photo around 1–2 MB while text stays readable.
 * Throws ImageError for unusable images.
 */
export async function pickTimetableImage(source: 'camera' | 'library'): Promise<PickResult> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { status: 'denied', canAskAgain: perm.canAskAgain, source };
  } else {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return { status: 'denied', canAskAgain: perm.canAskAgain, source };
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.6,
    base64: true,
    exif: false,
  };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets || result.assets.length === 0) return { status: 'cancelled' };
  const asset = result.assets[0];
  let raw = asset.base64 ?? '';
  if (!raw) {
    try {
      raw = await readUriAsBase64(asset.uri);
    } catch {
      throw new ImageError('invalid', 'The selected picture could not be read. Try another one.');
    }
  }
  const image = prepareBase64Image(raw, asset.mimeType ?? null);
  return { status: 'ok', image, uri: asset.uri };
}
