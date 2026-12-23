import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { convertFile } from '../engine/convert.mjs';
import { getFormatInfo, normalizeOptions } from '../engine/catalog.mjs';
import { ffmpegBinary, parseYoutubeUrl } from '../engine/media.mjs';
import { createSilentVideoFixture, createVideoFixture } from './fixtures.mjs';

let directory, video;
before(async () => {
  await fs.mkdir(path.resolve('output'), { recursive: true });
  directory = await fs.mkdtemp(path.resolve('output/media-check-'));
  video = await createVideoFixture(path.join(directory, '짧은 영상.mp4'));
});

const run = (input) => convertFile({ format: 'mp3', options: {}, destination: path.join(directory, '변환 결과'), ...input });

function inspect(file) {
  return new Promise((resolve) => {
    const child = spawn(ffmpegBinary(), ['-hide_banner', '-i', file], { windowsHide: true });
    let text = '';
    child.stderr.on('data', (chunk) => { text += chunk; });
    child.once('close', () => resolve(text));
  });
}

test('YouTube links are normalized and non-video links are rejected', () => {
  const expected = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
  for (const value of [
    'https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PL123',
    'youtu.be/jNQXAC9IVRw?t=5',
    'https://m.youtube.com/shorts/jNQXAC9IVRw',
    'https://www.youtube.com/live/jNQXAC9IVRw',
    'https://music.youtube.com/watch?v=jNQXAC9IVRw',
    '  https://www.youtube.com/watch?v=jNQXAC9IVRw  ',
  ]) assert.deepEqual(parseYoutubeUrl(value), { id: 'jNQXAC9IVRw', url: expected }, value);
  for (const value of [
    'https://vimeo.com/123456', 'https://www.youtube.com/playlist?list=PL123', 'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com.evil.example/watch?v=jNQXAC9IVRw', 'not a link', '', null, `https://youtu.be/${'a'.repeat(2000)}`,
  ]) assert.equal(parseYoutubeUrl(value), null, String(value));
});

test('MP4 input offers MP3 and validates audio and video quality choices', () => {
  const info = getFormatInfo('영상.mp4');
  assert.equal(info.category, 'video');
  assert.deepEqual(info.outputs, ['mp3']);
  assert.equal(info.defaultOutput, 'mp3');
  assert.deepEqual(normalizeOptions({ audioBitrate: 320, videoQuality: '1080p' }), { audioBitrate: 320, videoQuality: '1080p' });
  assert.throws(() => normalizeOptions({ audioBitrate: 96 }), /음질/);
  assert.throws(() => normalizeOptions({ videoQuality: '8k' }), /화질/);
});

test('MP4 converts to a real MP3 at the chosen bitrate', async () => {
  const low = await run({ source: video, options: { audioBitrate: 128 } });
  const high = await run({ source: video, options: { audioBitrate: 320 } });
  assert.equal(path.extname(low.paths[0]), '.mp3');
  const lowInfo = await inspect(low.paths[0]);
  assert.match(lowInfo, /Audio: mp3/);
  assert.match(lowInfo, /128 kb\/s/);
  assert.match(await inspect(high.paths[0]), /320 kb\/s/);
  assert.ok((await fs.stat(high.paths[0])).size > (await fs.stat(low.paths[0])).size * 1.5);
  const header = (await fs.readFile(low.paths[0])).subarray(0, 3);
  assert.ok(header.toString('latin1') === 'ID3' || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0), 'output must contain MP3 frames');
  const original = await fs.readFile(video);
  assert.ok((await fs.stat(video)).size === original.length, 'source video must stay unchanged');
});

test('a silent MP4 fails with a clear Korean message', async () => {
  const silent = await createSilentVideoFixture(path.join(directory, '소리 없는 영상.mp4'));
  await assert.rejects(run({ source: silent }), /소리가 없어/);
});

test('YouTube link converts directly to MP3 at the selected bitrate without saving a video', {
  skip: !process.env.FORMA_YTDLP || !process.env.FORMA_YTDLP_TEST_URL,
  timeout: 240000,
}, async () => {
  const destination = path.join(directory, '유튜브 음원');
  const result = await run({ url: process.env.FORMA_YTDLP_TEST_URL, options: { audioBitrate: 320 }, destination });
  assert.equal(result.paths.length, 1);
  const [file] = result.paths;
  assert.equal(path.extname(file), '.mp3');
  assert.deepEqual(await fs.readdir(destination), [path.basename(file)]);
  const info = await inspect(file);
  assert.match(info, /Audio: mp3.*320 kb\/s/);
  assert.doesNotMatch(info, /Video:/);
});

test('YouTube link downloads a real MP4 with the selected quality', {
  skip: !process.env.FORMA_YTDLP || !process.env.FORMA_YTDLP_TEST_URL ? 'set FORMA_YTDLP and FORMA_YTDLP_TEST_URL to run the real YouTube check' : false,
  timeout: 240000,
}, async () => {
  const result = await convertFile({
    url: process.env.FORMA_YTDLP_TEST_URL, format: 'mp4', options: { videoQuality: '360p' },
    destination: path.join(directory, '유튜브 결과'), toolsDir: path.join(directory, 'tools'),
  });
  assert.equal(path.extname(result.paths[0]), '.mp4');
  const info = await inspect(result.paths[0]);
  const videoLine = info.split('\n').find((line) => line.includes('Video:'));
  assert.match(videoLine || '', /Video: h264/);
  const size = (videoLine || '').match(/(\d{2,5})x(\d{2,5})/);
  assert.ok(size && Number(size[2]) <= 360, `height must respect the 360p choice: ${videoLine}`);
  assert.match(info, /Audio: aac/);
  const audio = await run({ source: result.paths[0], options: { audioBitrate: 192 } });
  assert.match(await inspect(audio.paths[0]), /Audio: mp3.*192 kb\/s/);
});
