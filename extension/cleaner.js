/*
 * Claude Chat Cleaner — injected by background.js into the top frame of a
 * claude.ai tab when the toolbar button is clicked. It is self-contained, so
 * it can also be pasted into the developer console of a claude.ai tab (the
 * isolation notes below then do not apply).
 *
 * Security notes
 *  - Runs in the extension's isolated world: page scripts cannot read, call or
 *    patch anything here (fetch, confirm, etc. are the browser's originals).
 *  - Talks only to same-origin /api paths on claude.ai, using the tab's own
 *    session. Reads no cookie except the non-secret "lastActiveOrg" id, stores
 *    nothing, and sends nothing anywhere else.
 *  - The panel lives in a closed shadow root, and buttons ignore synthetic
 *    (script-generated) events, so the page cannot press Delete for you.
 *  - Ids received from the server are validated before being put in a URL.
 *  - No innerHTML / eval: all DOM is built with createElement + textContent.
 *
 * Endpoints used (private, undocumented, may change):
 *   GET    /api/organizations
 *   GET    /api/organizations/{org}/chat_conversations?limit=&offset=
 *   DELETE /api/organizations/{org}/chat_conversations/{uuid}
 */
(() => {
  'use strict';

  const PANEL_ID = 'claude-chat-cleaner';
  const API = 'https://claude.ai/api';
  const DAY_MS = 86400000;
  const PAGE_SIZE = 100;
  const MAX_RETRIES = 5;
  const DELETE_WORKERS = 3;
  const DELETE_PAUSE_MS = 150;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // Clicking the toolbar button again closes the panel.  Each click runs this
  // file afresh in the same isolated world, so the open panel leaves its
  // close function on that world's global object (which the page cannot see).
  const CLOSE_KEY = '__claudeChatCleanerClose';
  if (globalThis[CLOSE_KEY]) {
    globalThis[CLOSE_KEY]();
    return;
  }

  // background.js already checked the tab's address; this is for the case
  // where the file is pasted into a console instead.
  if (location.origin !== 'https://claude.ai' || window.top !== window) return;

  // ---------------------------------------------------------------- API ----

  // Closing the panel aborts this: requests in flight are cancelled, loops
  // stop, and nothing keeps running or holding memory afterwards.
  const closing = new AbortController();

  const sleep = (ms) =>
    new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(closing.signal.reason);
      };
      const timer = setTimeout(() => {
        closing.signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      closing.signal.addEventListener('abort', onAbort, { once: true });
    });
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // Ids come from the server; never let anything but a UUID into a URL path.
  function assertUuid(id) {
    if (typeof id !== 'string' || !UUID.test(id)) {
      throw new Error('Unexpected id format from server; aborting.');
    }
    return id;
  }

  const chatsPath = (orgId) => `/organizations/${assertUuid(orgId)}/chat_conversations`;

  async function api(path, options = {}, attempt = 0) {
    const res = await fetch(API + path, {
      credentials: 'include',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: closing.signal,
      headers: { 'content-type': 'application/json' },
      ...options,
    });
    if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
      return api(path, options, attempt + 1);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`${options.method || 'GET'} ${path} → HTTP ${res.status} ${body.slice(0, 200)}`);
    }
    // DELETE answers with an empty body.
    return res.json().catch(() => null);
  }

  async function findOrg() {
    const cookieOrg = document.cookie.match(/(?:^|;\s*)lastActiveOrg=([^;]+)/)?.[1];
    let orgs = [];
    try {
      orgs = (await api('/organizations')) || [];
    } catch (err) {
      if (cookieOrg) return { uuid: assertUuid(cookieOrg), name: '' };
      throw err;
    }
    const org =
      orgs.find((o) => o.uuid === cookieOrg) ||
      orgs.find((o) => (o.capabilities || []).includes('chat')) ||
      orgs[0];
    if (!org) throw new Error('No organization found — are you logged in?');
    assertUuid(org.uuid);
    return { uuid: org.uuid, name: org.name || '' };
  }

  async function listChats(orgId, onProgress) {
    const seen = new Map();
    let offset = 0;
    for (;;) {
      const res = await api(`${chatsPath(orgId)}?limit=${PAGE_SIZE}&offset=${offset}`);
      const page = Array.isArray(res) ? res : res?.data || res?.conversations || [];
      let added = 0;
      for (const chat of page) {
        if (chat && UUID.test(chat.uuid) && !seen.has(chat.uuid)) {
          // Keep only the fields used, not the whole record.
          seen.set(chat.uuid, {
            uuid: chat.uuid,
            name: typeof chat.name === 'string' ? chat.name : '',
            lastActivity: Date.parse(chat.updated_at || chat.created_at),
            pinned: chat.is_starred === true,
            inProject: Boolean(chat.project_uuid || chat.project),
          });
          added++;
        }
      }
      onProgress(seen.size);
      // Stop on an empty page, or when a page brings nothing new (which is
      // what happens if the server ignores limit/offset and returns everything).
      if (page.length === 0 || added === 0) break;
      offset += page.length;
    }
    return [...seen.values()];
  }

  const deleteChat = (orgId, uuid) =>
    api(`${chatsPath(orgId)}/${assertUuid(uuid)}`, { method: 'DELETE' });

  // ------------------------------------------------------------- Filter ----

  function pickCandidates(chats, days, { keepPinned, keepProjects }) {
    const cutoff = Date.now() - days * DAY_MS;
    const out = { candidates: [], pinned: 0, recent: 0, project: 0, undated: 0 };
    for (const chat of chats) {
      if (Number.isNaN(chat.lastActivity)) out.undated++;
      else if (chat.lastActivity >= cutoff) out.recent++;
      else if (keepPinned && chat.pinned) out.pinned++;
      else if (keepProjects && chat.inProject) out.project++;
      else out.candidates.push(chat);
    }
    out.candidates.sort((a, b) => a.lastActivity - b.lastActivity);
    return out;
  }

  // ----------------------------------------------------------------- UI ----
  // Built with createElement + a constructable stylesheet inside a closed
  // shadow root. Event handlers ignore events not produced by a real user.

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), (e) => e.isTrusted && v(e));
      else el[k] = v;
    }
    el.append(...children);
    return el;
  }

  const host = h('div', { id: PANEL_ID });
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { all: initial; position: fixed; top: 16px; right: 16px; z-index: 2147483647; }
    .panel { width: 380px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px);
      display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; padding: 14px;
      font: 13px/1.4 system-ui, sans-serif; color: #1f1e1d; background: #faf9f5;
      border: 1px solid #d6d3c9; border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,.25); }
    .head { display: flex; justify-content: space-between; align-items: center; }
    .head b { font-size: 14px; }
    .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    input[type=number] { width: 64px; padding: 4px 6px; font: inherit; color: inherit;
      background: #fff; border: 1px solid #c9c5b9; border-radius: 6px; }
    button { font: inherit; padding: 6px 12px; border-radius: 8px; cursor: pointer;
      border: 1px solid #c9c5b9; background: #fff; color: inherit; }
    button:disabled { opacity: .5; cursor: default; }
    button.danger { background: #b3261e; border-color: #b3261e; color: #fff; }
    button.x { border: none; background: none; font-size: 16px; padding: 0 4px; }
    .status { color: #5c5a55; white-space: pre-wrap; }
    .status.err { color: #b3261e; }
    .list { overflow: auto; min-height: 0; border: 1px solid #e3e0d6; border-radius: 8px; background: #fff; }
    .list:empty { display: none; }
    .item { display: flex; gap: 8px; padding: 5px 8px; align-items: baseline; border-bottom: 1px solid #f0eee6; }
    .item span.name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .item span.age { color: #8a877f; font-variant-numeric: tabular-nums; flex: none; }
    label { cursor: pointer; }
  `);
  root.adoptedStyleSheets = [sheet];

  const daysInput = h('input', { type: 'number', min: 0, value: 30 });
  const keepPinnedBox = h('input', { type: 'checkbox', checked: true });
  const keepProjectsBox = h('input', { type: 'checkbox', checked: true });
  const previewBtn = h('button', { onclick: preview }, 'Preview');
  const deleteBtn = h('button', { class: 'danger', disabled: true, onclick: runDelete }, 'Delete');
  const selectAllBtn = h('button', { disabled: true, onclick: toggleAll }, 'Select all / none');
  const status = h('div', { class: 'status' }, 'Nothing is deleted until you press Delete.');
  const list = h('div', { class: 'list' });

  root.append(
    h('div', { class: 'panel' },
      h('div', { class: 'head' },
        h('b', {}, 'Chat cleaner'),
        h('button', { class: 'x', title: 'Close', onclick: close }, '✕')),
      h('div', { class: 'row' }, 'Delete chats inactive for', daysInput, 'days'),
      h('label', { class: 'row' }, keepPinnedBox, 'Keep pinned chats'),
      h('label', { class: 'row' }, keepProjectsBox, 'Keep chats that belong to a project'),
      h('div', { class: 'row' }, previewBtn, selectAllBtn, deleteBtn),
      status,
      list));
  document.documentElement.append(host);

  let org = null;
  let rows = []; // { chat, box, el }
  let busy = false;

  function close() {
    closing.abort();
    host.remove();
    rows = [];
    delete globalThis[CLOSE_KEY];
  }
  globalThis[CLOSE_KEY] = close;

  function setStatus(text, isError = false) {
    status.textContent = text;
    status.className = 'status' + (isError ? ' err' : '');
  }

  function setBusy(value) {
    busy = value;
    previewBtn.disabled = value;
    refreshDeleteBtn();
  }

  const selected = () => rows.filter((r) => r.box.checked);

  function refreshDeleteBtn() {
    const n = selected().length;
    deleteBtn.textContent = n ? `Delete ${plural(n, 'chat')}` : 'Delete';
    deleteBtn.disabled = busy || n === 0;
    selectAllBtn.disabled = busy || rows.length === 0;
  }

  function toggleAll() {
    const target = selected().length !== rows.length;
    rows.forEach((r) => (r.box.checked = target));
    refreshDeleteBtn();
  }

  async function preview() {
    const days = Number(daysInput.value);
    if (daysInput.value === '' || !Number.isFinite(days) || days < 0) {
      return setStatus('Enter a number of days (0 or more).', true);
    }
    setBusy(true);
    rows = [];
    list.replaceChildren();
    try {
      org = org || (await findOrg());
      const chats = await listChats(org.uuid, (n) => setStatus(`Loading chats… ${n}`));
      const picked = pickCandidates(chats, days, {
        keepPinned: keepPinnedBox.checked,
        keepProjects: keepProjectsBox.checked,
      });
      const now = Date.now();
      rows = picked.candidates.map((chat) => {
        const box = h('input', { type: 'checkbox', checked: true, onchange: refreshDeleteBtn });
        const age = Math.floor((now - chat.lastActivity) / DAY_MS);
        const el = h('label', { class: 'item' }, box,
          h('span', { class: 'name', title: chat.name }, chat.name || '(untitled)'),
          h('span', { class: 'age' }, `${age}d`));
        return { chat, box, el };
      });
      list.append(...rows.map((r) => r.el));
      const kept = [
        `${picked.recent} active in the last ${plural(days, 'day')}`,
        picked.pinned ? `${picked.pinned} pinned` : '',
        picked.project ? `${picked.project} in projects` : '',
        picked.undated ? `${picked.undated} with no date` : '',
      ].filter(Boolean).join(', ');
      setStatus(
        `${plural(chats.length, 'chat')}${org.name ? ` in "${org.name}"` : ''}. ` +
        `${rows.length} match and are listed below, oldest first.\nKept: ${kept}.`
      );
    } catch (err) {
      if (closing.signal.aborted) return;
      console.error('[chat cleaner]', err);
      setStatus(String(err.message || err), true);
    } finally {
      setBusy(false);
    }
  }

  async function runDelete() {
    const todo = selected();
    if (!todo.length) return;
    if (!confirm(`Permanently delete ${plural(todo.length, 'chat')}? This cannot be undone.`)) return;
    setBusy(true);
    let done = 0;
    let failed = 0;
    const queue = [...todo];
    const worker = async () => {
      for (let row; !closing.signal.aborted && (row = queue.shift()); ) {
        try {
          await deleteChat(org.uuid, row.chat.uuid);
          row.el.remove();
          rows.splice(rows.indexOf(row), 1);
          done++;
        } catch (err) {
          if (closing.signal.aborted) return;
          console.error('[chat cleaner]', row.chat.name, err);
          failed++;
        }
        setStatus(`Deleting… ${done + failed}/${todo.length}`);
        await sleep(DELETE_PAUSE_MS).catch(() => {});
      }
    };
    await Promise.all(Array.from({ length: DELETE_WORKERS }, worker));
    if (closing.signal.aborted) return;
    setBusy(false);
    setStatus(
      `Deleted ${plural(done, 'chat')}.` +
      (failed ? ` ${failed} failed and are still listed — see the console for details.` : '') +
      '\nReload the page to refresh the sidebar.',
      failed > 0
    );
  }
})();
