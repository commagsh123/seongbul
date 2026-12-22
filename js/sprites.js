/* =========================================================
   sprites.js — 성불시켜드립니다 v1.0 16비트 도트 엔진
   클래식 2D 실내 전장(5단 입면 내벽·3구역 바닥·비충돌 소품) + 노지(1~3층 악령 건물) + 캐릭터/인질/신수
   ========================================================= */
window.BES = window.BES || {};

BES.Sprites = (function () {
  const cache = {};
  // v2.0-beta 6종 전각 테마별 고유 바닥·기둥·융단 스타일
  const THEME_STYLES = {
    shoji: {
      woodA: "#241d22", woodB: "#2b2228", stoneA: "#232633", stoneB: "#2a2e3e", stoneC: "#1c1f2b",
      carpet: "#4d1f2b", carpetTrim: "rgba(224, 178, 86, 0.42)",
      pillarMain: "#802328", pillarHi: "#a83238", pillarCap: "#1f6153", pillarGold: "#e6b856", pattern: "grid"
    },
    bookshelf: {
      woodA: "#29201a", woodB: "#33271f", stoneA: "#23252d", stoneB: "#2b2d38", stoneC: "#1b1d24",
      carpet: "#21314d", carpetTrim: "rgba(186, 206, 240, 0.38)",
      pillarMain: "#382820", pillarHi: "#543d31", pillarCap: "#23364f", pillarGold: "#d9c28a", pattern: "check"
    },
    shrine: {
      woodA: "#2e1b1d", woodB: "#382124", stoneA: "#2c242b", stoneB: "#362c35", stoneC: "#211b21",
      carpet: "#6e1b24", carpetTrim: "rgba(255, 214, 98, 0.56)",
      pillarMain: "#9c2228", pillarHi: "#c9383c", pillarCap: "#226e5c", pillarGold: "#ffe26a", pattern: "grid"
    },
    screen: {
      woodA: "#1c232b", woodB: "#222b36", stoneA: "#242f38", stoneB: "#2d3a45", stoneC: "#1b242c",
      carpet: "#1d4542", carpetTrim: "rgba(124, 242, 200, 0.44)",
      pillarMain: "#29464d", pillarHi: "#3b656e", pillarCap: "#1c2c38", pillarGold: "#8ff0bd", pattern: "diamond"
    },
    altar: {
      woodA: "#1e1624", woodB: "#261b2e", stoneA: "#211829", stoneB: "#2b1f36", stoneC: "#16101c",
      carpet: "#4a1945", carpetTrim: "rgba(235, 92, 138, 0.52)",
      pillarMain: "#3a223d", pillarHi: "#59325e", pillarCap: "#6e1a2e", pillarGold: "#ff6b8b", pattern: "vein"
    },
    bell: {
      woodA: "#1d2624", woodB: "#24302d", stoneA: "#212b29", stoneB: "#283633", stoneC: "#18211f",
      carpet: "#403520", carpetTrim: "rgba(240, 194, 89, 0.48)",
      pillarMain: "#38524a", pillarHi: "#4e7368", pillarCap: "#523d28", pillarGold: "#e6c86e", pattern: "rings"
    }
  };
  function getThemeStyle(decor) {
    return THEME_STYLES[decor] || THEME_STYLES.shoji;
  }

  const indoorBgCache = {};
  const outdoorBgCache = {};
  function putBoundedCache(mapObj, key, canvasEl, maxKeep) {
    const keys = Object.keys(mapObj);
    while (keys.length >= (maxKeep || 2)) {
      const oldK = keys.shift();
      if (oldK && oldK !== key && mapObj[oldK]) {
        mapObj[oldK].width = 0;
        mapObj[oldK].height = 0;
        delete mapObj[oldK];
      }
    }
    mapObj[key] = canvasEl;
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    return { c: c, g: g };
  }

  function px(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
  }

  function drawMatrix(g, rows, palette, ox, oy, scale) {
    const s = scale || 1;
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const col = palette[ch];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(ox + x * s, oy + y * s, s, s);
      }
    }
  }

  function makeRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function drawPineTree(g, cx, cy, scale, shade) {
    const s = scale || 2;
    px(g, cx - 2 * s, cy + 6 * s, 4 * s, 9 * s, "#2c1f1a");
    px(g, cx - 1 * s, cy + 6 * s, 1 * s, 9 * s, "#3d2c24");
    const c1 = shade ? "#0d1f1d" : "#122925";
    const c2 = shade ? "#14302c" : "#1b3d35";
    const c3 = "#275347";
    const tiers = [
      { y: -11, w: 4, h: 4 },
      { y: -7,  w: 8, h: 5 },
      { y: -2,  w: 11, h: 5 },
      { y: 3,   w: 13, h: 5 }
    ];
    tiers.forEach(function (t) {
      px(g, cx - t.w * s, cy + t.y * s, t.w * 2 * s, t.h * s, c1);
      px(g, cx - (t.w - 1) * s, cy + t.y * s, (t.w * 2 - 2) * s, (t.h - 1) * s, c2);
      px(g, cx - (t.w - 3) * s, cy + t.y * s, (t.w - 1) * s, 1 * s, c3);
    });
  }

  function drawStoneLantern(g, x, y) {
    const lg = g.createRadialGradient(x, y - 2, 4, x, y - 2, 64);
    lg.addColorStop(0, "rgba(255, 190, 80, 0.30)");
    lg.addColorStop(1, "rgba(255, 190, 80, 0)");
    g.fillStyle = lg;
    g.fillRect(x - 66, y - 66, 132, 132);

    px(g, x - 9, y + 12, 18, 5, "#3b404c");
    px(g, x - 5, y + 2, 10, 10, "#4c5362");
    px(g, x - 7, y - 6, 14, 8, "#343a46");
    px(g, x - 4, y - 4, 8, 5, "#ffbd4a");
    px(g, x - 2, y - 3, 4, 3, "#fff2b3");
    px(g, x - 11, y - 10, 22, 4, "#2a303b");
    px(g, x - 7, y - 13, 14, 3, "#3c4352");
    px(g, x - 2, y - 16, 4, 3, "#586073");
  }

  // ---------------------------------------------------------
  // 1. 노지(야외) 배경 + 인원수 비례 1~3층 악령 건물 외관 사전 베이킹
  // ---------------------------------------------------------
  function drawRoofTier(g, x, y, w, h, dancheongCol) {
    // 처마 끝이 살짝 올라간 동양 기와 지붕
    px(g, x - 14, y + h - 8, w + 28, 10, "#141924");
    px(g, x - 18, y + h - 12, 12, 8, "#1e2636");
    px(g, x + w + 6, y + h - 12, 12, 8, "#1e2636");
    px(g, x - 6, y + 4, w + 12, h - 10, "#1d2433");
    px(g, x + 8, y, w - 16, 6, "#39445c"); // 용마루
    for (let gx = x - 8; gx < x + w + 4; gx += 16) {
      px(g, gx, y + 6, 10, h - 12, "#293347");
      px(g, gx + 2, y + h - 10, 6, 4, "#465470");
    }
    // 처마 밑 단청 띠
    px(g, x + 4, y + h + 2, w - 8, 9, dancheongCol);
    for (let dx = x + 10; dx < x + w - 16; dx += 24) {
      px(g, dx, y + h + 3, 12, 6, "#25705f");
      px(g, dx + 4, y + h + 5, 4, 3, "#e6b856");
    }
  }

  function getOutdoorBg(outdoor) {
    const key = "out_" + outdoor.stageNum + "_" + outdoor.partySize;
    if (outdoorBgCache[key]) return outdoorBgCache[key];

    const W = BES.CONFIG.WIDTH;
    const H = BES.CONFIG.HEIGHT;
    const obj = makeCanvas(W, H);
    const g = obj.g;
    const rand = makeRand(outdoor.stageNum * 4127 + outdoor.partySize * 97);

    // 1. 밤하늘 & 보름달 + 안개 낀 숲 바닥
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#09101a");
    sky.addColorStop(0.45, "#101b24");
    sky.addColorStop(1, "#0d1715");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // 보름달
    const moonG = g.createRadialGradient(1090, 92, 18, 1090, 92, 190);
    moonG.addColorStop(0, "rgba(235, 245, 255, 0.90)");
    moonG.addColorStop(0.22, "rgba(180, 215, 255, 0.28)");
    moonG.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = moonG;
    g.fillRect(880, 0, 400, 300);
    g.fillStyle = "#f2f6ff";
    g.beginPath();
    g.arc(1090, 92, 32, 0, Math.PI * 2);
    g.fill();

    // 노지 흙·잔디 바닥
    const wb = outdoor.walkBounds;
    px(g, 0, wb.top - 36, W, H - (wb.top - 36), "#141f1c");
    for (let i = 0; i < 420; i++) {
      const rx = Math.floor(rand() * W);
      const ry = Math.floor((wb.top - 30) + rand() * (H - wb.top + 30));
      px(g, rx, ry, 4 + Math.floor(rand() * 10), 2 + Math.floor(rand() * 3), rand() > 0.5 ? "#1b2b26" : "#0f1816");
    }

    // 공터 진입 석판 길 (남쪽 → 건물 정문)
    const cx = Math.round(W / 2);
    px(g, cx - 64, wb.top - 10, 128, H - wb.top + 10, "#242733");
    px(g, cx - 68, wb.top - 10, 4, H - wb.top + 10, "#3b3e4f");
    px(g, cx + 64, wb.top - 10, 4, H - wb.top + 10, "#3b3e4f");
    for (let py = wb.top + 6; py < H - 10; py += 34) {
      px(g, cx - 54, py, 108, 26, "#2c3040");
      px(g, cx - 54, py + 24, 108, 2, "rgba(0,0,0,0.35)");
      px(g, cx - 10, py + 8, 20, 4, "rgba(255,255,255,0.04)");
    }

    // 2. 저주받은 악령 건물 외관 (1~3층, 인원수에 비례해 거대해짐)
    const br = outdoor.buildingRect;
    const danCol = outdoor.stageNum % 3 === 0 ? "#851e40" : (outdoor.stageNum % 2 === 0 ? "#a1242b" : "#87292c");

    // 건물 뒤 음기 붉은 후광
    const evilAura = g.createRadialGradient(cx, br.y + br.h * 0.55, 24, cx, br.y + br.h * 0.55, br.w * 0.65);
    evilAura.addColorStop(0, "rgba(215, 45, 65, 0.34)");
    evilAura.addColorStop(0.6, "rgba(95, 18, 45, 0.16)");
    evilAura.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = evilAura;
    g.fillRect(br.x - 120, br.y - 80, br.w + 240, br.h + 140);

    // 건물 바닥 그림자
    px(g, br.x - 16, br.y + br.h - 6, br.w + 32, 22, "rgba(0,0,0,0.52)");

    // 석조 기단(축대)
    px(g, br.x - 10, br.y + br.h - 24, br.w + 20, 24, "#3b3d4d");
    for (let sx = br.x - 6; sx < br.x + br.w + 4; sx += 28) {
      px(g, sx, br.y + br.h - 22, 24, 9, "#4a4d60");
      px(g, sx + 10, br.y + br.h - 11, 22, 9, "#424557");
    }

    // 층별 본체 & 기와 지붕 (아래층 → 위층)
    const floors = outdoor.floors;
    const floorH = Math.floor((br.h - 32) / floors);
    for (let fl = 0; fl < floors; fl++) {
      const inset = fl * 28;
      const fw = br.w - inset * 2;
      const fx = br.x + inset;
      const fy = br.y + br.h - 24 - (fl + 1) * floorH;

      // 회벽 + 목조 기둥
      px(g, fx, fy + 20, fw, floorH - 20, "#292634");
      px(g, fx + 4, fy + 22, fw - 8, floorH - 24, "#353142");
      const cols = Math.max(4, Math.floor(fw / 72));
      for (let c = 0; c <= cols; c++) {
        const pxCol = fx + Math.round((fw - 10) * (c / cols));
        px(g, pxCol, fy + 20, 10, floorH - 20, "#5c2529");
        px(g, pxCol + 2, fy + 20, 3, floorH - 20, "#7d3539");
      }

      // 찢어진 창호지 격자창 (안에서 붉은 음기 발광)
      for (let c = 0; c < cols; c++) {
        const wx = fx + Math.round((fw - 10) * (c / cols)) + 16;
        const ww = Math.max(20, Math.floor((fw - 10) / cols) - 24);
        const wy = fy + 30;
        const wh = Math.max(18, floorH - 42);
        // 1층 중앙은 정문 자리이므로 건너뜀
        if (fl === 0 && Math.abs((wx + ww / 2) - cx) < 62) continue;
        px(g, wx, wy, ww, wh, "#4d1a26");
        px(g, wx + 2, wy + 2, ww - 4, wh - 4, "#c93848");
        px(g, wx + 4, wy + 4, ww - 8, wh - 8, "#ff6b57");
        // 창살 격자 + 찢어진 틈
        px(g, wx, wy + Math.floor(wh / 2), ww, 2, "#24191e");
        px(g, wx + Math.floor(ww / 2), wy, 2, wh, "#24191e");
        // 낡은 부적 붙임
        if ((c + fl) % 2 === 0) {
          px(g, wx + 4, wy + 3, 6, 11, "#f2cf66");
          px(g, wx + 6, wy + 5, 2, 6, "#b82323");
        }
      }

      // 층별 기와 지붕
      drawRoofTier(g, fx - 4, fy - 4, fw + 8, 24, danCol);
    }

    // 정문 틀 + 현판
    const dv = outdoor.doorVisual;
    px(g, dv.x - 10, dv.y - 14, dv.w + 20, dv.h + 14, "#4f2225");
    px(g, dv.x - 6, dv.y - 10, dv.w + 12, dv.h + 10, "#120c14");
    // 현판 (금테 목판)
    px(g, cx - 54, dv.y - 32, 108, 22, "#1c1414");
    g.strokeStyle = "#f0c259";
    g.lineWidth = 2;
    g.strokeRect(cx - 54, dv.y - 32, 108, 22);
    g.font = "900 12px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = "#ffe291";
    g.fillText("제 " + outdoor.stageNum + " 채 · " + outdoor.houseLabel, cx, dv.y - 17);

    // 3. 양옆 숲 소나무 + 석등
    const pines = [
      [52, 160, 2.6], [108, 260, 2.3], [46, 390, 2.7], [96, 520, 2.4], [54, 645, 2.5],
      [W - 52, 160, 2.6], [W - 108, 260, 2.3], [W - 46, 390, 2.7], [W - 96, 520, 2.4], [W - 54, 645, 2.5],
      [210, 675, 2.2], [W - 210, 675, 2.2]
    ];
    pines.forEach(function (pt, idx) {
      drawPineTree(g, pt[0], pt[1], pt[2], idx % 2 === 0);
    });

    drawStoneLantern(g, cx - 102, wb.top + 38);
    drawStoneLantern(g, cx + 102, wb.top + 38);
    drawStoneLantern(g, cx - 118, wb.top + 190);
    drawStoneLantern(g, cx + 118, wb.top + 190);

    putBoundedCache(outdoorBgCache, key, obj.c, 2);
    return obj.c;
  }

  // ---------------------------------------------------------
  // 2. 건물 내부 전장 사전 베이킹 (3구역 바닥 · 북측 5단 입면 내벽 · 남측 정문 달빛 · 소품)
  // ---------------------------------------------------------
  function drawProp(g, prop, conceptId) {
    const x = prop.x;
    const y = prop.y;
    if (prop.kind === "brokenJar") {
      px(g, x - 7, y - 3, 14, 9, "#4a382c");
      px(g, x - 5, y - 5, 9, 5, "#6b503e");
      px(g, x + 5, y + 3, 5, 3, "#5c4434");
      px(g, x - 9, y + 4, 4, 2, "#3a2b22");
    } else if (prop.kind === "fallenCandle") {
      px(g, x - 6, y, 10, 3, "#a88342");
      px(g, x + 4, y - 1, 6, 4, "#e6dec8");
      px(g, x + 9, y, 2, 2, "#1c1818");
    } else if (prop.kind === "talismanScrap") {
      px(g, x - 4, y - 3, 8, 6, "rgba(232, 198, 104, 0.72)");
      px(g, x - 1, y - 2, 2, 4, "rgba(184, 42, 42, 0.72)");
    } else if (prop.kind === "cobweb") {
      g.strokeStyle = "rgba(190, 200, 215, 0.16)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 10, y - 10); g.lineTo(x + 10, y + 10);
      g.moveTo(x + 10, y - 10); g.lineTo(x - 10, y + 10);
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.stroke();
    } else if (prop.kind === "scroll") {
      px(g, x - 8, y - 2, 16, 5, "#cbb893");
      px(g, x - 10, y - 3, 3, 7, "#6b432a");
      px(g, x + 7, y - 3, 3, 7, "#6b432a");
    } else if (prop.kind === "moss") {
      const col = conceptId === "miasma" ? "rgba(74, 158, 72, 0.42)" : "rgba(48, 92, 68, 0.34)";
      px(g, x - 9, y - 4, 18, 7, col);
      px(g, x - 5, y - 7, 11, 5, col);
    }
  }

  function getIndoorBg(b) {
    const key = "in_" + b.stageNum + "_" + b.partySize + "_" + b.conceptId + "_" + (b.decor || "shoji");
    if (indoorBgCache[key]) return indoorBgCache[key];

    const W = b.worldW;
    const H = b.worldH;
    const A = b.baseArena || b.arena;
    const P = b.concept.palette;
    const obj = makeCanvas(W, H);
    const g = obj.g;
    const rand = makeRand(b.stageNum * 9973 + b.partySize * 521 + b.conceptId.charCodeAt(0) * 31);

    // 0. 외곽 암흑 바탕 (건물 바깥 절단면)
    g.fillStyle = "#08080e";
    g.fillRect(0, 0, W, H);

    // 1. [구역 1] 외곽 회랑 우물마루 (테마별 고유 목재/석재 바닥)
    const TS = getThemeStyle(b.decor);
    const plankW = 36;
    const plankH = 18;
    for (let y = A.top; y < A.bottom; y += plankH) {
      const offset = ((Math.floor((y - A.top) / plankH)) % 2) * 18;
      for (let x = A.left - offset; x < A.right; x += plankW) {
        const col = rand() > 0.48 ? TS.woodA : TS.woodB;
        px(g, x, y, plankW, plankH, col);
        px(g, x, y + plankH - 1, plankW, 1, "rgba(0,0,0,0.34)");
        px(g, x + plankW - 1, y, 1, plankH, "rgba(0,0,0,0.28)");
        if (rand() < 0.16) px(g, x + 4, y + 4, 2, 2, "rgba(0,0,0,0.42)"); // 못 자국
      }
    }

    // 2. [구역 2] 중앙 주전 청석/전돌 바닥 (회랑 안쪽 112px)
    const hallL = A.left + 112;
    const hallR = A.right - 112;
    const hallT = A.top + 88;
    const hallB = A.bottom - 88;
    const tile = 32;
    // 회랑 ↔ 주전 경계 목재 문지방
    px(g, hallL - 6, hallT - 6, (hallR - hallL) + 12, (hallB - hallT) + 12, "#3a2e28");
    for (let y = hallT; y < hallB; y += tile) {
      for (let x = hallL; x < hallR; x += tile) {
        const v = Math.floor(rand() * 6);
        let col = v === 0 ? TS.stoneC : (v < 4 ? TS.stoneA : TS.stoneB);
        if (TS.pattern === "check" && (((x / tile) + (y / tile)) % 2 === 0)) col = TS.stoneC;
        px(g, x, y, tile, tile, col);
        px(g, x, y, tile, 2, "rgba(255,255,255,0.04)");
        px(g, x, y + tile - 2, tile, 2, "rgba(0,0,0,0.26)");
        px(g, x + tile - 2, y, 2, tile, "rgba(0,0,0,0.20)");
        if (TS.pattern === "diamond") {
          px(g, x + 13, y + 13, 6, 6, "rgba(143, 240, 189, 0.06)");
        } else if (TS.pattern === "vein" && v === 1) {
          px(g, x + 6, y + 12, 12, 2, "rgba(235, 52, 92, 0.24)");
          px(g, x + 16, y + 14, 2, 10, "rgba(235, 52, 92, 0.24)");
        } else if (v === 1) {
          px(g, x + 7, y + 10, 8, 2, "rgba(0,0,0,0.34)");
          px(g, x + 13, y + 12, 2, 7, "rgba(0,0,0,0.34)");
        } else if (v === 2 && b.conceptId === "miasma") {
          px(g, x + 5, y + 22, 9, 4, "rgba(70, 148, 72, 0.36)");
        }
      }
    }

    // 폐종각 전용 동심원 음향 석판 문양
    const cx = b.cx;
    const cy = b.cy;
    if (TS.pattern === "rings") {
      g.save();
      g.strokeStyle = "rgba(230, 200, 110, 0.14)";
      g.lineWidth = 3;
      for (let rr = 150; rr <= 330; rr += 60) {
        g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
      }
      g.restore();
    }

    // 정문 → 중앙 핵심까지 테마별 비단 길 (시선 유도)
    px(g, cx - 50, cy + 54, 100, A.bottom - (cy + 54), TS.carpet);
    px(g, cx - 50, cy + 54, 4, A.bottom - (cy + 54), TS.carpetTrim);
    px(g, cx + 46, cy + 54, 4, A.bottom - (cy + 54), TS.carpetTrim);
    for (let ry = cy + 68; ry < A.bottom - 12; ry += 38) {
      px(g, cx - 34, ry, 68, 2, "rgba(220, 178, 86, 0.16)");
      px(g, cx - 10, ry + 12, 20, 6, "rgba(0, 0, 0, 0.16)");
    }

    // 3. [구역 3] 중앙 8각 석단 받침 (동적 팔괘 봉인진은 render.js가 이 위에 그림)
    g.save();
    g.translate(cx, cy);
    for (let ring = 0; ring < 2; ring++) {
      const r = ring === 0 ? 114 : 92;
      g.fillStyle = ring === 0 ? "#242230" : "#2f2c3d";
      g.strokeStyle = ring === 0 ? "#4c465e" : "#876c3a";
      g.lineWidth = 2;
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI / 4) * k + Math.PI / 8;
        const vx = Math.cos(a) * r;
        const vy = Math.sin(a) * r;
        if (k === 0) g.moveTo(vx, vy); else g.lineTo(vx, vy);
      }
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();

    // 4. 비충돌 실내 소품 사전 베이킹
    for (let i = 0; i < b.props.length; i++) {
      drawProp(g, b.props[i], b.conceptId);
    }

    // 5. 북측 내벽 5단 입면 (3/4 탑다운 실내 공간감의 핵심!)
    // [1단] 천장 들보/기와 절단면 (y: 0 ~ 24)
    px(g, A.left - 18, 0, (A.right - A.left) + 36, 24, "#11131d");
    for (let x = A.left - 12; x < A.right + 12; x += 22) {
      px(g, x, 6, 14, 14, "#1e2433");
      px(g, x + 3, 16, 8, 5, "#2f384d");
    }
    // [2단] 단청 문양 띠 (y: 24 ~ 42)
    px(g, A.left - 12, 24, (A.right - A.left) + 24, 18, P.dancheong);
    px(g, A.left - 12, 24, (A.right - A.left) + 24, 2, "#e6b856");
    px(g, A.left - 12, 40, (A.right - A.left) + 24, 2, "#19121a");
    for (let x = A.left; x < A.right - 16; x += 32) {
      px(g, x + 4, 28, 16, 10, "#236b5b");
      px(g, x + 9, 31, 6, 4, "#e6b856");
    }
    // [3단] 목조 회벽 + 창호지 격자창 + 벽걸이 등불 + 부착 부적 (y: 42 ~ 110)
    px(g, A.left - 8, 42, (A.right - A.left) + 16, 68, P.wallMain);
    const bayW = 140;
    for (let x = A.left; x < A.right; x += bayW) {
      // 세로 목재 기둥 프레임
      px(g, x, 42, 12, 68, P.wallTrim);
      px(g, x + 2, 42, 3, 68, "rgba(255,255,255,0.08)");
      const midX = x + Math.floor(bayW / 2);
      if (midX + 34 < A.right) {
        const bayIdx = Math.floor(x / bayW);
        if (bayIdx % 2 === 0) {
          const dec = b.decor || "shoji";
          if (dec === "bookshelf") {
            // 옛 서원: 고서 책장 & 두루마리 꽂이
            px(g, midX - 30, 48, 60, 54, "#241914");
            px(g, midX - 26, 52, 52, 46, "#36251d");
            for (let sy = 56; sy <= 84; sy += 14) {
              px(g, midX - 26, sy + 10, 52, 3, "#1f1511");
              for (let bx = midX - 24; bx < midX + 22; bx += 7) {
                const bCol = (bx + sy) % 3 === 0 ? "#8a3636" : ((bx + sy) % 2 === 0 ? "#466173" : "#b89b6a");
                px(g, bx, sy + 1, 5, 9, bCol);
              }
            }
          } else if (dec === "shrine") {
            // 붉은 단청 사당: 금빛 위패 감실 & 향로
            px(g, midX - 24, 50, 48, 48, "#291418");
            px(g, midX - 20, 54, 40, 40, "#4f1c24");
            px(g, midX - 7, 60, 14, 24, "#e6b856");
            px(g, midX - 4, 63, 8, 18, "#211518");
            px(g, midX - 1, 66, 2, 12, "#f2cf66");
            px(g, midX - 12, 88, 24, 6, "#6e5c42");
          } else if (dec === "screen") {
            // 검은 기와 누각: 4폭 산수 병풍
            px(g, midX - 32, 52, 64, 44, "#2a201b");
            for (let p = 0; p < 4; p++) {
              const sx = midX - 30 + p * 15;
              px(g, sx, 54, 13, 40, "#c8bca2");
              px(g, sx + 2, 74 - (p % 2) * 5, 9, 14 + (p % 2) * 5, "#425059");
              px(g, sx + 4, 62, 4, 4, "#a63838");
            }
          } else if (dec === "altar") {
            // 구천 대악령전: 붉은 저주 현수막 & 금빛 봉인문
            px(g, midX - 20, 46, 40, 56, "#5e1522");
            px(g, midX - 16, 50, 32, 48, "#8c1d30");
            px(g, midX - 10, 58, 20, 26, "#f0c259");
            px(g, midX - 6, 62, 12, 18, "#291018");
            px(g, midX - 2, 65, 4, 12, "#ff5959");
          } else if (dec === "bell") {
            // 천년 폐종각: 거대 청동 범종 부조
            px(g, midX - 24, 50, 48, 48, "#161a21");
            px(g, midX - 14, 56, 28, 30, "#465e57");
            px(g, midX - 18, 82, 36, 10, "#354a44");
            px(g, midX - 6, 50, 12, 7, "#67857b");
            px(g, midX - 10, 64, 20, 3, "#a8c7b8");
            px(g, midX - 12, 74, 24, 3, "#a8c7b8");
          } else {
            // 목조 폐가: 찢어진 창호지 격자창
            px(g, midX - 28, 52, 56, 44, "#1a1722");
            px(g, midX - 24, 56, 48, 36, P.windowGlow);
            px(g, midX - 24, 56, 48, 36, "rgba(18, 22, 32, 0.45)");
            px(g, midX - 24, 73, 48, 2, "#241d24");
            px(g, midX - 8, 56, 2, 36, "#241d24");
            px(g, midX + 8, 56, 2, 36, "#241d24");
            px(g, midX + 10, 58, 11, 13, "#0d111a");
            const wg = g.createLinearGradient(midX, A.top, midX, A.top + 64);
            wg.addColorStop(0, "rgba(170, 205, 240, 0.11)");
            wg.addColorStop(1, "rgba(170, 205, 240, 0)");
            g.fillStyle = wg;
            g.fillRect(midX - 24, A.top, 48, 64);
          }
        } else {
          // 벽걸이 등불 / 초롱불 + 부착 부적
          const lampCol = b.conceptId === "frenzy" ? "#ff4d4d" : "#ffbd4a";
          const lg = g.createRadialGradient(midX, 74, 4, midX, 74, 46);
          lg.addColorStop(0, b.conceptId === "frenzy" ? "rgba(255, 72, 62, 0.38)" : "rgba(255, 192, 84, 0.30)");
          lg.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = lg;
          g.fillRect(midX - 48, 42, 96, 76);
          px(g, midX - 7, 62, 14, 20, "#24181c");
          px(g, midX - 5, 65, 10, 14, lampCol);
          px(g, midX - 2, 68, 4, 8, "#fff2c2");
          // 옆 부적
          px(g, midX + 20, 62, 10, 18, "#e6c35c");
          px(g, midX + 24, 65, 2, 11, "#b82424");
        }
      }
      // 독기의 사당 전용 벽면 이끼 덩굴
      if (b.conceptId === "miasma") {
        px(g, x + 14, 44, 14, 24, "rgba(62, 138, 64, 0.42)");
        px(g, x + 22, 64, 8, 22, "rgba(62, 138, 64, 0.32)");
      }
    }
    // [4단] 석조 걸레받이 기단 (y: 110 ~ 144)
    px(g, A.left - 8, 110, (A.right - A.left) + 16, 34, "#3b3a4a");
    for (let row = 0; row < 3; row++) {
      const ry = 110 + row * 11;
      px(g, A.left - 8, ry, (A.right - A.left) + 16, 1, "rgba(0,0,0,0.48)");
      for (let sx = A.left + (row % 2) * 20; sx < A.right; sx += 40) {
        px(g, sx, ry, 2, 11, "rgba(0,0,0,0.36)");
      }
    }
    // [5단] 바닥 접지 그림자(AO)
    px(g, A.left, A.top, A.right - A.left, 14, "rgba(0,0,0,0.42)");

    // 6. 동·서·남 절단 내벽 (Cutaway 두꺼운 목재 들보 + 석조 벽체)
    // 서측 내벽
    px(g, A.left - 24, 0, 24, A.bottom + 24, "#181722");
    px(g, A.left - 14, 24, 14, A.bottom - 24, P.wallTrim);
    px(g, A.left - 4, A.top, 4, A.bottom - A.top, "#0d0c14");
    px(g, A.left, A.top, 8, A.bottom - A.top, "rgba(0,0,0,0.28)");
    // 동측 내벽
    px(g, A.right, 0, 24, A.bottom + 24, "#181722");
    px(g, A.right, 24, 14, A.bottom - 24, P.wallTrim);
    px(g, A.right, A.top, 4, A.bottom - A.top, "rgba(255,255,255,0.08)");
    px(g, A.right - 8, A.top, 8, A.bottom - A.top, "rgba(0,0,0,0.28)");
    // 남측 내벽 (중앙 열린 정문 구간 비우기)
    const sd = b.southDoor;
    px(g, A.left - 24, A.bottom, (sd.x - (A.left - 24)), 24, "#181722");
    px(g, A.left, A.bottom, sd.x - A.left, 12, P.wallTrim);
    px(g, sd.x + sd.w, A.bottom, (A.right + 24) - (sd.x + sd.w), 24, "#181722");
    px(g, sd.x + sd.w, A.bottom, A.right - (sd.x + sd.w), 12, P.wallTrim);

    // 남쪽 열린 정문 문짝 & 바깥 숲 달빛 유입 사선!
    px(g, sd.x - 10, A.bottom - 2, 10, 26, "#4d2326");
    px(g, sd.x + sd.w, A.bottom - 2, 10, 26, "#4d2326");
    px(g, sd.x, A.bottom, sd.w, 24, "#172536");
    const moonIn = g.createLinearGradient(cx, A.bottom + 18, cx, A.bottom - 150);
    moonIn.addColorStop(0, "rgba(155, 210, 255, 0.34)");
    moonIn.addColorStop(0.6, "rgba(120, 175, 230, 0.10)");
    moonIn.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = moonIn;
    g.beginPath();
    g.moveTo(sd.x, A.bottom + 12);
    g.lineTo(sd.x + sd.w, A.bottom + 12);
    g.lineTo(sd.x + sd.w + 42, A.bottom - 150);
    g.lineTo(sd.x - 42, A.bottom - 150);
    g.closePath();
    g.fill();

    // 사방 벽 테두리 금빛 미세 구분선 (어디든 공격 가능함을 은은하게 암시)
    g.strokeStyle = "rgba(240, 194, 89, 0.22)";
    g.lineWidth = 2;
    g.strokeRect(A.left + 1, A.top + 1, A.right - A.left - 2, A.bottom - A.top - 2);

    // v2.8.2 전장 색상 계층 정리: 바닥 톤을 은은하게 가라앉혀 적 마기탄·부적·영혼석 시인성 극대화
    g.fillStyle = "rgba(7, 8, 16, 0.16)";
    g.fillRect(A.left, A.top, A.right - A.left, A.bottom - A.top);

    // 천장 서까래 미세 그림자 띠 (실내 지붕 아래 공간감 강조)
    g.fillStyle = "rgba(0, 0, 0, 0.08)";
    for (let bx = A.left + 90; bx < A.right - 60; bx += 220) {
      g.fillRect(bx, A.top, 14, A.bottom - A.top);
    }

    putBoundedCache(indoorBgCache, key, obj.c, 2);
    return obj.c;
  }

  // ---------------------------------------------------------
  // 3. 플레이어 캐릭터 스프라이트 (무사 20대 여성 / 포수 40대 남성)
  // ---------------------------------------------------------
  function getPlayerSprite(classId, frame) {
    const key = "player_" + classId + "_" + frame;
    if (BES.Assets) {
      const ext = BES.Assets.getImage(key) || BES.Assets.getImage("player_" + classId);
      if (ext) return ext;
    }
    if (cache[key]) return cache[key];
    const obj = makeCanvas(32, 32);
    const g = obj.g;
    const bob = frame === 1 ? 1 : 0;

    if (classId === "warrior") {
      const pal = {
        H: "#15131c", h: "#2b2838", S: "#f4d0b5", E: "#1a1418",
        K: "#1c1d28", k: "#2e3142", R: "#c9383c", G: "#e6b856", B: "#101016"
      };
      const rows = [
        "....HHHHHH......",
        "...HhhhhhHH.....",
        "..HHHHHHHHHH....",
        "..HHSSSSSSHH....",
        "..HHSEESSEHH....",
        "..HHSSSSSSHH....",
        "..HHHSSSSHHH....",
        "...KKKRRKKK.....",
        "..KKKkRRkKKK....",
        "..KKKGGGGKKK....",
        "..KKkKKKKkKK....",
        ".KKkKKKKKKkKK...",
        ".KKkKkkKKkkKK...",
        ".KKKKKKKKKKKK...",
        (frame === 1 ? "..KKK....KKK...." : "...KK....KK....."),
        (frame === 1 ? "..BB......BB...." : "...BB....BB.....")
      ];
      drawMatrix(g, rows, pal, 0, bob, 2);
    } else if (classId === "monk") {
      const pal = {
        S: "#e8ba98", s: "#c29272", E: "#141118", B: "#443c3e",
        R: "#4a4f5c", r: "#2c2f38", O: "#b86624", G: "#f0c65c", D: "#4a2612"
      };
      const rows = [
        ".....SSSSSS.....",
        "....SSsSSsSS....",
        "....SSSSSSSS....",
        "....SEESSEES....",
        "....SSSSSSSS....",
        "....SSBBBBSS....",
        "...RRDDDDDDRR...",
        "..RROODGGDOORR..",
        "..RROOORRRROOR..",
        "..RRROOORRRROR..",
        "..RRRRGGGGGRRR..",
        "..RrRRRRRRRRrR..",
        ".RrRRRRrrRRRRrR.",
        ".R.RRR.RR.RRR.R.",
        (frame === 1 ? "..RR.......RR..." : "...RR.....RR...."),
        (frame === 1 ? "..GG.......GG..." : "...GG.....GG....")
      ];
      drawMatrix(g, rows, pal, 0, bob, 2);
    } else {
      const pal = {
        H: "#17161e", h: "#353445", S: "#e2b898", E: "#161215",
        C: "#a83a3a", K: "#1b1c26", k: "#303344", L: "#6e472b", G: "#d9a94e", B: "#121117"
      };
      const rows = [
        "...HHHHHHHH.....",
        "..HHhhhhhhHH....",
        "..HHHHHHHHHH....",
        "..HSSSSSSSSHH...",
        "..HSECSSSSSHH...",
        "..HSSSSSSSSHH...",
        ".HHKKKKKKKKHH...",
        ".HHKKLKKLKKHH...",
        ".HHKKLGGLKKHH...",
        ".HKKkKKKKkKKH...",
        "..KKkKKKKkKK....",
        "..KKkKKKKkKK....",
        "..KKkKKKKkKK....",
        "..KKK....KKK....",
        (frame === 1 ? ".KKK......KKK..." : "..KK......KK...."),
        (frame === 1 ? ".BB........BB..." : "..BB......BB....")
      ];
      drawMatrix(g, rows, pal, 0, bob, 2);
    }

    cache[key] = obj.c;
    return obj.c;
  }

  // ---------------------------------------------------------
  // 4. 상태 반응형 도트 초상화
  // ---------------------------------------------------------
  function drawPortrait(canvas, classId, mood, time) {
    const g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvas.width, canvas.height);

    let bg = "#181524";
    if (mood === "hurt") bg = "#4a171c";
    else if (mood === "lowHp") bg = Math.sin(time * 8) > 0 ? "#3c1318" : "#1c1218";
    else if (mood === "poisoned") bg = "#2c173d";
    else if (mood === "fever") bg = Math.sin(time * 12) > 0 ? "#4a2a0d" : "#30190a";
    else if (mood === "focused") bg = "#241d2e";
    else if (mood === "invincible") bg = "#12382c";
    else if (mood === "haste") bg = "#122b42";

    g.fillStyle = bg;
    g.fillRect(0, 0, 48, 48);

    const skin = mood === "poisoned" ? "#c9b3d9" : (classId === "warrior" ? "#f4d0b5" : (classId === "monk" ? "#e8ba98" : "#e2b898"));
    const hair = "#171520";
    const hairHi = "#322f42";
    const cloth = classId === "monk" ? "#464b57" : "#1d1f2b";

    px(g, 8, 34, 32, 14, cloth);
    if (classId === "monk") {
      px(g, 10, 34, 14, 14, "#b86624");
      px(g, 16, 36, 16, 4, "#4a2612");
      px(g, 21, 37, 6, 4, "#f0c65c");
    } else {
      px(g, 18, 34, 12, 14, classId === "warrior" ? "#c9383c" : "#6e472b");
      px(g, 20, 36, 8, 6, "#e6b856");
    }

    if (classId === "monk") {
      px(g, 12, 8, 24, 24, skin);
      px(g, 15, 10, 14, 3, "#f8d4b8");
      px(g, 19, 14, 2, 2, "#8c5228");
      px(g, 23, 14, 2, 2, "#8c5228");
      px(g, 27, 14, 2, 2, "#8c5228");
      px(g, 15, 29, 18, 3, "#4a4042");
    } else if (classId === "warrior") {
      px(g, 10, 8, 28, 26, hair);
      px(g, 14, 14, 20, 18, skin);
      px(g, 12, 8, 24, 8, hair);
      px(g, 16, 10, 14, 3, hairHi);
      px(g, 10, 16, 4, 16, hair);
      px(g, 34, 16, 4, 16, hair);
    } else {
      px(g, 8, 7, 32, 34, hair);
      px(g, 14, 13, 20, 19, skin);
      px(g, 12, 7, 24, 7, hair);
      px(g, 15, 9, 16, 3, hairHi);
      px(g, 16, 29, 16, 3, "#544745");
    }

    if (mood === "hurt") {
      px(g, 16, 20, 5, 2, "#1a1418");
      px(g, 18, 22, 3, 2, "#1a1418");
      px(g, 27, 20, 5, 2, "#1a1418");
      px(g, 27, 22, 3, 2, "#1a1418");
      px(g, 21, 27, 6, 3, "#8b2429");
    } else if (mood === "poisoned") {
      px(g, 17, 20, 4, 4, "#8a38d9");
      px(g, 27, 20, 4, 4, "#8a38d9");
      px(g, 20, 27, 8, 2, "#5b2d7a");
    } else if (mood === "fever") {
      // 퇴마 피버: 금빛 안광
      px(g, 16, 19, 6, 5, "#ffae2b");
      px(g, 18, 20, 3, 3, "#fff9c4");
      px(g, 26, 19, 6, 5, "#ffae2b");
      px(g, 28, 20, 3, 3, "#fff9c4");
      px(g, 21, 27, 6, 2, "#d97b2b");
    } else if (mood === "focused") {
      // 포수 정지 집중: 가늘게 뜬 집중 눈빛
      px(g, 16, 21, 6, 2, "#151118");
      px(g, 18, 21, 2, 2, "#ffe26a");
      if (classId === "gunner") {
        px(g, 27, 21, 5, 2, "#632226");
        px(g, 29, 17, 2, 9, "#a83a3a");
      } else {
        px(g, 26, 21, 6, 2, "#151118");
        px(g, 28, 21, 2, 2, "#ffe26a");
      }
      px(g, 21, 27, 6, 2, "#6b473e");
    } else {
      px(g, 17, 20, 4, 4, "#151118");
      px(g, 18, 21, 2, 2, "#ffffff");
      if (classId === "gunner") {
        px(g, 27, 21, 5, 2, "#632226");
        px(g, 29, 17, 2, 9, "#a83a3a");
      } else {
        px(g, 27, 20, 4, 4, "#151118");
        px(g, 28, 21, 2, 2, "#ffffff");
      }
      px(g, 21, 27, 6, 2, mood === "lowHp" ? "#a63036" : "#8f5c4e");
    }

    if (mood === "fever") {
      // 테두리 금빛 불꽃 일렁임
      g.strokeStyle = Math.sin(time * 14) > 0 ? "#ffe26a" : "#ff8c32";
      g.lineWidth = 3;
      g.strokeRect(2, 2, 44, 44);
      const fy = Math.floor((time * 18) % 8);
      px(g, 3, 40 - fy, 3, 5, "#ffe26a");
      px(g, 42, 38 - ((fy + 4) % 8), 3, 5, "#ff7a33");
    } else if (mood === "focused") {
      g.strokeStyle = "rgba(255, 226, 106, 0.75)";
      g.lineWidth = 2;
      g.strokeRect(2, 2, 44, 44);
    } else if (mood === "lowHp") {
      px(g, 33, 15 + ((Math.floor(time * 6) % 3) * 2), 2, 4, "#7be3ff");
    } else if (mood === "invincible") {
      g.strokeStyle = "#59d99b";
      g.lineWidth = 3;
      g.strokeRect(2, 2, 44, 44);
    } else if (mood === "haste") {
      px(g, 2, 12, 8, 2, "#67d6ff");
      px(g, 38, 28, 8, 2, "#67d6ff");
    }
  }

  // ---------------------------------------------------------
  // 5. 수호 신수 3종 도트 (주작 / 현무 / 청룡)
  // ---------------------------------------------------------
  function getBeastSprite(beastId) {
    const key = "beast_" + beastId;
    if (BES.Assets) {
      const ext = BES.Assets.getImage(key);
      if (ext) return ext;
    }
    if (cache[key]) return cache[key];
    const obj = makeCanvas(36, 36);
    const g = obj.g;

    if (beastId === "suzaku") {
      const pal = { R: "#d93626", O: "#ff7a33", Y: "#ffe26a", W: "#fff8d6", K: "#541112" };
      const rows = [
        ".....Y...Y......",
        "....OYO.OYO.....",
        "..OOORRRROOO....",
        ".OORRRRRRRROO...",
        "OORYRRWRRRYROO..",
        "OORRRRRRRRRROO..",
        ".OORROYYOORRO...",
        "..KKRROORRKK....",
        "....OORROO......",
        "...OYO..OYO.....",
        "..Y..O..O..Y....",
        ".....Y..Y......."
      ];
      drawMatrix(g, rows, pal, 2, 6, 2);
    } else if (beastId === "genbu") {
      const pal = { D: "#183d32", G: "#2c7a5f", L: "#59d99b", Y: "#d9c273", S: "#8ff7d0" };
      const rows = [
        "........SS......",
        ".......SGGS.....",
        "...GGGGGGGG.....",
        "..GLLGGGGLLG....",
        ".GLDDGLLGDDLG...",
        ".GDGGDDDDGGDG...",
        "YYGGGGGGGGGGYY..",
        ".YYDDDDDDDDYY...",
        "..DD......DD....",
        "..YY......YY....",
        "................",
        "................"
      ];
      drawMatrix(g, rows, pal, 4, 8, 2);
    } else {
      const pal = { B: "#1d5fa6", C: "#46b8f0", L: "#a6ecff", Y: "#ffe26a", W: "#ffffff" };
      const rows = [
        "..Y......Y......",
        "...BC..CB.......",
        "..BBCCCCBB......",
        ".BCWCCCCWCB.....",
        ".BCCCCCCCCB.....",
        "..BBLLLLBB..CC..",
        "....BCCCBB.CLCB.",
        "...BCLLCCBBCCCB.",
        "..BCBBBBCCCCBB..",
        "..B.....BBBB....",
        "...CC...........",
        "................"
      ];
      drawMatrix(g, rows, pal, 2, 6, 2);
    }

    cache[key] = obj.c;
    return obj.c;
  }

  // ---------------------------------------------------------
  // 6. 인질 9종 도트 스프라이트 (장비 파손 전/후 구분)
  // ---------------------------------------------------------
  function getHostageSprite(typeId, broken) {
    const key = "hostage_" + typeId + "_" + (broken ? "b" : "f");
    if (BES.Assets) {
      const ext = BES.Assets.getImage(key) || BES.Assets.getImage("hostage_" + typeId);
      if (ext) return ext;
    }
    if (cache[key]) return cache[key];
    const obj = makeCanvas(32, 32);
    const g = obj.g;
    const def = BES.CONFIG.HOSTAGE_TYPES[typeId];
    const isMelee = def.role === "melee";

    const bodyMain = isMelee ? "#425958" : (def.role === "poison" ? "#3b593c" : "#443a63");
    const bodyLight = def.color;
    const eyeCol = isMelee ? "#ff5b5b" : (def.role === "poison" ? "#b7ff59" : "#ff85e4");

    px(g, 10, 4, 12, 4, "#1d1b26");
    px(g, 8, 8, 16, 9, bodyLight);
    px(g, 9, 9, 14, 7, bodyMain);
    px(g, 11, 11, 3, 3, eyeCol);
    px(g, 18, 11, 3, 3, eyeCol);
    px(g, 7, 17, 18, 10, bodyMain);
    px(g, 9, 18, 14, 8, "#262836");
    px(g, 6, 27, 4, 3, bodyMain);
    px(g, 13, 27, 6, 4, bodyMain);
    px(g, 22, 27, 4, 3, bodyMain);

    if (def.hasArmor && !broken) {
      px(g, 6, 16, 20, 4, "#7f8c9c");
      px(g, 8, 18, 16, 6, "#55606e");
      px(g, 13, 18, 6, 6, "#d9a94e");
      px(g, 4, 16, 4, 6, "#a4b3c4");
      px(g, 24, 16, 4, 6, "#a4b3c4");
    }

    if (def.hasWeapon && !broken) {
      px(g, 25, 6, 3, 16, "#dce6f2");
      px(g, 26, 4, 2, 4, "#ffffff");
      px(g, 23, 20, 7, 2, "#d9a94e");
      px(g, 25, 22, 3, 4, "#5e3b24");
    }

    if (def.role === "caster") {
      px(g, 4, 7, 3, 19, "#6e3d85");
      px(g, 2, 4, 7, 5, "#f26bc7");
      px(g, 4, 5, 3, 3, "#fff0fa");
    }

    if (def.hasJar && !broken) {
      px(g, 2, 12, 8, 10, "#4a6b34");
      px(g, 3, 10, 6, 3, "#7ae362");
      px(g, 4, 14, 4, 4, "#a6ff6b");
    }

    if (def.hasShield && !broken) {
      px(g, 21, 9, 9, 18, "#4a5d6e");
      px(g, 22, 10, 7, 16, "#7b98b0");
      px(g, 24, 14, 3, 8, "#e6b856");
      px(g, 22, 9, 7, 2, "#c8dce8");
    }

    if (def.role === "lucky") {
      g.clearRect(0, 0, 32, 32);
      px(g, 10, 5, 12, 5, "#1a1724");
      px(g, 7, 6, 4, 4, "#e63946");
      px(g, 21, 6, 4, 4, "#e63946");
      px(g, 10, 10, 12, 7, "#f5d3b3");
      px(g, 12, 12, 2, 2, "#1a1418");
      px(g, 18, 12, 2, 2, "#1a1418");
      px(g, 9, 17, 14, 9, "#d93240");
      px(g, 12, 17, 8, 9, "#ffe26a");
      px(g, 10, 26, 4, 4, "#262836");
      px(g, 18, 26, 4, 4, "#262836");
      px(g, 2, 13, 9, 11, "#c92434");
      px(g, 3, 12, 7, 3, "#ffe26a");
      px(g, 4, 16, 5, 5, "#f5c542");
    }

    cache[key] = obj.c;
    return obj.c;
  }

  // ---------------------------------------------------------
  // 7. 봉인 목궤짝 & 포수 전술기 짚인형 도트 스프라이트
  // ---------------------------------------------------------
  function getChestSprite(opened) {
    const key = "chest_" + (opened ? "open" : "closed");
    if (cache[key]) return cache[key];
    const obj = makeCanvas(32, 32);
    const g = obj.g;
    if (!opened) {
      px(g, 4, 10, 24, 18, "#472c1c");
      px(g, 6, 12, 20, 14, "#6b4328");
      px(g, 4, 10, 24, 4, "#362014");
      px(g, 4, 16, 24, 2, "#24160e");
      // 황동 장식 & 금빛 봉인 부적
      px(g, 4, 10, 3, 18, "#d9a94e");
      px(g, 25, 10, 3, 18, "#d9a94e");
      px(g, 13, 12, 6, 10, "#ffe26a");
      px(g, 15, 14, 2, 6, "#c92b2b");
    } else {
      px(g, 4, 14, 24, 14, "#3b2416");
      px(g, 6, 16, 20, 10, "#1c1310");
      px(g, 4, 8, 24, 6, "#573620");
      px(g, 4, 14, 3, 14, "#9e7c3a");
      px(g, 25, 14, 3, 14, "#9e7c3a");
    }
    cache[key] = obj.c;
    return obj.c;
  }

  function getBellSprite(rung) {
    const key = "bell_" + (rung ? "r" : "i");
    if (cache[key]) return cache[key];
    const obj = makeCanvas(40, 44);
    const g = obj.g;
    px(g, 4, 4, 32, 5, "#5c3424");
    px(g, 6, 9, 4, 32, "#4a291c");
    px(g, 30, 9, 4, 32, "#4a291c");
    px(g, 2, 2, 36, 3, "#2b1c18");
    const ox = rung ? 2 : 0;
    px(g, 17 + ox, 9, 6, 4, "#85a69b");
    px(g, 13 + ox, 13, 14, 6, rung ? "#3b4f4a" : "#4f786c");
    px(g, 11 + ox, 19, 18, 12, rung ? "#324540" : "#446b60");
    px(g, 9 + ox, 31, 22, 5, rung ? "#293834" : "#3a5c52");
    px(g, 12 + ox, 21, 16, 2, rung ? "#6e8279" : "#ffe26a");
    px(g, 11 + ox, 28, 18, 2, rung ? "#6e8279" : "#e6b856");
    cache[key] = obj.c;
    return obj.c;
  }

  function getDecoySprite() {
    if (cache.decoy) return cache.decoy;
    const obj = makeCanvas(32, 32);
    const g = obj.g;
    // 대나무 십자 지지대 + 짚인형 + 붉은 도발 부적
    px(g, 14, 6, 4, 24, "#7a5b32");
    px(g, 6, 14, 20, 4, "#7a5b32");
    px(g, 11, 5, 10, 9, "#e6c97a");
    px(g, 12, 6, 8, 7, "#cfa855");
    px(g, 10, 14, 12, 12, "#d9b664");
    px(g, 12, 16, 8, 9, "#bfa050");
    px(g, 13, 15, 6, 9, "#ffe26a");
    px(g, 15, 17, 2, 5, "#d92b2b");
    cache.decoy = obj.c;
    return obj.c;
  }

  function renderPreviews() {
    const canvases = document.querySelectorAll(".preview-sprite");
    canvases.forEach(function (cv) {
      const id = cv.getAttribute("data-preview");
      const g = cv.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, cv.width, cv.height);
      if (id === "warrior" || id === "gunner") {
        drawPortrait(cv, id, "normal", 0);
      } else {
        const sp = getBeastSprite(id);
        g.drawImage(sp, 0, 0, cv.width, cv.height);
      }
    });
  }

  return {
    getOutdoorBg: getOutdoorBg,
    getIndoorBg: getIndoorBg,
    getPlayerSprite: getPlayerSprite,
    drawPortrait: drawPortrait,
    getBeastSprite: getBeastSprite,
    getHostageSprite: getHostageSprite,
    getChestSprite: getChestSprite,
    getBellSprite: getBellSprite,
    getDecoySprite: getDecoySprite,
    clearCaches: function () {
      Object.keys(indoorBgCache).forEach(function (k) { delete indoorBgCache[k]; });
      Object.keys(outdoorBgCache).forEach(function (k) { delete outdoorBgCache[k]; });
    },
    getThemeStyle: getThemeStyle,
    renderPreviews: renderPreviews
  };
})();
