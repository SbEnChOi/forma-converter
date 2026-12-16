import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';
import { audioBitrateValues, videoQualityValues } from './catalog.mjs';
import { checkCancelled, safeStem } from './files.mjs';

// YouTube changes often: fetch the latest official yt-dlp release and verify it against the release's SHA2-256SUMS.
const YTDLP_LATEST = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const YTDLP_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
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
    if (/matches no streams|does not contain any stream/i.test(stderr)) throw new Error('이 MP4에는 소리가 없어 MP3로 바꿀 수 없습니다. 소리가 들어 있는 영상을 선택해 주세요.');
    throw new Error('MP3로 바꾸지 못했습니다. MP4 파일이 정상적으로 열리는지 확인해 주세요.');
  }
  return { paths: [output], warnings: [] };
}

async function downloadYtDlp(directory, signal) {
  await fs.mkdir(directory, { recursive: true });
  const sumsResponse = await fetch(`${YTDLP_LATEST}/SHA2-256SUMS`, { signal });
  if (!sumsResponse.ok) throw new Error('YouTube 도구를 내려받지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const entry = (await sumsResponse.text()).split('\n').map((line) => line.trim()).find((line) => /\byt-dlp\.exe$/.test(line));
  const expected = entry?.split(/\s+/)[0]?.toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected || '')) throw new Error('YouTube 도구를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const response = await fetch(`${YTDLP_LATEST}/yt-dlp.exe`, { signal });
  if (!response.ok) throw new Error('YouTube 도구를 내려받지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('YouTube 도구를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const temporary = path.join(directory, 'yt-dlp.exe.download');
  await fs.writeFile(temporary, bytes);
  await fs.rename(temporary, path.join(directory, 'yt-dlp.exe'));
}

async function ensureYtDlp(toolsDir, signal, onProgress, { refresh = false } = {}) {
  if (process.env.FORMA_YTDLP) return { path: process.env.FORMA_YTDLP, updated: false };
  const base = toolsDir || process.env.FORMA_TOOLS_DIR || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Forma');
  const directory = path.join(base, 'tools');
  const target = path.join(directory, 'yt-dlp.exe');
  const cached = await fs.stat(target).catch(() => null);
  if (cached && cached.size > 1000000 && !refresh && Date.now() - cached.mtimeMs < YTDLP_MAX_AGE) return { path: target, updated: false };
  checkCancelled(signal);
  onProgress?.(cached ? 'YouTube 도구 새 버전 확인 중' : 'YouTube 도구 준비 중');
  try {
    await downloadYtDlp(directory, signal);
    return { path: target, updated: true };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (cached && cached.size > 1000000) return { path: target, updated: false };
    if (/[가-힣]/.test(String(error.message))) throw error;
    throw new Error('YouTube 도구를 내려받지 못했습니다. 인터넷 연결을 확인해 주세요.', { cause: error });
  }
}

export async function convertYoutube(url, options, stage, signal, onProgress, { toolsDir } = {}) {
  const link = parseYoutubeUrl(url);
  if (!link) throw new Error('YouTube 영상 링크를 확인해 주세요.');
  const quality = videoQualityValues.includes(options.videoQuality) ? options.videoQuality : '720p';
  const cookieFile = options.cookiesFile || null;
  if (cookieFile) {
    const stat = await fs.stat(cookieFile).catch(() => null);
    if (!stat?.isFile() || stat.size === 0) throw new Error('로그인 쿠키 파일을 찾지 못했습니다. 파일을 다시 선택해 주세요.');
  }
  let tool = await ensureYtDlp(toolsDir, signal, onProgress);
  const ffmpeg = ffmpegBinary();
  const height = VIDEO_HEIGHTS[quality];
  // Prefer H.264 + AAC for player compatibility; fall back to the best streams under the chosen height.
  const selector = height
    ? `bv*[height<=${height}][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=${height}]+ba/b[height<=${height}]/bv*+ba/b`
    : 'bv*[vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b';
  const args = [
    '--no-playlist', '--newline', '--js-runtimes', 'node',
    ...(cookieFile ? ['--cookies', cookieFile] : []),
    '-f', selector, '--merge-output-format', 'mp4', '--remux-video', 'mp4', '--ffmpeg-location', path.dirname(ffmpeg),
    '-o', path.join(stage, '%(title)s.%(ext)s'), link.url,
  ];
  onProgress?.('YouTube 영상 받는 중');
  const runDownload = () => runTool(tool.path, args, {
    signal,
    onLine: (line) => {
      const progress = line.match(/^\[download\]\s+([\d.]+)%/);
      if (progress) onProgress?.(`YouTube 영상 받는 중 ${Math.min(100, Math.floor(Number(progress[1])))}%`);
      else if (line.startsWith('[Merger]') || line.startsWith('[VideoRemuxer]')) onProgress?.('MP4로 마무리 중');
    },
  });
  let result = await runDownload();
  if (result.code !== 0 && !signal?.aborted && !process.env.FORMA_YTDLP) {
    // YouTube may have changed: fetch the newest yt-dlp once and retry.
    const refreshed = await ensureYtDlp(toolsDir, signal, onProgress, { refresh: true }).catch(() => null);
    if (refreshed?.updated) { tool = refreshed; onProgress?.('YouTube 도구를 새로 받아 다시 시도 중'); result = await runDownload(); }
  }
  if (result.code !== 0) {
    const { stderr } = result;
    if (/does not look like a Netscape format cookies file/i.test(stderr)) throw new Error('로그인 쿠키 파일을 읽지 못했습니다. Netscape 형식의 cookies.txt인지 확인해 주세요.');
    if (/Sign in to confirm|not a bot|login required|use --cookies|age.?restrict|members.?only|private video|confirm your age/i.test(stderr)) {
      throw new Error(cookieFile
        ? '로그인 쿠키로도 이 영상을 받을 수 없습니다. 브라우저에서 YouTube에 다시 로그인한 뒤 새 cookies.txt로 시도해 주세요.'
        : '로그인이 필요한 영상입니다. 변환 설정에서 ‘로그인 쿠키 파일’(cookies.txt)을 골라 다시 시도해 주세요.');
    }
    if (/Unsupported URL|is unavailable|Video unavailable|not available|Incomplete YouTube ID/i.test(stderr)) throw new Error('이 YouTube 영상을 받을 수 없습니다. 공개된 영상인지, 링크가 올바른지 확인해 주세요.');
    throw new Error('YouTube 영상을 MP4로 저장하지 못했습니다. 인터넷 연결과 링크를 확인해 주세요.');
  }
  const files = (await fs.readdir(stage)).filter((name) => /\.mp4$/i.test(name)).sort();
  if (!files.length) throw new Error('YouTube 영상에서 MP4 파일을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');
  return { paths: files.map((name) => path.join(stage, name)), warnings: [] };
}
