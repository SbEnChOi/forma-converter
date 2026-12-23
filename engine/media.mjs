import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import { audioBitrateValues, videoQualityValues } from './catalog.mjs';
import { checkCancelled, safeStem } from './files.mjs';

// shortcut: yt-dlp is fetched once from a pinned release, bump version and hash when YouTube changes break it.
const YTDLP_VERSION = '2026.12.12';
const YTDLP_SHA256 = '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6';
const YTDLP_URL = `https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp.exe`;
const VIDEO_HEIGHTS = { '360p': 360, '480p': 480, '720p': 720, '1080p': 1080 };

export function parseYoutubeUrl(value) {
  if (typeof value !== 'string') return null;
  let raw = value.trim();
  if (!raw || raw.length > 2000) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let url;
  try { url = new URL(raw); } catch { return null; }
  const host = url.hostname.toLowerCase();
  let id;
  if (/^(?:www\.)?youtu\.be$/.test(host)) id = url.pathname.split('/')[1];
  else if (/^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/.test(host)) {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else id = url.pathname.match(/^\/(?:shorts|live|embed|v)\/([\w-]+)/)?.[1];
  }
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  return { id, url: `https://www.youtube.com/watch?v=${id}` };
}

export function ffmpegBinary() {
  const binary = String(ffmpegStatic || '').replace('app.asar', 'app.asar.unpacked');
  if (!binary) throw new Error('영상 변환 도구를 찾지 못했습니다. Forma를 다시 설치해 주세요.');
  return binary;
}

function stopProcess(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
  else child.kill('SIGKILL');
}

function runTool(binary, args, { signal, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    const abort = () => stopProcess(child);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    const follow = (stream, keep) => {
      let pending = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => {
        pending += chunk;
        const lines = pending.split(/\r?\n/);
        pending = lines.pop() ?? '';
        for (const line of lines) { keep(line); onLine?.(line); }
      });
      stream.on('end', () => { if (pending) { keep(pending); onLine?.(pending); } });
    };
    follow(child.stdout, (line) => { if (stdout.length < 200000) stdout += `${line}\n`; });
    follow(child.stderr, (line) => { if (stderr.length < 200000) stderr += `${line}\n`; });
    child.once('error', (error) => { signal?.removeEventListener('abort', abort); reject(error); });
    child.once('close', (code) => {
      signal?.removeEventListener('abort', abort);
      if (signal?.aborted) reject(new DOMException('변환을 취소했습니다.', 'AbortError'));
      else resolve({ code, stdout, stderr });
    });
  });
}

export async function convertMp3(source, options, stage, signal, onProgress) {
  const bitrate = audioBitrateValues.includes(options.audioBitrate) ? options.audioBitrate : 192;
  const output = path.join(stage, `${safeStem(source)}.mp3`);
  onProgress?.(`MP3로 변환 중 · ${bitrate} kbps`);
  const { code, stderr } = await runTool(ffmpegBinary(), [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', source,
    '-vn', '-map', '0:a:0', '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`, '-id3v2_version', '3', '-f', 'mp3', output,
  ], { signal });
  if (code !== 0) {
    if (/matches no streams|does not contain any stream/i.test(stderr)) throw new Error('이 영상에는 소리가 없어 MP3로 바꿀 수 없습니다. 소리가 들어 있는 영상을 선택해 주세요.');
    throw new Error('MP3로 바꾸지 못했습니다. 원본에 재생할 수 있는 오디오가 있는지 확인해 주세요.');
  }
  return { paths: [output], warnings: [] };
}

async function ensureYtDlp(toolsDir, signal, onProgress) {
  if (process.env.FORMA_YTDLP) return process.env.FORMA_YTDLP;
  const base = toolsDir || process.env.FORMA_TOOLS_DIR || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Forma');
  const directory = path.join(base, 'tools');
  const target = path.join(directory, 'yt-dlp.exe');
  try { if ((await fs.stat(target)).size > 1000000) return target; } catch {}
  checkCancelled(signal);
  onProgress?.('YouTube 도구 준비 중');
  await fs.mkdir(directory, { recursive: true });
  let response;
  try { response = await fetch(YTDLP_URL, { signal }); }
  catch (error) { if (signal?.aborted) throw error; throw new Error('YouTube 도구를 내려받지 못했습니다. 인터넷 연결을 확인해 주세요.', { cause: error }); }
  if (!response.ok) throw new Error('YouTube 도구를 내려받지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== YTDLP_SHA256) throw new Error('YouTube 도구를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const temporary = `${target}.download`;
  await fs.writeFile(temporary, bytes);
  await fs.rename(temporary, target);
  return target;
}

export async function convertYoutube(url, format, options, stage, signal, onProgress, { toolsDir } = {}) {
  const link = parseYoutubeUrl(url);
  if (!link) throw new Error('YouTube 영상 링크를 확인해 주세요.');
  const quality = videoQualityValues.includes(options.videoQuality) ? options.videoQuality : '720p';
  const ytDlp = await ensureYtDlp(toolsDir, signal, onProgress);
  const audioOnly = format === 'mp3';
  const height = VIDEO_HEIGHTS[quality];
  // Prefer H.264 + AAC for player compatibility; fall back to the best streams under the chosen height.
  const selector = height
    ? `bv*[height<=${height}][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=${height}]+ba/b[height<=${height}]/bv*+ba/b`
    : 'bv*[vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b';
  const phase = audioOnly ? 'YouTube 오디오 받는 중' : 'YouTube 영상 받는 중';
  onProgress?.(phase);
  const { code, stderr } = await runTool(ytDlp, [
    '--ignore-config', '--no-playlist', '--newline', '--js-runtimes', 'node',
    ...(audioOnly ? ['-f', 'ba/b'] : ['-f', selector, '--merge-output-format', 'mp4', '--remux-video', 'mp4']),
    '--ffmpeg-location', path.dirname(ffmpegBinary()),
    '-o', path.join(stage, audioOnly ? '%(title).100s.%(ext)s' : '%(title)s.%(ext)s'), link.url,
  ], {
    signal,
    onLine: (line) => {
      const progress = line.match(/^\[download\]\s+([\d.]+)%/);
      if (progress) onProgress?.(`${phase} ${Math.min(100, Math.floor(Number(progress[1])))}%`);
      else if (line.startsWith('[Merger]') || line.startsWith('[VideoRemuxer]')) onProgress?.('MP4로 마무리 중');
    },
  });
  if (code !== 0) {
    if (/Sign in to confirm|not a bot|cookies/i.test(stderr)) throw new Error('YouTube가 이 컴퓨터의 요청을 막았습니다. 잠시 후 다시 시도하거나 다른 영상으로 확인해 주세요.');
    if (/Unsupported URL|is unavailable|Video unavailable|not available|Incomplete YouTube ID/i.test(stderr)) throw new Error('이 YouTube 영상을 받을 수 없습니다. 공개된 영상인지, 링크가 올바른지 확인해 주세요.');
    throw new Error(`YouTube 영상을 ${format.toUpperCase()}로 저장하지 못했습니다. 인터넷 연결과 링크를 확인해 주세요.`);
  }
  const downloaded = await fs.readdir(stage);
  if (audioOnly) {
    const track = downloaded.find((name) => /\.(m4a|webm|opus|mp4|ogg|aac)$/i.test(name));
    if (!track) throw new Error('YouTube 영상에서 오디오를 찾지 못했습니다. 다른 영상을 선택해 주세요.');
    checkCancelled(signal);
    return convertMp3(path.join(stage, track), options, stage, signal, onProgress);
  }
  const files = downloaded.filter((name) => /\.mp4$/i.test(name)).sort();
  if (!files.length) throw new Error('YouTube 영상에서 MP4 파일을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');
  return { paths: files.map((name) => path.join(stage, name)), warnings: [] };
}
