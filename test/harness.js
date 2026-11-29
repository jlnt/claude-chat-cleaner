// Shared by the end-to-end test and scripts/store-assets.js: loads the
// extension into headless Chromium with claude.ai fully mocked, so nothing
// here touches the network or needs an account.
//
// Needs Playwright with its "chromium" browser (set PLAYWRIGHT_DIR to its
// node_modules if it isn't resolvable from here).
'use strict';
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { createRequire } = require('module');

const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || __filename)('playwright');

const EXT = path.join(__dirname, '..', 'extension');
const DAY_MS = 86400000;
const uuid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const ORG = uuid(999999);
const CHATS_PATH = new RegExp(`^/api/organizations/${ORG}/chat_conversations(?:/(.+))?$`);

// A free local port, for the browser's debugging endpoint.
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// A bare DevTools-protocol client for the browser target.
async function connectToBrowser(port) {
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('cannot connect to the browser'));
  });
  const pending = new Map();
  let lastId = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const waiter = pending.get(msg.id);
    if (!waiter) return;
    pending.delete(msg.id);
    if (msg.error) waiter.reject(new Error(msg.error.message));
    else waiter.resolve(msg.result);
  };
  return {
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++lastId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      }),
    close: () => ws.close(),
  };
}

// Playwright cannot see inside the panel's closed shadow root, so anything
// that drives the panel uses a temporary copy of the extension with the root
// opened; nothing else differs.  Returns the copy's path.
function openShadowCopy() {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-cleaner-'));
  fs.cpSync(EXT, copy, { recursive: true });
  const file = path.join(copy, 'cleaner.js');
  const source = fs.readFileSync(file, 'utf8');
  if (!source.includes("mode: 'closed'")) throw new Error('closed shadow root not found');
  fs.writeFileSync(file, source.replace("mode: 'closed'", "mode: 'open'"));
  return copy;
}

/**
 * @param {object} o
 * @param {string} o.extDir Extension folder to load.
 * @param {object[]} o.chats Chats the mocked API serves.
 * @param {string} [o.orgName]
 * @param {string} [o.pageHtml] Body of the mocked claude.ai page.
 * @param {string} [o.csp] Content-Security-Policy of that page.
 * @param {boolean} [o.rateLimitFirstDelete] Answer the first DELETE with 429.
 * @param {object} [o.contextOptions] Extra Playwright context options.
 */
async function launch({
  extDir, chats, orgName = 'Test', pageHtml = '<html><body>mock claude.ai</body></html>',
  csp, rateLimitFirstDelete = false, contextOptions = {},
}) {
  const state = { deleted: [], foreign: [], rateLimitNext: rateLimitFirstDelete };
  const port = await freePort();
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [
      '--no-sandbox', `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`,
      // For clickToolbarButton() below.
      '--enable-unsafe-extension-debugging', `--remote-debugging-port=${port}`,
    ],
    ...contextOptions,
  });
  await context.route('**/*', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === 'https://example.com') {
      return route.fulfill({ contentType: 'text/html', body: 'another site' });
    }
    if (url.origin !== 'https://claude.ai') {
      state.foreign.push(req.url());
      return route.abort();
    }
    if (url.pathname === '/api/organizations') {
      return route.fulfill({ json: [{ uuid: ORG, name: orgName, capabilities: ['chat'] }] });
    }
    const m = url.pathname.match(CHATS_PATH);
    if (m && req.method() === 'GET') {
      // Serve smaller pages than requested, to exercise pagination.
      const offset = Number(url.searchParams.get('offset'));
      const live = chats.filter((c) => !state.deleted.includes(c.uuid));
      return route.fulfill({ json: live.slice(offset, offset + 50) });
    }
    if (m && req.method() === 'DELETE') {
      if (state.rateLimitNext) {
        state.rateLimitNext = false;
        return route.fulfill({ status: 429, headers: { 'retry-after': '1' }, body: '' });
      }
      state.deleted.push(m[1]);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({
      contentType: 'text/html',
      body: pageHtml,
      headers: csp ? { 'content-security-policy': csp } : {},
    });
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  // The worker target shows up before its script has run; a click in that
  // window would be lost.  Evaluating in it waits for the script.
  await worker.evaluate(() => chrome.runtime.id);
  const extensionId = new URL(worker.url()).host;
  const page = await context.newPage();

  // A real click on the toolbar button of the page's tab, as far as Chrome is
  // concerned: it is what grants activeTab.  Only a browser-level debugging
  // session may do this, and Playwright offers none for a persistent
  // context, hence this minimal second connection.
  const browserSession = await connectToBrowser(port);
  context.on('close', () => browserSession.close());
  const clickToolbarButton = async (onPage = page) => {
    const { targetInfos } = await browserSession.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tab = targetInfos.find((t) => t.url === onPage.url());
    await browserSession.send('Extensions.triggerAction', { id: extensionId, targetId: tab.targetId });
  };
  page.on('dialog', (d) => d.accept());
  return { context, page, state, clickToolbarButton, panel: page.locator('#claude-chat-cleaner') };
}

module.exports = { chromium, EXT, DAY_MS, uuid, openShadowCopy, launch };
