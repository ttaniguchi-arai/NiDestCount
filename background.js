const countsByTab = new Map();

// タブごとの最新件数をツールバーのバッジに反映する。
function updateBadge(tabId, count, active) {
  const text = active ? String(count) : "";
  chrome.action.setBadgeBackgroundColor({ tabId, color: "#1f6feb" });
  chrome.action.setBadgeTextColor?.({ tabId, color: "#ffffff" });
  chrome.action.setBadgeText({ tabId, text });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "NIDESTCOUNT_UPDATE" && sender.tab?.id !== undefined) {
    countsByTab.set(sender.tab.id, message.payload);
    updateBadge(sender.tab.id, message.payload.count, message.payload.active);
    sendResponse({ ok: true });
    return true;
  }

  if (message?.type === "NIDESTCOUNT_GET_STATE") {
    const tabId = message.tabId;
    sendResponse(countsByTab.get(tabId) ?? null);
    return true;
  }

  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  countsByTab.delete(tabId);
});
