const fs = require('node:fs');
const mark = fs.readFileSync('public/brand.svg', 'utf8');
for (const size of [72, 96, 128, 144, 152, 192, 384, 512]) {
  const svg = mark.replace('width="48" height="48"', `width="${size}" height="${size}"`)
    .replace('<path', '<rect width="48" height="48" fill="#0b0b11"/><path transform="translate(7.2,7.2) scale(.7)"');
  fs.writeFileSync(`public/icons/icon-${size}x${size}.svg`, svg);
}
