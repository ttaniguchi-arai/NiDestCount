(function () {
  const PANEL_ID = "nidestcount-panel";
  const TARGET_PAGE_HINTS = [
    "circleindex/index.php",
    "p=form"
  ];
  const COUNTABLE_ITEM_SELECTOR = [
    "li",
    "tr",
    ".member",
    ".item",
    ".user",
    ".dest",
    ".destination",
    ".selected",
    ".choice",
    ".entry",
    ".name"
  ].join(", ");
  const CONTAINER_CANDIDATES = [
    "[name*='dest']",
    "[name*='address']",
    "[id*='dest']",
    "[id*='address']",
    "[id*='member']",
    "[id*='user']",
    "[class*='dest']",
    "[class*='address']",
    "[class*='member']",
    "[class*='user']",
    "[class*='select']",
    "select[multiple]",
    "table",
    "ul",
    "ol",
    "div"
  ];

  // 現在のページが対象の宛先選択画面かどうかを判定する。
  function isTargetPage() {
    const url = window.location.href;
    return TARGET_PAGE_HINTS.every((hint) => url.includes(hint));
  }

  // 非表示要素やレイアウトに乗っていない要素を除外する。
  function isVisibleElement(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }

    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }

    return element.offsetParent !== null || style.position === "fixed";
  }

  // 宛先一覧のコンテナらしさをスコア化する。
  function getTextDensityScore(element) {
    const text = (element.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) {
      return 0;
    }

    let score = 0;
    if (/member|user|dest|address|send|recipient|target/i.test(text)) {
      score += 4;
    }
    if (text.length >= 8) {
      score += 1;
    }
    if (element.querySelectorAll("li, option, tr").length >= 2) {
      score += 2;
    }
    if (element.matches("select[multiple]")) {
      score += 5;
    }

    return score;
  }

  // 宛先エリアが複数選択の select の場合に選択件数を数える。
  function countFromSelect(select) {
    const selectedOptions = Array.from(select.options).filter((option) => option.selected);
    return selectedOptions.length;
  }

  // 空要素や操作用の項目を除外しながら、表示中の子要素を数える。
  function countChildren(container) {
    const items = Array.from(container.querySelectorAll(COUNTABLE_ITEM_SELECTOR))
      .filter(isVisibleElement)
      .filter((item) => {
        const text = (item.textContent || "").trim();
        if (!text) {
          return false;
        }
        if (/add|remove|select|search|clear|close/i.test(text) && text.length <= 16) {
          return false;
        }
        return true;
      });

    return items.length;
  }

  // 候補の中から最も宛先一覧らしいコンテナを選ぶ。
  function findBestContainer() {
    const candidates = Array.from(document.querySelectorAll(CONTAINER_CANDIDATES.join(", ")))
      .filter(isVisibleElement)
      .map((element) => ({
        element,
        score: getTextDensityScore(element)
      }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score);

    return candidates[0]?.element ?? null;
  }

  // 現在の宛先件数を検出し、取得元の種類もあわせて返す。
  function detectCount() {
    const container = findBestContainer();
    if (!container) {
      return {
        active: false,
        count: 0,
        source: "not-found"
      };
    }

    if (container instanceof HTMLSelectElement) {
      return {
        active: true,
        count: countFromSelect(container),
        source: "select"
      };
    }

    const count = countChildren(container);
    return {
      active: true,
      count,
      source: container.tagName.toLowerCase()
    };
  }

  // 画面右上のパネルを一度だけ生成し、以後は再利用する。
  function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (panel) {
      return panel;
    }

    panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.innerHTML = [
      '<p class="nidestcount-title">NiDestCount</p>',
      '<p class="nidestcount-count">0</p>',
      '<p class="nidestcount-label">Destination Count</p>',
      '<p class="nidestcount-meta">Watching the selection area</p>'
    ].join("");
    document.body.appendChild(panel);
    return panel;
  }

  // 検出した最新状態を画面上のパネル表示へ反映する。
  function updatePanel(state) {
    const panel = ensurePanel();
    panel.dataset.hidden = String(!state.active);
    panel.querySelector(".nidestcount-count").textContent = String(state.count);
    panel.querySelector(".nidestcount-meta").textContent =
      state.source === "not-found"
        ? "No destination area detected"
        : `Detected from: ${state.source}`;
  }

  // 最新の件数情報をバックグラウンドへ送ってバッジ表示に使う。
  function publishState(state) {
    chrome.runtime.sendMessage({
      type: "NIDESTCOUNT_UPDATE",
      payload: state
    });
  }

  // 対象ページ上で再集計し、パネルとバッジへ結果を反映する。
  function refresh() {
    if (!isTargetPage()) {
      return;
    }

    const state = detectCount();
    updatePanel(state);
    publishState(state);
  }

  let refreshTimer = null;
  // DOM 更新や入力が続く間の再集計を少し遅らせて無駄な実行を防ぐ。
  function scheduleRefresh() {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(refresh, 120);
  }

  let observer = null;
  function updateObservers() {
    if (isTargetPage()) {
      if (!observer) {
        window.addEventListener("load", scheduleRefresh);
        document.addEventListener("click", scheduleRefresh, true);
        document.addEventListener("change", scheduleRefresh, true);
        document.addEventListener("input", scheduleRefresh, true);

        observer = new MutationObserver(scheduleRefresh);
        observer.observe(document.documentElement, {
          childList: true,
          subtree: true,
          attributes: true
        });
        scheduleRefresh();
      }
    } else {
      const panel = document.getElementById(PANEL_ID);
      if (panel) {
        panel.dataset.hidden = "true";
      }
    }
  }

  // Handle SPA navigation
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      updateObservers();
      scheduleRefresh();
    }
  }).observe(document, {subtree: true, childList: true});

  updateObservers();
})();
