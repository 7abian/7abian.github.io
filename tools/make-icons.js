#!/usr/bin/env node
// 从 favicon.svg 生成 PWA 图标（192/512 + maskable）
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const BG = '#0f0c29';
const ICONS = [
  { size: 192, name: 'icon-192.png' },
  { size: 512, name: 'icon-512.png' },
  { size: 512, name: 'icon-maskable-512.png' }
];

(async () => {
  for (const { size, name } of ICONS) {
    const logoSize = Math.round(size * 0.7);
    const logo = await sharp(path.join(ROOT, 'favicon.svg'))
      .resize(logoSize, logoSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
      .composite([{ input: logo, gravity: 'center' }])
      .png()
      .toFile(path.join(ROOT, 'images', name));
    console.log(`✅ images/${name}`);
  }
})();
