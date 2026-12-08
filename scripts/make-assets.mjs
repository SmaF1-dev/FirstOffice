import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320);
  }
  const length = Buffer.alloc(4), hash = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  hash.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, body, hash]);
}

const size = 96;
const header = Buffer.alloc(13);
header.writeUInt32BE(size, 0);
header.writeUInt32BE(size, 4);
header.set([8, 6, 0, 0, 0], 8);
const pixels = Buffer.alloc(size * (size * 4 + 1));
let seed = 21745;
for (let y = 0; y < size; y += 1) {
  for (let x = 0; x < size; x += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = seed % 2 === 0 ? 59 : 240;
    const offset = y * (size * 4 + 1) + x * 4 + 1;
    pixels.set([tone, tone, tone, (seed >>> 24) % 53], offset);
  }
}
const paper = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
  chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);

const rate = 22050;
const duration = .28;
const samples = Math.floor(rate * duration);
const wav = Buffer.alloc(44 + samples * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i += 1) {
  const t = i / rate;
  const envelope = Math.min(1, t / .014) * (1 - t / duration) ** 2.4;
  const note = Math.sin(2 * Math.PI * 523.25 * t) + .36 * Math.sin(2 * Math.PI * 783.99 * t);
  wav.writeInt16LE(Math.floor(note * envelope * 9500), 44 + i * 2);
}

await mkdir('assets', { recursive: true });
await writeFile('assets/paper.png', paper);
await writeFile('assets/confirm.wav', wav);
