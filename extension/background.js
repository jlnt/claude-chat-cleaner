// The extension has no standing access to any site.  Clicking the toolbar
// button grants it the current tab only, until that tab navigates away
// (activeTab).  On a claude.ai tab the click opens the panel; anywhere else
// it opens claude.ai in a new tab and touches nothing.
'use strict';

const ORIGIN = 'https://claude.ai';

// Versions up to 1.2.1 disabled the button outside claude.ai.
chrome.runtime.onInstalled.addListener(() => chrome.action.enable());

chrome.action.onClicked.addListener(async (tab) => {
  // tab.url is only visible because the click just granted this tab.
  if (!tab.url || new URL(tab.url).origin !== ORIGIN) {
    // Needs a second click there: this one granted the current tab only.
    await chrome.tabs.create({ url: `${ORIGIN}/`, index: tab.index + 1 });
    return;
  }
  await chrome.scripting.executeScript({
    target: { tabId: tab.id }, // top frame only
    world: 'ISOLATED',         // separate JS world: the page cannot see or alter this code
    files: ['cleaner.js'],
  });
});
