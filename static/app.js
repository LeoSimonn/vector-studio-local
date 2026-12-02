// Vector Studio — Frontend Controller (Rustorizer + Unlimited-SVG BF16 + VTracer)
(() => {
  const el = (id) => document.getElementById(id);

  // State
  const state = {
    page: "studio",
    engine: "rustorizer",
    rzPreset: "clipart",
    vtPreset: "logo",
    serverReady: false,
    rustorizerAvailable: true,
    vtracerAvailable: true,
    generating: false,
    wireframe: false,
    abortController: null,
    originalDataUrl: null,
    preparedDataUrl: null,
    cleanPngDataUrl: null,
    fileName: "imagem",
    imgWidth: 0,
    imgHeight: 0,
    rawOutput: "",
    currentSvg: "",
    svgBlobUrl: null,
    history: [],
    lastLogs: [],
  };

  // Theme (Light default, persisted)
  const themeBtn = el("themeBtn");
  const themeIcon = el("themeIcon");
  function applyTheme(theme, persist = false) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
      themeIcon.innerHTML = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>';
    } else {
      document.documentElement.removeAttribute("data-theme");
      themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    }
    if (persist) {
      try { localStorage.setItem("vector-studio-theme-v2", theme); } catch (_) {}
    }
    if (state.wireframe && state.currentSvg) renderSvgPreview(state.currentSvg, true);
  }
  const savedTheme = (() => { try { return localStorage.getItem("vector-studio-theme-v2"); } catch (_) { return null; } })();
  applyTheme(savedTheme === "light" ? "light" : "dark", false);
  themeBtn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    applyTheme(isDark ? "light" : "dark", true);
  });

  // DOM Elements
  const statusPill = el("statusPill");
  const statusText = el("statusText");
  const dropzone = el("dropzone");
  const fileInput = el("fileInput");
  const thumbCard = el("thumbCard");
  const thumbImg = el("thumbImg");
  const thumbName = el("thumbName");
  const thumbDims = el("thumbDims");
  const clearImgBtn = el("clearImgBtn");
  const smartHint = el("smartHint");
  const smartHintText = el("smartHintText");
  const smartHintAction = el("smartHintAction");

  const engineRustorizerBtn = el("engineRustorizerBtn");
  const engineAiBtn = el("engineAiBtn");
  const engineVtracerBtn = el("engineVtracerBtn");
  const engineCaption = el("engineCaption");

  const rustorizerControls = el("rustorizerControls");
  const aiControls = el("aiControls");
  const vtracerControls = el("vtracerControls");
  const rzAdvanced = el("rzAdvanced");
  const aiAdvanced = el("aiAdvanced");
  const vtAdvanced = el("vtAdvanced");

  const rzRemoveBg = el("rzRemoveBg");
  const rzAlgorithm = el("rzAlgorithm");

  const tempInput = el("tempInput");
  const tempVal = el("tempVal");
  const maxTokensInput = el("maxTokensInput");
  const maxTokensVal = el("maxTokensVal");
  const topPInput = el("topPInput");
  const topPVal = el("topPVal");
  const padMode = el("padMode");
  const alphaBgMode = el("alphaBgMode");
  const promptInput = el("promptInput");
  const antiLoopCheck = el("antiLoopCheck");
  const livePreviewCheck = el("livePreviewCheck");

  const vtCleanEdges = el("vtCleanEdges");
  const vtSpeckle = el("vtSpeckle");
  const vtSpeckleVal = el("vtSpeckleVal");
  const vtColor = el("vtColor");
  const vtColorVal = el("vtColorVal");
  const vtCorner = el("vtCorner");
  const vtCornerVal = el("vtCornerVal");
  const vtHierarchical = el("vtHierarchical");

  const generateBtn = el("generateBtn");
  const stopBtn = el("stopBtn");
  const copyBtn = el("copyBtn");
  const downloadBtn = el("downloadBtn");
  const progressBar = el("progressBar");

  const statEngine = el("statEngine");
  const statTime = el("statTime");
  const statShapes = el("statShapes");
  const statTokensWrap = el("statTokensWrap");
  const statTokens = el("statTokens");
  const statSpeed = el("statSpeed");

  const inputViewport = el("inputViewport");
  const inputEmpty = el("inputEmpty");
  const inputPreviewImg = el("inputPreviewImg");
  const showPreparedToggle = el("showPreparedToggle");
  const splitZoomRange = el("splitZoomRange");
  const splitZoomLabel = el("splitZoomLabel");
  const syncPanBtn = el("syncPanBtn");
  const svgViewport = el("svgViewport");
  const svgEmpty = el("svgEmpty");
  const svgPreviewImg = el("svgPreviewImg");
  const svgCardTitle = el("svgCardTitle");
  const compareBox = el("compareBox");
  const compareBaseLayer = el("compareBaseLayer");
  const compareSvgLayer = el("compareSvgLayer");
  const compareBaseImg = el("compareBaseImg");
  const compareSvgImg = el("compareSvgImg");
  const compareOverlay = el("compareOverlay");
  const compareDividerHit = el("compareDividerHit");
  const compareUsePrepared = el("compareUsePrepared");
  const cmpZoomRange = el("cmpZoomRange");
  const cmpZoomLabel = el("cmpZoomLabel");
  const zoomRange = el("zoomRange");
  const zoomLabel = el("zoomLabel");
  const inspectStage = el("inspectStage");
  const inspectSvgImg = el("inspectSvgImg");
  const inspectEmpty = el("inspectEmpty");
  const wireframeSplitBtn = el("wireframeSplitBtn");
  const wireframeInspectBtn = el("wireframeInspectBtn");
  const codeBox = el("codeBox");
  const codeStats = el("codeStats");
  const showRawOutput = el("showRawOutput");
  const historyBar = el("historyBar");
  const logsDialog = el("logsDialog");
  const logsPre = el("logsPre");
  const shortcutsDialog = el("shortcutsDialog");
  const toast = el("toast");

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  // ===================== NAVIGATION =====================
  function setPage(page) {
    state.page = page;
    document.querySelectorAll("header .seg-btn[data-page]").forEach((b) => {
      b.classList.toggle("active", b.dataset.page === page);
    });
    document.querySelectorAll(".page-view").forEach((v) => {
      v.classList.toggle("active", v.id === `page-${page}`);
    });
  }
  document.querySelectorAll("header .seg-btn[data-page]").forEach((b) => {
    b.addEventListener("click", () => setPage(b.dataset.page));
  });
  el("guideBackStudioBtn").addEventListener("click", () => setPage("studio"));
  el("openGuideQuick").addEventListener("click", () => setPage("guide"));

  // Dialogs
  statusPill.addEventListener("click", () => {
    logsPre.textContent = state.lastLogs.length ? state.lastLogs.join("\n") : "Sem logs disponíveis ainda.";
    logsDialog.showModal();
  });
  el("closeLogsBtn").addEventListener("click", () => logsDialog.close());
  el("shortcutsBtn").addEventListener("click", () => shortcutsDialog.showModal());
  el("closeShortcutsBtn").addEventListener("click", () => shortcutsDialog.close());

  // ===================== SERVER STATUS =====================
  async function pollStatus() {
    try {
      const res = await fetch("/api/status");
      const data = await res.json();
      state.lastLogs = data.logs || [];
      state.vtracerAvailable = data.vtracer_available !== false;
      state.rustorizerAvailable = data.rustorizer_available !== false;
      updateSetupBadges(Boolean(data.ready), state.rustorizerAvailable, state.vtracerAvailable);
      if (logsDialog.open) {
        logsPre.textContent = state.lastLogs.join("\n") || JSON.stringify(data, null, 2);
      }
      if (data.ready) {
        state.serverReady = true;
        statusPill.className = "status-pill ready";
        statusText.textContent = "Todos os motores prontos";
      } else if (data.loading || data.managed_process_running) {
        state.serverReady = false;
        statusPill.className = "status-pill";
        statusText.textContent = "Carregando IA na GPU...";
      } else {
        state.serverReady = false;
        statusPill.className = state.rustorizerAvailable || state.vtracerAvailable ? "status-pill ready" : "status-pill offline";
        statusText.textContent = state.rustorizerAvailable ? "Rustorizer pronto (IA offline)" : "Servidor offline";
      }
    } catch (_) {
      state.serverReady = false;
      statusPill.className = "status-pill offline";
      statusText.textContent = "Desconectado";
    }
    updateButtons();
    setTimeout(pollStatus, state.serverReady ? 8000 : 2500);
  }
  pollStatus();

  // ===================== ENGINE & PRESETS =====================
  const engineMeta = {
    rustorizer: {
      caption: "Traçado geométrico preciso com gradientes SVG reais e limpeza MRF de bordas.",
      btnLabel: "Vetorizar com Rustorizer",
    },
    ai: {
      caption: "Modelo baidu/Unlimited-SVG (BF16 · 2048px) na GPU — camadas semânticas e cenas complexas.",
      btnLabel: "Gerar SVG com IA",
    },
    vtracer: {
      caption: "Vetorização ultrarrápida com limpeza 2× de anti-aliasing — ótima para silhuetas e P&B.",
      btnLabel: "Vetorizar com VTracer",
    },
  };

  const aiPresets = {
    cad: { temp: 0.0, topP: 1.0, maxTokens: 30000, antiLoop: false },
    art: { temp: 0.25, topP: 0.95, maxTokens: 30000, antiLoop: false },
    photo: { temp: 0.65, topP: 0.95, maxTokens: 30000, antiLoop: true },
  };

  const vtPresetDefaults = {
    logo: { speckle: 4, color: 6, corner: 60, cleanEdges: true },
    poster: { speckle: 4, color: 6, corner: 60, cleanEdges: false },
    bw: { speckle: 4, color: 6, corner: 60, cleanEdges: true },
  };

  function updateButtons() {
    const hasImg = Boolean(state.preparedDataUrl);
    let canRun = false;
    if (hasImg && !state.generating) {
      if (state.engine === "rustorizer") canRun = state.rustorizerAvailable;
      else if (state.engine === "vtracer") canRun = state.vtracerAvailable;
      else canRun = state.serverReady;
    }
    generateBtn.disabled = !canRun;
    generateBtn.textContent = engineMeta[state.engine].btnLabel;
    stopBtn.style.display = state.generating && state.engine === "ai" ? "inline-flex" : "none";
    copyBtn.disabled = !state.currentSvg;
    downloadBtn.disabled = !state.currentSvg;
  }

  function setEngine(engine) {
    state.engine = engine;
    engineRustorizerBtn.classList.toggle("active", engine === "rustorizer");
    engineAiBtn.classList.toggle("active", engine === "ai");
    engineVtracerBtn.classList.toggle("active", engine === "vtracer");
    engineCaption.textContent = engineMeta[engine].caption;

    rustorizerControls.style.display = engine === "rustorizer" ? "" : "none";
    rzAdvanced.style.display = engine === "rustorizer" ? "" : "none";
    aiControls.style.display = engine === "ai" ? "" : "none";
    aiAdvanced.style.display = engine === "ai" ? "" : "none";
    vtracerControls.style.display = engine === "vtracer" ? "" : "none";
    vtAdvanced.style.display = engine === "vtracer" ? "" : "none";
    updateButtons();
  }

  function selectRzPreset(presetKey) {
    state.rzPreset = presetKey;
    document.querySelectorAll(".rz-preset").forEach((b) => {
      b.classList.toggle("active", b.dataset.rz === presetKey);
    });
  }

  function selectAiPreset(presetKey) {
    const p = aiPresets[presetKey];
    if (!p) return;
    document.querySelectorAll("#aiControls .preset-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === presetKey);
    });
    tempInput.value = p.temp;
    topPInput.value = p.topP;
    maxTokensInput.value = p.maxTokens;
    antiLoopCheck.checked = !!p.antiLoop;
    syncSliders();
  }

  function selectVtPreset(presetKey) {
    const cfg = vtPresetDefaults[presetKey];
    if (!cfg) return;
    state.vtPreset = presetKey;
    document.querySelectorAll(".vt-preset").forEach((b) => {
      b.classList.toggle("active", b.dataset.vt === presetKey);
    });
    vtSpeckle.value = cfg.speckle;
    vtColor.value = cfg.color;
    vtCorner.value = cfg.corner;
    vtCleanEdges.checked = cfg.cleanEdges;
    vtSpeckleVal.textContent = cfg.speckle;
    vtColorVal.textContent = cfg.color;
    vtCornerVal.textContent = cfg.corner;
  }

  function syncSliders() {
    tempVal.textContent = Number(tempInput.value).toFixed(2);
    maxTokensVal.textContent = maxTokensInput.value;
    topPVal.textContent = Number(topPInput.value).toFixed(2);
  }

  engineRustorizerBtn.addEventListener("click", () => setEngine("rustorizer"));
  engineAiBtn.addEventListener("click", () => setEngine("ai"));
  engineVtracerBtn.addEventListener("click", () => setEngine("vtracer"));
  document.querySelectorAll(".rz-preset").forEach((btn) => {
    btn.addEventListener("click", () => selectRzPreset(btn.dataset.rz));
  });
  document.querySelectorAll("#aiControls .preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => selectAiPreset(btn.dataset.preset));
  });
  document.querySelectorAll(".vt-preset").forEach((btn) => {
    btn.addEventListener("click", () => selectVtPreset(btn.dataset.vt));
  });
  tempInput.addEventListener("input", syncSliders);
  maxTokensInput.addEventListener("input", syncSliders);
  topPInput.addEventListener("input", syncSliders);
  vtSpeckle.addEventListener("input", () => (vtSpeckleVal.textContent = vtSpeckle.value));
  vtColor.addEventListener("input", () => (vtColorVal.textContent = vtColor.value));
  vtCorner.addEventListener("input", () => (vtCornerVal.textContent = vtCorner.value));
  syncSliders();

  // ===================== IMAGE ANALYSIS & PREPROCESSING =====================
  function analyzeImage(imgElement) {
    const w = imgElement.naturalWidth || imgElement.width;
    const h = imgElement.naturalHeight || imgElement.height;
    const ratio = Math.max(w / Math.max(1, h), h / Math.max(1, w));

    const sample = document.createElement("canvas");
    const sw = 128;
    const sh = 128;
    sample.width = sw;
    sample.height = sh;
    const sctx = sample.getContext("2d", { willReadFrequently: true });
    sctx.drawImage(imgElement, 0, 0, sw, sh);

    let hasAlpha = false;
    let avgLum = 128;
    try {
      const data = sctx.getImageData(0, 0, sw, sh).data;
      let transparentPx = 0;
      let visiblePx = 0;
      let lumSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 245) transparentPx++;
        if (a > 40) {
          visiblePx++;
          lumSum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
      }
      hasAlpha = transparentPx > sw * sh * 0.02;
      avgLum = visiblePx > 0 ? lumSum / visiblePx : 0;
    } catch (_) {}

    return { w, h, ratio, hasAlpha, avgLum, isLightTransparent: hasAlpha && avgLum > 185 };
  }

  function updateSmartHint(meta) {
    if (!meta) {
      smartHint.classList.remove("visible");
      return;
    }
    if ((meta.hasAlpha || meta.ratio >= 2.2) && state.engine === "ai") {
      smartHintText.innerHTML = meta.isLightTransparent
        ? "Logo clara transparente detectada. Para tipografia exata e transparência real, o <strong>Rustorizer</strong> entrega melhor precisão."
        : "Formato horizontal ou transparente detectado. O <strong>Rustorizer</strong> preserva a proporção original sem cortes.";
      smartHintAction.textContent = "Usar Rustorizer";
      smartHintAction.onclick = () => {
        setEngine("rustorizer");
        selectRzPreset("clipart");
        smartHint.classList.remove("visible");
        showToast("Motor alterado para Rustorizer (Logos e Clipart).");
      };
      smartHint.classList.add("visible");
    } else {
      smartHint.classList.remove("visible");
    }
  }

  function pickAlphaBackground(meta) {
    const choice = alphaBgMode.value;
    if (choice === "white") return { color: "#ffffff", autoDark: false };
    if (choice === "dark") return { color: "#111827", autoDark: false };
    if (choice === "gray") return { color: "rgb(127, 127, 127)", autoDark: false };
    if (meta.isLightTransparent) return { color: "#111827", autoDark: true };
    return { color: "#ffffff", autoDark: false };
  }

  function prepareImageForAI(imgElement, meta) {
    const mode = padMode.value;
    const w = imgElement.naturalWidth || imgElement.width;
    const h = imgElement.naturalHeight || imgElement.height;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const { color: bgFill } = pickAlphaBackground(meta);

    if (mode === "fit2048") {
      const maxSide = 2048;
      const scale = Math.min(1, maxSide / Math.max(w, h));
      const nw = Math.max(1, Math.round(w * scale));
      const nh = Math.max(1, Math.round(h * scale));
      canvas.width = nw;
      canvas.height = nh;
      ctx.fillStyle = bgFill;
      ctx.fillRect(0, 0, nw, nh);
      ctx.drawImage(imgElement, 0, 0, nw, nh);
    } else {
      const size = mode === "pad1024" ? 1024 : 2048;
      canvas.width = size;
      canvas.height = size;
      ctx.fillStyle = "rgb(127, 127, 127)";
      ctx.fillRect(0, 0, size, size);

      const scale = Math.min(size / w, size / h);
      const nw = Math.round(w * scale);
      const nh = Math.round(h * scale);
      const ox = Math.floor((size - nw) / 2);
      const oy = Math.floor((size - nh) / 2);

      ctx.fillStyle = bgFill;
      ctx.fillRect(ox, oy, nw, nh);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgElement, ox, oy, nw, nh);
    }
    return canvas.toDataURL("image/png");
  }

  function prepareCleanPng(imgElement) {
    const w = imgElement.naturalWidth || imgElement.width;
    const h = imgElement.naturalHeight || imgElement.height;
    const maxSide = 2800;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const nw = Math.max(1, Math.round(w * scale));
    const nh = Math.max(1, Math.round(h * scale));
    const c = document.createElement("canvas");
    c.width = nw;
    c.height = nh;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(imgElement, 0, 0, nw, nh);
    return c.toDataURL("image/png");
  }

  let loadedImageObj = null;
  let loadedMeta = null;

  function loadImageFromDataUrl(dataUrl, name = "imagem.png", showHint = true) {
    const img = new Image();
    img.onload = () => {
      loadedImageObj = img;
      loadedMeta = analyzeImage(img);
      state.originalDataUrl = dataUrl;
      state.preparedDataUrl = prepareImageForAI(img, loadedMeta);
      state.cleanPngDataUrl = prepareCleanPng(img);
      state.fileName = name.replace(/\.[^.]+$/, "");
      state.imgWidth = img.naturalWidth;
      state.imgHeight = img.naturalHeight;

      thumbImg.src = dataUrl;
      thumbName.textContent = name;
      thumbDims.textContent = `${img.naturalWidth} × ${img.naturalHeight}px` + (loadedMeta.hasAlpha ? " · transparente" : "");
      thumbCard.classList.add("visible");

      if (showHint) updateSmartHint(loadedMeta);
      else smartHint.classList.remove("visible");

      refreshInputPreview();
      if (typeof applySplitZoom === "function") applySplitZoom(100);
      if (typeof applyCompareZoom === "function") applyCompareZoom(100, true);
      updateButtons();
    };
    img.src = dataUrl;
  }

  function refreshInputPreview() {
    if (!state.originalDataUrl) {
      inputEmpty.style.display = "";
      inputPreviewImg.style.display = "none";
      compareBaseImg.removeAttribute("src");
      return;
    }
    inputEmpty.style.display = "none";
    inputPreviewImg.style.display = "block";
    inputPreviewImg.src = showPreparedToggle.checked ? state.preparedDataUrl : state.originalDataUrl;
    compareBaseImg.src = compareUsePrepared.checked ? state.preparedDataUrl : state.originalDataUrl;
  }

  padMode.addEventListener("change", () => {
    if (loadedImageObj && loadedMeta) {
      state.preparedDataUrl = prepareImageForAI(loadedImageObj, loadedMeta);
      refreshInputPreview();
    }
  });
  alphaBgMode.addEventListener("change", () => {
    if (loadedImageObj && loadedMeta) {
      state.preparedDataUrl = prepareImageForAI(loadedImageObj, loadedMeta);
      refreshInputPreview();
    }
  });
  showPreparedToggle.addEventListener("change", refreshInputPreview);
  compareUsePrepared.addEventListener("change", refreshInputPreview);

  function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast("Envie uma imagem válida (PNG, JPG ou WebP).");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => loadImageFromDataUrl(e.target.result, file.name, true);
    reader.readAsDataURL(file);
  }

  dropzone.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", (e) => {
    if (e.target.files[0]) handleFile(e.target.files[0]);
    fileInput.value = "";
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
  });
  window.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        handleFile(item.getAsFile());
        setPage("studio");
        showToast("Imagem colada da área de transferência.");
        break;
      }
    }
  });

  clearImgBtn.addEventListener("click", () => {
    loadedImageObj = null;
    loadedMeta = null;
    state.originalDataUrl = null;
    state.preparedDataUrl = null;
    state.cleanPngDataUrl = null;
    thumbCard.classList.remove("visible");
    smartHint.classList.remove("visible");
    refreshInputPreview();
    updateButtons();
  });

  // ===================== BUILT-IN EXAMPLES & USE CASES =====================
  function drawSampleCanvas(kind) {
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d");

    if (kind === "whitelogo") {
      c.width = 960;
      c.height = 300;
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 30px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ESTÚDIO CRIATIVO", 460, 108);
      ctx.font = "italic 700 108px Georgia, serif";
      ctx.fillText("Lumina", 460, 212);
      ctx.beginPath();
      const sx = 682, sy = 128;
      ctx.moveTo(sx, sy - 32);
      ctx.quadraticCurveTo(sx, sy, sx + 32, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + 32);
      ctx.quadraticCurveTo(sx, sy, sx - 32, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - 32);
      ctx.fill();
      return { dataUrl: c.toDataURL("image/png"), name: "logo-tipografica-branca.png" };
    }

    c.width = 512;
    c.height = 512;

    if (kind === "logo") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = "#1d1d1f";
      ctx.beginPath();
      ctx.roundRect(72, 72, 368, 368, 72);
      ctx.fill();

      ctx.fillStyle = "#0071e3";
      ctx.beginPath();
      ctx.moveTo(148, 342);
      ctx.lineTo(256, 136);
      ctx.lineTo(364, 342);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ff9f0a";
      ctx.beginPath();
      ctx.arc(256, 276, 46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 38px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("NOVA", 256, 404);
      return { dataUrl: c.toDataURL("image/png"), name: "emblema-geometrico.png" };
    }

    if (kind === "icon") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 512);
      const grad = ctx.createLinearGradient(70, 70, 442, 442);
      grad.addColorStop(0, "#0071e3");
      grad.addColorStop(1, "#34c759");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(66, 66, 380, 380, 92);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 114 : 50;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const x = 256 + Math.cos(a) * r;
        const y = 256 + Math.sin(a) * r;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      return { dataUrl: c.toDataURL("image/png"), name: "icone-gradiente.png" };
    }

    if (kind === "chart") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = "#1d1d1f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(80, 96);
      ctx.lineTo(80, 412);
      ctx.lineTo(444, 412);
      ctx.stroke();

      const bars = [
        { label: "Q1", val: 150, color: "#0071e3" },
        { label: "Q2", val: 228, color: "#34c759" },
        { label: "Q3", val: 192, color: "#ff9f0a" },
        { label: "Q4", val: 282, color: "#1d1d1f" },
      ];
      bars.forEach((b, idx) => {
        const x = 114 + idx * 78;
        const y = 412 - b.val;
        ctx.fillStyle = b.color;
        ctx.fillRect(x, y, 52, b.val);
        ctx.fillStyle = "#1d1d1f";
        ctx.font = "600 20px -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.label, x + 26, 444);
      });
      ctx.fillStyle = "#1d1d1f";
      ctx.font = "700 26px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Receita 2026", 260, 64);
      return { dataUrl: c.toDataURL("image/png"), name: "grafico-barras.png" };
    }

    if (kind === "stamp") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = "#1d1d1f";
      ctx.fillStyle = "#1d1d1f";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 185, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(256, 256, 158, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(96, 214, 320, 84);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 40px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("100% VETOR", 256, 270);
      ctx.fillStyle = "#1d1d1f";
      ctx.font = "600 21px -apple-system, sans-serif";
      ctx.fillText("QUALIDADE EDITORIAL", 256, 178);
      ctx.fillText("ESTÚDIO LOCAL", 256, 354);
      return { dataUrl: c.toDataURL("image/png"), name: "selo-carimbo-pb.png" };
    }

    // landscape
    const sky = ctx.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, "#1d3557");
    sky.addColorStop(0.55, "#457b9d");
    sky.addColorStop(1, "#f4a261");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = "#fefae0";
    ctx.beginPath();
    ctx.arc(348, 170, 54, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#264653";
    ctx.beginPath();
    ctx.moveTo(0, 360);
    ctx.lineTo(130, 210);
    ctx.lineTo(270, 340);
    ctx.lineTo(395, 225);
    ctx.lineTo(512, 330);
    ctx.lineTo(512, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#14213d";
    ctx.beginPath();
    ctx.moveTo(0, 400);
    ctx.quadraticCurveTo(160, 330, 320, 410);
    ctx.quadraticCurveTo(430, 450, 512, 380);
    ctx.lineTo(512, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();
    return { dataUrl: c.toDataURL("image/png"), name: "paisagem-ilustracao.png" };
  }

  const useCases = [
    {
      kind: "whitelogo",
      title: "Logo Tipográfica Branca",
      desc: "PNG transparente com serifas delicadas. O Rustorizer resolve o anti-aliasing via MRF mantendo as letras exatas e fundo transparente.",
      engine: "rustorizer",
      preset: "clipart",
      chip: "Rustorizer · Clipart",
      chipClass: "primary",
      bgClass: "bg-dark",
    },
    {
      kind: "icon",
      title: "Ícone com Gradiente",
      desc: "Degradê contínuo com forma central. O modo Gradient do Rustorizer reconstrói o degradê como gradiente SVG real.",
      engine: "rustorizer",
      preset: "gradient",
      chip: "Rustorizer · Gradient",
      chipClass: "primary",
      bgClass: "bg-white",
    },
    {
      kind: "logo",
      title: "Emblema Geométrico",
      desc: "Formas chapadas e tipografia curta. Ótimo para comparar Rustorizer (exato) com a IA BF16 (camadas nomeadas).",
      engine: "rustorizer",
      preset: "clipart",
      chip: "Rustorizer · Clipart",
      chipClass: "primary",
      bgClass: "bg-white",
    },
    {
      kind: "chart",
      title: "Gráfico e Infográfico",
      desc: "Eixos, barras e rótulos alinhados. Na IA em T=0.0, os elementos saem organizados em grupos limpos.",
      engine: "ai",
      preset: "cad",
      chip: "IA BF16 · CAD",
      chipClass: "",
      bgClass: "bg-white",
    },
    {
      kind: "stamp",
      title: "Selo / Carimbo P&B",
      desc: "Arte monocromática pronta para plotter de recorte, serigrafia ou gravação a laser em contornos binários.",
      engine: "vtracer",
      preset: "bw",
      chip: "VTracer · P&B",
      chipClass: "",
      bgClass: "bg-white",
    },
    {
      kind: "landscape",
      title: "Ilustração de Paisagem",
      desc: "Céu em degradê e silhuetas orgânicas. A IA em T=0.65 gera uma vetorização artística fluida.",
      engine: "ai",
      preset: "photo",
      chip: "IA BF16 · Foto",
      chipClass: "",
      bgClass: "bg-dark",
    },
  ];

  function loadUseCase(uc) {
    const { dataUrl, name } = drawSampleCanvas(uc.kind);
    setEngine(uc.engine);
    if (uc.engine === "rustorizer") selectRzPreset(uc.preset);
    else if (uc.engine === "ai") selectAiPreset(uc.preset);
    else selectVtPreset(uc.preset);
    loadImageFromDataUrl(dataUrl, name, false);
    setPage("studio");
    showToast(`Exemplo "${uc.title}" carregado (${uc.chip}).`);
  }

  const examplesGrid = el("examplesGrid");
  useCases.forEach((uc) => {
    const { dataUrl } = drawSampleCanvas(uc.kind);
    const card = document.createElement("div");
    card.className = "example-card";
    card.innerHTML = `
      <div class="example-preview ${uc.bgClass}">
        <img src="${dataUrl}" alt="${uc.title}" />
      </div>
      <div class="example-body">
        <h3>${uc.title}</h3>
        <p>${uc.desc}</p>
        <div class="example-footer">
          <span class="engine-chip ${uc.chipClass}">${uc.chip}</span>
          <button class="btn btn-sm try-uc-btn">Testar no Estúdio</button>
        </div>
      </div>
    `;
    card.querySelector(".try-uc-btn").addEventListener("click", () => loadUseCase(uc));
    examplesGrid.appendChild(card);
  });

  document.querySelectorAll(".sample-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const uc = useCases.find((u) => u.kind === btn.dataset.sample);
      if (uc) loadUseCase(uc);
    });
  });

  // ===================== VIEW TABS, ZOOM & WIREFRAME =====================
  function setViewTab(view) {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.toggle("active", p.id === `view-${view}`));
  }
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setViewTab(btn.dataset.view));
  });

  document.querySelectorAll(".bg-switch").forEach((btn) => {
    btn.addEventListener("click", () => {
      svgViewport.classList.remove("bg-checker", "bg-white", "bg-dark");
      svgViewport.classList.add(btn.dataset.bg);
    });
  });
  document.querySelectorAll(".cmp-bg").forEach((btn) => {
    btn.addEventListener("click", () => {
      compareBox.classList.remove("bg-checker", "bg-white", "bg-dark");
      compareBox.classList.add(btn.dataset.bg);
    });
  });
  document.querySelectorAll(".inspect-bg").forEach((btn) => {
    btn.addEventListener("click", () => {
      inspectStage.classList.remove("bg-checker", "bg-white", "bg-dark");
      inspectStage.classList.add(btn.dataset.bg);
    });
  });

  // ===================== COMPARE SLIDER + ZOOM & PAN (100%–800%) =====================
  let cmpSplit = 50;
  let cmpZoom = 100;
  let cmpPanX = 0;
  let cmpPanY = 0;

  function applyCompareSplit(pct) {
    cmpSplit = Math.max(0, Math.min(100, pct));
    compareOverlay.style.clipPath = `inset(0 0 0 ${cmpSplit}%)`;
    compareDividerHit.style.left = `${cmpSplit}%`;
  }

  function applyCompareTransform() {
    const scale = cmpZoom / 100;
    const maxPanX = Math.max(0, (compareBox.clientWidth * (scale - 1)) / 2);
    const maxPanY = Math.max(0, (compareBox.clientHeight * (scale - 1)) / 2);
    cmpPanX = Math.max(-maxPanX, Math.min(maxPanX, cmpPanX));
    cmpPanY = Math.max(-maxPanY, Math.min(maxPanY, cmpPanY));
    const t = `translate(${cmpPanX}px, ${cmpPanY}px) scale(${scale})`;
    compareBaseLayer.style.transform = t;
    compareSvgLayer.style.transform = t;
  }

  function applyCompareZoom(pct, resetPan = false) {
    const clamped = Math.max(100, Math.min(800, Math.round(pct)));
    cmpZoom = clamped;
    if (resetPan || clamped === 100) {
      cmpPanX = 0;
      cmpPanY = 0;
    }
    cmpZoomRange.value = clamped;
    cmpZoomLabel.textContent = `${clamped}%`;
    compareBox.classList.toggle("zoomed", clamped > 100);
    applyCompareTransform();
  }

  cmpZoomRange.addEventListener("input", () => applyCompareZoom(Number(cmpZoomRange.value)));
  el("cmpZoomInBtn").addEventListener("click", () => applyCompareZoom(cmpZoom + (cmpZoom >= 300 ? 50 : 25)));
  el("cmpZoomOutBtn").addEventListener("click", () => applyCompareZoom(cmpZoom - (cmpZoom > 300 ? 50 : 25)));
  el("cmpZoomResetBtn").addEventListener("click", () => applyCompareZoom(100, true));

  compareBox.addEventListener("wheel", (e) => {
    if (!state.originalDataUrl && !state.currentSvg) return;
    e.preventDefault();
    const step = cmpZoom >= 300 ? 35 : 20;
    applyCompareZoom(cmpZoom + (e.deltaY < 0 ? step : -step));
  }, { passive: false });

  compareBox.addEventListener("dblclick", () => applyCompareZoom(100, true));

  let draggingDivider = false;
  let draggingCmpPan = false;
  let cmpStartX = 0;
  let cmpStartY = 0;
  let cmpOriginPanX = 0;
  let cmpOriginPanY = 0;

  compareDividerHit.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    draggingDivider = true;
    e.preventDefault();
    e.stopPropagation();
  });

  compareBox.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || draggingDivider) return;
    if (cmpZoom > 100) {
      draggingCmpPan = true;
      compareBox.classList.add("panning");
      cmpStartX = e.clientX;
      cmpStartY = e.clientY;
      cmpOriginPanX = cmpPanX;
      cmpOriginPanY = cmpPanY;
      e.preventDefault();
    } else {
      // When not zoomed, clicking anywhere moves the divider directly
      const rect = compareBox.getBoundingClientRect();
      applyCompareSplit(((e.clientX - rect.left) / rect.width) * 100);
      draggingDivider = true;
      e.preventDefault();
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (draggingDivider) {
      const rect = compareBox.getBoundingClientRect();
      applyCompareSplit(((e.clientX - rect.left) / rect.width) * 100);
    } else if (draggingCmpPan) {
      cmpPanX = cmpOriginPanX + (e.clientX - cmpStartX);
      cmpPanY = cmpOriginPanY + (e.clientY - cmpStartY);
      applyCompareTransform();
    }
  });

  window.addEventListener("mouseup", () => {
    draggingDivider = false;
    if (draggingCmpPan) {
      draggingCmpPan = false;
      compareBox.classList.remove("panning");
    }
  });

  // ===================== SPLIT ZOOM & SYNC PAN (100%–800%) =====================
  let splitZoom = 100;
  let syncPan = true;
  let baseFitWidth = 420;
  let syncingScroll = false;

  function measureBaseWidth() {
    const rect = inputViewport.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width - 36));
    const h = Math.max(200, Math.round(rect.height - 36));
    if (state.imgWidth > 0 && state.imgHeight > 0) {
      const ratio = state.imgWidth / state.imgHeight;
      const fittedW = Math.min(w, h * ratio);
      return Math.max(180, Math.round(fittedW));
    }
    return w;
  }

  function applySplitZoom(pct) {
    const clamped = Math.max(100, Math.min(800, Math.round(pct)));
    const prevZoom = splitZoom;

    // Remember relative scroll center before resizing
    const getRelCenter = (vp) => {
      const mx = Math.max(1, vp.scrollWidth - vp.clientWidth);
      const my = Math.max(1, vp.scrollHeight - vp.clientHeight);
      return { rx: vp.scrollLeft / mx, ry: vp.scrollTop / my };
    };
    const relIn = prevZoom > 100 ? getRelCenter(inputViewport) : { rx: 0.5, ry: 0.5 };
    const relOut = prevZoom > 100 ? getRelCenter(svgViewport) : { rx: 0.5, ry: 0.5 };

    if (prevZoom === 100 && clamped > 100) {
      baseFitWidth = measureBaseWidth();
    }

    splitZoom = clamped;
    splitZoomRange.value = clamped;
    splitZoomLabel.textContent = `${clamped}%`;

    const isZoomed = clamped > 100;
    [inputViewport, svgViewport].forEach((vp) => vp.classList.toggle("zoomed", isZoomed));

    if (isZoomed) {
      const targetW = `${Math.round(baseFitWidth * (clamped / 100))}px`;
      inputPreviewImg.style.width = targetW;
      svgPreviewImg.style.width = targetW;
      requestAnimationFrame(() => {
        const restore = (vp, rel) => {
          const mx = Math.max(0, vp.scrollWidth - vp.clientWidth);
          const my = Math.max(0, vp.scrollHeight - vp.clientHeight);
          vp.scrollLeft = Math.round(rel.rx * mx);
          vp.scrollTop = Math.round(rel.ry * my);
        };
        syncingScroll = true;
        restore(inputViewport, relIn);
        restore(svgViewport, syncPan ? relIn : relOut);
        syncingScroll = false;
      });
    } else {
      inputPreviewImg.style.width = "";
      svgPreviewImg.style.width = "";
      inputViewport.scrollLeft = 0;
      inputViewport.scrollTop = 0;
      svgViewport.scrollLeft = 0;
      svgViewport.scrollTop = 0;
    }
  }

  splitZoomRange.addEventListener("input", () => applySplitZoom(Number(splitZoomRange.value)));
  el("splitZoomInBtn").addEventListener("click", () => applySplitZoom(splitZoom + (splitZoom >= 300 ? 50 : 25)));
  el("splitZoomOutBtn").addEventListener("click", () => applySplitZoom(splitZoom - (splitZoom > 300 ? 50 : 25)));
  el("splitZoomResetBtn").addEventListener("click", () => applySplitZoom(100));

  syncPanBtn.addEventListener("click", () => {
    syncPan = !syncPan;
    syncPanBtn.classList.toggle("btn-active", syncPan);
    showToast(syncPan ? "Zoom e pan sincronizados." : "Pan independente ativado.");
  });

  function mirrorScroll(src, dst) {
    if (!syncPan || syncingScroll || splitZoom <= 100) return;
    syncingScroll = true;
    const smx = Math.max(1, src.scrollWidth - src.clientWidth);
    const smy = Math.max(1, src.scrollHeight - src.clientHeight);
    const dmx = Math.max(0, dst.scrollWidth - dst.clientWidth);
    const dmy = Math.max(0, dst.scrollHeight - dst.clientHeight);
    dst.scrollLeft = Math.round((src.scrollLeft / smx) * dmx);
    dst.scrollTop = Math.round((src.scrollTop / smy) * dmy);
    syncingScroll = false;
  }

  inputViewport.addEventListener("scroll", () => mirrorScroll(inputViewport, svgViewport));
  svgViewport.addEventListener("scroll", () => mirrorScroll(svgViewport, inputViewport));

  function attachZoomPanViewport(vp, onWheelZoom, onReset) {
    vp.addEventListener("wheel", (e) => {
      if (!state.originalDataUrl && !state.currentSvg) return;
      e.preventDefault();
      const step = splitZoom >= 300 ? 35 : 20;
      onWheelZoom(e.deltaY < 0 ? step : -step);
    }, { passive: false });

    vp.addEventListener("dblclick", () => onReset());

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    vp.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || !vp.classList.contains("zoomed")) return;
      dragging = true;
      vp.classList.add("panning");
      startX = e.clientX;
      startY = e.clientY;
      startLeft = vp.scrollLeft;
      startTop = vp.scrollTop;
      e.preventDefault();
    });
    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      vp.scrollLeft = startLeft - (e.clientX - startX);
      vp.scrollTop = startTop - (e.clientY - startY);
    });
    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      vp.classList.remove("panning");
    });
  }

  attachZoomPanViewport(inputViewport, (d) => applySplitZoom(splitZoom + d), () => applySplitZoom(100));
  attachZoomPanViewport(svgViewport, (d) => applySplitZoom(splitZoom + d), () => applySplitZoom(100));

  // ===================== INSPECT ZOOM & PAN (30%–800%) =====================
  function applyZoom(pct) {
    const clamped = Math.max(30, Math.min(800, Math.round(pct)));
    zoomRange.value = clamped;
    zoomLabel.textContent = `${clamped}%`;
    inspectSvgImg.style.width = `${Math.round(540 * (clamped / 100))}px`;
    inspectStage.classList.toggle("zoomed", clamped > 100);
  }
  zoomRange.addEventListener("input", () => applyZoom(Number(zoomRange.value)));
  el("zoomInBtn").addEventListener("click", () => applyZoom(Number(zoomRange.value) + 35));
  el("zoomOutBtn").addEventListener("click", () => applyZoom(Number(zoomRange.value) - 35));
  el("zoomResetBtn").addEventListener("click", () => applyZoom(100));
  attachZoomPanViewport(inspectStage, (d) => applyZoom(Number(zoomRange.value) + d), () => applyZoom(100));

  function toggleWireframe() {
    state.wireframe = !state.wireframe;
    wireframeSplitBtn.classList.toggle("btn-active", state.wireframe);
    wireframeInspectBtn.classList.toggle("btn-active", state.wireframe);
    if (state.currentSvg) renderSvgPreview(state.currentSvg, true);
    showToast(state.wireframe ? "Modo Contorno ativado." : "Modo Contorno desativado.");
  }
  wireframeSplitBtn.addEventListener("click", toggleWireframe);
  wireframeInspectBtn.addEventListener("click", toggleWireframe);

  // ===================== SVG EXTRACTION & RENDERING =====================
  function extractSvg(raw, allowPartial = false) {
    const fullMatch = raw.match(/<svg\b[\s\S]*?<\/svg>/i);
    if (fullMatch) return { svg: fullMatch[0], complete: true };
    if (!allowPartial) return { svg: "", complete: false };

    const startIdx = raw.search(/<svg\b/i);
    if (startIdx === -1) return { svg: "", complete: false };
    let fragment = raw.slice(startIdx);
    const openEnd = fragment.indexOf(">");
    if (openEnd === -1) return { svg: "", complete: false };

    const lastClose = fragment.lastIndexOf(">");
    if (lastClose <= openEnd) return { svg: "", complete: false };
    fragment = fragment.slice(0, lastClose + 1);

    if (!/xmlns\s*=/i.test(fragment.slice(0, openEnd + 1))) {
      fragment = fragment.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    const openG = (fragment.match(/<g\b[^>]*>/gi) || []).length;
    const closeG = (fragment.match(/<\/g>/gi) || []).length;
    let suffix = "";
    for (let i = 0; i < Math.max(0, openG - closeG); i++) suffix += "</g>";
    if (/<defs\b/i.test(fragment) && !/<\/defs>/i.test(fragment)) suffix = "</defs>" + suffix;
    return { svg: fragment + suffix + "</svg>", complete: false };
  }

  function ensureXmlns(svg) {
    if (!svg) return svg;
    const idx = svg.indexOf(">");
    if (idx !== -1 && !/xmlns\s*=/i.test(svg.slice(0, idx + 1))) {
      return svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return svg;
  }

  function countShapes(svg) {
    if (!svg) return 0;
    const m = svg.match(/<(path|rect|circle|ellipse|polygon|polyline|line|text)\b/gi);
    return m ? m.length : 0;
  }

  function applyWireframeStyle(svgText) {
    const strokeColor = document.documentElement.getAttribute("data-theme") === "dark" ? "#0a84ff" : "#0071e3";
    const css = `<style>path,rect,circle,ellipse,polygon,polyline,line{fill:none!important;stroke:${strokeColor}!important;stroke-width:1.25px!important;vector-effect:non-scaling-stroke!important;}</style>`;
    return svgText.replace(/(<svg\b[^>]*>)/i, `$1${css}`);
  }

  function renderSvgPreview(svgText, isComplete, titleOverride = null) {
    if (!svgText) return;
    let displaySvg = ensureXmlns(svgText);
    if (state.wireframe) displaySvg = applyWireframeStyle(displaySvg);

    const blob = new Blob([displaySvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const prevUrl = state.svgBlobUrl;
    state.svgBlobUrl = url;

    svgEmpty.style.display = "none";
    svgPreviewImg.style.display = "block";
    svgPreviewImg.src = url;
    compareSvgImg.src = url;
    inspectEmpty.style.display = "none";
    inspectSvgImg.style.display = "block";
    inspectSvgImg.src = url;

    svgCardTitle.textContent = titleOverride || (isComplete ? "Vetor SVG" : "Etapa 2/2 · Desenhando vetor...");
    statShapes.textContent = countShapes(svgText);

    if (prevUrl) setTimeout(() => URL.revokeObjectURL(prevUrl), 500);
  }

  function updateCodeView() {
    const text = showRawOutput.checked ? state.rawOutput : (state.currentSvg || state.rawOutput);
    codeBox.textContent = text || "<!-- O código SVG aparecerá aqui -->";
    if (state.currentSvg) {
      const kb = (new Blob([state.currentSvg]).size / 1024).toFixed(1);
      const lines = state.currentSvg.split("\n").length;
      const shapes = countShapes(state.currentSvg);
      codeStats.textContent = `${kb} KB · ${lines} linhas · ${shapes} elementos`;
    } else {
      codeStats.textContent = state.rawOutput ? `${state.rawOutput.length} caracteres recebidos` : "Nenhum código gerado ainda.";
    }
  }
  showRawOutput.addEventListener("change", updateCodeView);

  copyBtn.addEventListener("click", async () => {
    if (!state.currentSvg) return;
    await navigator.clipboard.writeText(ensureXmlns(state.currentSvg));
    showToast("SVG copiado. Pressione Ctrl+V no Figma.");
  });

  downloadBtn.addEventListener("click", () => {
    if (!state.currentSvg) return;
    const blob = new Blob([ensureXmlns(state.currentSvg)], { type: "image/svg+xml;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${state.fileName || "vetor"}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast("Arquivo .svg salvo.");
  });

  // ===================== HISTORY =====================
  function addHistoryEntry(entry) {
    state.history.unshift(entry);
    if (state.history.length > 14) state.history.pop();
    renderHistory();
  }

  function renderHistory() {
    if (!state.history.length) {
      historyBar.classList.remove("visible");
      return;
    }
    historyBar.classList.add("visible");
    historyBar.innerHTML = '<span class="history-label">Histórico</span>';
    state.history.forEach((item, idx) => {
      const div = document.createElement("div");
      div.className = "history-item" + (idx === 0 ? " active" : "");
      const img = document.createElement("img");
      img.src = item.svgDataUrl;
      const meta = document.createElement("div");
      meta.innerHTML = `<strong>${item.name}</strong><small>${item.tag} · ${item.elapsed}s</small>`;
      div.appendChild(img);
      div.appendChild(meta);
      div.addEventListener("click", () => {
        state.rawOutput = item.raw;
        state.currentSvg = item.svg;
        renderSvgPreview(item.svg, true, item.title);
        updateCodeView();
        updateButtons();
        document.querySelectorAll(".history-item").forEach((n) => n.classList.remove("active"));
        div.classList.add("active");
      });
      historyBar.appendChild(div);
    });
  }

  // ===================== ENGINE 1: RUSTORIZER =====================
  async function generateRustorizer() {
    if (!state.cleanPngDataUrl || state.generating) return;
    state.generating = true;
    state.rawOutput = "";
    state.currentSvg = "";
    progressBar.classList.add("active");
    svgCardTitle.textContent = "Vetorizando com Rustorizer...";
    statEngine.textContent = "Rustorizer";
    statTokensWrap.style.display = "none";
    statTime.textContent = "...";
    updateButtons();

    try {
      const res = await fetch("/api/rustorizer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: state.cleanPngDataUrl,
          preset: state.rzPreset,
          algorithm: rzAlgorithm.value,
          remove_background: rzRemoveBg.checked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      state.rawOutput = data.svg;
      state.currentSvg = ensureXmlns(data.svg);
      const elapsedSec = (data.elapsed_ms / 1000).toFixed(2);
      statTime.textContent = `${elapsedSec}s`;

      svgViewport.classList.remove("bg-white", "bg-dark");
      svgViewport.classList.add("bg-checker");
      const title = `Rustorizer · ${state.rzPreset}`;
      renderSvgPreview(state.currentSvg, true, title);
      updateCodeView();

      const svgDataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(state.currentSvg);
      addHistoryEntry({
        name: state.fileName,
        tag: `Rustorizer · ${state.rzPreset}`,
        title,
        elapsed: elapsedSec,
        raw: state.rawOutput,
        svg: state.currentSvg,
        svgDataUrl,
      });
      showToast(`Rustorizer concluiu em ${data.elapsed_ms} ms.`);
    } catch (err) {
      console.error(err);
      codeBox.textContent = `Erro no Rustorizer:\n${err.message}`;
      showToast("Erro ao vetorizar com Rustorizer.");
    } finally {
      state.generating = false;
      progressBar.classList.remove("active");
      updateButtons();
    }
  }

  // ===================== ENGINE 2: UNLIMITED-SVG (AI) =====================
  async function generateAI() {
    if (!state.preparedDataUrl || state.generating) return;

    state.generating = true;
    state.rawOutput = "";
    state.currentSvg = "";
    state.abortController = new AbortController();
    progressBar.classList.add("active");
    svgCardTitle.textContent = "Etapa 1/2 · Analisando imagem 2048×2048...";
    statEngine.textContent = "IA BF16";
    statTokensWrap.style.display = "";
    statTokens.textContent = "0";
    statSpeed.textContent = "codificando";
    statTime.textContent = "0.0s";
    statShapes.textContent = "0";
    codeBox.textContent = "Codificando visão 2048×2048...";
    updateButtons();

    const startedAt = performance.now();
    let tokenCount = 0;
    let firstTokenAt = null;
    let lastPreviewAt = 0;
    let finishReason = null;

    const timer = setInterval(() => {
      const elapsed = (performance.now() - startedAt) / 1000;
      statTime.textContent = `${elapsed.toFixed(1)}s`;
    }, 100);

    try {
      const temperature = Number(tempInput.value);
      const topP = Number(topPInput.value);
      const maxTokens = Number(maxTokensInput.value);
      const promptText = promptInput.value || " SVG:";

      const payload = {
        model: "Unlimited-SVG",
        stream: true,
        temperature,
        top_p: topP,
        top_k: 0,
        min_p: 0,
        repeat_penalty: 1.0,
        dry_multiplier: antiLoopCheck.checked ? 0.5 : 0.0,
        max_tokens: maxTokens,
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: state.preparedDataUrl } },
              { type: "text", text: promptText },
            ],
          },
        ],
      };

      const response = await fetch("/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: state.abortController.signal,
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const dataStr = trimmed.slice(5).trim();
          if (!dataStr || dataStr === "[DONE]") continue;

          let obj;
          try { obj = JSON.parse(dataStr); } catch (_) { continue; }
          if (obj.error) throw new Error(obj.error.message || JSON.stringify(obj.error));

          const choice = obj.choices?.[0];
          if (choice?.finish_reason) finishReason = choice.finish_reason;
          const delta = choice?.delta?.content;
          if (delta) {
            if (!firstTokenAt) {
              firstTokenAt = performance.now();
              svgCardTitle.textContent = "Etapa 2/2 · Desenhando vetor...";
            }
            tokenCount += 1;
            state.rawOutput += delta;
            statTokens.textContent = String(tokenCount);

            const genSecs = Math.max(0.05, (performance.now() - firstTokenAt) / 1000);
            statSpeed.textContent = `${(tokenCount / genSecs).toFixed(0)} t/s`;

            const now = performance.now();
            if (livePreviewCheck.checked && now - lastPreviewAt > 280) {
              lastPreviewAt = now;
              const { svg, complete } = extractSvg(state.rawOutput, true);
              if (svg) {
                state.currentSvg = svg;
                renderSvgPreview(svg, complete);
              }
              updateCodeView();
            }
          }
        }
      }

      const finalRes = extractSvg(state.rawOutput, true);
      if (finalRes.svg) {
        state.currentSvg = ensureXmlns(finalRes.svg);
        const title = `IA BF16 · T=${temperature.toFixed(2)}`;
        renderSvgPreview(state.currentSvg, finalRes.complete, title);
        updateCodeView();

        const elapsedTotal = ((performance.now() - startedAt) / 1000).toFixed(1);
        const svgDataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(state.currentSvg);
        addHistoryEntry({
          name: state.fileName,
          tag: `IA · T=${temperature.toFixed(2)}`,
          title,
          elapsed: elapsedTotal,
          raw: state.rawOutput,
          svg: state.currentSvg,
          svgDataUrl,
        });
        if (finalRes.complete) {
          showToast(`SVG completo gerado em ${elapsedTotal}s.`);
        } else if (finishReason === "length") {
          showToast(`Atingiu limite de ${maxTokens} tokens. Tente Foto (T=0.65) + Anti-loop.`);
        } else {
          showToast("SVG parcial renderizado.");
        }
      } else {
        updateCodeView();
        showToast("Saída sem tag <svg>. Confira a aba Código.");
      }
    } catch (err) {
      if (err.name === "AbortError") {
        const partial = extractSvg(state.rawOutput, true);
        if (partial.svg) {
          state.currentSvg = ensureXmlns(partial.svg);
          renderSvgPreview(state.currentSvg, false, "IA BF16 (interrompido)");
          updateCodeView();
        }
        showToast("Geração interrompida.");
      } else {
        console.error(err);
        codeBox.textContent = `Erro na geração:\n${err.message}`;
        showToast("Erro ao gerar SVG.");
      }
    } finally {
      clearInterval(timer);
      state.generating = false;
      state.abortController = null;
      progressBar.classList.remove("active");
      updateButtons();
    }
  }

  // ===================== ENGINE 3: VTRACER =====================
  async function generateVTracer() {
    if (!state.cleanPngDataUrl || state.generating) return;
    state.generating = true;
    state.rawOutput = "";
    state.currentSvg = "";
    progressBar.classList.add("active");
    svgCardTitle.textContent = "Vetorizando com VTracer...";
    statEngine.textContent = "VTracer";
    statTokensWrap.style.display = "none";
    statTime.textContent = "...";
    updateButtons();

    try {
      const res = await fetch("/api/vtracer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: state.cleanPngDataUrl,
          preset: state.vtPreset,
          clean_edges: vtCleanEdges.checked,
          filter_speckle: Number(vtSpeckle.value),
          color_precision: Number(vtColor.value),
          corner_threshold: Number(vtCorner.value),
          hierarchical: vtHierarchical.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      state.rawOutput = data.svg;
      state.currentSvg = ensureXmlns(data.svg);
      const elapsedSec = (data.elapsed_ms / 1000).toFixed(2);
      statTime.textContent = `${elapsedSec}s`;

      svgViewport.classList.remove("bg-white", "bg-dark");
      svgViewport.classList.add("bg-checker");
      const title = `VTracer · ${state.vtPreset}`;
      renderSvgPreview(state.currentSvg, true, title);
      updateCodeView();

      const svgDataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(state.currentSvg);
      addHistoryEntry({
        name: state.fileName,
        tag: `VTracer · ${state.vtPreset}`,
        title,
        elapsed: elapsedSec,
        raw: state.rawOutput,
        svg: state.currentSvg,
        svgDataUrl,
      });
      showToast(`VTracer concluiu em ${data.elapsed_ms} ms.`);
    } catch (err) {
      console.error(err);
      codeBox.textContent = `Erro no VTracer:\n${err.message}`;
      showToast("Erro ao vetorizar com VTracer.");
    } finally {
      state.generating = false;
      progressBar.classList.remove("active");
      updateButtons();
    }
  }

  function runCurrentEngine() {
    if (state.engine === "rustorizer") generateRustorizer();
    else if (state.engine === "vtracer") generateVTracer();
    else generateAI();
  }

  generateBtn.addEventListener("click", runCurrentEngine);
  stopBtn.addEventListener("click", () => {
    if (state.abortController) state.abortController.abort();
  });

  // ===================== SETUP & HARDWARE ASSISTANT =====================
  const badgeRustorizer = el("badgeRustorizer");
  const badgeVtracer = el("badgeVtracer");
  const badgeAi = el("badgeAi");
  const hwOsSelect = el("hwOsSelect");
  const hwGpuSelect = el("hwGpuSelect");
  const hwProfileTag = el("hwProfileTag");
  const hwProfileTitle = el("hwProfileTitle");
  const hwProfileDesc = el("hwProfileDesc");
  const hwCommandBox = el("hwCommandBox");
  const copySetupCmdBtn = el("copySetupCmdBtn");

  function updateSetupBadges(aiReady, rzOk, vtOk) {
    if (!badgeRustorizer) return;
    const setBadge = (node, ok, labelOk, labelOff) => {
      node.textContent = ok ? labelOk : labelOff;
      node.className = "badge-state " + (ok ? "ok" : "missing");
    };
    setBadge(badgeRustorizer, rzOk, "Instalado", "Não instalado");
    setBadge(badgeVtracer, vtOk, "Instalado", "Não instalado");
    setBadge(badgeAi, aiReady, "Ativo na GPU", "Opcional / Offline");
  }

  function updateHardwareRecommendation() {
    if (!hwOsSelect || !hwGpuSelect) return;
    const os = hwOsSelect.value;
    const gpu = hwGpuSelect.value;
    const runInstall = os === "windows" ? "instalar.bat   # ou: python setup.py" : "python3 setup.py";
    const runStart = os === "windows" ? "iniciar.bat" : "python3 server.py --open-browser";
    const runStartAll = os === "windows" ? "iniciar.bat" : "python3 server.py --manage-llama --open-browser";

    if (gpu === "none") {
      hwProfileTag.textContent = "Perfil 2 · Leve (sem GPU dedicada · ~150 MB)";
      hwProfileTitle.textContent = "Rustorizer + VTracer (Recomendado para notebooks)";
      hwProfileDesc.textContent = "Roda instantaneamente em qualquer CPU sem placa de vídeo. Cobre logos, tipografia, ícones, gradientes SVG reais e corte laser.";
      hwCommandBox.textContent = `# 1. Execute o instalador interativo e escolha a opção [2]\n${runInstall}\n\n# 2. Inicie o estúdio\n${runStart}`;
    } else if (gpu === "mid") {
      hwProfileTag.textContent = "Perfil 3 · Completo com IA Q8_0 (~4,0 GB)";
      hwProfileTitle.textContent = "Rustorizer + VTracer + Unlimited-SVG (Q8_0)";
      hwProfileDesc.textContent = "Combina vetorização matemática exata com IA generativa local quantizada (96,9% de fidelidade vs BF16, ideal para 6–8 GB VRAM).";
      hwCommandBox.textContent = `# 1. Execute o instalador interativo e escolha a opção [3]\n${runInstall}\n\n# 2. Coloque o binário llama.cpp (${os === "macos" ? "Metal" : "Vulkan/CUDA"}) em bin/ e inicie:\n${runStartAll}`;
    } else {
      hwProfileTag.textContent = "Perfil 4 · Completo com IA BF16 Lossless (~6,7 GB)";
      hwProfileTitle.textContent = "Rustorizer + VTracer + Unlimited-SVG (BF16 Máxima)";
      hwProfileDesc.textContent = "Precisão máxima sem quantização na GPU (visão nativa 2048×2048) + Rustorizer + VTracer no mesmo estúdio.";
      hwCommandBox.textContent = `# 1. Execute o instalador interativo e escolha a opção [4]\n${runInstall}\n\n# 2. Coloque o binário llama.cpp (${os === "macos" ? "Metal" : "Vulkan/CUDA"}) em bin/ e inicie:\n${runStartAll}`;
    }
  }

  if (hwOsSelect && hwGpuSelect) {
    hwOsSelect.addEventListener("change", updateHardwareRecommendation);
    hwGpuSelect.addEventListener("change", updateHardwareRecommendation);
    copySetupCmdBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(hwCommandBox.textContent);
      showToast("Comandos de instalação copiados.");
    });
    updateHardwareRecommendation();
  }

  // ===================== KEYBOARD SHORTCUTS =====================
  window.addEventListener("keydown", (e) => {
    const tag = (e.target?.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select";

    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      if (!generateBtn.disabled) {
        e.preventDefault();
        runCurrentEngine();
      }
      return;
    }
    if (e.key === "Escape" && state.generating && state.abortController) {
      state.abortController.abort();
      return;
    }
    if (typing || state.page !== "studio") return;

    if (e.key === "1") setViewTab("split");
    else if (e.key === "2") setViewTab("compare");
    else if (e.key === "3") setViewTab("inspect");
    else if (e.key === "4") setViewTab("code");
  });
})();
