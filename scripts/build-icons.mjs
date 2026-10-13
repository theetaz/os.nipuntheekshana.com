import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const publicDirectory = new URL('../public/', import.meta.url);
const mascot = fileURLToPath(new URL('../src/assets/me/mascot.png', import.meta.url));

// The install icons sit the sticker mascot on the brand's yellow squircle so
// iOS and Android never fill the transparent corners with black.
const squircle = (size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect x="1" y="1" width="62" height="62" rx="14" fill="#FFC93C" stroke="#1B1530" stroke-width="2"/></svg>`);

for (const [filename, size, inset] of [
  ['favicon-32.png', 32, 0],
  ['apple-touch-icon.png', 180, 0.1],
  ['icon-192.png', 192, 0.1],
  ['icon-512.png', 512, 0.1],
]) {
  const inner = Math.round(size * (1 - 2 * inset));
  const face = await sharp(mascot).resize(inner, inner).png().toBuffer();
  const canvas = inset
    ? sharp(squircle(size)).resize(size, size)
    : sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  const offset = Math.round((size - inner) / 2);
  // The encoder adds no timestamp metadata, so reruns are byte-stable.
  await canvas.composite([{ input: face, left: offset, top: offset }])
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: true, quality: 90 })
    .toFile(fileURLToPath(new URL(filename, publicDirectory)));
  console.log(`${filename}: ${size} × ${size}`);
}
await rm(new URL('favicon.svg', publicDirectory), { force: true });
