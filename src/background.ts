const DB_NAME = 'forma-background';
const STORE = 'files';
const KEY = 'photo';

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

/** Cover-crops the chosen image to the current window ratio and returns a compact JPEG. */
export async function cropBackground(file: File): Promise<Blob> {
  if (!file.type || !file.type.startsWith('image/')) throw new Error('이미지 파일만 배경으로 쓸 수 있습니다.');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('이미지를 열지 못했습니다. 다른 사진을 선택해 주세요.'); }
  const ratio = Math.max(0.2, window.innerWidth / Math.max(1, window.innerHeight));
  let outW = Math.round(Math.min(2560, Math.max(1600, window.innerWidth * 2)));
  let outH = Math.round(outW / ratio);
  if (outH > 2560) { outH = 2560; outW = Math.round(outH * ratio); }
  const canvas = document.createElement('canvas');
  canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) { bitmap.close(); throw new Error('배경을 만들지 못했습니다.'); }
  const scale = Math.max(outW / bitmap.width, outH / bitmap.height);
  const sw = Math.min(bitmap.width, Math.round(outW / scale));
  const sh = Math.min(bitmap.height, Math.round(outH / scale));
  const sx = Math.round((bitmap.width - sw) / 2);
  const sy = Math.round((bitmap.height - sh) / 2);
  ctx.fillStyle = '#dbe8f2';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('배경을 만들지 못했습니다.')), 'image/jpeg', 0.9);
  });
}
