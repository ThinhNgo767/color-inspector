let enabled = false;
let overlay = null;
let tooltip = null;
let magnifierCanvas = null;
let magnifierCtx = null;
let currentColor = null;
let animationId = null;
let mouseX = 0;
let mouseY = 0;
let mouseMoved = false; // BUG FIX: Cờ dirty để tránh vẽ lại không cần thiết
let screenCanvas = null;
let screenCtx = null;
let scrollWarningShown = false; // BUG FIX: Cảnh báo scroll

// BUG FIX: Dùng named function để có thể removeEventListener đúng cách
function handleKeyDown(e) {
  if (e.key === "Escape" && enabled) {
    notifyBackgroundAndDisable();
  }
}

function handleScroll() {
  if (!enabled) return;
  // BUG FIX: Khi user scroll, screenshot cũ không còn chính xác → cần cập nhật
  if (!scrollWarningShown) {
    scrollWarningShown = true;
    showScrollWarning();
  }
}

// Tạo overlay chặn sự kiện
function createOverlay() {
  if (overlay) return;

  overlay = document.createElement("div");
  overlay.id = "color-picker-overlay";
  overlay.style.cssText = `
    position: fixed;
    top: 0; left: 0;
    width: 100%; height: 100%;
    z-index: 999998;
    cursor: crosshair;
    background: transparent;
  `;
  document.body.appendChild(overlay);

  overlay.addEventListener("mousemove", (e) => {
    if (mouseX !== e.clientX || mouseY !== e.clientY) {
      mouseX = e.clientX;
      mouseY = e.clientY;
      mouseMoved = true; // BUG FIX: Chỉ redraw khi chuột thực sự di chuyển
    }
  });

  overlay.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (currentColor) {
      navigator.clipboard.writeText(currentColor).catch(() => {});
      chrome.runtime.sendMessage({ type: "SAVE_COLOR", color: currentColor });
      showCopiedFeedback();
      // BUG FIX: Phải gửi DISABLE_INSPECTOR về background để đồng bộ enabledTabs
      // Delay nhỏ để feedback "Copied!" kịp hiện trước khi ẩn
      setTimeout(() => {
        notifyBackgroundAndDisable();
      }, 700);
    }
  });

  overlay.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  // BUG FIX: Dùng named function để tránh stack listener
  window.addEventListener("keydown", handleKeyDown);
  // BUG FIX: Theo dõi scroll để cảnh báo ảnh bị stale
  window.addEventListener("scroll", handleScroll, { passive: true });
}

// BUG FIX: Hàm tập trung xử lý việc tắt + thông báo background
function notifyBackgroundAndDisable() {
  disableInspector();
  chrome.runtime.sendMessage({ type: "DISABLE_INSPECTOR" }).catch(() => {});
}

// BUG FIX: Cảnh báo khi screenshot bị stale do scroll
function showScrollWarning() {
  if (!tooltip) return;
  const warning = document.createElement("div");
  warning.style.cssText = `
    position: fixed;
    top: 12px; left: 50%; transform: translateX(-50%);
    background: #f59e0b; color: #1c1917;
    padding: 8px 16px; border-radius: 8px;
    font-size: 13px; font-family: monospace;
    z-index: 9999999; pointer-events: none;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    white-space: nowrap;
  `;
  warning.textContent = "⚠️ Trang đã scroll — màu có thể không chính xác. Nhấn ESC rồi bật lại.";
  document.body.appendChild(warning);
  setTimeout(() => warning.remove(), 3000);
}

// Setup Canvas ẩn từ screenshot
function setupScreenCanvas(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    // BUG FIX: Xử lý lỗi load ảnh
    img.onerror = () => {
      reject(new Error("Không thể tải ảnh screenshot"));
    };

    img.onload = () => {
      if (!screenCanvas) {
        screenCanvas = document.createElement("canvas");
        screenCtx = screenCanvas.getContext("2d", { willReadFrequently: true });
      }

      const dpr = window.devicePixelRatio || 1;
      screenCanvas.width = window.innerWidth * dpr;
      screenCanvas.height = window.innerHeight * dpr;
      screenCtx.drawImage(img, 0, 0, screenCanvas.width, screenCanvas.height);
      resolve();
    };

    img.src = dataUrl;
  });
}

function showCopiedFeedback() {
  if (!tooltip) return;
  tooltip.style.display = "block";
  tooltip.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;">
      <span style="font-size:18px;">✅</span>
      <div>
        <div style="font-weight:bold;">Đã sao chép!</div>
        <div style="font-size:12px;color:#aaa;">${currentColor}</div>
      </div>
    </div>
  `;
}

// Tạo tooltip và kính lúp
function createTooltipAndMagnifier() {
  if (tooltip) return;

  tooltip = document.createElement("div");
  tooltip.id = "color-picker-tooltip";
  tooltip.style.cssText = `
    position: fixed;
    padding: 8px 12px;
    background: #1e1e1e;
    color: #fff;
    font-size: 12px;
    border-radius: 8px;
    pointer-events: none;
    z-index: 999999;
    box-shadow: 0 4px 12px rgba(0,0,0,0.4);
    font-family: monospace;
    border: 1px solid #444;
    display: none;
    white-space: nowrap;
  `;
  document.body.appendChild(tooltip);

  magnifierCanvas = document.createElement("canvas");
  magnifierCanvas.id = "color-picker-magnifier";
  magnifierCanvas.width = 120;
  magnifierCanvas.height = 120;
  magnifierCanvas.style.cssText = `
    position: fixed;
    width: 120px; height: 120px;
    border-radius: 60px;
    border: 3px solid #fff;
    box-shadow: 0 0 0 2px #000, 0 4px 12px rgba(0,0,0,0.3);
    pointer-events: none;
    z-index: 999999;
    display: none;
    background: #fff;
  `;
  document.body.appendChild(magnifierCanvas);
  magnifierCtx = magnifierCanvas.getContext("2d");
}

// Lấy màu chính xác từ screenshot
function getColorAtPoint(x, y) {
  if (!screenCtx) return null;

  const dpr = window.devicePixelRatio || 1;
  const px = Math.round(x * dpr);
  const py = Math.round(y * dpr);

  // BUG FIX: Kiểm tra toạ độ không vượt ngoài canvas
  if (px < 0 || py < 0 || px >= screenCanvas.width || py >= screenCanvas.height) {
    return null;
  }

  const pixel = screenCtx.getImageData(px, py, 1, 1).data;
  return {
    r: pixel[0],
    g: pixel[1],
    b: pixel[2],
    a: pixel[3] / 255,
    hex: rgbToHex(pixel[0], pixel[1], pixel[2]),
  };
}

// Vẽ kính lúp
function drawMagnifier(x, y) {
  if (!magnifierCtx || !enabled || !screenCanvas) return;

  const size = 120;
  const zoom = 10;
  const sourceSize = size / zoom;
  const dpr = window.devicePixelRatio || 1;

  magnifierCtx.clearRect(0, 0, size, size);
  magnifierCtx.imageSmoothingEnabled = false;

  magnifierCtx.save();
  magnifierCtx.beginPath();
  magnifierCtx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  magnifierCtx.clip();

  magnifierCtx.drawImage(
    screenCanvas,
    (x - sourceSize / 2) * dpr,
    (y - sourceSize / 2) * dpr,
    sourceSize * dpr,
    sourceSize * dpr,
    0, 0, size, size
  );
  magnifierCtx.restore();

  // Lưới
  const step = size / zoom;
  magnifierCtx.beginPath();
  magnifierCtx.strokeStyle = "rgba(0,0,0,0.15)";
  magnifierCtx.lineWidth = 0.5;
  for (let i = 1; i < zoom; i++) {
    magnifierCtx.moveTo(i * step, 0);
    magnifierCtx.lineTo(i * step, size);
    magnifierCtx.moveTo(0, i * step);
    magnifierCtx.lineTo(size, i * step);
  }
  magnifierCtx.stroke();

  // Crosshair
  magnifierCtx.beginPath();
  magnifierCtx.strokeStyle = "#fff";
  magnifierCtx.lineWidth = 2;
  magnifierCtx.moveTo(size / 2 - 6, size / 2);
  magnifierCtx.lineTo(size / 2 + 6, size / 2);
  magnifierCtx.moveTo(size / 2, size / 2 - 6);
  magnifierCtx.lineTo(size / 2, size / 2 + 6);
  magnifierCtx.stroke();

  magnifierCtx.beginPath();
  magnifierCtx.strokeStyle = "#000";
  magnifierCtx.lineWidth = 1;
  magnifierCtx.moveTo(size / 2 - 5, size / 2);
  magnifierCtx.lineTo(size / 2 + 5, size / 2);
  magnifierCtx.moveTo(size / 2, size / 2 - 5);
  magnifierCtx.lineTo(size / 2, size / 2 + 5);
  magnifierCtx.stroke();
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((x) => {
        const hex = Math.round(x).toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      })
      .join("")
  );
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function updateTooltip(x, y, color) {
  if (!color || !tooltip || !magnifierCanvas) return;

  const { r, g, b, hex } = color;
  const { h, s, l } = rgbToHsl(r, g, b);

  tooltip.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <div style="width:28px;height:28px;background:${hex};border-radius:6px;border:1px solid rgba(255,255,255,0.2);flex-shrink:0;"></div>
      <div>
        <div style="font-weight:bold;font-size:14px;letter-spacing:1px;">${hex.toUpperCase()}</div>
        <div style="font-size:10px;color:#9ca3af;margin-top:2px;">rgb(${r}, ${g}, ${b})</div>
        <div style="font-size:10px;color:#9ca3af;">hsl(${h}, ${s}%, ${l}%)</div>
      </div>
    </div>
  `;

  // Vị trí kính lúp: ưu tiên trên-trái
  let magLeft = x - 140;
  let magTop = y - 140;
  if (magLeft < 10) magLeft = x + 20;
  if (magTop < 10) magTop = y + 20;

  // Vị trí tooltip: ngược hướng với kính lúp
  let tooltipLeft = magLeft > x ? x - 200 : x + 20;
  let tooltipTop = y + 50;

  if (tooltipLeft + 190 > window.innerWidth) tooltipLeft = window.innerWidth - 200;
  if (tooltipLeft < 5) tooltipLeft = 5;
  if (tooltipTop + 100 > window.innerHeight) tooltipTop = y - 110;
  if (tooltipTop < 5) tooltipTop = 5;

  magnifierCanvas.style.left = magLeft + "px";
  magnifierCanvas.style.top = magTop + "px";
  magnifierCanvas.style.display = "block";

  tooltip.style.left = tooltipLeft + "px";
  tooltip.style.top = tooltipTop + "px";
  tooltip.style.display = "block";

  drawMagnifier(x, y);
  currentColor = hex;
}

// BUG FIX: Chỉ update khi chuột thực sự di chuyển (tránh redraw liên tục)
function animate() {
  if (!enabled) return;

  if (mouseMoved) {
    mouseMoved = false;
    const color = getColorAtPoint(mouseX, mouseY);
    if (color) {
      updateTooltip(mouseX, mouseY, color);
    } else {
      if (tooltip) tooltip.style.display = "none";
      if (magnifierCanvas) magnifierCanvas.style.display = "none";
    }
  }

  animationId = requestAnimationFrame(animate);
}

function enableInspector() {
  if (!overlay) createOverlay();
  if (!tooltip) createTooltipAndMagnifier();

  overlay.style.display = "block";
  enabled = true;
  scrollWarningShown = false; // BUG FIX: Reset cờ mỗi lần bật mới
  mouseMoved = false;
  animationId = requestAnimationFrame(animate);
}

function disableInspector() {
  enabled = false;

  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  if (overlay) overlay.style.display = "none";
  if (tooltip) tooltip.style.display = "none";
  if (magnifierCanvas) magnifierCanvas.style.display = "none";

  // BUG FIX: Không xoá screenCanvas để tránh GC overhead,
  // nhưng clear context để giải phóng pixel data
  if (screenCtx && screenCanvas) {
    screenCtx.clearRect(0, 0, screenCanvas.width, screenCanvas.height);
  }
}

// Lắng nghe từ background
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "TOGGLE_INSPECTOR") {
    if (msg.enabled && msg.screenshot) {
      setupScreenCanvas(msg.screenshot)
        .then(() => {
          enableInspector();
          sendResponse({ success: true });
        })
        .catch((err) => {
          console.error("Color Picker Pro: Lỗi setup canvas —", err.message);
          sendResponse({ success: false, error: err.message });
        });
    } else {
      disableInspector();
      sendResponse({ success: true });
    }
    return true; // Giữ message channel mở cho async
  }
});
