let enabledTabs = new Set();

// Lắng nghe click vào icon extension
chrome.action.onClicked.addListener((tab) => {
  toggleInspector(tab.id);
});

// Lắng nghe phím tắt
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-inspector") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        toggleInspector(tabs[0].id);
      }
    });
  }
});

// Hàm bật/tắt inspector
function toggleInspector(tabId) {
  const isEnabled = enabledTabs.has(tabId);

  if (isEnabled) {
    enabledTabs.delete(tabId);
    chrome.tabs
      .sendMessage(tabId, { type: "TOGGLE_INSPECTOR", enabled: false })
      .catch(() => {});
  } else {
    // Chụp màn hình TRƯỚC khi bật overlay
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (dataUrl) => {
      // BUG FIX: Xử lý lỗi captureVisibleTab (ví dụ: chrome:// page)
      if (chrome.runtime.lastError) {
        console.warn("Không thể chụp màn hình:", chrome.runtime.lastError.message);
        return;
      }
      if (!dataUrl) {
        console.warn("captureVisibleTab trả về dữ liệu rỗng.");
        return;
      }

      enabledTabs.add(tabId);
      chrome.tabs
        .sendMessage(tabId, {
          type: "TOGGLE_INSPECTOR",
          enabled: true,
          screenshot: dataUrl,
        })
        .catch((error) => {
          console.log("Không thể gửi message tới content script:", error.message);
          // BUG FIX: Nếu không gửi được, xoá tab khỏi Set để tránh lệch trạng thái
          enabledTabs.delete(tabId);
        });
    });
  }
}

// Nhận message từ content script
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "START_INSPECTOR" && msg.tabId) {
    toggleInspector(msg.tabId);
  }

  if (msg.type === "DISABLE_INSPECTOR" && sender.tab) {
    const tabId = sender.tab.id;
    // BUG FIX: Xoá khỏi Set bất kể có trong đó hay không để đảm bảo đồng bộ
    enabledTabs.delete(tabId);
    // Không cần gửi lại TOGGLE_INSPECTOR false vì content script tự tắt rồi
  }

  // Lưu lịch sử màu
  if (msg.type === "SAVE_COLOR" && msg.color) {
    chrome.storage.local.get(["colorHistory"], (result) => {
      let history = result.colorHistory || [];
      history = [msg.color, ...history.filter((c) => c !== msg.color)];
      history = history.slice(0, 20);
      chrome.storage.local.set({ colorHistory: history });
    });
  }
});

// BUG FIX: Xoá trạng thái khi tab navigate (content script bị reload)
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading" && enabledTabs.has(tabId)) {
    enabledTabs.delete(tabId);
  }
});

// Xoá trạng thái khi tab đóng
chrome.tabs.onRemoved.addListener((tabId) => {
  enabledTabs.delete(tabId);
});

chrome.runtime.onInstalled.addListener(() => {
  console.log("Color Picker Pro đã được cài đặt!");
});
