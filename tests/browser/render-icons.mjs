// Redraws the installed-app icons (icons/icon-192.png, icon-512.png, apple-touch-icon.png) from icons/icon.svg,
// so they always match the tab icon.
import { launchChrome, startSiteServer, SITE_FOLDER } from './helpers.mjs';
import { join } from 'node:path';

// iOS fills a see-through icon with black, so the Apple icon sits on the page's light background
const ICONS = [
  { file: 'icon-192.png', size: 192, background: 'transparent' },
  { file: 'icon-512.png', size: 512, background: 'transparent' },
  { file: 'apple-touch-icon.png', size: 180, background: '#e3e4e8', padding: 16 },
];

const server = await startSiteServer();
const browser = await launchChrome();
for (const { file, size, background, padding = 0 } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<!doctype html><style>html, body { margin: 0; background: ${background}; }
    img { display: block; width: ${size - 2 * padding}px; height: ${size - 2 * padding}px; margin: ${padding}px; }</style>
    <img src="${server.url}icons/icon.svg">`);
  await page.locator('img').evaluate((image) => image.decode());
  const outputPath = join(SITE_FOLDER, 'icons', file);
  await page.screenshot({ path: outputPath, omitBackground: background === 'transparent' });
  await page.close();
  console.log(`Saved ${outputPath}`);
}
await browser.close();
await server.close();
