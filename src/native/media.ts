// ============================================================================
// CosmoForge: Saving & sharing files
// Browser downloads on the web; gallery and share sheet through MediaPlugin on Android.
// ============================================================================

import { registerPlugin } from '@capacitor/core';
import { isNativeAndroid } from '../monetization/nativePlugins';

interface NativeMediaPlugin {
  begin(options: { filename: string }): Promise<void>;
  append(options: { filename: string; data: string }): Promise<void>;
  save(options: { filename: string; mimeType: string }): Promise<{ result: 'saved' | 'shared' }>;
  share(options: { text?: string; filename?: string; mimeType?: string }): Promise<{ result: 'shared' }>;
}

const NativeMedia = registerPlugin<NativeMediaPlugin>('MediaPlugin');

const CHUNK_BYTES = 768 * 1024;

export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(';'));
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function sendToNative(blob: Blob, filename: string): Promise<void> {
  await NativeMedia.begin({ filename });
  for (let start = 0; start < blob.size; start += CHUNK_BYTES) {
    const data = await blobToBase64(blob.slice(start, start + CHUNK_BYTES));
    await NativeMedia.append({ filename, data });
  }
}

/** Saves a file for the user. Resolves to how it was delivered; rejects if it could not be saved. */
export async function saveFile(blob: Blob, filename: string): Promise<'saved' | 'shared'> {
  if (isNativeAndroid()) {
    await sendToNative(blob, filename);
    const { result } = await NativeMedia.save({ filename, mimeType: blob.type.split(';')[0] });
    return result;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}

export function canShare(): boolean {
  return isNativeAndroid() || (typeof navigator !== 'undefined' && 'share' in navigator);
}

/** Opens the device share sheet. `text` already contains the link or code; `url` is for the web API. */
export async function shareUniverse(options: {
  title: string;
  text: string;
  url: string | null;
  image: Blob | null;
}): Promise<void> {
  if (isNativeAndroid()) {
    if (options.image) {
      const filename = 'cosmoforge-universe.png';
      await sendToNative(options.image, filename);
      await NativeMedia.share({ text: options.text, filename, mimeType: 'image/png' });
    } else {
      await NativeMedia.share({ text: options.text });
    }
    return;
  }
  await navigator.share({ title: options.title, text: options.text, url: options.url ?? undefined });
}
