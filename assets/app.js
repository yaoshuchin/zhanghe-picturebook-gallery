(() => {
  const CATEGORY_META = {
    "品格與情緒成長": { color: "#d97736", icon: "🌱" },
    "親情與暖心陪伴": { color: "#d45d79", icon: "💝" },
    "動物奇遇與寓言": { color: "#4e9a6b", icon: "🐾" },
    "奇幻冒險與推理": { color: "#7c5cbf", icon: "🔮" },
    "自然生態與環境": { color: "#2d8aa6", icon: "🌏" },
    "歷史人文與百科": { color: "#5c6f84", icon: "📖" }
  };

  const SESSION_KEY = "zh_gallery_unlocked_data_v2";
  const PREF_FONT_KEY = "zh_gallery_font";
  const PREF_THEME_KEY = "zh_gallery_theme";

  let allBooks = [];
  let filteredBooks = [];
  let activeCategory = "全部作品";
  let searchQuery = "";
  let currentLbIndex = -1;

  // 音訊播放狀態
  const audioPlayer = new Audio();
  let activeAudioBtn = null;
  let activeAudioSrc = "";

  // 自動播放狀態（語音導覽）
  let apRunning = false;
  let apIndex = 0;
  let apTimer = null;

  // 純圖輪播狀態（每 10 秒、無聲）
  let psRunning = false;
  let psIndex = 0;
  let psInterval = null;
  let psElapsedMs = 0;
  const PS_DURATION_MS = 10000;

  const gateOverlay = document.getElementById("gateOverlay");
  const gateForm = document.getElementById("gateForm");
  const passkeyInput = document.getElementById("passkeyInput");
  const gateError = document.getElementById("gateError");
  const appShell = document.getElementById("appShell");

  const statsPanel = document.getElementById("statsPanel");
  const lockBtn = document.getElementById("lockBtn");
  const stackedBar = document.getElementById("stackedBar");
  const chartBars = document.getElementById("chartBars");
  const tabList = document.getElementById("tabList");
  const searchInput = document.getElementById("searchInput");
  const gallerySection = document.getElementById("gallerySection");
  const qrStage = document.getElementById("qrStage");
  const galleryGrid = document.getElementById("galleryGrid");
  const resultCount = document.getElementById("resultCount");
  const emptyState = document.getElementById("emptyState");

  // 自動播放 DOM
  const autoplayStage = document.getElementById("autoplayStage");
  const apToggleBtn = document.getElementById("apToggleBtn");
  const apPrevBtn = document.getElementById("apPrevBtn");
  const apNextBtn = document.getElementById("apNextBtn");
  const apFullscreenBtn = document.getElementById("apFullscreenBtn");
  const apModeSelect = document.getElementById("apModeSelect");
  const apCounter = document.getElementById("apCounter");
  const apImg = document.getElementById("apImg");
  const apCategory = document.getElementById("apCategory");
  const apStatus = document.getElementById("apStatus");
  const apTitle = document.getElementById("apTitle");
  const apAuthor = document.getElementById("apAuthor");
  const apSummary = document.getElementById("apSummary");
  const apOcr = document.getElementById("apOcr");
  const apSummaryBlock = document.getElementById("apSummaryBlock");
  const apOcrBlock = document.getElementById("apOcrBlock");

  // 純圖輪播 DOM
  const photoSlideStage = document.getElementById("photoSlideStage");
  const psToggleBtn = document.getElementById("psToggleBtn");
  const psPrevBtn = document.getElementById("psPrevBtn");
  const psNextBtn = document.getElementById("psNextBtn");
  const psFullscreenBtn = document.getElementById("psFullscreenBtn");
  const psTimerText = document.getElementById("psTimerText");
  const psCounter = document.getElementById("psCounter");
  const psProgressBar = document.getElementById("psProgressBar");
  const psImg = document.getElementById("psImg");

  // 單獨放大照片 DOM
  const zoomModal = document.getElementById("zoomModal");
  const zoomCaption = document.getElementById("zoomCaption");
  const zoomToggleScale = document.getElementById("zoomToggleScale");
  const zoomCloseBtn = document.getElementById("zoomCloseBtn");
  const zoomStage = document.getElementById("zoomStage");
  const zoomImg = document.getElementById("zoomImg");

  // 燈箱 DOM
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lbImg");
  const lbCategory = document.getElementById("lbCategory");
  const lbIndex = document.getElementById("lbIndex");
  const lbTitle = document.getElementById("lbTitle");
  const lbAuthor = document.getElementById("lbAuthor");
  const lbPlaySummary = document.getElementById("lbPlaySummary");
  const lbPlayOcr = document.getElementById("lbPlayOcr");
  const lbSummary = document.getElementById("lbSummary");
  const lbOcr = document.getElementById("lbOcr");
  const lbClose = document.getElementById("lbClose");
  const lbPrev = document.getElementById("lbPrev");
  const lbNext = document.getElementById("lbNext");

  // 字級與布景設定
  function applyFont(font) {
    document.documentElement.setAttribute("data-font", font);
    localStorage.setItem(PREF_FONT_KEY, font);
    document.querySelectorAll("#fontSelector .tool-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.font === font);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(PREF_THEME_KEY, theme);
    document.querySelectorAll("#themeSelector .tool-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.theme === theme);
    });
  }

  document.querySelectorAll("#fontSelector .tool-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyFont(btn.dataset.font));
  });
  document.querySelectorAll("#themeSelector .tool-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.theme));
  });
  applyFont(localStorage.getItem(PREF_FONT_KEY) || "md");
  applyTheme(localStorage.getItem(PREF_THEME_KEY) || "light");

  // 音檔路徑 helper
  function getAudioPath(bookId, kind) {
    return `audio/${String(bookId).padStart(2, "0")}_${kind}.mp3`;
  }

  function stopAudio() {
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
    audioPlayer.onended = null;
    if (activeAudioBtn) {
      activeAudioBtn.classList.remove("playing");
      if (activeAudioBtn.dataset.origLabel) {
        activeAudioBtn.textContent = activeAudioBtn.dataset.origLabel;
      }
      activeAudioBtn = null;
    }
    activeAudioSrc = "";
  }

  function toggleAudio(src, btn) {
    if (apRunning) stopAutoplay();
    if (activeAudioSrc === src && !audioPlayer.paused) {
      stopAudio();
      return;
    }
    stopAudio();
    activeAudioSrc = src;
    activeAudioBtn = btn;
    if (btn) {
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.classList.add("playing");
      btn.textContent = btn.dataset.origLabel.includes("說明") ? "⏸ 暫停說明" : "⏸ 暫停原文";
    }
    audioPlayer.src = src;
    audioPlayer.play().catch(() => {});
    audioPlayer.onended = () => stopAudio();
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function decryptVault(passkey) {
    let vault = window.__VAULT__;
    if (!vault) {
      const res = await fetch("assets/vault.enc.json", { cache: "no-store" });
      if (!res.ok) throw new Error("無法載入加密資料");
      vault = await res.json();
    }

    const saltBytes = b64ToBytes(vault.salt);
    const ivBytes = b64ToBytes(vault.iv);
    const dataBytes = b64ToBytes(vault.data);

    let decryptedBytes;
    if (window.crypto && window.crypto.subtle) {
      const enc = new TextEncoder();
      const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        enc.encode(passkey),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
      );
      const aesKey = await window.crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: saltBytes, iterations: vault.iter, hash: "SHA-256" },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
      );
      const decryptedBuf = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: ivBytes },
        aesKey,
        dataBytes
      );
      decryptedBytes = new Uint8Array(decryptedBuf);
    } else if (window.VaultCryptoFallback) {
      decryptedBytes = window.VaultCryptoFallback.decrypt(
        passkey, saltBytes, vault.iter, ivBytes, dataBytes
      );
    } else {
      throw new Error("目前瀏覽器環境不支援加密驗證");
    }

    return JSON.parse(new TextDecoder().decode(decryptedBytes));
  }

  function unlockWithBooks(books) {
    allBooks = books;
    gateOverlay.classList.add("hidden");
    appShell.classList.remove("hidden");
    renderStats();
    renderTabs();
    applyFilter();
  }

  gateForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    gateError.textContent = "";
    const key = passkeyInput.value.trim();
    if (!key) return;
    try {
      const books = await decryptVault(key);
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(books));
      passkeyInput.value = "";
      unlockWithBooks(books);
    } catch {
      gateError.textContent = "通行金鑰驗證失敗，請確認後重試。";
      passkeyInput.select();
    }
  });

  lockBtn.addEventListener("click", () => {
    stopAutoplay();
    stopPhotoSlide();
    stopAudio();
    sessionStorage.removeItem(SESSION_KEY);
    allBooks = [];
    galleryGrid.innerHTML = "";
    appShell.classList.add("hidden");
    gateOverlay.classList.remove("hidden");
    passkeyInput.focus();
  });

  function getCategoryCounts() {
    const counts = {};
    for (const cat of Object.keys(CATEGORY_META)) counts[cat] = 0;
    for (const b of allBooks) counts[b.category] = (counts[b.category] || 0) + 1;
    return counts;
  }

  function renderStats() {
    document.getElementById("kpiTotal").textContent = allBooks.length;
    const counts = getCategoryCounts();
    const total = allBooks.length || 1;
    stackedBar.innerHTML = "";
    chartBars.innerHTML = "";

    Object.entries(CATEGORY_META).forEach(([cat, meta]) => {
      const n = counts[cat] || 0;
      const pct = ((n / total) * 100).toFixed(1);

      const seg = document.createElement("div");
      seg.className = "stacked-seg";
      seg.style.width = `${pct}%`;
      seg.style.background = meta.color;
      seg.title = `${cat}: ${n} 件 (${pct}%)`;
      seg.addEventListener("click", () => selectCategory(cat));
      stackedBar.appendChild(seg);

      const item = document.createElement("div");
      item.className = "bar-item";
      item.innerHTML = `
        <div class="bar-label-row">
          <span>${meta.icon} ${cat}</span>
          <span>${n} 件 (${pct}%)</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${pct}%; background:${meta.color};"></div>
        </div>
      `;
      item.addEventListener("click", () => selectCategory(cat));
      chartBars.appendChild(item);
    });
  }

  function renderTabs() {
    const counts = getCategoryCounts();
    const tabs = [{ name: "全部作品", icon: "✨", count: allBooks.length }];
    for (const [cat, meta] of Object.entries(CATEGORY_META)) {
      tabs.push({ name: cat, icon: meta.icon, count: counts[cat] || 0 });
    }
    tabs.push({ name: "自動播放", icon: "▶️", count: allBooks.length, isAutoplay: true });
    tabs.push({ name: "純圖輪播", icon: "🖼️", count: allBooks.length, isAutoplay: true });
    tabs.push({ name: "QR", icon: "📱", count: 2, isAutoplay: true });

    tabList.innerHTML = "";
    tabs.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.className = `tab-btn ${t.isAutoplay ? "tab-autoplay" : ""} ${activeCategory === t.name ? "active" : ""}`;
      btn.setAttribute("aria-selected", activeCategory === t.name ? "true" : "false");
      btn.innerHTML = `<span>${t.icon} ${t.name}</span><span class="tab-count">${t.count}</span>`;
      btn.addEventListener("click", () => selectCategory(t.name));
      tabList.appendChild(btn);
    });
  }

  function selectCategory(cat) {
    if (activeCategory === "自動播放" && cat !== "自動播放") {
      stopAutoplay();
    }
    if (activeCategory === "純圖輪播" && cat !== "純圖輪播") {
      stopPhotoSlide();
    }
    activeCategory = cat;
    renderTabs();

    if (cat === "自動播放") {
      gallerySection.classList.add("hidden");
      photoSlideStage.classList.add("hidden");
      qrStage.classList.add("hidden");
      autoplayStage.classList.remove("hidden");
      apIndex = 0;
      renderAutoplaySlide();
    } else if (cat === "純圖輪播") {
      gallerySection.classList.add("hidden");
      autoplayStage.classList.add("hidden");
      qrStage.classList.add("hidden");
      photoSlideStage.classList.remove("hidden");
      psIndex = 0;
      renderPhotoSlide();
    } else if (cat === "QR") {
      gallerySection.classList.add("hidden");
      autoplayStage.classList.add("hidden");
      photoSlideStage.classList.add("hidden");
      qrStage.classList.remove("hidden");
    } else {
      autoplayStage.classList.add("hidden");
      photoSlideStage.classList.add("hidden");
      qrStage.classList.add("hidden");
      gallerySection.classList.remove("hidden");
      applyFilter();
    }
  }

  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    if (activeCategory === "自動播放" || activeCategory === "純圖輪播" || activeCategory === "QR") {
      selectCategory("全部作品");
    } else {
      applyFilter();
    }
  });

  function applyFilter() {
    filteredBooks = allBooks.filter((b) => {
      const matchCat = activeCategory === "全部作品" || b.category === activeCategory;
      const matchSearch =
        !searchQuery ||
        b.title.toLowerCase().includes(searchQuery) ||
        b.category.toLowerCase().includes(searchQuery) ||
        (b.author && b.author.toLowerCase().includes(searchQuery)) ||
        (b.class_name && b.class_name.toLowerCase().includes(searchQuery)) ||
        b.summary.toLowerCase().includes(searchQuery) ||
        (b.ocr && b.ocr.toLowerCase().includes(searchQuery));
      return matchCat && matchSearch;
    });
    renderGallery();
  }

  function renderGallery() {
    resultCount.textContent = `顯示 ${filteredBooks.length} 件作品${activeCategory !== "全部作品" ? `（${activeCategory}）` : ""}`;
    galleryGrid.innerHTML = "";

    if (filteredBooks.length === 0) {
      emptyState.classList.remove("hidden");
      return;
    }
    emptyState.classList.add("hidden");

    filteredBooks.forEach((b, idx) => {
      const meta = CATEGORY_META[b.category] || { color: "#777", icon: "📘" };
      const card = document.createElement("article");
      card.className = "book-card";
      card.innerHTML = `
        <div class="card-thumb">
          <img src="images/${encodeURIComponent(b.file)}" alt="${b.title}" loading="lazy" />
        </div>
        <div class="card-body">
          <div class="card-top">
            <span class="cat-badge" style="background:${meta.color}">${meta.icon} ${b.category}</span>
            <span class="index-badge">#${String(b.id).padStart(2, "0")}</span>
          </div>
          <h3 class="card-title">${b.title}</h3>
          ${b.author ? `<div class="author-tag">✍️ ${b.class_name || ""} ${b.author}</div>` : ""}
          <div class="audio-btn-row">
            <button type="button" class="audio-btn js-play-sum">🔊 播放說明</button>
            <button type="button" class="audio-btn audio-btn-alt js-play-ocr">🗣️ 播放原文</button>
          </div>
          <div>
            <div class="block-label">🎨 繪圖說明</div>
            <p class="card-summary">${b.summary}</p>
          </div>
          <div class="card-ocr-box">
            <div class="block-label">📝 原文（OCR）</div>
            <p class="card-ocr">${b.ocr || ""}</p>
          </div>
        </div>
      `;

      const btnSum = card.querySelector(".js-play-sum");
      const btnOcr = card.querySelector(".js-play-ocr");
      btnSum.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleAudio(getAudioPath(b.id, "summary"), btnSum);
      });
      btnOcr.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleAudio(getAudioPath(b.id, "ocr"), btnOcr);
      });

      card.addEventListener("click", () => openLightbox(idx));
      galleryGrid.appendChild(card);
    });
  }

  // 自動播放功能
  function renderAutoplaySlide() {
    if (!allBooks.length) return;
    const b = allBooks[apIndex];
    const meta = CATEGORY_META[b.category] || { color: "#777", icon: "📘" };
    apImg.src = `images/${encodeURIComponent(b.file)}`;
    apImg.alt = b.title;
    apCategory.textContent = `${meta.icon} ${b.category}`;
    apCategory.style.background = meta.color;
    apTitle.textContent = b.title;
    apAuthor.textContent = b.author ? `✍️ 繪本作者：${b.class_name || ""} ${b.author}` : "";
    apSummary.textContent = b.summary;
    apOcr.textContent = b.ocr || "";
    apCounter.textContent = `${apIndex + 1} / ${allBooks.length}`;
    apSummaryBlock.classList.remove("speaking");
    apOcrBlock.classList.remove("speaking");
  }

  function playAutoplayStep() {
    if (!apRunning || !allBooks.length) return;
    const b = allBooks[apIndex];
    const mode = apModeSelect.value;

    const playOcrPhase = () => {
      if (!apRunning) return;
      apSummaryBlock.classList.remove("speaking");
      apOcrBlock.classList.add("speaking");
      apStatus.textContent = "🗣️ 正在朗讀：作品原文";
      audioPlayer.src = getAudioPath(b.id, "ocr");
      audioPlayer.play().catch(() => {});
      audioPlayer.onended = () => {
        apOcrBlock.classList.remove("speaking");
        if (!apRunning) return;
        apStatus.textContent = "⏳ 即將切換下一件作品...";
        apTimer = setTimeout(() => {
          apIndex = (apIndex + 1) % allBooks.length;
          renderAutoplaySlide();
          playAutoplayStep();
        }, 1200);
      };
    };

    const playSummaryPhase = () => {
      if (!apRunning) return;
      apOcrBlock.classList.remove("speaking");
      apSummaryBlock.classList.add("speaking");
      apStatus.textContent = "🔊 正在朗讀：繪圖說明";
      audioPlayer.src = getAudioPath(b.id, "summary");
      audioPlayer.play().catch(() => {});
      audioPlayer.onended = () => {
        apSummaryBlock.classList.remove("speaking");
        if (!apRunning) return;
        if (mode === "both") {
          apTimer = setTimeout(playOcrPhase, 600);
        } else {
          apStatus.textContent = "⏳ 即將切換下一件作品...";
          apTimer = setTimeout(() => {
            apIndex = (apIndex + 1) % allBooks.length;
            renderAutoplaySlide();
            playAutoplayStep();
          }, 1200);
        }
      };
    };

    if (mode === "ocr") {
      playOcrPhase();
    } else {
      playSummaryPhase();
    }
  }

  function startAutoplay() {
    stopAudio();
    apRunning = true;
    apToggleBtn.textContent = "⏸ 暫停自動播放";
    renderAutoplaySlide();
    playAutoplayStep();
  }

  function stopAutoplay() {
    apRunning = false;
    if (apTimer) {
      clearTimeout(apTimer);
      apTimer = null;
    }
    stopAudio();
    apToggleBtn.textContent = "▶️ 開始自動播放";
    apStatus.textContent = "已暫停";
    apSummaryBlock.classList.remove("speaking");
    apOcrBlock.classList.remove("speaking");
  }

  apToggleBtn.addEventListener("click", () => {
    if (apRunning) stopAutoplay();
    else startAutoplay();
  });

  apPrevBtn.addEventListener("click", () => {
    if (!allBooks.length) return;
    const wasRunning = apRunning;
    stopAutoplay();
    apIndex = (apIndex - 1 + allBooks.length) % allBooks.length;
    renderAutoplaySlide();
    if (wasRunning) startAutoplay();
  });

  apNextBtn.addEventListener("click", () => {
    if (!allBooks.length) return;
    const wasRunning = apRunning;
    stopAutoplay();
    apIndex = (apIndex + 1) % allBooks.length;
    renderAutoplaySlide();
    if (wasRunning) startAutoplay();
  });

  // 全螢幕切換（自動播放 & 純圖輪播共用）
  function toggleStageFullscreen(el) {
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  apFullscreenBtn.addEventListener("click", () => toggleStageFullscreen(autoplayStage));
  psFullscreenBtn.addEventListener("click", () => toggleStageFullscreen(photoSlideStage));

  document.addEventListener("fullscreenchange", () => {
    const inFs = Boolean(document.fullscreenElement);
    apFullscreenBtn.textContent = document.fullscreenElement === autoplayStage ? "✕ 退出全螢幕" : "⛶ 全螢幕";
    psFullscreenBtn.textContent = document.fullscreenElement === photoSlideStage ? "✕ 退出全螢幕" : "⛶ 全螢幕";
    if (!inFs && zoomModal.parentElement !== document.body) {
      document.body.appendChild(zoomModal);
    }
  });

  // 純圖自動播放功能（每 10 秒、完全無聲）
  function renderPhotoSlide() {
    if (!allBooks.length) return;
    const b = allBooks[psIndex];
    psImg.src = `images/${encodeURIComponent(b.file)}`;
    psImg.alt = b.title;
    psCounter.textContent = `${psIndex + 1} / ${allBooks.length}`;
    psProgressBar.style.width = "0%";
  }

  function startPhotoSlide() {
    stopAutoplay();
    stopAudio();
    psRunning = true;
    psToggleBtn.textContent = "⏸ 暫停純圖輪播";
    psElapsedMs = 0;
    renderPhotoSlide();
    psInterval = setInterval(() => {
      psElapsedMs += 200;
      const pct = Math.min(100, (psElapsedMs / PS_DURATION_MS) * 100);
      psProgressBar.style.width = `${pct}%`;
      const remainSec = Math.max(1, Math.ceil((PS_DURATION_MS - psElapsedMs) / 1000));
      psTimerText.textContent = `每 10 秒自動切換（靜音）｜剩餘 ${remainSec} 秒`;
      if (psElapsedMs >= PS_DURATION_MS) {
        psElapsedMs = 0;
        psIndex = (psIndex + 1) % allBooks.length;
        renderPhotoSlide();
      }
    }, 200);
  }

  function stopPhotoSlide() {
    psRunning = false;
    if (psInterval) {
      clearInterval(psInterval);
      psInterval = null;
    }
    psToggleBtn.textContent = "▶️ 開始純圖輪播";
    psTimerText.textContent = "每 10 秒自動切換（靜音）";
    psProgressBar.style.width = "0%";
  }

  psToggleBtn.addEventListener("click", () => {
    if (psRunning) stopPhotoSlide();
    else startPhotoSlide();
  });

  psPrevBtn.addEventListener("click", () => {
    if (!allBooks.length) return;
    const wasRunning = psRunning;
    stopPhotoSlide();
    psIndex = (psIndex - 1 + allBooks.length) % allBooks.length;
    renderPhotoSlide();
    if (wasRunning) startPhotoSlide();
  });

  psNextBtn.addEventListener("click", () => {
    if (!allBooks.length) return;
    const wasRunning = psRunning;
    stopPhotoSlide();
    psIndex = (psIndex + 1) % allBooks.length;
    renderPhotoSlide();
    if (wasRunning) startPhotoSlide();
  });

  // 單獨點擊照片放大檢視器
  function openZoomViewer(src, caption) {
    if (!src) return;
    const host = document.fullscreenElement || document.body;
    if (zoomModal.parentElement !== host) {
      host.appendChild(zoomModal);
    }
    zoomImg.src = src;
    zoomImg.alt = caption || "";
    zoomCaption.textContent = caption || "";
    zoomStage.classList.remove("zoomed");
    zoomToggleScale.textContent = "🔍 放大 1.6x";
    zoomModal.classList.remove("hidden");
  }

  function closeZoomViewer() {
    zoomModal.classList.add("hidden");
    zoomImg.src = "";
    zoomStage.classList.remove("zoomed");
  }

  function toggleZoomScale() {
    const zoomed = zoomStage.classList.toggle("zoomed");
    zoomToggleScale.textContent = zoomed ? "🔎 還原大小" : "🔍 放大 1.6x";
  }

  apImg.addEventListener("click", () => openZoomViewer(apImg.src, apImg.alt));
  psImg.addEventListener("click", () => openZoomViewer(psImg.src, psImg.alt));
  lbImg.addEventListener("click", () => openZoomViewer(lbImg.src, lbImg.alt));
  document.querySelectorAll(".qr-img").forEach((img) => {
    img.addEventListener("click", () => openZoomViewer(img.src, img.alt));
  });
  document.querySelectorAll(".qr-copy-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const url = btn.dataset.url;
      if (!url) return;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => {
          btn.textContent = "✅ 已複製";
          setTimeout(() => (btn.textContent = "📋 複製"), 1500);
        }).catch(() => {});
      }
    });
  });
  zoomImg.addEventListener("click", toggleZoomScale);
  zoomToggleScale.addEventListener("click", toggleZoomScale);
  zoomCloseBtn.addEventListener("click", closeZoomViewer);
  zoomModal.addEventListener("click", (e) => {
    if (e.target === zoomStage) closeZoomViewer();
  });

  // 燈箱功能
  function openLightbox(idx) {
    currentLbIndex = idx;
    const b = filteredBooks[idx];
    if (!b) return;
    stopAudio();
    const meta = CATEGORY_META[b.category] || { color: "#777", icon: "📘" };
    lbImg.src = `images/${encodeURIComponent(b.file)}`;
    lbImg.alt = b.title;
    lbCategory.textContent = `${meta.icon} ${b.category}`;
    lbCategory.style.background = meta.color;
    lbIndex.textContent = `#${String(b.id).padStart(2, "0")}（${idx + 1} / ${filteredBooks.length}）`;
    lbTitle.textContent = b.title;
    lbAuthor.textContent = b.author ? `✍️ 繪本作者：${b.class_name || ""} ${b.author}` : "";
    lbAuthor.classList.toggle("hidden", !b.author);
    lbSummary.textContent = b.summary;
    lbOcr.textContent = b.ocr || "";

    lbPlaySummary.dataset.origLabel = "🔊 播放說明";
    lbPlaySummary.textContent = "🔊 播放說明";
    lbPlayOcr.dataset.origLabel = "🗣️ 播放原文";
    lbPlayOcr.textContent = "🗣️ 播放原文";
    lbPlaySummary.onclick = () => toggleAudio(getAudioPath(b.id, "summary"), lbPlaySummary);
    lbPlayOcr.onclick = () => toggleAudio(getAudioPath(b.id, "ocr"), lbPlayOcr);

    lightbox.classList.remove("hidden");
  }

  function closeLightbox() {
    stopAudio();
    lightbox.classList.add("hidden");
    lbImg.src = "";
  }

  lbClose.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  lbPrev.addEventListener("click", () => {
    if (filteredBooks.length === 0) return;
    openLightbox((currentLbIndex - 1 + filteredBooks.length) % filteredBooks.length);
  });

  lbNext.addEventListener("click", () => {
    if (filteredBooks.length === 0) return;
    openLightbox((currentLbIndex + 1) % filteredBooks.length);
  });

  document.addEventListener("keydown", (e) => {
    if (!zoomModal.classList.contains("hidden")) {
      if (e.key === "Escape") closeZoomViewer();
      return;
    }
    if (lightbox.classList.contains("hidden")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") lbPrev.click();
    if (e.key === "ArrowRight") lbNext.click();
  });

  const cached = sessionStorage.getItem(SESSION_KEY);
  if (cached) {
    try {
      const books = JSON.parse(cached);
      if (Array.isArray(books) && books.length > 0) unlockWithBooks(books);
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }
})();
