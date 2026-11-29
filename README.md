# Claude Chat Cleaner

Bulk-delete old chats on [claude.ai](https://claude.ai).

<img src="extension/icons/icon128.png" width="96" alt="Broom icon">

Pick an age in days, preview the matching chats, untick any you want to keep, then delete.
By default, pinned (starred) chats and chats inside projects are kept; each is an option you can untick.
Nothing is deleted until you press **Delete** and confirm. Deletion is permanent.

## Install

Download `claude-chat-cleaner-<version>.zip` from the [releases page], unzip it somewhere permanent, and in `chrome://extensions` enable **Developer mode** and **Load unpacked** the folder.

Then open a claude.ai tab and click the toolbar button. Click again to close the panel. Clicking it on any other site opens claude.ai in a new tab.

Security design:

- No host permissions: the extension has no standing access to any site, claude.ai included. Clicking the toolbar button grants it that one tab until the tab navigates away (`activeTab`).
- The only permissions are `activeTab` and `scripting`. The click handler checks the tab's address: on claude.ai it shows the panel, anywhere else it only opens claude.ai in a new tab.
- Chrome shows no permission warning at install.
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

```
node test/extension.test.js    # end to end, against a mocked claude.ai; needs Playwright
scripts/package.sh out.zip     # --store: Chrome Web Store build; needs jq & zip
node scripts/store-assets.js   # store images
node scripts/render-icons.js   # icon PNGs from extension/icons/icon.svg
```

The test and the image scripts need Playwright, which is deliberately not a declared dependency: install it wherever you run them (`npm install --no-save playwright`), or set `PLAYWRIGHT_DIR` to a `node_modules` that has it.

To release, change the version in `extension/manifest.json` and push to `main`: CI publishes the release, tagged `v<version>`, with both zips. Other builds of `main` are versioned `<last version>.<CI run number>` and replace the rolling `latest` pre-release.

The published zips are built in a CI job that runs no third-party code: only `bash`, `jq` and `zip` on a fresh checkout. Playwright runs in a separate job with read-only access. GitHub Actions are pinned to commit hashes.

The store listing text is in [store/LISTING.md](store/LISTING.md), and the privacy policy in [PRIVACY.md](PRIVACY.md).

## Licence

MIT

[releases page]: https://github.com/jlnt/claude-chat-cleaner/releases
