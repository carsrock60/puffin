import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '..');
const workspaceRoot = path.resolve(webRoot, '..');
const publicDir = path.join(webRoot, 'public');
const iconsDir = path.join(publicDir, 'icons');
const sourceSvg = path.join(workspaceRoot, 'Puffin_Favicon.svg');

await mkdir(iconsDir, { recursive: true });

const svg = await readFile(sourceSvg);
await copyFile(sourceSvg, path.join(publicDir, 'Puffin_Favicon.svg'));
await copyFile(sourceSvg, path.join(publicDir, 'favicon.svg'));

const transparentIcons = [
  ['icon-16.png', 16],
  ['icon-32.png', 32],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
];

for (const [name, size] of transparentIcons) {
  await sharp(svg, { density: 384 })
    .resize(size, size, { fit: 'contain' })
    .png({ compressionLevel: 9 })
    .toFile(path.join(iconsDir, name));
}

// Apple touch icon gets an opaque warm-paper backdrop so it never composites on black.
await sharp({
  create: {
    width: 180,
    height: 180,
    channels: 4,
    background: { r: 250, g: 250, b: 250, alpha: 1 },
  },
})
  .composite([
    {
      input: await sharp(svg, { density: 384 }).resize(160, 160, { fit: 'contain' }).png().toBuffer(),
      top: 10,
      left: 10,
    },
  ])
  .png({ compressionLevel: 9 })
  .toFile(path.join(iconsDir, 'icon-180.png'));

// Maskable icon: full-bleed obsidian page tone with the mark inside the 80% safe zone.
await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 13, g: 14, b: 16, alpha: 1 },
  },
})
  .composite([
    {
      input: await sharp(svg, { density: 384 }).resize(400, 400, { fit: 'contain' }).png().toBuffer(),
      top: 56,
      left: 56,
    },
  ])
  .png({ compressionLevel: 9 })
  .toFile(path.join(iconsDir, 'icon-maskable-512.png'));

console.log('Generated favicon assets in', iconsDir);
