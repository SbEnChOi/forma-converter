import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, net, protocol } from 'electron';

/**
 * Local background gallery.
 * Reads pictures the user keeps in "사진\Forma-배경\<폴더>" and serves them through the
 * forma-bg:// scheme: `full/<id>` streams the ORIGINAL file byte-for-byte (no re-encode),
 * `thumb/<id>` serves a small cached WebP used only for the picker grid.
 * Nothing is bundled with the app, so artwork is never redistributed.
 */
export const SCHEME = 'forma-bg';
const IMAGE = /\.(?:jpe?g|png|webp|avif)$/i;
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif' };
// Picked by eye: open sky / water / sand leave room for the UI. Listed first, first one is the default.
const PREFERRED = ['Cloud-11_2026', 'Sunshine-and-the-Shade-바다_2024', 'Water_2026', 'Cloud-10_2025', 'Cloud-14_2026', 'Sea-Breeze_2026', 'Scooter_2026', 'Cloud-12_2026', 'Water-2_2026', 'Zzz_2026'];
// Where the subject sits, so `cover` keeps it in frame (CSS background-position).
const FOCUS = { 'Cloud-14_2026': 'center 70%', 'Cloud-16_2026': 'center 60%', 'Scooter_2026': 'center 62%', 'Sea-Breeze_2026': 'center 55%', 'Seashore_2026': 'center 70%', 'Pisces_2026': 'center 35%' };

export function registerGalleryScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
}

export function galleryRoot() {
  if (process.env.FORMA_GALLERY_DIR) return path.resolve(process.env.FORMA_GALLERY_DIR);
  return path.join(app.getPath('pictures'), 'Forma-배경');
}

function label(stem) {
  const m = stem.match(/^(.*?)[_ ](\d{4})$/);
  const title = (m ? m[1] : stem).replace(/[-_]+/g, ' ').trim();
  return m ? `${title} · ${m[2]}` : title;
}

let cache = null;

async function scan() {
  const root = galleryRoot();
  const items = [];
  let folders = [];
  try { folders = (await fs.readdir(root, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.')); }
  catch { return { root, items }; }
  const sharp = (await import('sharp')).default;
  for (const folder of folders) {
    let files = [];
    try { files = (await fs.readdir(path.join(root, folder.name))).filter(name => IMAGE.test(name)); } catch { continue; }
    for (const file of files) {
      const full = path.join(root, folder.name, file);
      try {
        const stat = await fs.stat(full);
        const meta = await sharp(full, { failOn: 'none' }).metadata();
        const width = meta.autoOrient?.width ?? meta.width, height = meta.autoOrient?.height ?? meta.height;
        if (!width || !height) continue;
        const stem = path.parse(file).name;
        items.push({ id: `${folder.name}/${file}`, artist: folder.name, name: label(stem), stem, width, height, size: stat.size, mtime: stat.mtimeMs, full, focus: FOCUS[stem] || 'center center', scene: /전시|exhibition|install/i.test(stem) });
      } catch { /* unreadable image: skip */ }
    }
  }
  const rank = (item) => { const i = PREFERRED.indexOf(item.stem); return i === -1 ? (item.scene ? 2000 : 1000) : i; };
  items.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko'));
  return { root, items };
}

export async function listGallery(force = false) {
  if (!cache || force) cache = await scan();
  return {
    root: cache.root,
    items: cache.items.map(({ full, mtime, stem, ...item }) => ({
      ...item,
      url: `${SCHEME}://full/${encodeURIComponent(item.id)}`,
      thumb: `${SCHEME}://thumb/${encodeURIComponent(item.id)}?v=${Math.round(mtime)}`,
    })),
  };
}

async function thumbnail(item) {
  const dir = path.join(app.getPath('userData'), 'gallery-thumbs');
  await fs.mkdir(dir, { recursive: true });
  const key = Buffer.from(`${item.id}|${item.mtime}|${item.size}`).toString('base64url').slice(0, 120);
  const file = path.join(dir, `${key}.webp`);
  try { await fs.access(file); return file; } catch {}
  const sharp = (await import('sharp')).default;
  await sharp(item.full, { failOn: 'none' }).rotate().resize({ width: 480, height: 360, fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toFile(file);
  return file;
}

export function handleGalleryProtocol() {
  protocol.handle(SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const id = decodeURIComponent(url.pathname.replace(/^\//, ''));
      if (!cache) await listGallery();
      const item = cache.items.find(entry => entry.id === id);
      if (!item) return new Response('not found', { status: 404 });
      if (url.hostname === 'thumb') {
        const file = await thumbnail(item);
        return new Response(await fs.readFile(file), { headers: { 'access-control-allow-origin': '*', 'content-type': 'image/webp', 'cache-control': 'max-age=31536000' } });
      }
      if (url.hostname === 'full') {
        // Original bytes, untouched.
        const response = await net.fetch(pathToFileURL(item.full).toString());
        return new Response(response.body, { headers: { 'access-control-allow-origin': '*', 'content-type': MIME[path.extname(item.full).toLowerCase()] || 'image/jpeg', 'content-length': String(item.size) } });
      }
      return new Response('bad request', { status: 400 });
    } catch (error) {
      return new Response(String(error?.message || error), { status: 500 });
    }
  });
}
