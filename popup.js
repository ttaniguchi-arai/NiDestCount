// 現在のウィンドウでアクティブなタブを取得する。
async function getCurrentTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

// 現在のタブに対応する最新の件数をポップアップへ表示する。
async function init() {
  const countElement = document.getElementById("count");
  const metaElement = document.getElementById("meta");
  const tab = await getCurrentTab();

  if (!tab?.id) {
    countElement.textContent = "-";
    metaElement.textContent = "Could not find the active tab";
    return;
  }

  chrome.runtime.sendMessage(
    {
      type: "NIDESTCOUNT_GET_STATE",
      tabId: tab.id
    },
    (state) => {
      if (!state) {
        countElement.textContent = "-";
        metaElement.textContent = "No count has been detected on this page yet";
        return;
      }

      countElement.textContent = String(state.count);
      metaElement.textContent = state.active
        ? `Detected from: ${state.source}`
        : "Target page or destination area was not detected";
    }
  );
}

init();
