// Renders extension/icons/icon.svg to the PNG sizes Chrome uses.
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
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`
    );
    await page.screenshot({ path: path.join(dir, `icon${size}.png`), omitBackground: true });
  }
  await browser.close();
})();
