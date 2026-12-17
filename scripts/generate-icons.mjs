import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { startupScreens } from './icon-sizes.mjs';

const iconPath = name => fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url));
const source = iconPath('logo-mj.svg');
const background = '#24272a';

for (const size of [192, 512]) {
  await sharp(source).resize(size, size).png().toFile(iconPath(`icon-${size}.png`));
}
for (const [name, size, markSize] of [['apple-touch-icon', 180, 165], ['icon-maskable-512', 512, 400]]) {
  const mark = await sharp(source).resize(markSize, markSize).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background } })
    .composite([{ input: mark, gravity: 'centre' }]).png().toFile(iconPath(`${name}.png`));
}
for (const { width, height } of startupScreens) {
  const mark = await sharp(source).resize(Math.round(width * 0.32)).toBuffer();
  await sharp({ create: { width, height, channels: 3, background } })
    .composite([{ input: mark, gravity: 'centre' }]).png({ palette: true })
    .toFile(iconPath(`splash-${width}x${height}.png`));
}
