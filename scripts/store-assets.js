// Renders the Chrome Web Store images into store/: screenshots of the real
// panel (1280x800) on a neutral mock page, and the small promo tile (440x280).
//
// Usage: node scripts/store-assets.js
// Needs Playwright (see test/harness.js).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium, EXT, DAY_MS, uuid, openShadowCopy, launch } = require('../test/harness');

const outDir = path.join(__dirname, '..', 'store');
fs.mkdirSync(outDir, { recursive: true });

const icon = `data:image/png;base64,${fs
  .readFileSync(path.join(EXT, 'icons', 'icon128.png'))
  .toString('base64')}`;

const STYLE = `
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body { margin: 0; font-family: system-ui, sans-serif; color: #f3efe4; overflow: hidden;
    background: radial-gradient(circle at 25% 30%, #3d4d6b, #1d2536 80%); }
  .pitch { position: absolute; left: 44px; top: 0; bottom: 0; width: 330px;
    display: flex; flex-direction: column; justify-content: center; gap: 14px; }
  .pitch img { width: 84px; height: 84px; }
  h1 { margin: 0; font-size: 32px; line-height: 1.15; }
  p { margin: 0; font-size: 16px; line-height: 1.45; color: #c9d1e3; }
  b { color: #f2b84b; }
`;

const pitch = (lines) => `<html><head><style>${STYLE}</style></head><body>
  <div class="pitch"><img src="${icon}" alt=""><h1>Claude Chat Cleaner</h1>
  ${lines.map((l) => `<p>${l}</p>`).join('')}</div></body></html>`;

// [title, days since last activity, pinned]
const SAMPLE = [
  ['Trip ideas for spring', 2], ['Refactor the billing module', 5],
  ['Reading list', 9, true], ['Sourdough troubleshooting', 12],
  ['Cover letter draft', 34], ['Explain Rust lifetimes', 37],
  ['Recipe: weeknight curry', 41], ['Meeting notes summary', 48],
  ['Regex for log parsing', 52], ['Tax questions', 55, true],
  ['Birthday gift ideas', 63], ['SQL query optimisation', 71],
  ['Translate email to French', 78], ['Bike maintenance checklist', 86],
  ['Book club discussion questions', 97], ['Docker compose networking', 104],
  ['Garden planting schedule', 118], ['Résumé bullet points', 131],
  ['Unit conversion script', 149], ['Name ideas for the cat', 163],
];

async function screenshots() {
  const now = Date.now();
  const chats = SAMPLE.map(([name, age, pinned], i) => ({
    uuid: uuid(i), name, updated_at: new Date(now - age * DAY_MS - 3600000).toISOString(),
    is_starred: Boolean(pinned),
  }));
  const copy = openShadowCopy();
  const { context, page, panel, clickToolbarButton } = await launch({
    extDir: copy,
    chats,
    orgName: 'Personal',
    pageHtml: pitch([
      'Bulk-delete old chats on claude.ai.',
      '<b>Pinned chats are always kept.</b> Preview first, untick anything you want to keep, then delete.',
    ]),
    // An 800x500 page at 1.6x: 1280x800 screenshots, at a readable size.
    contextOptions: { viewport: { width: 800, height: 500 }, deviceScaleFactor: 1.6 },
  });
  try {
    await page.goto('https://claude.ai/');
    await clickToolbarButton();
    await panel.waitFor({ state: 'attached' });
    await panel.getByText('Preview').click();
    await panel.locator('.item').first().waitFor();
    await page.screenshot({ path: path.join(outDir, 'screenshot-1-preview.png') });
    console.log('store/screenshot-1-preview.png');

    for (const name of ['Cover letter draft', 'Garden planting schedule', 'Résumé bullet points']) {
      await panel.locator('.item', { hasText: name }).locator('input').uncheck();
    }
    await panel.locator('button.danger').click();
    await panel.getByText(/Deleted \d+ chats/).waitFor({ timeout: 60000 });
    await page.screenshot({ path: path.join(outDir, 'screenshot-2-deleted.png') });
    console.log('store/screenshot-2-deleted.png');
  } finally {
    await context.close();
    fs.rmSync(copy, { recursive: true, force: true });
  }
}

async function promoTile() {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 440, height: 280 } });
  await page.setContent(`<html><head><style>${STYLE}
    .tile { height: 100%; display: flex; align-items: center; gap: 22px; padding: 0 34px; }
    .tile img { width: 104px; height: 104px; flex: none; }
    h1 { font-size: 27px; } p { font-size: 14px; margin-top: 8px; }
  </style></head><body><div class="tile"><img src="${icon}" alt="">
    <div><h1>Claude Chat Cleaner</h1><p>Bulk-delete old chats.<br>Pinned chats are kept.</p></div>
  </div></body></html>`);
  await page.screenshot({ path: path.join(outDir, 'promo-small-440x280.png') });
  console.log('store/promo-small-440x280.png');
  await browser.close();
}

(async () => {
  await screenshots();
  await promoTile();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
