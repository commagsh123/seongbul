/* =========================================================
   camera.js — 성불시켜드립니다 v1.0 가변 전장 추적 카메라 · 좌표 변환 · 유물 연동 약도
   ========================================================= */
window.BES = window.BES || {};

BES.Camera = (function () {
  const cam = {
    x: 0, y: 0,
    worldW: 1280, worldH: 720,
    viewW: 1280, viewH: 720
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function reset(worldW, worldH, focusX, focusY) {
    cam.worldW = worldW || 1280;
    cam.worldH = worldH || 720;
    cam.viewW = BES.CONFIG.WIDTH;
    cam.viewH = BES.CONFIG.HEIGHT;
    const bottomPad = cam.worldH > cam.viewH ? 58 : 0;
    const tx = (focusX !== undefined ? focusX : cam.worldW / 2) - cam.viewW / 2;
    const ty = (focusY !== undefined ? focusY : cam.worldH / 2) - cam.viewH / 2;
    cam.x = clamp(tx, 0, Math.max(0, cam.worldW - cam.viewW));
    cam.y = clamp(ty, 0, Math.max(0, cam.worldH - cam.viewH + bottomPad));
  }

  function follow(targetX, targetY, dt) {
    const bottomPad = cam.worldH > cam.viewH ? 58 : 0;
    const maxX = Math.max(0, cam.worldW - cam.viewW);
    const maxY = Math.max(0, cam.worldH - cam.viewH + bottomPad);
    const tx = clamp(targetX - cam.viewW / 2, 0, maxX);
    const ty = clamp(targetY - cam.viewH / 2, 0, maxY);
    const k = Math.min(1, dt * 8.8);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  function screenToWorld(sx, sy) { return { x: sx + cam.x, y: sy + cam.y }; }
  function worldToScreen(wx, wy) { return { x: wx - cam.x, y: wy - cam.y }; }

  // 유물 '풍수 약도' 보유 시에만 전장 약도 및 화면 밖 핵심 방향 화살표 개방!
  // 1단: 건물 구조·기둥·핵심·목궤짝·플레이어·방향화살표 / 2단: 인질·드랍 부적·영혼석까지 완벽 표기
  function drawEntryCoreGuide(g, state, time) {
    if (!state.coreGuideTimer || state.coreGuideTimer <= 0) return;
    const b = state.building;
    const p = state.player;
    if (!b || !p || b.bossGimmick === "mirror_room") return;
    const fade = Math.min(1, state.coreGuideTimer / 0.45);
    const sc = worldToScreen(b.core.cx, b.core.cy);
    const ps = worldToScreen(p.x, p.y);
    const ang = Math.atan2(sc.y - ps.y, sc.x - ps.x);
    const distScr = Math.hypot(sc.x - ps.x, sc.y - ps.y);
    const offScr = (sc.x < 50 || sc.x > cam.viewW - 50 || sc.y < 90 || sc.y > cam.viewH - 75);

    g.save();
    g.globalAlpha = fade * (0.78 + Math.sin(time * 16) * 0.22);
    if (offScr) {
      const cx = cam.viewW / 2, cy = cam.viewH / 2;
      const eAng = Math.atan2(sc.y - cy, sc.x - cx);
      const ax = clamp(cx + Math.cos(eAng) * 410, 80, cam.viewW - 80);
      const ay = clamp(cy + Math.sin(eAng) * 255, 118, cam.viewH - 96);
      g.save();
      g.translate(ax, ay);
      g.rotate(eAng);
      g.fillStyle = "#ffe26a";
      g.strokeStyle = "#191008";
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(16, 0); g.lineTo(-9, -10); g.lineTo(-4, 0); g.lineTo(-9, 10);
      g.closePath();
      g.fill(); g.stroke();
      g.restore();
      g.font = "900 12px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.strokeStyle = "#0a0810"; g.lineWidth = 3.5;
      g.strokeText("악령핵 방향", ax, ay - 16);
      g.fillStyle = "#ffe26a";
      g.fillText("악령핵 방향", ax, ay - 16);
    } else if (distScr > 90) {
      // 화면 안에 있어도 입장 직후 1.5초간 플레이어 주변에서 핵심 방향 포인터 표시
      const px = ps.x + Math.cos(ang) * 58;
      const py = ps.y + Math.sin(ang) * 58;
      g.save();
      g.translate(px, py);
      g.rotate(ang);
      g.fillStyle = "#ffe26a";
      g.strokeStyle = "#191008";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(12, 0); g.lineTo(-6, -7); g.lineTo(-3, 0); g.lineTo(-6, 7);
      g.closePath();
      g.fill(); g.stroke();
      g.restore();
    }
    g.restore();
  }

  // v2.7.5 부적 0장일 때 바닥에 떨어진 가장 가까운 부적 방향 안내 화살표
  function drawZeroTalismanGuide(g, state, time) {
    const p = state.player;
    if (!p || p.dead || (p.talismans || 0) > 0 || !state.drops || state.drops.length === 0) return;
    let best = null, bestD = Infinity;
    for (let i = 0; i < state.drops.length; i++) {
      const dr = state.drops[i];
      if (dr.kind !== "talisman") continue;
      const d = Math.hypot(dr.x - p.x, dr.y - p.y);
      if (d < bestD) { bestD = d; best = dr; }
    }
    if (!best || bestD < 70) return;
    const ps = worldToScreen(p.x, p.y);
    const ts = worldToScreen(best.x, best.y);
    const ang = Math.atan2(ts.y - ps.y, ts.x - ps.x);
    const offScr = (ts.x < 40 || ts.x > cam.viewW - 40 || ts.y < 85 || ts.y > cam.viewH - 75);
    const pulse = 0.72 + Math.sin(time * 12) * 0.28;

    g.save();
    g.globalAlpha = pulse;
    const ax = offScr ? clamp(cam.viewW / 2 + Math.cos(ang) * 380, 74, cam.viewW - 74) : (ps.x + Math.cos(ang) * 48);
    const ay = offScr ? clamp(cam.viewH / 2 + Math.sin(ang) * 230, 114, cam.viewH - 96) : (ps.y + Math.sin(ang) * 48);
    g.save();
    g.translate(ax, ay);
    g.rotate(ang);
    g.fillStyle = "#ffe26a";
    g.strokeStyle = "#1a1106";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(11, 0); g.lineTo(-6, -6); g.lineTo(-3, 0); g.lineTo(-6, 6);
    g.closePath();
    g.fill(); g.stroke();
    g.restore();

    g.font = "900 10.5px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.strokeStyle = "#0a0810"; g.lineWidth = 3;
    g.strokeText("📜 부적", ax, ay - 11);
    g.fillStyle = "#ffe26a";
    g.fillText("📜 부적", ax, ay - 11);
    g.restore();
  }

  function drawMinimap(g, state, time) {
    if (state.scene !== "indoor" || !state.building || !state.player) return;
    drawZeroTalismanGuide(g, state, time);
    const mapRank = (state.relics && state.relics.fengshui_map) ? state.relics.fengshui_map : 0;
    if (mapRank <= 0) {
      drawEntryCoreGuide(g, state, time);
      return;
    }

    const b = state.building;
    const p = state.player;
    const maxW = 166;
    const maxH = 104;
    const scale = Math.min(maxW / b.worldW, maxH / b.worldH);
    const mw = Math.round(b.worldW * scale);
    const mh = Math.round(b.worldH * scale);
    const mx = BES.CONFIG.WIDTH - mw - 16;
    const my = 56;

    g.save();
    g.fillStyle = "rgba(10, 11, 18, 0.82)";
    g.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    g.strokeStyle = mapRank >= 2 ? "#ffe26a" : "#9c7a36";
    g.lineWidth = 1.5;
    g.strokeRect(mx - 4, my - 4, mw + 8, mh + 8);

    const ar = b.arena;
    g.fillStyle = "rgba(38, 36, 52, 0.85)";
    g.fillRect(mx + ar.left * scale, my + ar.top * scale, (ar.right - ar.left) * scale, (ar.bottom - ar.top) * scale);

    // 기둥
    g.fillStyle = "#8a5a44";
    for (let i = 0; i < b.pillars.length; i++) {
      const pl = b.pillars[i];
      g.fillRect(mx + pl.x * scale, my + pl.y * scale, Math.max(3, pl.w * scale), Math.max(3, pl.h * scale));
    }

    // 미개봉 봉인 목궤짝 (금빛 작은 네모) + 미사용 청동 범종 (청록 점)
    if (b.chests) {
      for (let i = 0; i < b.chests.length; i++) {
        const ch = b.chests[i];
        if (ch.opened) continue;
        g.fillStyle = "#f0c259";
        g.fillRect(mx + ch.x * scale - 2, my + ch.y * scale - 2, 4, 4);
      }
    }
    if (b.bell && !b.bell.rung) {
      g.fillStyle = "#7cf2c8";
      g.beginPath();
      g.arc(mx + b.bell.x * scale, my + b.bell.y * scale, 3, 0, Math.PI * 2);
      g.fill();
    }
    if (b.incense && !b.incense.used) {
      g.fillStyle = "#ff6bd6";
      g.beginPath();
      g.arc(mx + b.incense.x * scale, my + b.incense.y * scale, 3.2, 0, Math.PI * 2);
      g.fill();
    }

    // 남쪽 열린 정문
    if (b.southDoor) {
      g.fillStyle = "#79c8ff";
      g.fillRect(mx + b.southDoor.x * scale, my + (ar.bottom - 2) * scale, Math.max(6, b.southDoor.w * scale), 3);
    }

    // 중앙 악령핵 (+ 거울의 방 환영 핵도 동일 표기하여 기믹 유지)
    const pulse = 3.2 + Math.sin(time * 7) * 0.9;
    g.fillStyle = b.isolated ? "#ffe26a" : "#ff4d4d";
    g.beginPath();
    g.arc(mx + b.core.cx * scale, my + b.core.cy * scale, pulse, 0, Math.PI * 2);
    g.fill();
    if (b.mirrorClones && b.mirrorClones.length > 0) {
      for (let ci = 0; ci < b.mirrorClones.length; ci++) {
        const cl = b.mirrorClones[ci];
        if (!cl.alive) continue;
        g.beginPath();
        g.arc(mx + cl.cx * scale, my + cl.cy * scale, pulse, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 2단계 강화 시: 바닥 드랍 아이템 & 인질 위치까지 모두 표시!
    if (mapRank >= 2) {
      for (let i = 0; i < state.drops.length; i++) {
        const dr = state.drops[i];
        g.fillStyle = dr.kind === "talisman" ? "#ffe26a" : "#67d6ff";
        g.fillRect(mx + dr.x * scale - 1, my + dr.y * scale - 1, 2.6, 2.6);
      }
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        g.fillStyle = h.role === "lucky" ? "#ffe26a" : (h.elite ? "#ff3b5c" : "#d99bff");
        g.fillRect(mx + h.x * scale - 1.5, my + h.y * scale - 1.5, 3, 3);
      }
    }

    // 1면 요경 거울 표시
    if (b.mirrorShield) {
      const ms = b.mirrorShield;
      g.fillStyle = "#8ae8ff";
      g.fillRect(mx + ms.x * scale, my + ms.y * scale, Math.max(3, ms.w * scale), Math.max(3, ms.h * scale));
    }
    // 아군 수호령 표시
    if (state.allies && state.allies.length > 0) {
      g.fillStyle = "#7cf2c8";
      for (let i = 0; i < state.allies.length; i++) {
        g.beginPath();
        g.arc(mx + state.allies[i].x * scale, my + state.allies[i].y * scale, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }
    // 짚인형(포수 전술기) 표시
    if (state.decoy && state.decoy.life > 0) {
      g.fillStyle = "#ffae42";
      g.fillRect(mx + state.decoy.x * scale - 2, my + state.decoy.y * scale - 2, 4, 4);
    }

    // 플레이어 위치
    g.fillStyle = "#59d99b";
    g.beginPath();
    g.arc(mx + p.x * scale, my + p.y * scale, 3, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = "rgba(255, 245, 210, 0.5)";
    g.lineWidth = 1;
    g.strokeRect(mx + cam.x * scale, my + cam.y * scale, cam.viewW * scale, cam.viewH * scale);

    g.font = "bold 10px 'Malgun Gothic', sans-serif";
    g.textAlign = "right";
    g.fillStyle = mapRank >= 2 ? "#ffe26a" : "#c9b996";
    g.fillText("풍수 약도 " + mapRank + "단 (" + b.worldW + "×" + b.worldH + ")", mx + mw, my + mh + 15);
    g.restore();

    // 중앙 악령핵 화면 밖 방향 안내 화살표
    const sc = worldToScreen(b.core.cx, b.core.cy);
    if (sc.x < 40 || sc.x > cam.viewW - 40 || sc.y < 85 || sc.y > cam.viewH - 70) {
      const cx = cam.viewW / 2;
      const cy = cam.viewH / 2;
      const ang = Math.atan2(sc.y - cy, sc.x - cx);
      const ax = clamp(cx + Math.cos(ang) * 420, 75, cam.viewW - 75);
      const ay = clamp(cy + Math.sin(ang) * 260, 115, cam.viewH - 95);
      g.save();
      g.translate(ax, ay);
      g.rotate(ang);
      g.fillStyle = "#f0c259";
      g.strokeStyle = "#191008";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(14, 0); g.lineTo(-8, -9); g.lineTo(-4, 0); g.lineTo(-8, 9);
      g.closePath();
      g.fill(); g.stroke();
      g.restore();

      g.save();
      g.font = "bold 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffe596";
      g.strokeStyle = "#0a0810";
      g.lineWidth = 3;
      g.strokeText("핵심", ax, ay - 14);
      g.fillText("핵심", ax, ay - 14);
      g.restore();
    }
  }

  return {
    get: function () { return cam; },
    reset: reset,
    follow: follow,
    screenToWorld: screenToWorld,
    worldToScreen: worldToScreen,
    drawMinimap: drawMinimap
  };
})();
