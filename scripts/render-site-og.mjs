// Render the site's link preview card to PNG.
//
//   node scripts/render-site-og.mjs                       the live card
//   node scripts/render-site-og.mjs <card.html> <out.png>  a draft or variant
//
// Writes public/og-image.jpg (siteCard in src/config.ts) at 1200x630 from
// diagrams/site-og.html. 1x and JPEG on purpose: the card is what every page
// without a card of its own unfurls with, and WhatsApp drops a preview image
// much past 300 KB, which the PNG of this card is. An out path ending in .png
// gets a PNG. Same Chromium lookup as the other render scripts.

import { chromium } from 'playwright-core';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function findChromium() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  try {
    const p = chromium.executablePath();
    if (p && existsSync(p)) return p;
  } catch {}
  for (const p of [
    '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium',
    '/usr/bin/chromium-browser', '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]) if (existsSync(p)) return p;
  throw new Error('No Chromium found. Set CHROME_PATH to a Chrome/Chromium binary.');
}

const html = resolve(process.argv[2] ?? 'diagrams/site-og.html');
const out = resolve(process.argv[3] ?? 'public/og-image.jpg');

const browser = await chromium.launch({ executablePath: findChromium() });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(html).href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
const jpeg = /\.jpe?g$/i.test(out);
await (await page.$('#card')).screenshot({ path: out, ...(jpeg ? { type: 'jpeg', quality: 86 } : {}) });
await browser.close();

console.log(`${out}  ${(statSync(out).size / 1024).toFixed(0)} KB`);
