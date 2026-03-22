const pickColorBtn = document.getElementById("pickColorBtn");
const colorInput = document.getElementById("colorInput");
const result = document.getElementById("result");
const preview = document.getElementById("preview");
const previewText = document.getElementById("previewText"); // BUG FIX: Element mới trong HTML
const colorPicker = document.getElementById("colorPicker");
const chromaHue = document.getElementById("chromaHue");
const transparent = document.getElementById("transparent");
const colorText = document.getElementById("colorText");
const copyBtn = document.getElementById("copyBtn");
const clearBtn = document.getElementById("clearBtn");
const opacityValue = document.getElementById("opacityValue");
const colorHistory = document.getElementById("colorHistory");

// ===== Hàm chuyển đổi màu =====
function hexToRgb(hex) {
  hex = hex.replace("#", "").trim();
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  const bigint = parseInt(hex, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((x) => {
        const v = Math.max(0, Math.min(255, Math.round(x)));
        const hex = v.toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      })
      .join("")
  );
}

function rgbToHsl(rgb) {
  const value = rgb.match(/\d+/g).map(Number);

  let [r, g, b, ,] = value;

  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h,
    s,
    l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

// BUG FIX: Thêm parser cho HSL
function hslToRgb(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return {
    r: Math.round(f(0) * 255),
    g: Math.round(f(8) * 255),
    b: Math.round(f(4) * 255),
  };
}

function hexToHSL(hex) {
  hex = hex.replace(/^#/, "");
  let r = parseInt(hex.substring(0, 2), 16) / 255;
  let g = parseInt(hex.substring(2, 4), 16) / 255;
  let b = parseInt(hex.substring(4, 6), 16) / 255;

  let max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h,
    s,
    l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    let d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  h = (h * 360).toFixed(2);
  s = (s * 100).toFixed(2);
  l = (l * 100).toFixed(2);

  return { h: h, s: s, l: l };
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  let c = (1 - Math.abs(2 * l - 1)) * s;
  let x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  let m = l - c / 2;
  let r, g, b;

  if (0 <= h && h < 60) {
    r = c;
    g = x;
    b = 0;
  } else if (60 <= h && h < 120) {
    r = x;
    g = c;
    b = 0;
  } else if (120 <= h && h < 180) {
    r = 0;
    g = c;
    b = x;
  } else if (180 <= h && h < 240) {
    r = 0;
    g = x;
    b = c;
  } else if (240 <= h && h < 300) {
    r = x;
    g = 0;
    b = c;
  } else {
    r = c;
    g = 0;
    b = x;
  }

  r = Math.round((r + m) * 255);
  g = Math.round((g + m) * 255);
  b = Math.round((b + m) * 255);

  return (
    "#" +
    [r, g, b]
      .map((x) => {
        const hex = x.toString(16);
        return hex.length === 1 ? "0" + hex : hex;
      })
      .join("")
  );
}

// BUG FIX: Xử lý đầy đủ HEX, RGB, RGBA, HSL, HSLA
function detectAndConvert(value) {
  value = value.trim();
  const alpha = parseFloat(transparent.value);

  // HEX → RGBA
  if (value.startsWith("#")) {
    const rgb = hexToRgb(value);
    if (!rgb) return "Invalid color";
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
  }

  // RGB / RGBA → HEX
  if (/^rgba?\s*\(/i.test(value)) {
    const nums = value.match(/[\d.]+/g);
    if (!nums || nums.length < 3) return "Invalid color";
    const r = parseInt(nums[0]);
    const g = parseInt(nums[1]);
    const b = parseInt(nums[2]);
    if ([r, g, b].some((v) => isNaN(v) || v < 0 || v > 255))
      return "Invalid color";
    return rgbToHex(r, g, b);
  }

  // BUG FIX: HSL / HSLA → HEX (placeholder có ghi nhưng không có code)
  if (/^hsla?\s*\(/i.test(value)) {
    const nums = value.match(/[\d.]+/g);
    if (!nums || nums.length < 3) return "Invalid color";
    const h = parseFloat(nums[0]);
    const s = parseFloat(nums[1]);
    const l = parseFloat(nums[2]);
    if (isNaN(h) || isNaN(s) || isNaN(l)) return "Invalid color";
    if (h < 0 || h > 360 || s < 0 || s > 100 || l < 0 || l > 100)
      return "Invalid color";
    const { r, g, b } = hslToRgb(h, s, l);
    return rgbToHex(r, g, b);
  }

  return "Invalid color";
}

// Trích xuất màu HEX từ output để cập nhật preview
function extractHexFromOutput(output, input) {
  if (output.startsWith("rgba")) {
    const nums = output.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      return rgbToHex(parseInt(nums[0]), parseInt(nums[1]), parseInt(nums[2]));
    }
  }
  if (output.startsWith("#")) return output;
  return null;
}

function updatePreview(inputValue) {
  if (!inputValue || inputValue.length < 4) {
    preview.style.background = "transparent";
    result.innerHTML = "";
    return;
  }

  const output = detectAndConvert(inputValue);
  result.textContent = output;

  if (output === "Invalid color") {
    preview.style.background = "transparent";
    return;
  }

  const hex = extractHexFromOutput(output, inputValue);
  if (hex) {
    // BUG FIX: Áp dụng output thực tế (rgba với alpha) lên preview
    preview.style.background = output.startsWith("rgba") ? output : hex;
    if (hex.length === 7) {
      colorPicker.value = hex;
    }
  }
}

// ===== Sự kiện =====
pickColorBtn.addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.runtime.sendMessage({
        type: "START_INSPECTOR",
        tabId: tabs[0].id,
      });
      window.close();
    }
  });
});

colorInput.addEventListener("input", () => {
  updatePreview(colorInput.value);
});

transparent.addEventListener("input", () => {
  const value = parseFloat(transparent.value);
  opacityValue.textContent = Math.round(value * 100) + "%";
  updatePreview(colorInput.value);
});

// BUG FIX: colorText thực sự có tác dụng — thay đổi màu chữ mẫu trong preview
colorText.addEventListener("input", () => {
  if (previewText) {
    previewText.style.color = colorText.value;
  }
});

colorPicker.addEventListener("input", () => {
  colorInput.value = colorPicker.value;
  updatePreview(colorPicker.value);
});

copyBtn.addEventListener("click", () => {
  const text = result.textContent;
  if (text && text !== "Invalid color") {
    navigator.clipboard.writeText(text).catch(() => {});
    const originalText = copyBtn.textContent;
    copyBtn.textContent = "✓ Copied!";
    setTimeout(() => {
      copyBtn.textContent = originalText;
    }, 1500);
  }
});

clearBtn.addEventListener("click", () => {
  colorInput.value = "";
  colorText.value = "#ffffff";
  result.textContent = "";
  preview.style.background = "transparent";
  if (previewText) previewText.style.color = "#ffffff";
  transparent.value = "1";
  opacityValue.textContent = "100%";
  colorPicker.value = "#000000";
});

// ===== Lịch sử màu =====
const clearAllHistoryBtn = document.getElementById("clearAllHistoryBtn");

function deleteColor(colorToDelete) {
  chrome.storage.local.get(["colorHistory"], (data) => {
    const history = (data.colorHistory || []).filter(
      (c) => c !== colorToDelete,
    );
    chrome.storage.local.set({ colorHistory: history }, () => {
      loadColorHistory();
    });
  });
}

function loadColorHistory() {
  chrome.storage.local.get(["colorHistory"], (data) => {
    const history = data.colorHistory || [];
    colorHistory.innerHTML = "";

    // Ẩn/hiện nút "Xóa tất cả" tuỳ theo có màu hay không
    clearAllHistoryBtn.style.display = history.length > 0 ? "flex" : "none";

    if (history.length === 0) {
      colorHistory.innerHTML =
        '<div style="color:#9ca3af;font-size:12px;">Chưa có màu nào được lưu</div>';
      return;
    }

    history.forEach((color) => {
      const wrapper = document.createElement("div");
      wrapper.className = "history-item-wrapper";

      const colorDiv = document.createElement("div");
      colorDiv.className = "history-item";
      colorDiv.style.backgroundColor = color;
      colorDiv.title = `Click để dùng: ${color}`;
      colorDiv.addEventListener("click", () => {
        colorInput.value = color;
        updatePreview(color);
        showShades();
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "history-delete-btn";
      deleteBtn.title = `Xóa ${color}`;
      deleteBtn.textContent = "×";
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        // Animation xóa
        wrapper.classList.add("removing");
        setTimeout(() => deleteColor(color), 200);
      });

      wrapper.appendChild(colorDiv);
      wrapper.appendChild(deleteBtn);
      colorHistory.appendChild(wrapper);
    });
  });
}

// Xóa toàn bộ lịch sử
clearAllHistoryBtn.addEventListener("click", () => {
  clearAllHistoryBtn.textContent = "✓ Đã xóa";
  clearAllHistoryBtn.disabled = true;
  chrome.storage.local.set({ colorHistory: [] }, () => {
    setTimeout(() => {
      clearAllHistoryBtn.textContent = "🗑️ Xóa tất cả";
      clearAllHistoryBtn.disabled = false;
      loadColorHistory();
    }, 800);
  });
});

loadColorHistory();

// -------

const handleCopy = (elememt) => {
  const text = elememt.textContent;
  navigator.clipboard.writeText(text);
};

function generateShades(inputValue) {
  let hsl;

  const output = detectAndConvert(inputValue.trim());
  if (output.startsWith("rgb")) {
    hsl = rgbToHsl(output);
  }
  if (output.startsWith("#")) {
    hsl = hexToHSL(output);
  }

  if (!hsl) return;

  let shades = [];
  let rountTens = hsl.l.toString();

  if (rountTens.length === 4) {
    rountTens = "0" + rountTens;
  }
  rountTens = rountTens.split("")[0] + 0;

  let startL = hsl.l - rountTens;

  for (let i = 0; i < 10; i++) {
    let newL = startL + 10 * i;
    // let newL = i * 10;

    shades.unshift(hslToHex(hsl.h, hsl.s, newL));
  }
  return shades;
}

function showShades() {
  const shades = generateShades(colorInput.value);

  chromaHue.innerHTML = "";

  if (!shades || shades.length === 0) return;

  shades.forEach((color, index) => {
    const div = document.createElement("div");

    div.className = "item-color";
    div.style.backgroundColor = color;
    div.innerHTML = `
    <span class="text" style="color: transparent">${color}</span>
    <small class="tooltiptext tooltip-visible">${color}</small>
    `;

    const small = div.querySelector("small");
    const span = div.querySelector("span");

    div.addEventListener("click", () => {
      const text = small.textContent;
      navigator.clipboard.writeText(text);

      small.innerText = "Copy!";

      setTimeout(() => {
        small.innerText = span.textContent;
      }, 500);
    });

    chromaHue.appendChild(div);
  });
}
colorInput.addEventListener("input", () => {
  showShades();
});
