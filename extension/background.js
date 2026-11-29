// The extension has no standing access to any site.  Clicking the toolbar
// button grants it the current tab only, until that tab navigates away
// (activeTab), and the button is only enabled on claude.ai.
'use strict';

const ORIGIN = 'https://claude.ai';

// Enable the toolbar button on claude.ai tabs only.  declarativeContent
// matches on the tab's URL inside Chrome; it gives the extension no access
// to the page or its URL.
chrome.runtime.onInstalled.addListener(async () => {
  await chrome.action.disable();
  await chrome.declarativeContent.onPageChanged.removeRules();
  await chrome.declarativeContent.onPageChanged.addRules([{
    conditions: [
      new chrome.declarativeContent.PageStateMatcher({
        pageUrl: { schemes: ['https'], hostEquals: 'claude.ai' },
      }),
    ],
    actions: [new chrome.declarativeContent.ShowAction()],
  }]);
});

chrome.action.onClicked.addListener(async (tab) => {
  // tab.url is only visible because the click just granted this tab.
  if (!tab.url || new URL(tab.url).origin !== ORIGIN) return;
  await chrome.scripting.executeScript({
    target: { tabId: tab.id }, // top frame only
    world: 'ISOLATED',         // separate JS world: the page cannot see or alter this code
    files: ['cleaner.js'],
  });
});
