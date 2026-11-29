# Claude Chat Cleaner

Bulk-delete old, non-pinned chats on [claude.ai](https://claude.ai).

<img src="extension/icons/icon128.png" width="96" alt="Broom icon">

Pick an age in days, preview the matching chats, untick any you want to keep, then delete.
Pinned (starred) chats are always kept. Chats inside projects are kept unless you tick the box.
Nothing is deleted until you press **Delete** and confirm. Deletion is permanent.

## Chrome extension (`extension/`)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.
3. Open a claude.ai tab and click the toolbar button. Click again to close the panel.

Security design:

- Host permission is `https://claude.ai/*` only; the only other permission is `scripting`.
- Nothing runs on the page until you click the toolbar button.
- The code runs in Chrome's isolated world and the panel sits in a closed shadow root, so page scripts cannot read or alter it.
- Buttons ignore script-generated events.
- It only calls claude.ai's own API using the tab's existing session, refuses redirects, and validates server-supplied IDs before using them in a URL.
- No remote code, no dependencies, no storage, strict content security policy.

## Without installing

`extension/cleaner.js` is self-contained: open claude.ai, open the developer console, paste the file and press Enter. Run this way it is not isolated from the page.

## Caveats

This uses the private, undocumented endpoints the claude.ai web app itself uses. They can change without notice. It is an unofficial tool, not affiliated with Anthropic.

- `GET /api/organizations`
- `GET /api/organizations/{org}/chat_conversations?limit=&offset=`
- `DELETE /api/organizations/{org}/chat_conversations/{uuid}`

## Development

```bash
npm install
```

```bash
npm test
```

The test loads the extension into headless Chromium and drives it against a mocked claude.ai; it needs no account and makes no real requests.

The icons are rendered from `extension/icons/icon.svg` with `npm run icons`.

## Licence

MIT
