// Curator background: opens the side panel from the toolbar icon and adds right-click rules on LinkedIn.
// It only passes your choices to the page; nothing is sent anywhere.
const ON = ["https://www.linkedin.com/*"];

// Clicking the Curator icon opens the docked side panel. Browsers without side panels get the small menu instead.
function setUpOpening() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => chrome.action.setPopup({ popup: "popup/popup.html" }));
  } else {
    chrome.action.setPopup({ popup: "popup/popup.html" });
  }
}
chrome.runtime.onStartup.addListener(setUpOpening);

chrome.runtime.onInstalled.addListener(() => {
  setUpOpening();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "show-text", title: "Curator: always show posts with \u201c%s\u201d", contexts: ["selection"], documentUrlPatterns: ON });
    chrome.contextMenus.create({ id: "ignore-text", title: "Curator: ignore posts with \u201c%s\u201d", contexts: ["selection"], documentUrlPatterns: ON });
    chrome.contextMenus.create({ id: "show-author", title: "Curator: always show posts from this author", contexts: ["page", "link", "image"], documentUrlPatterns: ON });
    chrome.contextMenus.create({ id: "ignore-author", title: "Curator: mute this author", contexts: ["page", "link", "image"], documentUrlPatterns: ON });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (tab && tab.id) chrome.tabs.sendMessage(tab.id, { type: "fi-menu", id: info.menuItemId, text: info.selectionText || "" });
});
