/* =========================================================
   assets.js — 성불시켜드립니다 v2.0 외부 고해상도 에셋 매니저
   PNG 스프라이트/시트/타일셋 & 외부 오디오(.ogg/.mp3) 비동기 로더
   - 외부 파일이 등록되면 자동 우선 사용, 없으면 기존 절차적 도트/신스로 안전 폴백
   - 로컬 HTTP 서버(게임실행.bat) 및 file:// 직접 실행 모두 오류 없이 호환
   ========================================================= */
window.BES = window.BES || {};

BES.Assets = (function () {
  const images = {};
  const sheets = {};
  const audioBuffers = {};
  const audioUrls = {};
  let ready = false;
  let loadedCount = 0;
  let totalCount = 0;
  const readyCallbacks = [];

  function loadImage(key, url, meta) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () {
        if (meta && meta.frameW && meta.frameH) {
          sheets[key] = {
            img: img,
            frameW: meta.frameW,
            frameH: meta.frameH,
            cols: meta.cols || Math.max(1, Math.floor(img.width / meta.frameW)),
            frames: meta.frames || 1
          };
        } else {
          images[key] = img;
        }
        loadedCount++;
        resolve(true);
      };
      img.onerror = function () {
        resolve(false);
      };
      img.src = url;
    });
  }

  function fetchManifest() {
    const fallback = (BES.CONFIG && BES.CONFIG.ASSET_MANIFEST) || { images: {}, sheets: {}, audio: {} };
    const url = (BES.CONFIG && BES.CONFIG.ASSET_MANIFEST_URL) || "assets/manifest.json";
    if (window.location && window.location.protocol === "file:") {
      return Promise.resolve(fallback);
    }
    if (typeof fetch !== "function") return Promise.resolve(fallback);
    return fetch(url, { cache: "no-cache" })
      .then(function (res) { return res.ok ? res.json() : fallback; })
      .catch(function () { return fallback; });
  }

  function preload(onDone) {
    if (typeof onDone === "function") readyCallbacks.push(onDone);
    if (ready) {
      flushCallbacks();
      return Promise.resolve(getStatus());
    }
    return fetchManifest().then(function (manifest) {
      const tasks = [];
      const imgMap = (manifest && manifest.images) || {};
      const sheetMap = (manifest && manifest.sheets) || {};
      const audMap = (manifest && manifest.audio) || {};

      Object.keys(imgMap).forEach(function (k) {
        if (imgMap[k]) {
          totalCount++;
          tasks.push(loadImage(k, imgMap[k], null));
        }
      });

      Object.keys(sheetMap).forEach(function (k) {
        const entry = sheetMap[k];
        if (entry && entry.src) {
          totalCount++;
          tasks.push(loadImage(k, entry.src, entry));
        }
      });

      Object.keys(audMap).forEach(function (k) {
        if (audMap[k]) audioUrls[k] = audMap[k];
      });

      return Promise.all(tasks).then(function () {
        ready = true;
        flushCallbacks();
        return getStatus();
      });
    });
  }

  function flushCallbacks() {
    const st = getStatus();
    while (readyCallbacks.length > 0) {
      const fn = readyCallbacks.shift();
      try { fn(st); } catch (_) {}
    }
  }

  function decodeAudio(key, audioCtx) {
    if (audioBuffers[key]) return Promise.resolve(audioBuffers[key]);
    const url = audioUrls[key];
    if (!url || !audioCtx || typeof fetch !== "function") return Promise.resolve(null);
    return fetch(url)
      .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
      .then(function (buf) { return buf ? audioCtx.decodeAudioData(buf) : null; })
      .then(function (decoded) {
        if (decoded) audioBuffers[key] = decoded;
        return decoded;
      })
      .catch(function () { return null; });
  }

  function getImage(key) { return images[key] || null; }
  function getSheet(key) { return sheets[key] || null; }
  function getAudioUrl(key) { return audioUrls[key] || null; }
  function getAudioBuffer(key) { return audioBuffers[key] || null; }

  function drawSheetFrame(g, key, frameIdx, dx, dy, dw, dh) {
    const sh = sheets[key];
    if (!sh || !sh.img) return false;
    const f = Math.max(0, Math.floor(frameIdx) % Math.max(1, sh.frames));
    const col = f % sh.cols;
    const row = Math.floor(f / sh.cols);
    g.drawImage(sh.img, col * sh.frameW, row * sh.frameH, sh.frameW, sh.frameH, dx, dy, dw, dh);
    return true;
  }

  function getStatus() {
    return {
      ready: ready,
      loaded: loadedCount,
      total: totalCount,
      imageKeys: Object.keys(images),
      sheetKeys: Object.keys(sheets),
      audioKeys: Object.keys(audioUrls)
    };
  }

  return {
    preload: preload,
    getImage: getImage,
    getSheet: getSheet,
    drawSheetFrame: drawSheetFrame,
    decodeAudio: decodeAudio,
    getAudioUrl: getAudioUrl,
    getAudioBuffer: getAudioBuffer,
    getStatus: getStatus
  };
})();
