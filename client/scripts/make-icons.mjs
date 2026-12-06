import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const publicDir = path.resolve(import.meta.dirname, '../public');
const svgBuffer = fs.readFileSync(path.join(publicDir, 'favicon.svg'));

const targets = [
  { name: 'favicon-32.png', size: 32 },
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
];

for (const { name, size } of targets) {
  await sharp(svgBuffer).resize(size, size).png().toFile(path.join(publicDir, name));
  console.log(`Generated ${name} (${size}x${size})`);
}
