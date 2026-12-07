const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const png2icons = require('png2icons');

const clientRoot = path.join(__dirname, '..');
const logoPath = path.join(clientRoot, 'public', 'thira-logo.png');
const outDir = path.join(clientRoot, 'build', 'icons');

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  // Crop the official artwork, never redraw the TA monogram or include its wordmark.
  const symbol = await sharp(logoPath)
    .extract({ left: 14, top: 10, width: 68, height: 75 })
    .png().toBuffer();
  await fs.promises.writeFile(path.join(clientRoot, 'public', 'thira-symbol.png'), symbol);

  const trayPng = await sharp(symbol).resize(128, 128, { fit: 'contain', background: '#ffffff' }).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'tray.png'), trayPng);

  // A white rounded application tile retains the exact blue/white official artwork.
  const mark = await sharp(symbol).resize(720, 720, { fit: 'contain', background: '#ffffff' }).png().toBuffer();
  const tile = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#ffffff' } })
    .composite([{ input: mark, gravity: 'centre' }, {
      input: Buffer.from('<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><rect width="1024" height="1024" rx="224" fill="white"/></svg>'),
      blend: 'dest-in',
    }]).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'icon-1024.png'), tile);
  const icon512 = await sharp(tile).resize(512, 512).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'icon.png'), icon512);
  fs.writeFileSync(path.join(clientRoot, 'resources', 'icon.png'), icon512);
  const ico = png2icons.createICO(tile, png2icons.BICUBIC, false, true);
  const icns = png2icons.createICNS(tile, png2icons.BICUBIC, false, true);
  if (!ico || !icns) throw new Error('Application icon generation failed');
  fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);
  fs.writeFileSync(path.join(outDir, 'icon.icns'), icns);
  console.log('Official THIRA logo → symbol, Windows/macOS application icons');
}
main().catch((error) => { console.error(error); process.exit(1); });
