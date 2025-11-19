// background.js - Manages the Side Panel

// This listener fires when the user clicks the extension's icon in the toolbar.
chrome.action.onClicked.addListener(async (tab) => {
  // Toggle the side panel on the current tab.
  await chrome.sidePanel.open({ tabId: tab.id });
});