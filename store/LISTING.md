# Chrome Web Store listing

Text to paste into the developer dashboard.  Upload the `…-store.zip` from the
GitHub release, and the images in this folder.

## Store listing

**Name** (from the manifest): Claude Chat Cleaner

**Summary** (from the manifest):

> Bulk-delete old, non-pinned chats on claude.ai. Runs only on claude.ai, and only when you click the toolbar button.

**Description:**

```
Bulk-delete old chats on claude.ai.

Open claude.ai, click the toolbar button, choose an age in days and press Preview. You get the list of matching chats, oldest first. Untick any you want to keep, then press Delete.

• Pinned (starred) chats are always kept.
• Chats inside projects are kept unless you tick the box.
• Nothing is deleted until you press Delete and confirm. Deletion is permanent.

Privacy and security:
• Works only on claude.ai, and only after you click the toolbar button.
• No data is collected, stored or sent anywhere. It talks only to claude.ai, from your own logged-in tab.
• It reads chat titles and dates to build the list, not the content of your chats.
• Open source: https://github.com/jlnt/claude-chat-cleaner

Unofficial tool, not affiliated with or endorsed by Anthropic. It relies on the same private interface the claude.ai website uses, which may change without notice.
```

**Category:** Tools

**Language:** English

**Images:** `screenshot-1-preview.png`, `screenshot-2-deleted.png` (1280x800),
`promo-small-440x280.png` (small promo tile).  The store icon is
`extension/icons/icon128.png`.

## Privacy practices

**Single purpose:**

```
Bulk-delete the user's own old chats on claude.ai, after a preview.
```

**Justification for `scripting`:**

```
Used once per click of the toolbar button, to show the extension's panel in the current claude.ai tab. No code is injected at any other time.
```

**Justification for host permission `https://claude.ai/*`:**

```
The extension lists and deletes the user's own chats through claude.ai, from the user's logged-in tab. claude.ai is the only site it can access.
```

**Remote code:** No, I am not using remote code.

**Data usage:** tick nothing (no user data is collected), and certify the
three disclosures.

**Privacy policy URL:**

```
https://github.com/jlnt/claude-chat-cleaner/blob/main/PRIVACY.md
```
