# Chrome Web Store listing

Text to paste into the developer dashboard.  Upload the `…-store.zip` from the
GitHub release, and the images in this folder.

## Store listing

**Name** (from the manifest): Claude Chat Cleaner

**Summary** (from the manifest):

> Bulk-delete old chats on claude.ai.

**Description:**

```
Bulk-delete old chats on claude.ai.

Click the toolbar button on claude.ai, choose an age in days, preview the matching chats, then delete them. Pinned chats and chats in projects are kept by default.

Works only on claude.ai and collects no data. Open source: https://github.com/jlnt/claude-chat-cleaner

Unofficial tool, not affiliated with Anthropic.
```

**Category:** Tools

**Language:** English

**Images:** `screenshot-1-preview.png`, `screenshot-2-deleted.png` (1280x800),
`promo-small-440x280.png` (small promo tile).

**Store icon:** `icon-128.png` (96x96 artwork with 16px transparent padding,
per the store's guidelines).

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
