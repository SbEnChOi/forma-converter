const DB_NAME = 'forma-background';
const STORE = 'files';
const KEY = 'photo';
/** Longest edge the background is resampled to. Above this the gain is invisible even on 4K displays. */
const MAX_EDGE = 5120;

export interface BackgroundResult {
  blob: Blob;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  /** True when the uploaded photo has fewer pixels than the window's physical size. */
  lowRes: boolean;
  /** True when the original file was kept untouched (aspect already matches the window). */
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

function targetSize(): { width: number; height: number } {
  const ratio = Math.max(0.2, window.innerWidth / Math.max(1, window.innerHeight));
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  // Cover the current window at its physical resolution, with headroom for resizing and the slow drift.
  let width = Math.round(Math.min(MAX_EDGE, Math.max(1920, window.innerWidth * Math.max(2, dpr) * 1.25)));
  let height = Math.round(width / ratio);
  if (height > MAX_EDGE) { height = MAX_EDGE; width = Math.round(height * ratio); }
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

async function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Fits the chosen picture to the window ratio without losing quality:
 * - keeps the original file untouched when its aspect already matches,
 * - otherwise cover-crops at the display's physical resolution (up to 5120px, WebP 0.95),
 * - resamples through the browser's high-quality scaler (or stepped canvases as fallback),
 * - reports when the source itself is too small, so the app can tell the user why it looks soft.
 */
export async function cropBackground(file: File): Promise<BackgroundResult> {
  if (!file.type || !file.type.startsWith('image/')) throw new Error('이미지 파일만 배경으로 쓸 수 있습니다.');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('이미지를 열지 못했습니다. 다른 사진을 선택해 주세요.'); }
  const sw = bitmap.width, sh = bitmap.height;
  const ratio = Math.max(0.2, window.innerWidth / Math.max(1, window.innerHeight));
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const neededW = window.innerWidth * dpr;
  const srcRatio = sw / sh;
  const aspectMatches = Math.abs(srcRatio - ratio) / ratio < 0.012;
  const keepableType = file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';
  if (aspectMatches && keepableType && sw <= MAX_EDGE && sh <= MAX_EDGE && sw >= Math.min(neededW, 1920) && file.size <= 40 * 1024 * 1024) {
    bitmap.close();
    return { blob: file, width: sw, height: sh, sourceWidth: sw, sourceHeight: sh, lowRes: sw < neededW * 1.05, original: true };
  }

  let cw: number, ch: number;
  if (srcRatio > ratio) { ch = sh; cw = sh * ratio; } else { cw = sw; ch = sw / ratio; }
  const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
  const { width: TW, height: TH } = targetSize();
  const canvas = document.createElement('canvas');
  canvas.width = TW; canvas.height = TH;
  const ctx = canvas.getContext('2d');
  if (!ctx) { bitmap.close(); throw new Error('배경을 만들지 못했습니다.'); }
  ctx.fillStyle = '#dbe8f2';
  ctx.fillRect(0, 0, TW, TH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let drawn = false;
  try {
    // Chromium's high-quality resampler (closer to Lanczos than a single drawImage).
    const resized = await createImageBitmap(bitmap, sx, sy, cw, ch, { resizeWidth: TW, resizeHeight: TH, resizeQuality: 'high' });
    ctx.drawImage(resized, 0, 0);
    resized.close();
    drawn = true;
  } catch { /* fall through to canvas resampling */ }

  if (!drawn) {
    let current = document.createElement('canvas');
    current.width = Math.max(1, Math.round(cw));
    current.height = Math.max(1, Math.round(ch));
    current.getContext('2d')!.drawImage(bitmap, sx, sy, cw, ch, 0, 0, current.width, current.height);
    if (cw > TW * 1.25) {
      // Halve repeatedly before the last pass so edges stay crisp instead of aliasing.
      while (current.width > TW * 1.6) {
        const next = document.createElement('canvas');
        next.width = Math.max(TW, Math.round(current.width / 1.6));
        next.height = Math.max(TH, Math.round(current.height / 1.6));
        const nc = next.getContext('2d')!;
        nc.imageSmoothingQuality = 'high';
        nc.drawImage(current, 0, 0, next.width, next.height);
        current = next;
      }
    } else if (cw < TW) {
      // Gentle stepped upscaling (max 1.5× a step) for small photos.
      while (current.width * 1.5 < TW) {
        const next = document.createElement('canvas');
        next.width = Math.round(current.width * 1.5);
        next.height = Math.round(current.height * 1.5);
        const nc = next.getContext('2d')!;
        nc.imageSmoothingQuality = 'high';
        nc.drawImage(current, 0, 0, next.width, next.height);
        current = next;
      }
    }
    ctx.drawImage(current, 0, 0, current.width, current.height, 0, 0, TW, TH);
  }
  bitmap.close();

  let blob = await toBlob(canvas, 'image/webp', 0.95);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.94);
  if (!blob) throw new Error('배경을 만들지 못했습니다.');
  return { blob, width: TW, height: TH, sourceWidth: sw, sourceHeight: sh, lowRes: cw < neededW * 1.05, original: false };
}
