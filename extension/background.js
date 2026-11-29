// The only thing this worker does: when the toolbar button is clicked, inject
// the panel into the current tab. The extension's host permission covers
// https://claude.ai/* only, so injection into any other site is refused by
// Chrome itself; in that case we just flag the button.
'use strict';

chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id }, // top frame only
      world: 'ISOLATED',         // separate JS world: the page cannot see or alter this code
      files: ['cleaner.js'],
    });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch {
    await chrome.action.setBadgeBackgroundColor({ color: '#b3261e' });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    await chrome.action.setTitle({ tabId: tab.id, title: 'Claude Chat Cleaner only works on a claude.ai tab.' });
  }
});
