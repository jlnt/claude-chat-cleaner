// Renders extension/icons/icon.svg to the PNG sizes Chrome uses, and to the
// Chrome Web Store icon (store/icon-128.png): 96x96 artwork with 16px of
// transparent padding, as the store's image guidelines ask.
// Usage: node scripts/render-icons.js
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('../test/harness');

const dir = path.join(__dirname, '..', 'extension', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (file, size, padding = 0) => {
    const art = size - 2 * padding;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>*{margin:0}svg{display:block;width:${art}px;height:${art}px;margin:${padding}px}</style>${svg}`
    );
    await page.screenshot({ path: file, omitBackground: true });
  };
  for (const size of [16, 32, 48, 128]) {
    await render(path.join(dir, `icon${size}.png`), size);
  }
  await render(path.join(dir, '..', '..', 'store', 'icon-128.png'), 128, 16);
  await browser.close();
})();
