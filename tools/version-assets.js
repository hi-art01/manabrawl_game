// Content-based cache busting for the static GitHub Pages entry point.
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const indexPath = path.join(root, 'index.html');
const html = readFileSync(indexPath, 'utf8');
const updated = html.replace(/\b(src|href)="((?:js\/[^"?]+\.js|style\.css))(?:\?v=[^"]+)?"/g, (_, attribute, file) => {
    const source = readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
    return `${attribute}="${file}?v=${hash}"`;
});
if (process.argv.includes('--check')) {
    if (updated !== html) {
        console.error('Asset versions are stale. Run npm run build.');
        process.exitCode = 1;
    }
} else if (updated !== html) {
    writeFileSync(indexPath, updated);
    console.log('Updated asset versions in index.html.');
}
