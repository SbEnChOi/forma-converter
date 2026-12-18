const DB_NAME = 'forma-background';
const STORE = 'files';
const KEY = 'photo';
/** Files above this are re-encoded once (still at very high quality) to keep IndexedDB light. */
const MAX_KEEP_BYTES = 60 * 1024 * 1024;
const MAX_EDGE = 8192;

export interface BackgroundResult {
  blob: Blob;
  width: number;
  height: number;
  /** True when the picture must be enlarged to cover the screen, so it may look soft. */
  lowRes: boolean;
  /** True when the original file is stored untouched (byte-for-byte). */
  original: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('배경 저장소를 열지 못했습니다.'));
  });
}

export async function loadBackground(): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      request.onsuccess = () => { db.close(); resolve(request.result instanceof Blob ? request.result : null); };
      request.onerror = () => { db.close(); resolve(null); };
    });
  } catch { return null; }
}

export async function storeBackground(blob: Blob | null): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    if (blob) tx.objectStore(STORE).put(blob, KEY); else tx.objectStore(STORE).delete(KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error('배경을 저장하지 못했습니다.')); };
  });
}

/**
 * How much a picture must be enlarged to cover the largest window this screen can show
 * (maximized, physical pixels). Above ~1.1 the picture starts to look soft.
 */
export function coverScale(width: number, height: number): number {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const w = Math.max(window.innerWidth, window.screen?.availWidth || 0) * dpr;
  const h = Math.max(window.innerHeight, window.screen?.availHeight || 0) * dpr;
  return Math.max(w / Math.max(1, width), h / Math.max(1, height));
}

async function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Keeps the picture at full quality:
 * - JPG/PNG/WebP/AVIF are stored untouched (no crop, no re-compression). The screen fits it with CSS `cover`,
 *   so it stays sharp at any window size or aspect.
 * - Only GIF/BMP or files over 60 MB are re-encoded once (WebP 0.97, up to 8192px).
 */
export async function cropBackground(file: File): Promise<BackgroundResult> {
  if (!file.type || !file.type.startsWith('image/')) throw new Error('이미지 파일만 배경으로 쓸 수 있습니다.');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('이미지를 열지 못했습니다. 다른 사진을 선택해 주세요.'); }
  const sw = bitmap.width, sh = bitmap.height;
  const keepable = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type);
  if (keepable && file.size <= MAX_KEEP_BYTES) {
    bitmap.close();
    return { blob: file, width: sw, height: sh, lowRes: coverScale(sw, sh) > 1.1, original: true };
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(sw, sh));
  const width = Math.max(1, Math.round(sw * scale)), height = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) { bitmap.close(); throw new Error('배경을 만들지 못했습니다.'); }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (scale < 1) {
    try {
      const resized = await createImageBitmap(bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
      ctx.drawImage(resized, 0, 0); resized.close();
    } catch { ctx.drawImage(bitmap, 0, 0, width, height); }
  } else ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  let blob = await toBlob(canvas, 'image/webp', 0.97);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/png', 1);
  if (!blob) throw new Error('배경을 만들지 못했습니다.');
  return { blob, width, height, lowRes: coverScale(width, height) > 1.1, original: false };
}
