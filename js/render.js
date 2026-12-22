/* =========================================================
   render.js — 성불시켜드립니다 v1.0 클래식 2D 실내/노지 렌더링 엔진
   Y-Sorting(기둥 가림 반투명) · 팔괘 봉인진 정화 · 3종 컨셉(어둠 마스크/독기/혈맥) · 미니맵
   ========================================================= */
window.BES = window.BES || {};

BES.Render = (function () {
  const C = BES.CONFIG;

  // v2.8.1 암흑의 장막 동적 어둠 마스크 1/4 저해상도 버퍼 (320x180 -> 16배 픽셀 부하 절감!)
  const DARK_SCALE = 0.25;
  const darkCanvas = document.createElement("canvas");
  darkCanvas.width = Math.round(C.WIDTH * DARK_SCALE);
  darkCanvas.height = Math.round(C.HEIGHT * DARK_SCALE);
  const darkCtx = darkCanvas.getContext("2d");

  // v2.0 타격감 색수차 후처리 전용 재사용 버퍼 (1280x720)
  const fxCanvas = document.createElement("canvas");
  fxCanvas.width = C.WIDTH;
  fxCanvas.height = C.HEIGHT;
  const fxCtx = fxCanvas.getContext("2d");

  // 도깨비불 & 실내 부유 입자
  const wisps = [];
  for (let i = 0; i < 30; i++) {
    wisps.push({
      x: Math.random() * 2600,
      y: Math.random() * 1600,
      r: 2 + Math.random() * 2.5,
      spd: 12 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      col: i % 3 === 0 ? "#67d6ff" : (i % 3 === 1 ? "#ffae42" : "#9c7bff")
    });
  }

  function drawBrazier(g, x, y, time, conceptId) {
    const flick = 0.88 + Math.sin(time * 13 + x) * 0.12;
    const rad = g.createRadialGradient(x, y, 4, x, y, 74 * flick);
    if (conceptId === "miasma") {
      rad.addColorStop(0, "rgba(130, 235, 110, 0.30)");
      rad.addColorStop(1, "rgba(80, 180, 70, 0)");
    } else if (conceptId === "frenzy") {
      rad.addColorStop(0, "rgba(255, 90, 60, 0.38)");
      rad.addColorStop(1, "rgba(210, 40, 30, 0)");
    } else {
      rad.addColorStop(0, "rgba(255, 175, 70, 0.36)");
      rad.addColorStop(1, "rgba(255, 120, 30, 0)");
    }
    g.fillStyle = rad;
    g.fillRect(x - 80, y - 80, 160, 160);

    const f = Math.floor(time * 9 + x) % 4;
    if (conceptId !== "miasma" && BES.Assets && BES.Assets.getSheet("brazier_hd")) {
      BES.Assets.drawSheetFrame(g, "brazier_hd", f, Math.floor(x - 26), Math.floor(y - 34), 52, 52);
    } else {
      g.fillStyle = "#26232e";
      g.fillRect(x - 11, y - 2, 22, 11);
      g.fillStyle = "#4c4659";
      g.fillRect(x - 13, y - 5, 26, 4);
      g.fillStyle = conceptId === "miasma" ? "#3fa844" : "#d93c1e";
      g.fillRect(x - 7, y - 14 - (f % 2) * 2, 14, 10);
      g.fillStyle = conceptId === "miasma" ? "#8ff06c" : "#ff8f2b";
      g.fillRect(x - 5, y - 17 - ((f + 1) % 2) * 2, 10, 9);
      g.fillStyle = "#fff5b8";
      g.fillRect(x - 2, y - 12 - (f % 2), 4, 5);
    }
  }

  // 중앙 8각 석단 위 동적 팔괘 봉인진 (악령핵 체력이 줄어들수록 붉은 저주 → 금빛 정화!)
  function drawSealCircleAt(g, cx, cy, b, time) {
    const purify = 1 - Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
    const altarImg = BES.Assets && BES.Assets.getImage("altar_octagon");
    if (altarImg) {
      g.drawImage(altarImg, Math.floor(cx - 120), Math.floor(cy - 120), 240, 240);
    }
    const rCol = b.isolated ? "rgba(255, 232, 118, 0.85)" :
      ("rgba(" + Math.round(220 + 35 * purify) + "," + Math.round(58 + 165 * purify) + "," + Math.round(74 + 35 * purify) + "," + (0.35 + purify * 0.45) + ")");

    g.save();
    g.translate(cx, cy);
    g.rotate(time * (b.isolated ? 0.65 : 0.35));
    g.strokeStyle = rCol;
    g.lineWidth = b.isolated ? 3 : 2;
    g.beginPath();
    g.arc(0, 0, 82, 0, Math.PI * 2);
    g.stroke();

    // 8괘 문양 막대
    for (let k = 0; k < 8; k++) {
      g.save();
      g.rotate((Math.PI / 4) * k);
      g.fillStyle = rCol;
      g.fillRect(-10, -76, 20, 3);
      if (k % 2 === 0) {
        g.fillRect(-10, -70, 8, 3);
        g.fillRect(2, -70, 8, 3);
      } else {
        g.fillRect(-10, -70, 20, 3);
      }
      g.restore();
    }
    g.restore();
  }

  function drawSealCircle(g, b, time, state) {
    const cx = b.core.cx;
    const cy = b.core.cy;
    drawSealCircleAt(g, cx, cy, b, time);
    if (b.mirrorClones && b.mirrorClones.length > 0) {
      for (let mi = 0; mi < b.mirrorClones.length; mi++) {
        const cl = b.mirrorClones[mi];
        if (cl && cl.alive) drawSealCircleAt(g, cl.cx, cl.cy, b, time);
      }
    }
    // 보스 정화 3초 파밍 타임: 중앙 8각 제단에서 하늘로 솟는 황금 빛기둥!
    if (state && state.bossLootTimer > 0) {
      g.save();
      const beamG = g.createLinearGradient(cx, cy - 360, cx, cy + 40);
      beamG.addColorStop(0, "rgba(255, 232, 130, 0)");
      beamG.addColorStop(0.55, "rgba(255, 224, 106, 0.34)");
      beamG.addColorStop(1, "rgba(255, 246, 195, 0.65)");
      g.fillStyle = beamG;
      g.fillRect(cx - 64, cy - 360, 128, 390);
      const rg = g.createRadialGradient(cx, cy, 8, cx, cy, 96);
      rg.addColorStop(0, "rgba(255, 252, 220, 0.85)");
      rg.addColorStop(0.5, "rgba(255, 220, 96, 0.42)");
      rg.addColorStop(1, "rgba(255, 200, 60, 0)");
      g.fillStyle = rg;
      g.beginPath(); g.arc(cx, cy, 96, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }

  // 2.5D 단청 기둥 (캐릭터가 기둥 뒤에 가려지면 자동 반투명 처리!)
  function drawPillar(g, pt, player, conceptId, decor) {
    const ts = BES.Sprites.getThemeStyle ? BES.Sprites.getThemeStyle(decor) : null;
    const flash = pt.hitFlash > 0;
    const crackLvl = pt.dmgTaken > 180 ? 2 : (pt.dmgTaken > 60 ? 1 : 0);

    // 캐릭터가 기둥 뒤쪽(위쪽)에 가려져 있으면 반투명(0.45) 처리
    let occluded = false;
    if (player &&
      player.x > pt.x - 16 && player.x < pt.x + pt.w + 16 &&
      player.y < pt.y + pt.h - 4 && player.y > pt.y - 26) {
      occluded = true;
    }

    g.save();
    if (occluded) g.globalAlpha = 0.45;

    // 바닥 그림자
    g.fillStyle = "rgba(0, 0, 0, 0.45)";
    g.fillRect(pt.x + 5, pt.y + pt.h - 5, pt.w, 12);

    // 2.5D 테마별 기둥 본체 (폐가·서원·사당·누각·대악령전·폐종각 차별화)
    g.fillStyle = flash ? "#fff1d0" : (ts ? ts.pillarMain : "#802328");
    g.fillRect(pt.x, pt.y, pt.w, pt.h);
    g.fillStyle = flash ? "#ffffff" : (ts ? ts.pillarHi : "#a83238");
    g.fillRect(pt.x + 4, pt.y + 10, pt.w - 12, pt.h - 16);

    // 상단 두공/단청 캡
    g.fillStyle = ts ? ts.pillarCap : "#1f6153";
    g.fillRect(pt.x - 3, pt.y - 6, pt.w + 6, 10);
    g.fillStyle = ts ? ts.pillarGold : "#e6b856";
    g.fillRect(pt.x - 1, pt.y - 2, pt.w + 2, 3);
    g.fillStyle = "#191522";
    g.fillRect(pt.x - 3, pt.y - 8, pt.w + 6, 3);

    // 하단 화강암 주춧돌
    g.fillStyle = "#484c5c";
    g.fillRect(pt.x - 3, pt.y + pt.h - 9, pt.w + 6, 9);
    g.fillStyle = "#61677d";
    g.fillRect(pt.x - 3, pt.y + pt.h - 9, pt.w + 6, 2);

    // 기둥 부착 부적 (손상 누적 시 찢어지며 변색)
    g.fillStyle = crackLvl >= 2 ? "#7a6642" : "#f2cf66";
    g.fillRect(pt.x + pt.w / 2 - 5, pt.y + 18, 10, crackLvl >= 2 ? 11 : 18);
    g.fillStyle = crackLvl >= 2 ? "#592222" : "#c92b2b";
    g.fillRect(pt.x + pt.w / 2 - 1, pt.y + 21, 2, crackLvl >= 2 ? 6 : 11);

    // 독기의 사당 전용 기둥 이끼
    if (conceptId === "miasma") {
      g.fillStyle = "rgba(84, 175, 78, 0.55)";
      g.fillRect(pt.x, pt.y + pt.h - 16, 12, 8);
      g.fillRect(pt.x + pt.w - 10, pt.y + 12, 10, 9);
    }

    if (pt.sealPillar && !pt.sealBroken) {
      g.strokeStyle = "#e2a6ff";
      g.lineWidth = 3;
      g.strokeRect(pt.x - 4, pt.y - 6, pt.w + 8, pt.h + 10);
      const sRatio = Math.max(0, pt.sealHp / Math.max(1, pt.sealMaxHp));
      g.fillStyle = "#181020";
      g.fillRect(pt.x - 2, pt.y - 16, pt.w + 4, 6);
      g.fillStyle = "#d48cff";
      g.fillRect(pt.x - 2, pt.y - 16, (pt.w + 4) * sRatio, 6);
      g.font = "bold 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#f0d6ff";
      g.fillText("봉인 기둥", pt.x + pt.w / 2, pt.y - 20);
    }

    if (crackLvl >= 1) {
      g.strokeStyle = "#120d16";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(pt.x + pt.w * 0.25, pt.y + pt.h * 0.25);
      g.lineTo(pt.x + pt.w * 0.55, pt.y + pt.h * 0.55);
      g.lineTo(pt.x + pt.w * 0.40, pt.y + pt.h * 0.80);
      if (crackLvl >= 2) {
        g.moveTo(pt.x + pt.w * 0.78, pt.y + pt.h * 0.22);
        g.lineTo(pt.x + pt.w * 0.56, pt.y + pt.h * 0.62);
      }
      g.stroke();
    }
    g.restore();
  }

  function drawCore(g, b, state, time) {
    const c = b.core;
    const phase = b.corePhase || 1;
    const pulseSpd = phase === 3 ? 11.0 : (phase === 2 ? 7.5 : 5.2);
    const pulse = 0.9 + Math.sin(time * pulseSpd) * (phase === 3 ? 0.14 : 0.1);

    const auraRad = (phase === 3 ? 115 : 94) * pulse;
    const aura = g.createRadialGradient(c.cx, c.cy, 12, c.cx, c.cy, auraRad);
    if (b.isolated || phase === 3) {
      aura.addColorStop(0, "rgba(255, 224, 110, 0.74)");
      aura.addColorStop(0.45, "rgba(255, 65, 85, 0.36)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else if (phase === 2) {
      aura.addColorStop(0, "rgba(235, 68, 130, 0.62)");
      aura.addColorStop(0.55, "rgba(128, 32, 118, 0.26)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else {
      aura.addColorStop(0, "rgba(245, 72, 62, 0.58)");
      aura.addColorStop(0.55, "rgba(155, 28, 48, 0.22)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    }
    g.fillStyle = aura;
    g.beginPath();
    g.arc(c.cx, c.cy, auraRad, 0, Math.PI * 2);
    g.fill();

    // 회전 부적 고리
    g.save();
    g.translate(c.cx, c.cy);
    g.rotate(time * (phase === 3 ? 2.1 : (phase === 2 ? 1.5 : 1.1)));
    g.strokeStyle = b.isolated ? "rgba(255, 232, 130, 0.9)" : "rgba(240, 194, 89, 0.7)";
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.arc(0, 0, 62, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    const talCount = phase === 3 ? 6 : 4;
    for (let k = 0; k < talCount; k++) {
      const a = ((Math.PI * 2) / talCount) * k;
      g.fillStyle = "#f4d36b";
      g.fillRect(Math.cos(a) * 60 - 4, Math.sin(a) * 60 - 6, 8, 12);
      g.fillStyle = "#c92b2b";
      g.fillRect(Math.cos(a) * 60 - 2, Math.sin(a) * 60 - 3, 4, 6);
    }
    g.restore();

    if (phase >= 2) {
      g.save();
      g.translate(c.cx, c.cy);
      g.rotate(-time * (phase === 3 ? 2.5 : 1.4));
      g.strokeStyle = phase === 3 ? "rgba(255, 110, 110, 0.75)" : "rgba(204, 115, 255, 0.52)";
      g.lineWidth = 1.5;
      g.setLineDash([5, 5]);
      g.beginPath();
      g.arc(0, 0, 50, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    // 핵심 본체 (2.5D 석단 + 고동치는 악령 심장)
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(c.x - 2, c.y + c.h - 2, c.w + 10, 12);
    g.fillStyle = c.hitFlash > 0 ? "#ffffff" : "#261622";
    g.fillRect(c.x - 4, c.y - 4, c.w + 8, c.h + 8);
    g.strokeStyle = b.isolated || phase === 3 ? "#fff2a8" : "#f0c259";
    g.lineWidth = phase === 3 ? 3 : 2;
    g.strokeRect(c.x - 4, c.y - 4, c.w + 8, c.h + 8);

    const outerCore = phase === 3 ? "#e03838" : (phase === 2 ? "#a61e4d" : "#b8252b");
    const midCore = phase === 3 ? "#ff8c38" : (phase === 2 ? "#ff4d79" : "#ff6542");
    const innerCore = phase === 3 ? "#ffffff" : "#ffe985";
    g.fillStyle = c.hitFlash > 0 ? "#fff4c2" : outerCore;
    g.fillRect(c.x + 5, c.y + 5, c.w - 10, c.h - 10);
    g.fillStyle = c.hitFlash > 0 ? "#ffffff" : midCore;
    g.fillRect(c.x + 16, c.y + 16, c.w - 32, c.h - 32);
    g.fillStyle = innerCore;
    const inset = phase === 3 ? 25 : 28;
    g.fillRect(c.x + inset, c.y + inset, c.w - inset * 2, c.h - inset * 2);

    if (b.bossGimmick === "moving_core" && b.coreTelegraph > 0 && b.coreNextPos) {
      g.save();
      g.strokeStyle = "#d48cff";
      g.lineWidth = 3;
      g.setLineDash([8, 5]);
      g.beginPath();
      g.arc(b.coreNextPos.x, b.coreNextPos.y, 48 + Math.sin(time * 12) * 5, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.font = "bold 12px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#f0d6ff";
      g.fillText("핵 전이 예정", b.coreNextPos.x, b.coreNextPos.y - 54);
      g.restore();
    }

    const shieldRatio = BES.Entities.getHostageShieldRatio(state);
    if (shieldRatio > 0) {
      g.save();
      g.strokeStyle = "rgba(184, 125, 255, " + (0.45 + shieldRatio * 0.8) + ")";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c.cx, c.cy, 56 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    g.font = "bold 12px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = b.isolated ? "#ffe985" : (shieldRatio > 0 ? "#d9b3ff" : "#ffe596");
    g.strokeStyle = "#0a0810";
    g.lineWidth = 3;
    const eyeWince = (c.eyeWinceTimer || 0) > 0;
    const eyeHurt = (c.eyeHitTimer || 0) > 0;
    if (b.bell && b.bell.resonanceTimer > 0 && !b.bell.resonanceUsed) {
      const resProg = Math.max(0, Math.min(1, b.bell.resonanceTimer / 3.0));
      g.save();
      g.strokeStyle = "rgba(124, 242, 200, " + (0.45 + resProg * 0.45) + ")";
      g.lineWidth = 3;
      g.setLineDash([7, 5]);
      g.beginPath();
      g.arc(c.cx, c.cy, 48 + resProg * 44, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.font = "900 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#8ff7d0";
      g.fillText("🔔 공명 가능 " + b.bell.resonanceTimer.toFixed(1) + "s", c.cx, c.y + c.h + 18);
      g.restore();
    }
    if (b.eyeState === "telegraph") {
      g.save();
      g.strokeStyle = "rgba(255, 90, 120, " + (0.55 + Math.sin(time * 24) * 0.35) + ")";
      g.lineWidth = 3;
      g.beginPath(); g.arc(c.cx, c.cy, 22 + Math.sin(time * 20) * 4, 0, Math.PI * 2); g.stroke();
      g.restore();
    } else if (b.eyeState === "open") {
      const eyeProg = Math.max(0, Math.min(1, b.eyeTimer / 3.2));
      g.save();
      g.strokeStyle = "rgba(255, 226, 106, " + (0.45 + eyeProg * 0.45) + ")";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c.cx, c.cy, 44 + eyeProg * 48, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      g.save();
      g.translate(c.cx, c.cy);
      if (eyeWince) {
        // 범종/성불 반응: 고통스럽게 눈을 질끈 감은 표정 (> < 형태 아치)
        g.strokeStyle = "#290c16";
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(-26, -5); g.quadraticCurveTo(0, 10, 26, -5);
        g.stroke();
        g.strokeStyle = "#ff758f";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-24, -4); g.quadraticCurveTo(0, 9, 24, -4);
        g.stroke();
      } else {
        // 활짝 열린 눈 (피격 시 공막 충혈 + 동공 급격 수축!)
        g.fillStyle = eyeHurt ? "#ffd0d8" : "#fff3d6";
        g.beginPath();
        g.moveTo(-30, 0);
        g.quadraticCurveTo(0, eyeHurt ? -18 : -22, 30, 0);
        g.quadraticCurveTo(0, eyeHurt ? 18 : 22, -30, 0);
        g.closePath();
        g.fill();
        g.strokeStyle = eyeHurt ? "#ff0033" : "#ff2b4a";
        g.lineWidth = 3;
        g.stroke();
        if (eyeHurt) {
          // 충혈 실핏줄
          g.strokeStyle = "rgba(220, 24, 52, 0.78)";
          g.lineWidth = 1.4;
          g.beginPath();
          g.moveTo(-24, 0); g.lineTo(-14, -4); g.moveTo(-22, 2); g.lineTo(-13, 5);
          g.moveTo(24, 0); g.lineTo(14, -4); g.moveTo(22, 2); g.lineTo(13, 5);
          g.stroke();
        }
        let pxOff = 0, pyOff = 0;
        if (state.player) {
          const ea = Math.atan2(state.player.y - c.cy, state.player.x - c.cx);
          pxOff = Math.cos(ea) * 6; pyOff = Math.sin(ea) * 4;
        }
        const irisR = eyeHurt ? 7.5 : 10;
        const pupilR = eyeHurt ? 2.2 : 4.5;
        g.fillStyle = eyeHurt ? "#ff1f47" : "#d91636";
        g.beginPath(); g.arc(pxOff, pyOff, irisR, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#140812";
        g.beginPath(); g.arc(pxOff, pyOff, pupilR, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffffff";
        g.fillRect(pxOff - 3.5, pyOff - 4.5, 2.5, 2.5);
      }
      g.restore();
    } else if (eyeWince || eyeHurt || b.bossGimmick === "mirror_room") {
      const bp = BES.Audio.getBeatPulse();
      g.save();
      g.translate(c.cx, c.cy);
      g.strokeStyle = eyeHurt ? "#ff4d6d" : (b.bossGimmick === "mirror_room" ? ("rgba(255, 95, 120, " + (0.25 + bp.pulse * 0.55) + ")") : "#702438");
      g.lineWidth = 2.5;
      g.beginPath();
      const curveY = eyeWince ? 6 : (b.bossGimmick === "mirror_room" ? (-1 - bp.pulse * 5) : -3);
      g.moveTo(-18, 0); g.quadraticCurveTo(0, curveY, 18, 0);
      g.stroke();
      g.restore();
    }

    const label = b.eyeState === "open"
      ? "👁 약점 개안! (피해 ×1.5)"
      : (b.isolated
        ? "악령핵 (고립 +20%!)"
        : (shieldRatio > 0 ? ("악령핵 (인질 보호 -" + Math.round(shieldRatio * 100) + "%)") : "악령핵 (100% · 부적)"));
    g.strokeText(label, c.cx, c.y - 12);
    g.fillText(label, c.cx, c.y - 12);
  }

  // v2.7.1 일반 채 1면 청동 요경(거울 방패 — 타격 시 허상!)
  function drawMirrorShield(g, b, time) {
    if (!b || !b.mirrorShield) return;
    const ms = b.mirrorShield;
    const flash = (ms.hitFlash || 0) > 0;
    const pulse = 0.72 + Math.sin(time * 6.5) * 0.18;
    g.save();
    // 외곽 청록·은빛 반사 오라
    const rg = g.createRadialGradient(ms.cx, ms.cy, 6, ms.cx, ms.cy, 54);
    rg.addColorStop(0, flash ? "rgba(255, 255, 255, 0.85)" : ("rgba(155, 232, 255, " + (0.34 * pulse) + ")"));
    rg.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = rg;
    g.beginPath(); g.arc(ms.cx, ms.cy, 54, 0, Math.PI * 2); g.fill();

    // 청동 금테 + 은빛 거울 본체
    g.fillStyle = flash ? "#ffffff" : "#4b3822";
    g.fillRect(ms.x - 2, ms.y - 2, ms.w + 4, ms.h + 4);
    g.fillStyle = flash ? "#ffffff" : "#8ae8ff";
    g.fillRect(ms.x, ms.y, ms.w, ms.h);
    g.fillStyle = "rgba(255, 255, 255, 0.72)";
    if (ms.w > ms.h) {
      g.fillRect(ms.x + 8, ms.y + 3, ms.w - 16, 4);
    } else {
      g.fillRect(ms.x + 3, ms.y + 8, 4, ms.h - 16);
    }
    g.strokeStyle = "#f0c259";
    g.lineWidth = 2;
    g.strokeRect(ms.x - 1, ms.y - 1, ms.w + 2, ms.h + 2);

    // 라벨
    g.font = "900 10.5px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.strokeStyle = "#0a0810";
    g.lineWidth = 3;
    const lx = ms.cx;
    const ly = ms.side === "S" ? (ms.y + ms.h + 13) : (ms.y - 6);
    const mTxt = ms.rotates ? (ms.rotWarn ? "🪞 회전 임박! ↻" : "🪞 회전 요경 ↻") : "🪞 요경(허상)";
    g.strokeText(mTxt, lx, ly);
    g.fillStyle = flash ? "#ffffff" : (ms.rotWarn ? "#ffe26a" : "#c7f2ff");
    g.fillText(mTxt, lx, ly);
    g.restore();
  }

  // v2.7.1 성불 전환 아군 수호령 (옥빛 오라 · 머리 위 🛡 수호령 · 체력/지속 바)
  function drawAllyOne(g, al, time) {
    const bob = Math.sin(al.bobPhase || 0) * 3.0;
    const sc = al.scale || 1.0;
    g.save();
    // 어그로 범위 은은한 옥빛 점선 링
    g.strokeStyle = "rgba(124, 242, 200, 0.34)";
    g.lineWidth = 1.6;
    g.setLineDash([5, 5]);
    g.beginPath(); g.arc(al.x, al.y + 6, 32 + Math.sin(time * 5) * 3, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);

    // 발밑 옥빛 영혼 후광
    const ag = g.createRadialGradient(al.x, al.y, 4, al.x, al.y, 30);
    ag.addColorStop(0, "rgba(124, 242, 200, 0.58)");
    ag.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = ag;
    g.beginPath(); g.arc(al.x, al.y, 30, 0, Math.PI * 2); g.fill();

    // 본체 스프라이트 (반투명 청록 영혼화)
    const hKey = "hostage_" + (al.typeId || "melee1") + "_f";
    const hFrame = Math.floor(al.animTime || 0) % 4;
    const hdSz = Math.round(46 * sc);
    g.save();
    g.globalAlpha = 0.86;
    g.translate(al.x, al.y + 12 * sc);
    g.scale((al.facing && al.facing < 0) ? -1 : 1, 1);
    if (BES.Assets && BES.Assets.getSheet(hKey)) {
      BES.Assets.drawSheetFrame(g, hKey, hFrame, -hdSz / 2, -hdSz + 10 + bob * 0.5, hdSz, hdSz);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = al.hurtFlash > 0 ? 0.85 : 0.42;
      BES.Assets.drawSheetFrame(g, hKey, hFrame, -hdSz / 2, -hdSz + 10 + bob * 0.5, hdSz, hdSz);
    } else {
      const sp = BES.Sprites.getHostageSprite(al.typeId || "melee1", false);
      g.drawImage(sp, -18, -26 + bob, 36, 36);
    }
    g.restore();

    // 머리 위 체력바 + 지속시간바 + 🛡 수호령 배지 (적 인질과 명확히 구분!)
    const bw = 34;
    const bx = al.x - bw / 2;
    const by = al.y - 26 * sc;
    g.fillStyle = "rgba(8, 14, 18, 0.86)";
    g.fillRect(bx - 1, by - 1, bw + 2, 7);
    g.fillStyle = "#59d99b";
    g.fillRect(bx, by, bw * Math.max(0, (al.hp || 0) / Math.max(1, al.maxHp || 100)), 3.5);
    g.fillStyle = "#ffe26a";
    g.fillRect(bx, by + 4, bw * Math.max(0, (al.life || 0) / Math.max(0.1, al.maxLife || 11)), 2);

    g.font = "900 10.5px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.strokeStyle = "#061614";
    g.lineWidth = 3.2;
    g.strokeText("🛡 수호령", al.x, by - 4);
    g.fillStyle = "#7cf2c8";
    g.fillText("🛡 수호령", al.x, by - 4);
    g.restore();
  }

  function drawMirrorClone(g, cl, b, state, time) {
    if (!cl || !cl.alive) return;
    // v2.7.5: 진짜 악령핵과 100% 완벽히 동일한 외형 (페이즈 오라·부적 고리·보라색 보호막 테두리·상단 라벨까지 복제)
    const phase = (b && b.corePhase) || 1;
    const isolated = !!(b && b.isolated);
    const pulseSpd = phase === 3 ? 11.0 : (phase === 2 ? 7.5 : 5.2);
    const pulse = 0.9 + Math.sin(time * pulseSpd) * (phase === 3 ? 0.14 : 0.1);
    const auraRad = (phase === 3 ? 115 : 94) * pulse;

    g.save();
    const aura = g.createRadialGradient(cl.cx, cl.cy, 12, cl.cx, cl.cy, auraRad);
    if (isolated || phase === 3) {
      aura.addColorStop(0, "rgba(255, 224, 110, 0.74)");
      aura.addColorStop(0.45, "rgba(255, 65, 85, 0.36)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else if (phase === 2) {
      aura.addColorStop(0, "rgba(235, 68, 130, 0.62)");
      aura.addColorStop(0.55, "rgba(128, 32, 118, 0.26)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else {
      aura.addColorStop(0, "rgba(245, 72, 62, 0.58)");
      aura.addColorStop(0.55, "rgba(155, 28, 48, 0.22)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    }
    g.fillStyle = aura;
    g.beginPath(); g.arc(cl.cx, cl.cy, auraRad, 0, Math.PI * 2); g.fill();

    // 회전 부적 고리
    g.save();
    g.translate(cl.cx, cl.cy);
    g.rotate(time * (phase === 3 ? 2.1 : (phase === 2 ? 1.5 : 1.1)));
    g.strokeStyle = isolated ? "rgba(255, 232, 130, 0.9)" : "rgba(240, 194, 89, 0.7)";
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    g.beginPath(); g.arc(0, 0, 62, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    const talCount = phase === 3 ? 6 : 4;
    for (let k = 0; k < talCount; k++) {
      const a = ((Math.PI * 2) / talCount) * k;
      g.fillStyle = "#f4d36b";
      g.fillRect(Math.cos(a) * 60 - 4, Math.sin(a) * 60 - 6, 8, 12);
      g.fillStyle = "#c92b2b";
      g.fillRect(Math.cos(a) * 60 - 2, Math.sin(a) * 60 - 3, 4, 6);
    }
    g.restore();

    if (phase >= 2) {
      g.save();
      g.translate(cl.cx, cl.cy);
      g.rotate(-time * (phase === 3 ? 2.5 : 1.4));
      g.strokeStyle = phase === 3 ? "rgba(255, 110, 110, 0.75)" : "rgba(204, 115, 255, 0.52)";
      g.lineWidth = 1.5;
      g.setLineDash([5, 5]);
      g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.stroke();
      g.restore();
    }

    // 본체
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(cl.x - 2, cl.y + cl.h - 2, cl.w + 10, 12);
    g.fillStyle = "#261622";
    g.fillRect(cl.x - 4, cl.y - 4, cl.w + 8, cl.h + 8);
    g.strokeStyle = isolated || phase === 3 ? "#fff2a8" : "#f0c259";
    g.lineWidth = phase === 3 ? 3 : 2;
    g.strokeRect(cl.x - 4, cl.y - 4, cl.w + 8, cl.h + 8);

    const outerCore = phase === 3 ? "#e03838" : (phase === 2 ? "#a61e4d" : "#b8252b");
    const midCore = phase === 3 ? "#ff8c38" : (phase === 2 ? "#ff4d79" : "#ff6542");
    const innerCore = phase === 3 ? "#ffffff" : "#ffe985";
    g.fillStyle = outerCore;
    g.fillRect(cl.x + 5, cl.y + 5, cl.w - 10, cl.h - 10);
    g.fillStyle = midCore;
    g.fillRect(cl.x + 16, cl.y + 16, cl.w - 32, cl.h - 32);
    g.fillStyle = innerCore;
    const inset = phase === 3 ? 25 : 28;
    g.fillRect(cl.x + inset, cl.y + inset, cl.w - inset * 2, cl.h - inset * 2);

    // 보라색 인질 보호막 원형 테두리 + 상단 라벨까지 진짜와 100% 동일하게 표시!
    const shieldRatio = state ? BES.Entities.getHostageShieldRatio(state) : 0;
    if (shieldRatio > 0) {
      g.save();
      g.strokeStyle = "rgba(184, 125, 255, " + (0.45 + shieldRatio * 0.8) + ")";
      g.lineWidth = 3;
      g.beginPath(); g.arc(cl.cx, cl.cy, 56 + Math.sin(time * 6) * 2, 0, Math.PI * 2); g.stroke();
      g.restore();
    }

    g.font = "bold 12px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = isolated ? "#ffe985" : (shieldRatio > 0 ? "#d9b3ff" : "#ffe596");
    g.strokeStyle = "#0a0810";
    g.lineWidth = 3;
    const label = (b && b.eyeState === "open")
      ? "👁 약점 개안! (피해 ×1.5)"
      : (isolated
        ? "악령핵 (고립 +20%!)"
        : (shieldRatio > 0 ? ("악령핵 (인질 보호 -" + Math.round(shieldRatio * 100) + "%)") : "악령핵 (100% · 부적)"));
    g.strokeText(label, cl.cx, cl.y - 12);
    g.fillText(label, cl.cx, cl.y - 12);
    g.restore();
  }

  function drawIncenseOne(g, inc, time) {
    if (!inc) return;
    if (!inc.used) {
      const glow = 0.28 + Math.sin(time * 5.2) * 0.12;
      const rg = g.createRadialGradient(inc.x, inc.y, 4, inc.x, inc.y, 46);
      rg.addColorStop(0, "rgba(255, 107, 214, " + glow + ")");
      rg.addColorStop(0.6, "rgba(255, 214, 96, " + (glow * 0.45) + ")");
      rg.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = rg;
      g.beginPath(); g.arc(inc.x, inc.y, 46, 0, Math.PI * 2); g.fill();
    }
    // 바닥 그림자
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.beginPath(); g.ellipse(inc.x, inc.y + 16, 16, 6, 0, 0, Math.PI * 2); g.fill();
    // 청동 삼족 금단의 향로 본체
    g.fillStyle = inc.used ? "#38343d" : "#614252";
    g.fillRect(inc.x - 11, inc.y + 7, 4, 8);
    g.fillRect(inc.x + 7, inc.y + 7, 4, 8);
    g.fillRect(inc.x - 2, inc.y + 8, 4, 8);
    g.fillStyle = inc.used ? "#47424d" : "#7d4b62";
    g.fillRect(inc.x - 14, inc.y - 6, 28, 15);
    g.fillStyle = inc.used ? "#5e5766" : "#d9a94e";
    g.fillRect(inc.x - 16, inc.y - 8, 32, 4);
    g.fillRect(inc.x - 10, inc.y - 1, 20, 2);
    // 향불 및 피어오르는 보라/금빛 연기
    if (!inc.used) {
      g.fillStyle = "#ff6bd6";
      g.fillRect(inc.x - 8, inc.y - 11, 16, 4);
      g.fillStyle = "#ffe26a";
      g.fillRect(inc.x - 4, inc.y - 12, 8, 3);
      for (let s = 0; s < 3; s++) {
        const lift = (time * 24 + s * 11) % 30;
        const sx = inc.x + Math.sin(time * 4 + s * 2) * 5;
        g.fillStyle = "rgba(255, 130, 230, " + ((1 - lift / 30) * 0.65) + ")";
        g.beginPath(); g.arc(sx, inc.y - 14 - lift, 3.5 + lift * 0.1, 0, Math.PI * 2); g.fill();
      }
    }
    g.font = "bold 10.5px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.strokeStyle = "#0a0810";
    g.lineWidth = 3;
    const lbl = inc.used ? "향로 소진" : "🔥 금단의 향로 (+5석/+5초·위험)";
    g.strokeText(lbl, inc.x, inc.y - 28);
    g.fillStyle = inc.used ? "#8a8696" : "#ff9ee5";
    g.fillText(lbl, inc.x, inc.y - 28);
  }

  function drawBellOne(g, bell, time) {
    if (!bell) return;
    if (!bell.rung) {
      const glow = 0.24 + Math.sin(time * 4.5) * 0.10;
      const rg = g.createRadialGradient(bell.x, bell.y, 4, bell.x, bell.y, 44);
      rg.addColorStop(0, "rgba(124, 242, 200, " + glow + ")");
      rg.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = rg;
      g.beginPath(); g.arc(bell.x, bell.y, 44, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.beginPath(); g.ellipse(bell.x, bell.y + 18, 18, 6, 0, 0, Math.PI * 2); g.fill();
    const shakeX = bell.ringAnim > 0 ? Math.sin(time * 50) * 4 * bell.ringAnim : 0;
    const sp = BES.Sprites.getBellSprite(bell.rung);
    g.drawImage(sp, Math.floor(bell.x - 20 + shakeX), Math.floor(bell.y - 26), 40, 44);
    g.font = "bold 10.5px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = bell.rung ? "#8a8696" : "#8ff7d0";
    g.fillText(bell.rung ? "타종 완료" : "🔔 청동 범종 (타격)", bell.x, bell.y - 29);
  }

  function drawWallFlashes(g, b, time) {
    const A = b.arena;
    g.save();
    if (b.walls.north.hitFlash > 0) {
      g.fillStyle = "rgba(255, 190, 140, 0.25)";
      g.fillRect(A.left, 40, A.right - A.left, A.top - 40);
    }
    if (b.walls.south.hitFlash > 0) {
      g.fillStyle = "rgba(255, 190, 140, 0.28)";
      g.fillRect(A.left, A.bottom, A.right - A.left, 18);
    }
    if (b.walls.west.hitFlash > 0) {
      g.fillStyle = "rgba(255, 190, 140, 0.28)";
      g.fillRect(A.left - 18, A.top, 18, A.bottom - A.top);
    }
    if (b.walls.east.hitFlash > 0) {
      g.fillStyle = "rgba(255, 190, 140, 0.28)";
      g.fillRect(A.right, A.top, 18, A.bottom - A.top);
    }
    // 사방 내벽 누적 손상에 따른 붉은 혈맥 균열 시각화 (건물 = 살아있는 악령 덩어리!)
    const glow = 0.35 + Math.sin(time * 6) * 0.18;
    if (b.walls.north.dmgTaken > 50) {
      g.strokeStyle = "rgba(225, 58, 78, " + glow + ")";
      g.lineWidth = 2;
      for (let x = A.left + 140; x < A.right - 120; x += 260) {
        g.beginPath();
        g.moveTo(x, 62); g.lineTo(x + 18, 96); g.lineTo(x + 6, 138);
        g.stroke();
      }
    }
    if (b.walls.west.dmgTaken > 50) {
      g.fillStyle = "rgba(225, 58, 78, " + (glow * 0.5) + ")";
      g.fillRect(A.left - 6, A.top + 80, 6, (A.bottom - A.top) - 160);
    }
    if (b.walls.east.dmgTaken > 50) {
      g.fillStyle = "rgba(225, 58, 78, " + (glow * 0.5) + ")";
      g.fillRect(A.right, A.top + 80, 6, (A.bottom - A.top) - 160);
    }
    g.restore();
  }

  // 건물 체력 60%/30% 이하 '살아있는 붕괴' 연출 + 정화 10초 이하 남쪽 정문 퇴로 압박선
  function drawBuildingCollapse(g, b, state, time) {
    if (b.southDoor && state && state.stageTimeLeft <= 10.0 && state.mode === "playing") {
      const sd = b.southDoor;
      const blink = 0.35 + Math.abs(Math.sin(time * 10)) * 0.65;
      g.save();
      g.strokeStyle = "rgba(255, 52, 74, " + blink + ")";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(sd.x - 4, b.arena.bottom - 2);
      g.lineTo(sd.x + sd.w + 4, b.arena.bottom - 2);
      g.stroke();
      g.font = "900 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "rgba(255, 110, 125, " + blink + ")";
      g.fillText("⚠ 정화 임박!", sd.x + sd.w / 2, b.arena.bottom - 10);
      g.restore();
    }
    const phase = b.corePhase || 1;
    const A = b.arena;
    // 남쪽 열린 정문 밖 흔들리는 소나무 그림자 (실내-노지 공간 연결감)
    if (b.southDoor) {
      const sd = b.southDoor;
      const sway = Math.sin(time * 1.8) * 9;
      g.save();
      g.fillStyle = "rgba(6, 10, 18, 0.28)";
      g.beginPath();
      g.moveTo(sd.x + 12, A.bottom + 4);
      g.lineTo(sd.x + 34 + sway, A.bottom - 52);
      g.lineTo(sd.x + 56, A.bottom + 4);
      g.moveTo(sd.x + sd.w - 10, A.bottom + 4);
      g.lineTo(sd.x + sd.w - 30 + sway * 0.8, A.bottom - 44);
      g.lineTo(sd.x + sd.w - 48, A.bottom + 4);
      g.fill();
      g.restore();
    }

    if (phase < 2) return;
    g.save();
    const bp = BES.Audio.getBeatPulse();
    const beatBoost = bp.pulse * (bp.isKwang ? 0.24 : 0.11);
    const inten = (phase === 3 ? 0.34 : 0.16) + beatBoost;

    // 북측 벽면 붉은 음기 물듦 (BGM '쿠-쿠-쿠-쾅!' 심장박동 동기화!)
    g.fillStyle = "rgba(215, 30, 50, " + Math.min(0.68, inten) + ")";
    g.fillRect(A.left, 44, A.right - A.left, 64);

    // 바닥 틈새 붉은 혈맥 맥박 (중심 악령핵에서 사방 기둥/내벽으로 맥동)
    g.strokeStyle = "rgba(235, 42, 68, " + Math.min(0.75, (phase === 3 ? 0.24 : 0.14) + beatBoost * 1.4) + ")";
    g.lineWidth = bp.isKwang ? 3.2 : 2.0;
    for (let pi = 0; pi < b.pillars.length; pi++) {
      const pl = b.pillars[pi];
      g.beginPath();
      g.moveTo(b.core.cx, b.core.cy);
      g.lineTo(pl.x + pl.w / 2, pl.y + pl.h * 0.72);
      g.stroke();
    }

    // 바닥 틈새에서 피어오르는 검붉은 연기 기둥
    const vents = phase === 3 ? 6 : 3;
    for (let i = 0; i < vents; i++) {
      const vx = A.left + ((A.right - A.left) * (i + 0.5)) / vents;
      const vy = A.top + 105 + ((i % 2) * 180);
      const lift = ((time * 28 + i * 31) % 36);
      g.fillStyle = "rgba(180, 28, 52, " + ((1 - lift / 36) * 0.30) + ")";
      g.beginPath();
      g.arc(vx + Math.sin(time * 3 + i) * 6, vy - lift, 10 + lift * 0.25, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function drawChestOne(g, ch, time) {
    if (!ch.opened) {
      const glow = 0.22 + Math.sin(time * 5 + ch.x) * 0.10;
      const rg = g.createRadialGradient(ch.x, ch.y, 4, ch.x, ch.y, 34);
      rg.addColorStop(0, "rgba(255, 226, 106, " + glow + ")");
      rg.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = rg;
      g.beginPath(); g.arc(ch.x, ch.y, 34, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "rgba(0,0,0,0.42)";
    g.beginPath(); g.ellipse(ch.x, ch.y + 13, 16, 6, 0, 0, Math.PI * 2); g.fill();
    const sp = BES.Sprites.getChestSprite(ch.opened);
    g.drawImage(sp, Math.floor(ch.x - 18), Math.floor(ch.y - 20), 36, 36);
    if (!ch.opened) {
      if (ch.risky) {
        g.strokeStyle = "rgba(255, 110, 90, 0.85)";
        g.lineWidth = 2;
        g.strokeRect(ch.x - 16, ch.y - 14, 32, 26);
      }
      g.font = "bold 10px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = ch.risky ? "#ff9e7d" : "#ffe596";
      g.fillText(ch.risky ? "★ 위험 궤짝" : "봉인 궤짝", ch.x, ch.y - 21);
    }
  }

  function drawDecoyOne(g, dec, time) {
    const ratio = Math.max(0, dec.life / dec.maxLife);
    g.save();
    g.strokeStyle = "rgba(255, 174, 66, 0.55)";
    g.lineWidth = 2;
    g.setLineDash([6, 6]);
    g.beginPath(); g.arc(dec.x, dec.y + 4, 72 + Math.sin(time * 8) * 5, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.beginPath(); g.ellipse(dec.x, dec.y + 14, 14, 5, 0, 0, Math.PI * 2); g.fill();
    const sway = Math.sin(dec.bob) * 2.2;
    g.drawImage(BES.Sprites.getDecoySprite(), Math.floor(dec.x - 18 + sway), Math.floor(dec.y - 24), 36, 36);
    // 남은 지속시간 원호
    g.strokeStyle = "#ffe26a";
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(dec.x, dec.y - 4, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    g.stroke();
    g.font = "bold 11px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = "#ffcf70";
    g.fillText("짚인형", dec.x, dec.y - 28);
    g.restore();
  }

  function drawBindTraps(g, traps, time) {
    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      g.save();
      g.translate(tr.x, tr.y);
      g.rotate(time * 1.4);
      g.strokeStyle = "rgba(242, 107, 199, 0.78)";
      g.lineWidth = 2;
      g.setLineDash([8, 4]);
      g.beginPath(); g.arc(0, 0, tr.r, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.fillStyle = "rgba(242, 107, 199, 0.14)";
      g.beginPath(); g.arc(0, 0, tr.r, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }

  function drawDebris(g, debris) {
    for (let i = 0; i < debris.length; i++) {
      const db = debris[i];
      // 바닥 그림자
      g.fillStyle = "rgba(0,0,0,0.38)";
      g.beginPath(); g.ellipse(db.x, db.y + 4, 4, 2, 0, 0, Math.PI * 2); g.fill();
      // 공중 포물선 파편
      g.save();
      g.translate(db.x, db.y - db.z);
      g.rotate(db.rot);
      g.fillStyle = db.color;
      g.fillRect(-4, -3, 8, 5);
      g.fillStyle = "rgba(255,255,255,0.4)";
      g.fillRect(-3, -2, 3, 2);
      g.restore();
    }
  }

  // v2.7.7 고성능 렌더링: 사전 베이킹 발광 스프라이트 캐시 & 카메라 뷰포트 컬링
  const glowSpriteCache = {};
  function getGlowSprite(key, innerRgba, midRgba) {
    if (glowSpriteCache[key]) return glowSpriteCache[key];
    const sz = 64;
    const cv = document.createElement("canvas");
    cv.width = sz;
    cv.height = sz;
    const cg = cv.getContext("2d");
    const grd = cg.createRadialGradient(sz / 2, sz / 2, 2, sz / 2, sz / 2, sz / 2);
    grd.addColorStop(0, innerRgba);
    if (midRgba) grd.addColorStop(0.55, midRgba);
    grd.addColorStop(1, "rgba(0, 0, 0, 0)");
    cg.fillStyle = grd;
    cg.fillRect(0, 0, sz, sz);
    glowSpriteCache[key] = cv;
    return cv;
  }

  function isInView(x, y, pad, cam) {
    if (!cam) return true;
    return x >= cam.x - pad && x <= cam.x + C.WIDTH + pad && y >= cam.y - pad && y <= cam.y + C.HEIGHT + pad;
  }

  function drawDecals(g, decals, cam) {
    for (let i = 0; i < decals.length; i++) {
      const d = decals[i];
      if (!isInView(d.x, d.y, 24, cam)) continue;
      const alpha = Math.max(0, 1 - d.age / d.maxAge) * 0.76;
      g.save();
      g.globalAlpha = alpha;
      g.translate(d.x, d.y);
      g.rotate(d.angle);
      if (d.kind === "slash") {
        g.fillStyle = d.color;
        g.fillRect(-16, -2, 32, 3);
      } else if (d.kind === "casing") {
        g.fillStyle = d.color;
        g.fillRect(-3, -1, 6, 3);
      } else if (d.kind === "shard") {
        g.fillStyle = d.color;
        g.fillRect(-4, -3, 8, 5);
        g.fillStyle = "#222";
        g.fillRect(-2, -1, 3, 2);
      } else if (d.kind === "crack") {
        g.strokeStyle = "#160d14";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-10, -4); g.lineTo(0, 1); g.lineTo(9, -3);
        g.moveTo(0, 1); g.lineTo(3, 9);
        g.stroke();
      } else if (d.kind === "ash") {
        g.fillStyle = "rgba(40, 36, 48, 0.8)";
        g.beginPath();
        g.arc(0, 0, 12, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = d.color;
        g.fillRect(-3, -2, 3, 3);
        g.fillRect(2, 1, 2, 2);
      } else if (d.kind === "poisonFoot") {
        g.fillStyle = "rgba(168, 85, 247, 0.52)";
        g.beginPath(); g.ellipse(-3, -3, 3.5, 2, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.ellipse(3, 3, 3.5, 2, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(183, 255, 89, 0.45)";
        g.fillRect(-1, -1, 2, 2);
      }
      g.restore();
    }
  }

  function drawBeastOne(g, b) {
    const cfg = C.BEASTS[b.id];
    const hover = Math.sin(b.bob) * 4;
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.beginPath();
    g.ellipse(b.x, b.y + 18, 28, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#313344";
    g.fillRect(b.x - 24, b.y + 6, 48, 14);
    g.strokeStyle = cfg.color;
    g.lineWidth = b.procGlow > 0 ? 3 : 1.5;
    g.strokeRect(b.x - 24, b.y + 6, 48, 14);
    if (b.procGlow > 0) {
      const rg = g.createRadialGradient(b.x, b.y - 6, 4, b.x, b.y - 6, 48);
      rg.addColorStop(0, cfg.color);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = Math.min(0.85, b.procGlow);
      g.fillStyle = rg;
      g.beginPath();
      g.arc(b.x, b.y - 6, 48, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    const bKey = "beast_" + b.id;
    const bFrame = Math.floor(Math.abs(b.bob) * 1.4) % 4;
    if (!(BES.Assets && BES.Assets.drawSheetFrame(g, bKey, bFrame, Math.floor(b.x - 28), Math.floor(b.y - 34 + hover), 56, 56))) {
      const sp = BES.Sprites.getBeastSprite(b.id);
      g.drawImage(sp, Math.floor(b.x - 22), Math.floor(b.y - 28 + hover), 44, 44);
    }
    g.font = "bold 11px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = cfg.color;
    g.fillText(cfg.name, b.x, b.y + 33);
  }

  function drawDrops(g, drops, time, cam) {
    if (!drops || drops.length === 0) return;
    const blinkHide = Math.floor(time * 14) % 2 === 0;
    const prevFont = g.font;
    const prevAlign = g.textAlign;
    for (let i = 0; i < drops.length; i++) {
      const dr = drops[i];
      if (dr.life <= 3.0 && blinkHide) continue;
      if (!isInView(dr.x, dr.y, 52, cam)) continue;
      const popLift = dr.mergePop > 0 ? Math.sin((dr.mergePop / 0.24) * Math.PI) * 5 : 0;
      const by = Math.sin(dr.bob) * 3 - popLift;
      const ratio = Math.max(0, dr.life / (dr.maxLife || 1));

      g.fillStyle = "rgba(0,0,0,0.4)";
      g.beginPath();
      g.ellipse(dr.x, dr.y + 10, 10, 4, 0, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = dr.life <= 3.0 ? "#ff5252" : (dr.kind === "talisman" ? "rgba(255, 226, 106, 0.82)" : "rgba(103, 214, 255, 0.82)");
      g.lineWidth = 2;
      g.beginPath();
      g.arc(dr.x, dr.y + 2, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      g.stroke();

      if (dr.kind === "equip_weapon" || dr.kind === "equip_shield") {
        // v2.2 무기/방패 드랍 전용 황금 빛기둥 + 사전 베이킹 오라 + 64px HD 아이콘
        g.save();
        const beamG = g.createLinearGradient(dr.x, dr.y - 110, dr.x, dr.y + 12);
        beamG.addColorStop(0, "rgba(255, 226, 106, 0)");
        beamG.addColorStop(0.65, "rgba(255, 226, 106, 0.28)");
        beamG.addColorStop(1, "rgba(255, 242, 170, 0.58)");
        g.fillStyle = beamG;
        g.fillRect(dr.x - 16, dr.y - 110, 32, 122);
        const eqAura = getGlowSprite("equip_gold", "rgba(255, 236, 140, 0.85)", "rgba(255, 198, 66, 0.35)");
        g.drawImage(eqAura, dr.x - 34, dr.y + by - 34, 68, 68);

        const eqImg = BES.Assets && BES.Assets.getImage(dr.imgKey);
        if (eqImg) {
          g.drawImage(eqImg, Math.floor(dr.x - 22), Math.floor(dr.y - 24 + by), 44, 44);
        } else {
          g.fillStyle = dr.color || "#ffe26a";
          g.beginPath(); g.arc(dr.x, dr.y + by, 12, 0, Math.PI * 2); g.fill();
        }
        g.font = "900 11px 'Malgun Gothic', sans-serif";
        g.textAlign = "center";
        g.strokeStyle = "#0a0810";
        g.lineWidth = 3.5;
        const eLabel = dr.name + (dr.enhanceLv > 0 ? (" +" + dr.enhanceLv) : "");
        g.strokeText(eLabel, dr.x, dr.y - 26 + by);
        g.fillStyle = dr.enhanceLv >= 2 ? "#7cf2c8" : "#ffe26a";
        g.fillText(eLabel, dr.x, dr.y - 26 + by);
        g.restore();
      } else if (dr.kind === "talisman") {
        g.fillStyle = "#ffe26a";
        g.fillRect(dr.x - 7, dr.y - 10 + by, 14, 18);
        g.strokeStyle = "#8a5a14";
        g.lineWidth = 1.5;
        g.strokeRect(dr.x - 7, dr.y - 10 + by, 14, 18);
        g.fillStyle = "#d92b2b";
        g.fillRect(dr.x - 3, dr.y - 7 + by, 6, 2);
        g.fillRect(dr.x - 1, dr.y - 5 + by, 2, 9);
        g.fillRect(dr.x - 4, dr.y + by, 8, 2);
      } else {
        g.fillStyle = "rgba(103, 214, 255, 0.35)";
        g.beginPath();
        g.arc(dr.x, dr.y - 1 + by, 13, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#56c2ff";
        g.beginPath();
        g.moveTo(dr.x, dr.y - 10 + by);
        g.lineTo(dr.x + 8, dr.y - 1 + by);
        g.lineTo(dr.x, dr.y + 8 + by);
        g.lineTo(dr.x - 8, dr.y - 1 + by);
        g.closePath();
        g.fill();
        g.fillStyle = "#e0f9ff";
        g.fillRect(dr.x - 2, dr.y - 5 + by, 4, 4);
      }

      // v2.7.7 스택 병합 수량 배지 (×2 이상 표시)
      if ((dr.kind === "talisman" || dr.kind === "soul") && (dr.value || 1) > 1) {
        const badgeTxt = "×" + dr.value;
        g.font = "900 11px 'Consolas', 'Malgun Gothic', sans-serif";
        g.textAlign = "center";
        g.lineWidth = 3;
        g.strokeStyle = "#0a0810";
        g.strokeText(badgeTxt, dr.x + 11, dr.y - 10 + by);
        g.fillStyle = dr.kind === "talisman" ? "#fff3a6" : "#a8ecff";
        g.fillText(badgeTxt, dr.x + 11, dr.y - 10 + by);
      }
    }
    g.font = prevFont;
    g.textAlign = prevAlign;
  }
  function drawHostageOne(g, h, player) {
    const bob = Math.sin(h.bobPhase) * 2.5;
    const sz = Math.round(36 * h.scale);

    if (h.elite) {
      const ag = g.createRadialGradient(h.x, h.y, 4, h.x, h.y, 32);
      ag.addColorStop(0, "rgba(255, 45, 75, 0.55)");
      ag.addColorStop(0.6, "rgba(95, 10, 35, 0.32)");
      ag.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = ag;
      g.beginPath();
      g.arc(h.x, h.y, 32, 0, Math.PI * 2);
      g.fill();
    }

    if (h.isMimic) {
      // 의태 귀신: 정상 그림자 대신 발밑 보라·검은 안개 피어오름!
      const mkGlow = getGlowSprite("mimic_mist", "rgba(145, 24, 210, 0.58)", "rgba(25, 4, 38, 0.42)");
      g.drawImage(mkGlow, h.x - 22, h.y + 2, 44, 24);
      if (h.mimicRevealed) {
        g.save();
        g.strokeStyle = "rgba(255, 58, 92, 0.92)";
        g.lineWidth = 2.6;
        g.beginPath(); g.arc(h.x, h.y, 22, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
    } else {
      if (h.isMergedGiant) {
        const mgGlow = getGlowSprite("giant_aura", "rgba(195, 92, 255, 0.62)", "rgba(110, 20, 180, 0.25)");
        g.drawImage(mgGlow, h.x - 46, h.y - 46, 92, 92);
      } else if (h.isMissionGolden) {
        const gGlow = getGlowSprite("gold_mission", "rgba(255, 226, 106, 0.72)", "rgba(255, 168, 42, 0.28)");
        g.drawImage(gGlow, h.x - 38, h.y - 38, 76, 76);
      }
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.beginPath();
      g.ellipse(h.x, h.y + 15 * h.scale, 13 * h.scale, 5 * h.scale, 0, 0, Math.PI * 2);
      g.fill();
    }

    if (h.tauntTimer > 0 && player) {
      g.strokeStyle = "rgba(103, 214, 255, 0.45)";
      g.lineWidth = 1.5;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(h.x, h.y);
      g.lineTo(player.x, player.y);
      g.stroke();
      g.setLineDash([]);
    }

    if (h.elite && h.talismanHp === 1) {
      // 강화 인질 1타 봉인 해제 균열 오라
      g.save();
      g.strokeStyle = "rgba(255, 186, 72, 0.88)";
      g.lineWidth = 2.5;
      g.setLineDash([6, 4]);
      g.beginPath(); g.arc(h.x, h.y, 23 * h.scale, (h.bobPhase || 0) * 0.8, (h.bobPhase || 0) * 0.8 + Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    const hKey = "hostage_" + h.typeId + (h.broken ? "_b" : "_f");
    const hFrame = Math.floor(h.animTime || 0) % 4;
    const hdSz = Math.round(48 * h.scale);
    // v2.8.3 리마스터 NPC 모션: 이동/공격 방향 좌우 반전 + 돌진 웅크림/뻗음 + 주행 기울임 + 시전 부유
    const cosFace = Math.cos(h.facingAngle || 0);
    if (Math.abs(cosFace) > 0.14) h._faceDir = cosFace < 0 ? -1 : 1;
    const hFace = h._faceDir || 1;

    let hSx = 1.0, hSy = 1.0, hTilt = 0;
    if (h.hurtFlash > 0) {
      hSx = 1.18; hSy = 0.84;
      hTilt = -hFace * 0.10;
    } else if (h.lungePhase === "windup" || h.dogWarn) {
      hSx = 1.20; hSy = 0.78;
      hTilt = -hFace * 0.11;
    } else if (h.lungePhase === "dash" || h.dogDash) {
      hSx = 1.18; hSy = 0.86;
      hTilt = hFace * 0.15;
    } else if (h.chargeTimer > 0) {
      const chPulse = Math.sin((h.bobPhase || 0) * 4.5) * 0.06;
      hSx = 1 - chPulse; hSy = 1 + chPulse;
      hTilt = -hFace * 0.05;
    } else if (h.stunTimer <= 0 && h.bindTimer <= 0) {
      const sq = Math.sin((h.bobPhase || 0) * 1.5) * 0.045;
      hSx = 1 - sq; hSy = 1 + sq;
      hTilt = hFace * 0.055 + Math.sin((h.bobPhase || 0) * 0.8) * 0.035;
    }
    const mimicGlitching = !!(h.isMimic && ((h.mimicGlitchClock || 0) >= 1.22));
    const glitchJx = mimicGlitching ? (Math.sin((h.bobPhase || 0) * 45) * 4.5) : 0;
    g.save();
    g.translate(h.x + glitchJx, h.y + 12 * h.scale);
    g.rotate(hTilt);
    g.scale(hFace * hSx, hSy);
    if (BES.Assets && BES.Assets.getSheet(hKey)) {
      BES.Assets.drawSheetFrame(g, hKey, hFrame, -hdSz / 2, -hdSz + 10 + bob * 0.5, hdSz, hdSz);
      if (h.hurtFlash > 0 || mimicGlitching) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = mimicGlitching ? 0.58 : 0.72;
        BES.Assets.drawSheetFrame(g, hKey, hFrame, -hdSz / 2, -hdSz + 10 + bob * 0.5, hdSz, hdSz);
        if (mimicGlitching) {
          g.fillStyle = "rgba(255, 42, 92, 0.45)";
          g.fillRect(-hdSz * 0.36, -hdSz + 12, hdSz * 0.72, hdSz * 0.78);
        }
      }
    } else {
      const sprite = BES.Sprites.getHostageSprite(h.typeId, h.broken);
      g.drawImage(sprite, -sz / 2, -sz + 10 + bob, sz, sz);
      if (h.hurtFlash > 0) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 0.72;
        g.drawImage(sprite, -sz / 2, -sz + 10 + bob, sz, sz);
      }
    }
    g.restore();

    // 원거리/독항아리 차징 예고 빛구슬 + 조준선
    if (h.chargeTimer > 0) {
      const cProg = 1 - Math.max(0, h.chargeTimer / Math.max(0.05, h.chargeMax));
      const cCol = h.role === "poison" ? "#8ff06c" : (h.typeId === "ranged3" ? "#6cd8f5" : "#d98cff");
      g.save();
      g.strokeStyle = cCol;
      g.globalAlpha = 0.25 + cProg * 0.45;
      g.lineWidth = 1.5;
      g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(h.x, h.y); g.lineTo(h.chargeAimX, h.chargeAimY); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.85;
      g.fillStyle = cCol;
      g.beginPath(); g.arc(h.x, h.y - 4, 4 + cProg * 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath(); g.arc(h.x, h.y - 4, 2 + cProg * 3, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    // 속박 주술줄 시각화
    if (h.bindTimer > 0) {
      g.save();
      g.strokeStyle = "#f26bc7";
      g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(h.x, h.y + 4, 16 * h.scale, 8 * h.scale, 0, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.ellipse(h.x, h.y - 4, 14 * h.scale, 6 * h.scale, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
    }

    if (h.stunTimer > 0) {
      g.font = "bold 13px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffe26a";
      g.fillText("★ 기절", h.x, h.y - 25 * h.scale);
    } else if (h.fearTimer > 0) {
      g.font = "bold 13px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffae42";
      g.fillText("😱 공포", h.x, h.y - 25 * h.scale);
    } else if (h.confused) {
      g.font = "900 16px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#cfe2ff";
      g.fillText("?", h.x, h.y - 25 * h.scale);
    } else if (h.lungePhase === "windup") {
      g.font = "bold 15px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ff4d4d";
      g.fillText("!", h.x, h.y - 24 * h.scale);
    } else if (h.tauntTimer > 0) {
      g.font = "bold 13px sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#67d6ff";
      g.fillText("도발!", h.x, h.y - 24 * h.scale);
    }

    if (h.enraged) {
      g.save();
      g.strokeStyle = "rgba(255, 55, 75, 0.85)";
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(h.x, h.y, 20 * h.scale, 0, Math.PI * 2); g.stroke();
      g.font = "bold 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ff5c77";
      g.fillText("광폭!", h.x, h.y - 30 * h.scale);
      g.restore();
    }

    if (h.role === "shield" && !h.broken && h.stunTimer <= 0 && h.bindTimer <= 0) {
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.facingAngle || 0);
      g.strokeStyle = "rgba(158, 200, 232, 0.88)";
      g.lineWidth = 4;
      g.beginPath(); g.arc(0, 0, h.r + 5, -1.0, 1.0); g.stroke();
      g.restore();
    }

    if (h.role === "lucky") {
      const bw = 34, bx = h.x - 17, by = h.y - 25;
      g.fillStyle = "#18121c"; g.fillRect(bx, by, bw, 4);
      g.fillStyle = "#ffe26a"; g.fillRect(bx, by, bw * Math.max(0, h.fleeTimer / 8.0), 4);
      g.font = "bold 10px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffe26a";
      g.fillText("✨ 복주머니", h.x, by - 4);
    }

    if (h.isMimic) {
      g.font = "900 10.5px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.strokeStyle = "#0a0810"; g.lineWidth = 3.2;
      if (h.mimicRevealed) {
        g.strokeText("👹 의태 (무기 타격!)", h.x, h.y - 30 * h.scale);
        g.fillStyle = "#ff5c77";
        g.fillText("👹 의태 (무기 타격!)", h.x, h.y - 30 * h.scale);
      } else if (mimicGlitching) {
        g.strokeText("👁?", h.x, h.y - 30 * h.scale);
        g.fillStyle = "#e28cff";
        g.fillText("👁?", h.x, h.y - 30 * h.scale);
      }
    } else if (h.isMergedGiant) {
      g.font = "900 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.strokeStyle = "#0a0810"; g.lineWidth = 3.5;
      const gTxt = "💀 거대 원혼 (부적×" + (h.talismanHp || 1) + ")";
      g.strokeText(gTxt, h.x, h.y - 32 * h.scale);
      g.fillStyle = "#f2b8ff";
      g.fillText(gTxt, h.x, h.y - 32 * h.scale);
    } else if (h.isMissionGolden) {
      g.font = "900 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.strokeStyle = "#0a0810"; g.lineWidth = 3.5;
      const mTxt = "⭐ 황금 인질 (부적×" + (h.talismanHp || 1) + ")";
      g.strokeText(mTxt, h.x, h.y - 32 * h.scale);
      g.fillStyle = "#ffe26a";
      g.fillText(mTxt, h.x, h.y - 32 * h.scale);
    }

    if (h.hp < h.maxHp || h.elite) {
      const bw = h.elite ? 34 : 26;
      const bx = h.x - bw / 2;
      const by = h.y - 24 * h.scale;
      g.fillStyle = "#18121c";
      g.fillRect(bx, by, bw, 4);
      g.fillStyle = h.elite ? "#ff3b5c" : "#e67e51";
      g.fillRect(bx, by, bw * Math.max(0, h.hp / h.maxHp), 4);
      if (h.elite && h.talismanHp > 0) {
        g.font = "900 10px 'Malgun Gothic', sans-serif";
        g.textAlign = "center";
        g.strokeStyle = "#100814";
        g.lineWidth = 3;
        const sealTxt = h.talismanHp >= 2 ? "부적×2" : "부적×1";
        g.strokeText(sealTxt, h.x, by - 3);
        g.fillStyle = h.talismanHp >= 2 ? "#ffe26a" : "#ff9c7a";
        g.fillText(sealTxt, h.x, by - 3);
      }
      if (h.isAnimal) {
        if (h.dogDash) {
          g.save();
          g.strokeStyle = "rgba(255, 92, 118, 0.72)";
          g.lineWidth = 2.4;
          g.beginPath(); g.arc(h.x, h.y, h.r + 7, 0, Math.PI * 2); g.stroke();
          g.restore();
        }
        g.font = "900 10px 'Malgun Gothic', sans-serif";
        g.textAlign = "center";
        g.strokeStyle = "#100814";
        g.lineWidth = 3;
        const aTxt = h.imprintedNick ? ("🎯 " + h.imprintedNick) : "🐾 부적·파계승";
        g.strokeText(aTxt, h.x, by - 3);
        g.fillStyle = h.color || "#c984ff";
        g.fillText(aTxt, h.x, by - 3);
        if (h.dogWarn) {
          g.font = "900 18px 'Malgun Gothic', sans-serif";
          g.strokeStyle = "#14040a";
          g.lineWidth = 4;
          g.strokeText("!", h.x, by - 16);
          g.fillStyle = "#ff4d6d";
          g.fillText("!", h.x, by - 16);
        }
      }
    }
  }

  function drawQuickPingBubble(g, pl) {
    if (!pl || !pl.pingText || !(pl.pingTimer > 0)) return;
    const alpha = Math.min(1, pl.pingTimer / 0.45);
    const txt = pl.pingText;
    g.save();
    g.globalAlpha = alpha;
    g.font = "900 12px 'Malgun Gothic', sans-serif";
    const tw = Math.max(66, g.measureText(txt).width + 18);
    const bx = pl.x - tw / 2;
    const by = pl.y - 68;
    const bh = 22;
    g.fillStyle = "rgba(12, 11, 22, 0.90)";
    g.strokeStyle = pl.pingColor || "#ffe26a";
    g.lineWidth = 2;
    g.fillRect(bx, by, tw, bh);
    g.strokeRect(bx, by, tw, bh);
    // 말풍선 꼬리
    g.beginPath();
    g.moveTo(pl.x - 5, by + bh);
    g.lineTo(pl.x + 5, by + bh);
    g.lineTo(pl.x, by + bh + 6);
    g.closePath();
    g.fill();
    g.textAlign = "center";
    g.fillStyle = pl.pingColor || "#ffe26a";
    g.fillText(txt, pl.x, by + 15);
    g.restore();
  }

  // v2.8.3 2차 물리 모션: 이동 반대 방향 + 바람에 나부끼는 의상 파츠 (무사 붉은 댕기 · 포수 갓끈 · 파계승 가사 자락)
  function drawPlayerClothTrail(g, p, time) {
    const face = (p.facing && p.facing < 0) ? -1 : 1;
    const vx = p.vx || 0;
    const vy = p.vy || 0;
    const spd = Math.hypot(vx, vy);
    const wind = Math.sin(time * (spd > 12 ? 15 : 5.5) + (p.pid || 0) * 1.7);
    const dragX = Math.max(-16, Math.min(16, -vx * 0.065)) - face * (spd > 12 ? 7 : 3);
    const dragY = Math.max(-8, Math.min(8, -vy * 0.04));

    g.save();
    if (p.stealthTimer > 0) g.globalAlpha = 0.42;
    g.lineCap = "round";
    if (p.classId === "warrior") {
      // 무사: 뒤통수에서 나부끼는 붉은 댕기 리본 (2가닥)
      const ax = p.x - face * 5;
      const ay = p.y - 12;
      g.strokeStyle = "#b8202e";
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(ax, ay);
      g.quadraticCurveTo(ax + dragX * 0.65, ay + 4 + dragY * 0.5 + wind * 2.5, ax + dragX * 1.15, ay + 9 + dragY + wind * 4.2);
      g.stroke();
      g.strokeStyle = "#ff5e6c";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(ax, ay + 1);
      g.quadraticCurveTo(ax + dragX * 0.55, ay + 6 + dragY * 0.4 - wind * 2.0, ax + dragX * 0.95, ay + 12 + dragY - wind * 3.0);
      g.stroke();
    } else if (p.classId === "gunner") {
      // 포수: 흑립 아래로 흩날리는 황금 갓끈 + 도포 자락
      const ax = p.x - face * 3;
      const ay = p.y - 11;
      g.strokeStyle = "rgba(38, 44, 66, 0.85)";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(p.x - face * 4, p.y + 4);
      g.quadraticCurveTo(p.x - face * 4 + dragX * 0.7, p.y + 9 + dragY * 0.5, p.x - face * 4 + dragX * 1.05, p.y + 13 + dragY + wind * 2.4);
      g.stroke();
      g.strokeStyle = "#f2c654";
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(ax, ay);
      g.quadraticCurveTo(ax + dragX * 0.5, ay + 5 + wind * 2.2, ax + dragX * 0.88, ay + 10 + dragY + wind * 3.4);
      g.stroke();
    } else if (p.classId === "monk") {
      // 파계승: 어깨에서 길게 나부끼는 주황·금빛 가사 자락
      const ax = p.x - face * 6;
      const ay = p.y - 3;
      g.strokeStyle = "#d96c1f";
      g.lineWidth = 5.2;
      g.beginPath();
      g.moveTo(ax, ay);
      g.quadraticCurveTo(ax + dragX * 0.65, ay + 5 + dragY * 0.5 + wind * 2.4, ax + dragX * 1.20, ay + 10 + dragY + wind * 4.0);
      g.stroke();
      g.strokeStyle = "#ffe26a";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(ax, ay + 1);
      g.quadraticCurveTo(ax + dragX * 0.62, ay + 6 + dragY * 0.5 + wind * 2.4, ax + dragX * 1.15, ay + 11 + dragY + wind * 3.8);
      g.stroke();
    }
    g.restore();
  }

  function drawRemotePlayers(g, state, time) {
    if (!state.isMulti || !state.players || state.players.length <= 1) return;
    const saved = state.player;
    for (let i = 0; i < state.players.length; i++) {
      const rp = state.players[i];
      if (!rp || rp === saved || rp.dead) continue;
      // 팀원 오라 링
      g.save();
      g.strokeStyle = rp.classId === "gunner" ? "rgba(103,214,255,0.72)" : (rp.classId === "monk" ? "rgba(245,184,65,0.78)" : "rgba(124,242,200,0.72)");
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(rp.x, rp.y + 12, 18, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      // 그림자
      g.fillStyle = "rgba(0,0,0,0.42)";
      g.beginPath();
      g.ellipse(rp.x, rp.y + 16, 13, 5, 0, 0, Math.PI * 2);
      g.fill();

      const pKey = "player_" + rp.classId;
      const rSpd = Math.hypot(rp.vx || 0, rp.vy || 0);
      const rMoving = rSpd > 8;
      const wf = rMoving ? (Math.floor((rp.walkTime || 0) * 1.15) % 4) : 0;
      let rSx = 1.0, rSy = rMoving ? 1.0 : (1.0 + Math.sin(time * 4.2 + (rp.pid || 1)) * 0.03);
      let rTilt = 0;
      if ((rp.dashTimer || 0) > 0) { rSx = 1.16; rSy = 0.86; }
      else if ((rp.hurtFlash || 0) > 0) { rSx = 1.14; rSy = 0.88; }
      else if ((rp.swingVisual || 0) > 0.05 || (rp.thrustVisual || 0) > 0.05 || (rp.beadPunchVisual || 0) > 0.04) {
        rSx = 1.12; rSy = 0.91;
        rTilt = (rp.facing < 0 ? -0.11 : 0.11);
      } else if ((rp.gunRecoil || 0) > 0.03) {
        rSx = 0.94; rSy = 1.06;
        rTilt = (rp.facing < 0 ? 0.09 : -0.09);
      } else if (rMoving) {
        const st = Math.sin((rp.walkTime || 0) * 1.15) * 0.04;
        rSx = 1 - st; rSy = 1 + st;
        rTilt = Math.max(-0.09, Math.min(0.09, (rp.vx || 0) / 2300));
      }
      drawPlayerClothTrail(g, rp, time);
      g.save();
      g.translate(rp.x, rp.y + 12);
      g.rotate(rTilt);
      g.scale((rp.facing < 0 ? -1 : 1) * rSx, rSy);
      if (BES.Assets && BES.Assets.getSheet(pKey)) {
        BES.Assets.drawSheetFrame(g, pKey, wf, -26, -40, 52, 52);
        if ((rp.hurtFlash || 0) > 0) {
          g.globalCompositeOperation = "lighter";
          g.globalAlpha = 0.72;
          BES.Assets.drawSheetFrame(g, pKey, wf, -26, -40, 52, 52);
        }
      } else {
        const sp = BES.Sprites.getPlayerSprite(rp.classId, Math.floor(rp.walkTime || 0) % 2);
        g.drawImage(sp, -20, -32, 40, 40);
      }
      g.restore();

      // 원격 팀원 분리 회전 무기 및 공격 이펙트 풀 렌더링
      const rSpecW = BES.Entities.isUsingSpecialWeapon(rp);
      g.save();
      g.translate(rp.x, rp.y + 2);
      g.rotate(rp.aimAngle || 0);
      if (rp.classId === "warrior") {
        if (rSpecW) {
          const poke = (rp.thrustVisual || 0) > 0 ? (Math.sin((rp.thrustVisual / 0.20) * Math.PI) * 26) : 0;
          g.fillStyle = "#6b4428"; g.fillRect(-6 + poke, -2, 36, 4);
          g.fillStyle = "#e6b856"; g.fillRect(28 + poke, -3, 4, 6);
          g.fillStyle = "#dceeff";
          g.beginPath(); g.moveTo(32 + poke, -4); g.lineTo(48 + poke, 0); g.lineTo(32 + poke, 4); g.closePath(); g.fill();
        } else {
          const swingOff = (rp.swingVisual || 0) > 0 ? (rp.swingDir || 1) * (1.2 - rp.swingVisual * 11) : 0.35;
          g.rotate(swingOff);
          g.fillStyle = "#5c3921"; g.fillRect(8, -2, 8, 4);
          g.fillStyle = "#e6b856"; g.fillRect(15, -5, 3, 10);
          g.fillStyle = "#e6effa"; g.fillRect(18, -2, 22, 3);
        }
      } else if (rp.classId === "monk") {
        if (rSpecW) {
          const tap = (rp.moktakVisual || 0) > 0 ? Math.sin((rp.moktakVisual / 0.24) * Math.PI) * 8 : 0;
          g.fillStyle = "#9e5c2a"; g.beginPath(); g.arc(16 + tap * 0.5, 0, 7.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#f2c476"; g.fillRect(13 + tap, -8 + tap * 0.4, 11, 2.5);
          if ((rp.moktakVisual || 0) > 0) {
            g.strokeStyle = "rgba(255, 226, 106, " + Math.min(1, rp.moktakVisual / 0.24) + ")";
            g.lineWidth = 2.5;
            g.beginPath(); g.arc(16, 0, 14 + (1 - rp.moktakVisual / 0.24) * 28, 0, Math.PI * 2); g.stroke();
          }
        } else {
          const jab = (rp.beadPunchVisual || 0) > 0 ? Math.sin((rp.beadPunchVisual / 0.18) * Math.PI) * 17 : 0;
          g.fillStyle = "#e8ba98"; g.beginPath(); g.arc(13 + jab, 0, 5.2, 0, Math.PI * 2); g.fill();
          if ((rp.beadPunchVisual || 0) > 0) {
            g.strokeStyle = "rgba(255, 226, 106, " + Math.min(1, rp.beadPunchVisual / 0.18) + ")";
            g.lineWidth = 4;
            g.beginPath(); g.arc(18 + jab, 0, 11, -0.9, 0.9); g.stroke();
          }
        }
      } else {
        const rec = (rp.gunRecoil || 0) > 0 ? (rSpecW ? -8 : -5) : 0;
        g.fillStyle = "#613d24"; g.fillRect(8 + rec, -1, 8, 6);
        g.fillStyle = "#4c5362"; g.fillRect(13 + rec, -4, rSpecW ? 21 : 15, 5);
        if ((rp.muzzleFlash || 0) > 0) {
          g.fillStyle = "#ffe26a"; g.beginPath(); g.arc(rSpecW ? 37 : 31, -2, rSpecW ? 9 : 7, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();

      if (rp.classId === "warrior" && (rp.swingVisual || 0) > 0) {
        g.save();
        g.translate(rp.x, rp.y);
        g.rotate(rp.aimAngle || 0);
        const alpha = Math.min(1, rp.swingVisual / 0.18);
        const rMain = rp.swingWide ? 66 : 50;
        const arcHalf = rp.swingWide ? 0.86 : 0.68;
        g.strokeStyle = rp.swingWide ? ("rgba(255, 232, 118, " + (alpha * 0.95) + ")") : ("rgba(220, 245, 255, " + (alpha * 0.9) + ")");
        g.lineWidth = rp.swingWide ? 9 : 6;
        g.beginPath(); g.arc(0, 0, rMain, -arcHalf, arcHalf); g.stroke();
        g.restore();
      }
      if (rp.classId === "warrior" && (rp.thrustVisual || 0) > 0) {
        g.save();
        g.translate(rp.x, rp.y);
        g.rotate(rp.aimAngle || 0);
        const a = Math.min(1, rp.thrustVisual / 0.20);
        const len = rp.thrustLen || 118;
        g.strokeStyle = "rgba(124, 242, 200, " + a + ")";
        g.lineWidth = rp.thrustWide ? 7 : 4;
        g.beginPath(); g.moveTo(18, 0); g.lineTo(len, 0); g.stroke();
        g.restore();
      }

      // 닉네임 + 미니 체력바
      const bw = 38, bh = 4;
      const bx = rp.x - bw / 2, by = rp.y - 34;
      const pct = Math.max(0, Math.min(1, (rp.hp || 0) / Math.max(1, rp.maxHp || 100)));
      g.fillStyle = "rgba(8,6,14,0.78)";
      g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      g.fillStyle = pct <= 0.3 ? "#ff5c5c" : "#59d99b";
      g.fillRect(bx, by, bw * pct, bh);
      g.font = "bold 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffe26a";
      g.fillText((rp.nick || rp.name) + " " + (rp.level || 1) + "단", rp.x, by - 4);
      drawQuickPingBubble(g, rp);
    }
  }

  function drawPlayer(g, state, time) {
    drawRemotePlayers(g, state, time);
    const p = state.player;
    if (!p || p.dead) return;

    if (state.scene === "indoor" && p.soulStones >= 1) {
      const qR = BES.Entities.getSkillQRadius(p.soulStones);
      g.save();
      g.strokeStyle = p.classId === "warrior" ? "rgba(240, 194, 89, 0.28)" : (p.classId === "monk" ? "rgba(89, 217, 155, 0.30)" : "rgba(103, 214, 255, 0.28)");
      g.lineWidth = 1.5;
      g.setLineDash([6, 6]);
      g.beginPath();
      g.arc(p.x, p.y, qR, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    for (let i = 0; i < state.afterimages.length; i++) {
      const af = state.afterimages[i];
      const pKeyAf = "player_" + af.classId;
      g.save();
      g.globalAlpha = (af.life / af.maxLife) * 0.45;
      g.translate(af.x, af.y);
      g.scale(af.facing, 1);
      if (!(BES.Assets && BES.Assets.drawSheetFrame(g, pKeyAf, 1, -26, -28, 52, 52))) {
        const sp = BES.Sprites.getPlayerSprite(af.classId, 0);
        g.drawImage(sp, -20, -20, 40, 40);
      }
      g.restore();
    }

    const pg = g.createRadialGradient(p.x, p.y, 4, p.x, p.y, 76);
    pg.addColorStop(0, "rgba(255, 232, 180, 0.16)");
    pg.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = pg;
    g.beginPath();
    g.arc(p.x, p.y, 76, 0, Math.PI * 2);
    g.fill();

    // v2.8.9 4대 히든 서약 각성 전용 오라 (백금 · 옥빛 · 황금 · 청빛)
    const vowDefs = (C && C.HIDDEN_VOWS) || [];
    const activeAuras = [];
    for (let vi = 0; vi < vowDefs.length; vi++) {
      const vd = vowDefs[vi];
      const isAwk = !!((p.awakenedVows && p.awakenedVows[vd.id]) || (state.vows && state.vows[vd.id] && state.vows[vd.id].awakened));
      if (isAwk) activeAuras.push(vd);
    }
    if (activeAuras.length > 0) {
      g.save();
      for (let ai = 0; ai < activeAuras.length; ai++) {
        const vd = activeAuras[ai];
        const ringR = 23 + ai * 5 + Math.sin(time * 4.2 + ai * 1.4) * 2.2;
        g.strokeStyle = vd.auraColor || vd.color;
        g.globalAlpha = 0.42 + Math.sin(time * 5.0 + ai) * 0.16;
        g.lineWidth = 2.0;
        g.beginPath();
        g.ellipse(p.x, p.y + 8, ringR, ringR * 0.56, 0, 0, Math.PI * 2);
        g.stroke();

        // 회전하는 영기 성광 구슬 2개
        g.globalAlpha = 0.82;
        g.fillStyle = vd.auraColor || vd.color;
        for (let k = 0; k < 2; k++) {
          const ang = time * (2.2 + ai * 0.45) + ai * 1.57 + k * Math.PI;
          const ox = p.x + Math.cos(ang) * ringR;
          const oy = p.y + 8 + Math.sin(ang) * (ringR * 0.56);
          g.beginPath();
          g.arc(ox, oy, 2.6, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();
    }

    // 가장 가까운 화톳불 반대쪽으로 미세하게 기우는 동적 광원 그림자
    let shOffX = 0, shOffY = 0;
    if (state.building && state.building.braziers) {
      let nearB = null, nearD = 260;
      for (let bi = 0; bi < state.building.braziers.length; bi++) {
        const br = state.building.braziers[bi];
        const d = Math.hypot(p.x - br.x, p.y - br.y);
        if (d < nearD) { nearD = d; nearB = br; }
      }
      if (nearB) {
        shOffX = ((p.x - nearB.x) / Math.max(20, nearD)) * 6;
        shOffY = ((p.y - nearB.y) / Math.max(20, nearD)) * 3;
      }
    }
    g.fillStyle = "rgba(0,0,0,0.48)";
    g.beginPath();
    g.ellipse(p.x + shOffX, p.y + 16 + shOffY, 14, 5, 0, 0, Math.PI * 2);
    g.fill();

    // v2.8.3 리마스터 모션: 대기 호흡 + 달리기 기울임 + 공격 전진/사격 반동 포즈 + 나부끼는 2차 의상 파츠
    const speedMag = Math.hypot(p.vx || 0, p.vy || 0);
    const moving = speedMag > 10;
    const breath = moving ? 0 : Math.sin(time * 4.6) * 0.038;
    let pSx = 1.0 - breath * 0.5, pSy = 1.0 + breath;
    let pTilt = 0;
    const aimSide = Math.cos(p.aimAngle || 0) >= 0 ? 1 : -1;
    if (p.dashTimer > 0) {
      pSx = 1.20; pSy = 0.84;
      pTilt = Math.max(-0.14, Math.min(0.14, (p.vx || 0) / 2000));
    } else if (p.hurtFlash > 0) {
      pSx = 1.16; pSy = 0.86;
      pTilt = -aimSide * 0.08;
    } else if (p.swingVisual > 0.05 || p.thrustVisual > 0.05 || p.beadPunchVisual > 0.04 || p.moktakVisual > 0.06) {
      pSx = 1.13; pSy = 0.90;
      pTilt = aimSide * 0.12;
    } else if (p.gunRecoil > 0.03) {
      pSx = 0.93; pSy = 1.07;
      pTilt = -aimSide * 0.095;
    } else if (moving) {
      const stride = Math.sin(p.walkTime * 1.2) * 0.042;
      pSx = 1 - stride; pSy = 1 + stride;
      pTilt = Math.max(-0.095, Math.min(0.095, (p.vx || 0) / 2200));
    }
    const pSheetKey = "player_" + p.classId;
    const walkFrame4 = moving ? (Math.floor(p.walkTime * 1.2) % 4) : 0;
    drawPlayerClothTrail(g, p, time);
    g.save();
    if (p.stealthTimer > 0) g.globalAlpha = 0.42;
    g.translate(p.x, p.y + 12);
    g.rotate(pTilt);
    g.scale(p.facing * pSx, pSy);
    if (BES.Assets && BES.Assets.getSheet(pSheetKey)) {
      BES.Assets.drawSheetFrame(g, pSheetKey, walkFrame4, -26, -40, 52, 52);
      if (p.hurtFlash > 0) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 0.72;
        BES.Assets.drawSheetFrame(g, pSheetKey, walkFrame4, -26, -40, 52, 52);
      }
    } else {
      const sprite = BES.Sprites.getPlayerSprite(p.classId, Math.floor(p.walkTime) % 2);
      g.drawImage(sprite, -20, -32, 40, 40);
      if (p.hurtFlash > 0) {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 0.72;
        g.drawImage(sprite, -20, -32, 40, 40);
      }
    }
    g.restore();

    // 분리 회전 무기 (도 / 퇴마 장창 / 권총 / 곡사 도탄총)
    const useSpecW = BES.Entities.isUsingSpecialWeapon(p);
    g.save();
    g.translate(p.x, p.y + 2);
    g.rotate(p.aimAngle);
    if (p.classId === "warrior") {
      if (useSpecW) {
        const poke = p.thrustVisual > 0 ? (Math.sin((p.thrustVisual / 0.20) * Math.PI) * 26) : 0;
        g.fillStyle = "#6b4428"; g.fillRect(-6 + poke, -2, 36, 4);
        g.fillStyle = "#e6b856"; g.fillRect(28 + poke, -3, 4, 6);
        g.fillStyle = "#c92b2b"; g.fillRect(26 + poke, 2, 5, 5);
        g.fillStyle = "#ffe26a"; g.fillRect(24 + poke, -7, 6, 4);
        g.fillStyle = "#dceeff";
        g.beginPath();
        g.moveTo(32 + poke, -4); g.lineTo(48 + poke, 0); g.lineTo(32 + poke, 4);
        g.closePath(); g.fill();
        g.fillStyle = "#ffffff"; g.fillRect(34 + poke, -1, 10, 2);
      } else {
        const swingOff = p.swingVisual > 0 ? p.swingDir * (1.2 - p.swingVisual * 11) : 0.35;
        g.rotate(swingOff);
        g.fillStyle = "#5c3921"; g.fillRect(8, -2, 8, 4);
        g.fillStyle = "#e6b856"; g.fillRect(15, -5, 3, 10);
        g.fillStyle = "#e6effa"; g.fillRect(18, -2, 22, 3);
        g.fillStyle = "#ffffff"; g.fillRect(22, -2, 18, 1);
      }
    } else if (p.classId === "monk") {
      if (useSpecW) {
        // 추가 무기 [퇴마 목탁]: 손에 든 채로 울리는 모션
        const tap = p.moktakVisual > 0 ? Math.sin((p.moktakVisual / 0.24) * Math.PI) * 8 : 0;
        g.fillStyle = "#5c3419"; g.fillRect(10 + tap * 0.4, 2, 5, 5);
        g.fillStyle = "#9e5c2a";
        g.beginPath(); g.arc(16 + tap * 0.5, 0, 7.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#d4924c";
        g.beginPath(); g.arc(15 + tap * 0.5, -2, 4, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#18100d"; g.fillRect(12 + tap * 0.5, 0, 9, 2);
        // 목탁 채 (두드리는 모션)
        g.fillStyle = "#f2c476";
        g.fillRect(13 + tap, -8 + tap * 0.4, 11, 2.5);
        if (p.moktakVisual > 0) {
          g.strokeStyle = "rgba(255, 226, 106, " + Math.min(1, p.moktakVisual / 0.24) + ")";
          g.lineWidth = 2.5;
          g.beginPath(); g.arc(16, 0, 14 + (1 - p.moktakVisual / 0.24) * 28, 0, Math.PI * 2); g.stroke();
        }
      } else {
        // 기본 무기 [염주]: 주먹에 쥔 채로 초근접 강타 모션!
        const jab = p.beadPunchVisual > 0 ? Math.sin((p.beadPunchVisual / 0.18) * Math.PI) * 17 : 0;
        // 주먹 + 감긴 염주 구슬들
        g.fillStyle = "#e8ba98";
        g.beginPath(); g.arc(13 + jab, 0, 5.2, 0, Math.PI * 2); g.fill();
        const beadAngles = [-1.4, -0.7, 0, 0.7, 1.4];
        for (let bi = 0; bi < beadAngles.length; bi++) {
          const ba = beadAngles[bi];
          g.fillStyle = bi === 2 ? "#f0c65c" : "#7a421e";
          g.beginPath(); g.arc(13 + jab + Math.cos(ba) * 5.6, Math.sin(ba) * 5.6, 2.2, 0, Math.PI * 2); g.fill();
        }
        if (p.beadPunchVisual > 0) {
          const a = Math.min(1, p.beadPunchVisual / 0.18);
          g.strokeStyle = "rgba(255, 226, 106, " + (a * 0.9) + ")";
          g.lineWidth = 4;
          g.beginPath(); g.arc(18 + jab, 0, 11, -0.9, 0.9); g.stroke();
        }
      }
    } else {
      const rec = p.gunRecoil > 0 ? (useSpecW ? -8 : -5) : 0;
      if (useSpecW) {
        // v2.8.2 곡사 도탄총 (조선 화승총): 긴 철제 총신 + 황동 띠 + 붉은 화승 불씨
        g.fillStyle = "#7a4526"; g.fillRect(3 + rec, -1, 14, 5);
        g.fillStyle = "#4b556b"; g.fillRect(12 + rec, -3, 27, 4);
        g.fillStyle = "#a2b4cf"; g.fillRect(14 + rec, -3, 24, 1.5);
        g.fillStyle = "#f0c259"; g.fillRect(16 + rec, -3.5, 3, 5); g.fillRect(26 + rec, -3.5, 3, 5); g.fillRect(36 + rec, -4, 3, 6);
        g.fillStyle = "#ff5c44"; g.fillRect(11 + rec, -6, 3, 3);
        g.fillStyle = "#ffe26a"; g.fillRect(12 + rec, -5, 2, 2);
        if (p.muzzleFlash > 0) {
          g.fillStyle = "rgba(255, 186, 66, 0.78)";
          g.beginPath(); g.moveTo(36, 0); g.lineTo(58, -14); g.lineTo(54, 0); g.lineTo(58, 14); g.closePath(); g.fill();
          g.fillStyle = "#ffffff";
          g.beginPath(); g.arc(39, 0, 7, 0, Math.PI * 2); g.fill();
        }
      } else {
        g.fillStyle = "#613d24"; g.fillRect(8 + rec, -1, 8, 6);
        g.fillStyle = "#4c5362"; g.fillRect(13 + rec, -4, 15, 5);
        g.fillStyle = "#d9a94e"; g.fillRect(15 + rec, -4, 4, 2);
        if (p.muzzleFlash > 0) {
          g.fillStyle = "#ffe26a";
          g.beginPath(); g.arc(31, -2, 8, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#ffffff";
          g.beginPath(); g.arc(31, -2, 4, 0, Math.PI * 2); g.fill();
        }
      }
    }
    g.restore();

    // v2.2 무사 퇴마 장창 직선 찌르기 옥빛·금빛 관통 빔 이펙트!
    if (p.classId === "warrior" && p.thrustVisual > 0) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.aimAngle);
      const a = Math.min(1, p.thrustVisual / 0.20);
      const len = p.thrustLen || 118;
      const bw = p.thrustWide ? 14 : 9;
      const grad = g.createLinearGradient(16, 0, len, 0);
      grad.addColorStop(0, "rgba(124, 242, 200, " + (a * 0.85) + ")");
      grad.addColorStop(0.6, "rgba(255, 232, 130, " + (a * 0.92) + ")");
      grad.addColorStop(1, "rgba(255, 255, 255, " + a + ")");
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(18, -bw * 0.55);
      g.lineTo(len, 0);
      g.lineTo(18, bw * 0.55);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(255, 255, 255, " + a + ")";
      g.lineWidth = p.thrustWide ? 3.5 : 2;
      g.beginPath(); g.moveTo(20, 0); g.lineTo(len + 6, 0); g.stroke();
      g.restore();
    }

    // v2.4 무기 교체 스위칭 콤보(1.5초) 활성 오라 + 잔여 시간 미니 게이지
    if (p.swapBonusTimer > 0) {
      const sr = Math.max(0, Math.min(1, p.swapBonusTimer / 1.5));
      g.save();
      g.strokeStyle = "rgba(255, 226, 106, " + (0.55 + Math.sin(time * 18) * 0.35) + ")";
      g.lineWidth = 2.6;
      g.beginPath(); g.arc(p.x, p.y, 29, time * 5, time * 5 + Math.PI * 1.4); g.stroke();
      const sbw = 40, sbx = p.x - sbw / 2, sby = p.y - 40;
      g.fillStyle = "rgba(10, 12, 20, 0.85)";
      g.fillRect(sbx - 1, sby - 1, sbw + 2, 6);
      g.fillStyle = "#ffe26a";
      g.fillRect(sbx, sby, sbw * sr, 4);
      g.restore();
    }

    // v2.2 전용 방패(호신 등패 / 호신 철패) 대기 완료 시 은은한 수호 오라
    if (p.equip && p.equip.shieldLevel >= 0 && p.shieldGuardCd <= 0) {
      g.save();
      g.strokeStyle = p.classId === "warrior" ? "rgba(89, 217, 155, 0.52)" : (p.classId === "monk" ? "rgba(255, 157, 71, 0.58)" : "rgba(103, 214, 255, 0.52)");
      g.lineWidth = 2;
      g.setLineDash([4, 4]);
      g.beginPath(); g.arc(p.x, p.y, 24, -time * 1.5, -time * 1.5 + Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    if (p.classId === "warrior" && p.swingVisual > 0) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.aimAngle);
      const alpha = Math.min(1, p.swingVisual / 0.18);
      const rMain = p.swingWide ? 66 : 50;
      const arcHalf = p.swingWide ? 0.86 : 0.68;
      g.strokeStyle = p.swingWide ? ("rgba(255, 232, 118, " + (alpha * 0.95) + ")") : ("rgba(220, 245, 255, " + (alpha * 0.9) + ")");
      g.lineWidth = p.swingWide ? 9 : 6;
      g.beginPath(); g.arc(0, 0, rMain, -arcHalf, arcHalf); g.stroke();
      g.strokeStyle = "rgba(240, 194, 89, " + (alpha * 0.75) + ")";
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, rMain - 8, -arcHalf * 0.85, arcHalf * 0.85); g.stroke();
      g.restore();
    }

    // 무사 검심 충전 오라 / 포수 은탄 표시 / 호신부 1회 결계 / 선공의 기세 / 광풍 부채
    if (p.swordSoulReady) {
      g.strokeStyle = "rgba(255, 226, 106, 0.85)";
      g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, 22 + Math.sin(time * 10) * 2, 0, Math.PI * 2); g.stroke();
    }
    if (p.penanceReady) {
      g.save();
      g.strokeStyle = "rgba(255, 198, 72, 0.92)";
      g.lineWidth = 2.5;
      g.setLineDash([5, 4]);
      g.beginPath(); g.arc(p.x, p.y, 26 + Math.sin(time * 12) * 2, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.font = "900 10px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffe26a";
      g.fillText("★역전+35%", p.x, p.y - 36);
      g.restore();
    }
    if (p.classId === "gunner" && p.isFocused) {
      g.strokeStyle = "rgba(255, 226, 106, 0.75)";
      g.lineWidth = 2;
      g.beginPath(); g.ellipse(p.x, p.y + 15, 19, 7, 0, 0, Math.PI * 2); g.stroke();
    }
    if (p.wardCharges > 0) {
      g.save();
      g.strokeStyle = "rgba(89, 217, 155, 0.85)";
      g.lineWidth = 2.5;
      g.setLineDash([7, 5]);
      g.beginPath(); g.arc(p.x, p.y, 27, time * 2, time * 2 + Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.restore();
    }
    if (p.vanguardTimer > 0 || p.galeTimer > 0) {
      g.strokeStyle = p.galeTimer > 0 ? "rgba(255, 226, 106, 0.7)" : "rgba(124, 242, 200, 0.7)";
      g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y + 10, 19 + Math.sin(time * 14) * 2, 0, Math.PI * 2); g.stroke();
    }

    if (p.genbuInvuln > 0) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(time * 2.4);
      g.strokeStyle = "#59d99b";
      g.lineWidth = 2.5;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k;
        if (k === 0) g.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
        else g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26);
      }
      g.closePath();
      g.stroke();
      g.restore();
    }

    if (p.poisonTimer > 0) {
      g.fillStyle = "rgba(168, 85, 247, 0.55)";
      g.beginPath();
      g.arc(p.x + Math.sin(time * 9) * 14, p.y - 16 + Math.cos(time * 7) * 5, 3.5, 0, Math.PI * 2);
      g.fill();
    }

    if (p.hasteTimer > 0) {
      g.strokeStyle = "rgba(103, 214, 255, 0.65)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 24 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
      g.stroke();
    }

    // v2.1 피격 방향 표시 (Damage Indicator — 등 뒤/화면 밖 공격 방향 즉시 표시)
    if (state.dmgIndicators && state.dmgIndicators.length > 0) {
      for (let di = 0; di < state.dmgIndicators.length; di++) {
        const ind = state.dmgIndicators[di];
        const alpha = Math.max(0, ind.life / ind.maxLife);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(ind.angle);
        g.strokeStyle = "rgba(255, 58, 78, " + (alpha * 0.92) + ")";
        g.lineWidth = 4.5;
        g.beginPath();
        g.arc(0, 0, 38, -0.44, 0.44);
        g.stroke();
        g.fillStyle = "rgba(255, 110, 125, " + (alpha * 0.95) + ")";
        g.beginPath();
        g.moveTo(47, 0);
        g.lineTo(39, -6);
        g.lineTo(39, 6);
        g.closePath();
        g.fill();
        g.restore();
      }
    }

    if (p.classId === "gunner" && p.reloading) {
      const bw = 54;
      const bx = p.x - bw / 2;
      const by = p.y - 34;
      const ratio = Math.min(1, p.reloadElapsed / Math.max(0.1, BES.Entities.getEffectiveReloadTime(p)));
      g.fillStyle = "rgba(10, 10, 16, 0.88)";
      g.fillRect(bx - 1, by - 1, bw + 2, 9);
      g.fillStyle = "#f0c259";
      g.fillRect(bx + bw * 0.50, by, bw * 0.26, 7);
      g.fillStyle = "#ffffff";
      g.fillRect(bx + bw * ratio - 1.5, by - 2, 3, 11);
    }

    // v1.2.4 플레이 중심(캐릭터 발밑) 초슬림 체력바 + 대시 충전바
    if (state.scene === "indoor") {
      const bw = 38;
      const bx = p.x - bw / 2;
      const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
      const byHp = p.y + 21;
      g.save();
      g.globalAlpha = hpRatio < 0.999 ? 0.92 : 0.34;
      g.fillStyle = "rgba(10, 10, 18, 0.85)";
      g.fillRect(bx - 1, byHp - 1, bw + 2, 6);
      g.fillStyle = hpRatio <= 0.3 ? "#ff4d5a" : (hpRatio <= 0.6 ? "#f5b841" : "#59d99b");
      g.fillRect(bx, byHp, bw * hpRatio, 4);
      g.restore();

      if (p.dashCd > 0) {
        const byDash = p.y + 27;
        const dRatio = Math.max(0, Math.min(1, 1 - p.dashCd / Math.max(0.1, p.dashMaxCd || 1.5)));
        g.fillStyle = "rgba(10, 14, 22, 0.82)";
        g.fillRect(bx - 1, byDash - 1, bw + 2, 5);
        g.fillStyle = "#56c2ff";
        g.fillRect(bx, byDash, bw * dRatio, 3);
      }
    }

    // v1.2.4 캐릭터 머리 위 직업 핵심 게이지 (포수: 탄환 핍/게이지 · 무사: 검심 5칸)
    if (state.scene === "indoor") {
      if (p.classId === "gunner" && !p.reloading) {
        const mag = BES.Entities.getEffectiveMagSize(p) || 8;
        const sy = p.y - 31;
        if (mag <= 12) {
          const pw = 4, gap = 2;
          const totalW = mag * pw + (mag - 1) * gap;
          const sx = p.x - totalW / 2;
          for (let bi = 0; bi < mag; bi++) {
            const filled = bi < p.ammo;
            const isSil = filled && bi >= Math.max(0, p.ammo - (p.silverBullets || 0));
            g.fillStyle = !filled ? "rgba(255,255,255,0.16)" : (isSil ? "#8ae8ff" : "#ffe26a");
            g.fillRect(sx + bi * (pw + gap), sy, pw, 5);
          }
        } else {
          // 탄창 13발 이상은 콤팩트 바 + 숫자
          const bw = 42, sx = p.x - bw / 2;
          g.fillStyle = "rgba(10, 10, 18, 0.82)";
          g.fillRect(sx - 1, sy - 1, bw + 2, 6);
          g.fillStyle = p.silverBullets > 0 ? "#8ae8ff" : "#ffe26a";
          g.fillRect(sx, sy, bw * Math.max(0, Math.min(1, p.ammo / mag)), 4);
        }
        if (p.ammo <= 0 && p.galeTimer <= 0) {
          g.font = "900 10px 'Malgun Gothic', sans-serif";
          g.textAlign = "center";
          g.fillStyle = "#ff6b6b";
          g.fillText("장전 [R]", p.x, sy - 3);
        }
      } else if (p.classId === "monk") {
        // 파계승 법력 4칸 세그먼트
        const pw = 7, gap = 2;
        const totalW = 4 * pw + 3 * gap;
        const sx = p.x - totalW / 2;
        const sy = p.y - 30;
        for (let si = 0; si < 4; si++) {
          const lit = p.monkKarmaReady || (si < (p.monkKarmaCount || 0));
          g.fillStyle = p.monkKarmaReady ? "#ffe26a" : (lit ? "#ffae42" : "rgba(255,255,255,0.18)");
          g.fillRect(sx + si * (pw + gap), sy, pw, 4);
        }
      } else if (p.classId === "warrior") {
        // 무사 검심 5칸 세그먼트
        const pw = 6, gap = 2;
        const totalW = 5 * pw + 4 * gap;
        const sx = p.x - totalW / 2;
        const sy = p.y - 30;
        for (let si = 0; si < 5; si++) {
          const lit = p.swordSoulReady || (si < p.swordSoulCount);
          g.fillStyle = p.swordSoulReady ? "#ffe26a" : (lit ? "#7cf2c8" : "rgba(255,255,255,0.18)");
          g.fillRect(sx + si * (pw + gap), sy, pw, 4);
        }
      }
    }
    drawQuickPingBubble(g, p);
  }

  function drawHazardsAndProjectiles(g, state, time) {
    for (let i = 0; i < state.hazards.length; i++) {
      const hz = state.hazards[i];
      if (hz.kind === "hex") {
        const prog = Math.max(0, Math.min(1, 1 - hz.delay / hz.maxDelay));
        g.save();
        g.translate(hz.x, hz.y);
        g.strokeStyle = prog > 0.78 ? "#ff4d94" : "#f26bc7";
        g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, hz.r, 0, Math.PI * 2); g.stroke();
        // 내부 회전 방진 마름모 문양
        g.save();
        g.rotate(time * 2.2);
        g.strokeStyle = "rgba(255, 165, 225, 0.55)";
        g.lineWidth = 1.4;
        const dr = hz.r * 0.68;
        g.strokeRect(-dr * 0.7, -dr * 0.7, dr * 1.4, dr * 1.4);
        g.restore();
        g.fillStyle = "rgba(242, 107, 199, " + (0.14 + prog * 0.36) + ")";
        g.beginPath(); g.arc(0, 0, hz.r * prog, 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (hz.kind === "bossCross") {
        const prog = Math.max(0, Math.min(1, 1 - hz.delay / hz.maxDelay));
        const A = state.building.arena;
        const hw = hz.halfW;
        g.save();
        g.fillStyle = "rgba(255, 48, 78, " + (0.12 + prog * 0.32) + ")";
        g.fillRect(A.left, hz.y - hw * prog, A.right - A.left, hw * 2 * prog);
        g.fillRect(hz.x - hw * prog, A.top, hw * 2 * prog, A.bottom - A.top);
        g.strokeStyle = prog > 0.75 ? "#ffe26a" : "rgba(255, 72, 96, 0.85)";
        g.lineWidth = 2;
        g.setLineDash([10, 6]);
        g.strokeRect(A.left, hz.y - hw, A.right - A.left, hw * 2);
        g.strokeRect(hz.x - hw, A.top, hw * 2, A.bottom - A.top);
        g.setLineDash([]);
        g.restore();
      } else if (hz.kind === "bossRing") {
        const prog = Math.max(0, Math.min(1, 1 - hz.delay / hz.maxDelay));
        g.save();
        g.translate(hz.x, hz.y);
        g.strokeStyle = prog > 0.75 ? "#ffe26a" : "#ff4d6d";
        g.lineWidth = 2.6;
        g.setLineDash([8, 5]);
        g.beginPath(); g.arc(0, 0, hz.r, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        g.fillStyle = "rgba(255, 48, 78, " + (0.14 + prog * 0.36) + ")";
        g.beginPath(); g.arc(0, 0, hz.r * prog, 0, Math.PI * 2); g.fill();
        g.restore();
      } else {
        g.fillStyle = "rgba(100, 210, 80, 0.28)";
        g.beginPath(); g.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(166, 255, 107, 0.65)";
        g.lineWidth = 1.5;
        g.stroke();
      }
    }

    for (let i = 0; i < state.projectiles.length; i++) {
      const pr = state.projectiles[i];
      if (pr.kind === "reflected") {
        g.strokeStyle = "rgba(124, 242, 200, 0.9)";
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(pr.x, pr.y); g.lineTo(pr.x - pr.vx * 0.035, pr.y - pr.vy * 0.035); g.stroke();
        g.fillStyle = "#ffe26a";
        g.beginPath(); g.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffffff";
        g.beginPath(); g.arc(pr.x, pr.y, pr.r * 0.45, 0, Math.PI * 2); g.fill();
      } else if (pr.kind === "bullet") {
        if (pr.silver) {
          g.strokeStyle = "rgba(195, 240, 255, 0.85)";
          g.lineWidth = 3;
          g.beginPath(); g.moveTo(pr.x, pr.y); g.lineTo(pr.x - pr.vx * 0.03, pr.y - pr.vy * 0.03); g.stroke();
          g.fillStyle = "#e6faff";
          g.beginPath(); g.arc(pr.x, pr.y, pr.r + 1, 0, Math.PI * 2); g.fill();
        } else {
          if (pr.ricochetCount > 0) {
            g.strokeStyle = pr.ricochetCount >= 2 ? "rgba(124, 242, 200, 0.92)" : "rgba(255, 226, 106, 0.92)";
            g.lineWidth = 3.5;
            g.beginPath(); g.moveTo(pr.x, pr.y); g.lineTo(pr.x - pr.vx * 0.038, pr.y - pr.vy * 0.038); g.stroke();
          } else if (pr.focused || pr.ricochetGun) {
            g.strokeStyle = pr.ricochetGun ? "rgba(255, 186, 72, 0.75)" : "rgba(255, 226, 106, 0.72)";
            g.lineWidth = 2.2;
            g.beginPath(); g.moveTo(pr.x, pr.y); g.lineTo(pr.x - pr.vx * 0.026, pr.y - pr.vy * 0.026); g.stroke();
          }
          g.fillStyle = pr.color || (pr.crit ? "#ffe26a" : "#fff1c2");
          g.beginPath(); g.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2); g.fill();
        }
      } else if (pr.kind === "swordWave") {
        g.save();
        g.translate(pr.x, pr.y);
        g.rotate(pr.angle || Math.atan2(pr.vy, pr.vx));
        g.strokeStyle = "#7cf2c8";
        g.lineWidth = 6;
        g.beginPath(); g.arc(-6, 0, 24, -0.95, 0.95); g.stroke();
        g.strokeStyle = "#fff5b8";
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(-3, 0, 22, -0.85, 0.85); g.stroke();
        g.restore();
      } else if (pr.kind === "talisman") {
        g.save();
        g.translate(pr.x, pr.y);
        g.rotate(time * 16);
        g.fillStyle = "#ffe26a"; g.fillRect(-6, -8, 12, 16);
        g.fillStyle = "#d92b2b"; g.fillRect(-2, -5, 4, 10);
        g.restore();
      } else {
        const nCol = pr.color || "#ff4d94";
        g.fillStyle = "rgba(18, 4, 22, 0.82)";
        g.beginPath(); g.arc(pr.x, pr.y, pr.r + 3.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = nCol;
        g.beginPath(); g.arc(pr.x, pr.y, pr.r + 1.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffffff";
        g.beginPath(); g.arc(pr.x, pr.y, pr.r * 0.58, 0, Math.PI * 2); g.fill();
      }
    }
  }

  // 벽·기둥 타격 시 중앙 핵심까지 번지는 검붉은 혈맥 파동 (건물 = 살아있는 악령 덩어리!)
  function drawVeinPulses(g, pulses) {
    for (let i = 0; i < pulses.length; i++) {
      const vp = pulses[i];
      const r = Math.max(0, vp.life / vp.maxLife);
      const midX = (vp.x1 + vp.x2) / 2 + Math.sin(vp.x1 * 0.1) * 18;
      const midY = (vp.y1 + vp.y2) / 2 + Math.cos(vp.y1 * 0.1) * 18;
      g.save();
      g.globalAlpha = r * 0.85;
      g.strokeStyle = vp.color;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(vp.x1, vp.y1);
      g.quadraticCurveTo(midX, midY, vp.x2, vp.y2);
      g.stroke();
      g.strokeStyle = "#ffb8c6";
      g.lineWidth = 1.2;
      g.stroke();
      g.restore();
    }
  }

  function drawSummonPortals(g, portals, time) {
    for (let i = 0; i < portals.length; i++) {
      const pt = portals[i];
      const alpha = Math.max(0, pt.life / pt.maxLife);
      g.save();
      g.globalAlpha = alpha * 0.8;
      g.translate(pt.x, pt.y + 8);
      g.scale(1, 0.52);
      g.rotate(time * 3.5);
      g.strokeStyle = pt.color;
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(0, 0, pt.r * (1.2 - alpha * 0.3), 0, Math.PI * 2); g.stroke();
      g.restore();
    }
  }

  function drawAscensions(g, ascensions, time) {
    for (let i = 0; i < ascensions.length; i++) {
      const as = ascensions[i];
      const ratio = Math.max(0, as.life / as.maxLife);
      g.save();
      g.globalAlpha = ratio;
      const beamH = 42 * (1.2 - ratio * 0.4);
      const grad = g.createLinearGradient(as.x, as.y - beamH, as.x, as.y + 18);
      grad.addColorStop(0, "rgba(255, 240, 170, 0)");
      grad.addColorStop(0.5, as.color);
      grad.addColorStop(1, "rgba(255, 240, 170, 0)");
      g.fillStyle = grad;
      g.fillRect(as.x - 9 * as.scale, as.y - beamH, 18 * as.scale, beamH + 18);
      const sw = Math.sin(time * 12 + i) * 3;
      g.fillStyle = "#fff9d6";
      g.beginPath();
      g.moveTo(as.x + sw, as.y - 12);
      g.lineTo(as.x + sw + 7, as.y - 2);
      g.lineTo(as.x + sw, as.y + 8);
      g.lineTo(as.x + sw - 7, as.y - 2);
      g.closePath();
      g.fill();
      g.restore();
    }
  }

  function drawCritSparks(g, sparks) {
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const r = Math.max(0, sp.life / sp.maxLife);
      const len = 18 + (1 - r) * 12;
      g.save();
      g.globalAlpha = r;
      g.translate(sp.x, sp.y);
      g.strokeStyle = sp.color;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(-len, 0); g.lineTo(len, 0);
      g.moveTo(0, -len); g.lineTo(0, len);
      g.stroke();
      g.fillStyle = "#ffffff"; g.fillRect(-3, -3, 6, 6);
      g.restore();
    }
  }

  // 컨셉별 동적 어둠 마스크 (암흑의 장막: 플레이어·화톳불·핵심 주변만 밝게 뚫림!)
  function drawDarknessOverlay(ctx, state, cam) {
    const b = state.building;
    if (!b || !b.concept || b.concept.darknessAlpha <= 0.05) return;
    const con = b.concept;
    const dw = darkCanvas.width;
    const dh = darkCanvas.height;
    const ds = DARK_SCALE;

    darkCtx.clearRect(0, 0, dw, dh);
    darkCtx.globalCompositeOperation = "source-over";
    darkCtx.fillStyle = "rgba(5, 8, 16, " + con.darknessAlpha + ")";
    darkCtx.fillRect(0, 0, dw, dh);

    darkCtx.globalCompositeOperation = "destination-out";

    function punchLight(wx, wy, rad) {
      const sx = (wx - cam.x) * ds;
      const sy = (wy - cam.y) * ds;
      const sr = rad * ds;
      if (sx + sr < 0 || sx - sr > dw || sy + sr < 0 || sy - sr > dh) return;
      const lg = darkCtx.createRadialGradient(sx, sy, sr * 0.18, sx, sy, sr);
      lg.addColorStop(0, "rgba(0,0,0,1)");
      lg.addColorStop(0.7, "rgba(0,0,0,0.65)");
      lg.addColorStop(1, "rgba(0,0,0,0)");
      darkCtx.fillStyle = lg;
      darkCtx.beginPath();
      darkCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      darkCtx.fill();
    }

    if (state.player) punchLight(state.player.x, state.player.y, con.visionRadius * (state.player.visionBonusMult || 1.0));
    punchLight(b.core.cx, b.core.cy, con.coreRadius);
    for (let i = 0; i < b.braziers.length; i++) {
      punchLight(b.braziers[i].x, b.braziers[i].y, con.brazierRadius);
    }
    if (b.southDoor) {
      punchLight(b.southDoor.x + b.southDoor.w / 2, b.arena.bottom - 10, 145);
    }

    darkCtx.globalCompositeOperation = "source-over";
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(darkCanvas, 0, 0, C.WIDTH, C.HEIGHT);
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  // 근접 인질 돌진 예고선 (바닥 붉은 점선 궤적 + 목표 표시 → 정교한 닷지 지원!)
  function drawLungeTelegraphs(g, hostages) {
    for (let i = 0; i < hostages.length; i++) {
      const h = hostages[i];
      if (h.lungePhase !== "windup") continue;
      const prog = 1 - Math.max(0, h.lungeTimer / Math.max(0.1, h.lungeMaxWindup || BES.CONFIG.SCALING.meleeLungeWindup));
      g.save();
      g.strokeStyle = "rgba(255, 76, 76, " + (0.45 + prog * 0.45) + ")";
      g.lineWidth = 3;
      g.setLineDash([7, 5]);
      g.beginPath();
      g.moveTo(h.x, h.y + 4);
      g.lineTo(h.lungeTargetX, h.lungeTargetY + 4);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = "rgba(255, 76, 76, " + (0.22 + prog * 0.35) + ")";
      g.beginPath();
      g.arc(h.lungeTargetX, h.lungeTargetY + 4, 14, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }

  // 성불부적 보유 시 타겟팅 가이드 사각형(모서리 괄호 + 회전 마름모) 표시 — PC/모바일 공용
  function drawTalismanHighlight(g, state, time) {
    const p = state.player;
    if (!p || p.talismans <= 0 || state.mode !== "playing") return;
    const inp = BES.Input.getState();
    let best = null;

    // v2.8.1 모바일 부적 드래그 조준선 (브롤스타즈 방식)
    if (inp && inp.talismanAiming) {
      const ang = inp.talismanAimAngle;
      const pwr = inp.talismanAimPower || 0;
      const isDrag = pwr >= 0.25;
      g.save();
      if (isDrag) {
        const len = 320;
        const ex = p.x + Math.cos(ang) * len;
        const ey = p.y + Math.sin(ang) * len;
        // 넓은 반투명 궤적 리본
        g.strokeStyle = "rgba(255, 226, 106, 0.22)";
        g.lineWidth = 16;
        g.lineCap = "round";
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ex, ey); g.stroke();
        // 중앙 점선 조준선
        g.strokeStyle = "#ffe26a";
        g.lineWidth = 3;
        g.setLineDash([10, 7]);
        g.lineDashOffset = -time * 48;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ex, ey); g.stroke();
        g.setLineDash([]);
        // 끝 화살촉
        g.save();
        g.translate(ex, ey);
        g.rotate(ang);
        g.fillStyle = "#ffe26a";
        g.beginPath(); g.moveTo(10, 0); g.lineTo(-8, -7); g.lineTo(-4, 0); g.lineTo(-8, 7); g.closePath(); g.fill();
        g.restore();

        // 조준선 위 가장 가까운 인질 하이라이트
        let bestLineD = Infinity;
        const ux = Math.cos(ang), uy = Math.sin(ang);
        for (let i = 0; i < state.hostages.length; i++) {
          const h = state.hostages[i];
          const vx = h.x - p.x, vy = h.y - p.y;
          const proj = vx * ux + vy * uy;
          if (proj < 14 || proj > len + 24) continue;
          const perp = Math.abs(vx * (-uy) + vy * ux);
          if (perp <= h.r + 22 && proj < bestLineD) {
            bestLineD = proj;
            best = h;
          }
        }
      } else {
        g.strokeStyle = "rgba(255, 226, 106, 0.55)";
        g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y, 40 + Math.sin(time * 10) * 3, 0, Math.PI * 2); g.stroke();
        g.font = "800 11px 'Malgun Gothic', sans-serif";
        g.textAlign = "center";
        g.strokeStyle = "#0a0810"; g.lineWidth = 3;
        g.strokeText("당겨서 조준 · 떼면 투척", p.x, p.y - 46);
        g.fillStyle = "#ffe26a";
        g.fillText("당겨서 조준 · 떼면 투척", p.x, p.y - 46);
      }
      g.restore();
    } else if (state.hostages.length === 0) {
      return;
    } else if (inp && inp.usingMouse && !inp.touchMode) {
      const wp = BES.Camera.screenToWorld(inp.mouseScreenX, inp.mouseScreenY);
      let bestD = 110;
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        const d = Math.hypot(h.x - wp.x, h.y - wp.y);
        if (d < bestD) { bestD = d; best = h; }
      }
    } else if (state.isMobileMode || (inp && inp.touchMode)) {
      best = (BES.Entities && BES.Entities.pickSmartTalismanTarget)
        ? BES.Entities.pickSmartTalismanTarget(state, p)
        : null;
    }
    if (!best) return;

    const pulse = 1 + Math.sin(time * 7) * 0.08;
    const s = 22 * best.scale * pulse;
    const c = 8;
    g.save();
    g.translate(best.x, best.y);

    // 1) 선명한 금빛 사각형 타겟팅 가이드 (모서리 괄호)
    g.strokeStyle = "#ffe26a";
    g.lineWidth = 2.4;
    g.beginPath();
    // 좌상
    g.moveTo(-s, -s + c); g.lineTo(-s, -s); g.lineTo(-s + c, -s);
    // 우상
    g.moveTo(s - c, -s); g.lineTo(s, -s); g.lineTo(s, -s + c);
    // 우하
    g.moveTo(s, s - c); g.lineTo(s, s); g.lineTo(s - c, s);
    // 좌하
    g.moveTo(-s + c, s); g.lineTo(-s, s); g.lineTo(-s, s - c);
    g.stroke();

    // 2) 안쪽 회전 성불 마름모
    g.rotate(time * 2.6);
    g.strokeStyle = "rgba(89, 217, 155, 0.78)";
    g.lineWidth = 1.6;
    const r = 16 * best.scale;
    g.beginPath();
    g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0);
    g.closePath();
    g.stroke();
    g.restore();
  }

  // 3채 봉인 기둥 ↔ 중앙 악령핵 결계 사슬선 + 인질 4명↑ 음기 방패 실선
  function drawSealBarrierChains(g, b, state, time) {
    if (!b) return;
    const grace = C.SCALING.hostageShieldGraceCount || 3;
    if (b.bossGimmick !== "mirror_room" && state && state.hostages && state.hostages.length > grace) {
      g.save();
      g.strokeStyle = "rgba(184, 125, 255, 0.34)";
      g.lineWidth = 1.6;
      g.setLineDash([5, 5]);
      g.lineDashOffset = -time * 28;
      for (let hi = grace; hi < state.hostages.length; hi++) {
        const hh = state.hostages[hi];
        if (hh.role === "lucky") continue;
        g.beginPath();
        g.moveTo(hh.x, hh.y);
        g.lineTo(b.core.cx, b.core.cy);
        g.stroke();
      }
      g.setLineDash([]);
      g.restore();
    }
    if (b.bossGimmick !== "seal_pillars" && b.bossSubGimmick !== "seal_pillars") return;
    g.save();
    for (let i = 0; i < b.pillars.length; i++) {
      const pl = b.pillars[i];
      if (!pl.sealPillar || pl.sealBroken) continue;
      const px = pl.x + pl.w / 2;
      const py = pl.y + pl.h * 0.45;
      g.strokeStyle = "rgba(212, 140, 255, " + (0.55 + Math.sin(time * 8 + i) * 0.22) + ")";
      g.lineWidth = 3.2;
      g.setLineDash([10, 6]);
      g.lineDashOffset = -time * 42;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(b.core.cx, b.core.cy);
      g.stroke();
    }
    g.setLineDash([]);
    g.restore();
  }

  // 오폭 위험 사선/범위 내 인질 발밑 붉은 경고 링
  function drawHostageDangerRings(g, state, time) {
    const p = state.player;
    if (!p || state.scene !== "indoor" || state.hostages.length === 0) return;
    if (p.classId === "monk") return;
    if (p.classId === "gunner" && p.silverBullets > 0) return;
    const ax = Math.cos(p.aimAngle), ay = Math.sin(p.aimAngle);
    const pulse = 0.55 + Math.abs(Math.sin(time * 10)) * 0.4;
    g.save();
    g.strokeStyle = "rgba(255, 59, 92, " + pulse + ")";
    g.lineWidth = 2.4;
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      const dx = h.x - p.x, dy = h.y - p.y;
      let inDanger = false;
      if (p.classId === "warrior") {
        if (Math.hypot(dx, dy) <= 86 + h.r) {
          let da = Math.atan2(dy, dx) - p.aimAngle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          if (Math.abs(da) <= 0.72) inDanger = true;
        }
      } else {
        const proj = dx * ax + dy * ay;
        if (proj > 0 && proj < 460 && Math.abs(dx * ay - dy * ax) <= h.r + 7) inDanger = true;
      }
      if (inDanger) {
        g.beginPath();
        g.ellipse(h.x, h.y + 14 * h.scale, 18 * h.scale, 8 * h.scale, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.restore();
  }

  // 무피격 기세(연격) 화면 뱃지 (우측 미니맵 아래 깔끔하게 표시)
  function drawComboBadge(g, state) {
    if (state.scene !== "indoor" || state.combo < 5) return;
    const mult = BES.Entities.getComboMult(state.combo);
    const x = C.WIDTH - 16;
    const hasMap = !!(state.relics && state.relics.fengshui_map > 0);
    const y = hasMap ? 198 : 82;
    g.save();
    g.textAlign = "right";
    g.font = "900 18px 'Malgun Gothic', sans-serif";
    g.strokeStyle = "#0a0810";
    g.lineWidth = 4;
    const txt = state.combo + " 연격";
    g.strokeText(txt, x, y);
    g.fillStyle = state.combo >= 25 ? "#ffe26a" : "#7cf2c8";
    g.fillText(txt, x, y);

    g.font = "bold 11px 'Malgun Gothic', sans-serif";
    const sub = mult > 1 ? ("무피격 기세 · 공적 ×" + mult.toFixed(2).replace(/0$/, "")) : "무피격 기세 유지 중";
    g.strokeText(sub, x, y + 16);
    g.fillStyle = "#e8dec6";
    g.fillText(sub, x, y + 16);
    g.restore();
  }

  function drawExorciseComboHud(g, state) {
    if (state.scene !== "indoor" || !state.player) return;
    const p = state.player;
    const x = C.WIDTH - 16;
    const hasMap = !!(state.relics && state.relics.fengshui_map > 0);
    const y = hasMap ? 236 : 120;
    g.save();
    g.textAlign = "right";
    if (p.feverTimer > 0) {
      g.font = "900 16px 'Malgun Gothic', sans-serif";
      g.strokeStyle = "#120a04"; g.lineWidth = 4;
      const t = "🔥 피버 " + p.feverTimer.toFixed(1) + "s";
      g.strokeText(t, x, y); g.fillStyle = "#ffe26a"; g.fillText(t, x, y);
      const bw = 110;
      g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(x - bw, y + 5, bw, 5);
      g.fillStyle = "#ffe26a"; g.fillRect(x - bw, y + 5, bw * Math.min(1, p.feverTimer / 6.0), 5);
    } else if (p.exorciseCombo > 0) {
      g.font = "900 14px 'Malgun Gothic', sans-serif";
      g.strokeStyle = "#0a0810"; g.lineWidth = 3.5;
      const t = p.exorciseCombo + "연 성불";
      g.strokeText(t, x, y); g.fillStyle = "#59d99b"; g.fillText(t, x, y);
      const bw = 96;
      g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(x - bw, y + 4, bw, 4);
      g.fillStyle = "#59d99b"; g.fillRect(x - bw, y + 4, bw * Math.min(1, p.exorciseComboTimer / 5.0), 4);
    }
    g.restore();
  }

  function isHostageInLineOfFire(state) {
    const p = state.player;
    if (!p || state.scene !== "indoor" || state.hostages.length === 0) return false;
    if (p.classId === "monk") return false; // 파계승은 인질 타격 성불 전담 (오폭 없음)
    if (p.classId === "gunner" && p.silverBullets > 0) return false; // 퇴마 은탄은 인질 관통
    const ax = Math.cos(p.aimAngle), ay = Math.sin(p.aimAngle);
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      const dx = h.x - p.x, dy = h.y - p.y;
      const d = Math.hypot(dx, dy);
      if (p.classId === "warrior") {
        if (d <= 86 + h.r) {
          let da = Math.atan2(dy, dx) - p.aimAngle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          if (Math.abs(da) <= 0.72) return true;
        }
      } else {
        const proj = dx * ax + dy * ay;
        if (proj > 0 && proj < 460) {
          const perp = Math.abs(dx * ay - dy * ax);
          if (perp <= h.r + 7) return true;
        }
      }
    }
    return false;
  }

  function drawReticle(g, state) {
    if (state.mode !== "playing" || !state.player) return;
    const inp = BES.Input.getState();
    if (!inp || !inp.usingMouse || inp.touchMode) return;
    const mx = inp.mouseScreenX;
    const my = inp.mouseScreenY;
    const hasTal = state.player.talismans > 0;
    const ffWarn = isHostageInLineOfFire(state);
    const focused = state.player.classId === "gunner" && state.player.isFocused;
    const rad = ffWarn ? 11 : (focused ? 6.5 : 9);
    const arm = focused ? 11 : 14;
    g.save();
    g.translate(mx, my);
    g.strokeStyle = ffWarn ? "#ff3b5c" : (focused ? "#ffe26a" : (hasTal ? "rgba(240, 194, 89, 0.85)" : "rgba(220, 225, 240, 0.65)"));
    g.lineWidth = (ffWarn || focused) ? 2.3 : 1.6;
    g.beginPath(); g.arc(0, 0, rad, 0, Math.PI * 2); g.stroke();
    if (focused && !ffWarn) {
      g.strokeStyle = "rgba(255, 226, 106, 0.45)";
      g.lineWidth = 1.2;
      g.beginPath(); g.arc(0, 0, 11.5, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath();
    g.moveTo(-arm, 0); g.lineTo(-4, 0);
    g.moveTo(4, 0); g.lineTo(arm, 0);
    g.moveTo(0, -arm); g.lineTo(0, -4);
    g.moveTo(0, 4); g.lineTo(0, arm);
    g.stroke();
    if (ffWarn) {
      g.font = "900 11px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ff5c77";
      g.fillText("⚠ 오폭주의", 0, -16);
    } else if (focused) {
      g.font = "900 10px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.fillStyle = "#ffe26a";
      g.fillText("집중", 0, -15);
    } else if (hasTal) {
      g.fillStyle = "#59d99b"; g.fillRect(-1.5, -1.5, 3, 3);
    }
    // v1.2.4 플레이 중심 조준선 마이크로 HUD (우측: 부적 · 하단: 잔탄/검심 + 대시 바)
    const p = state.player;
    if (state.scene === "indoor") {
      // 우측: 노란 부적 사각 아이콘 + 숫자 (한자 제거)
      g.fillStyle = p.talismans > 0 ? "#ffe26a" : "#444252";
      g.fillRect(15, -5, 7, 10);
      g.fillStyle = p.talismans > 0 ? "#c92b2b" : "#777485";
      g.fillRect(18, -3, 1.5, 6);
      g.font = "900 10.5px 'Consolas', 'Malgun Gothic', sans-serif";
      g.textAlign = "left";
      g.fillStyle = p.talismans > 0 ? "#ffe999" : "rgba(255, 110, 120, 0.8)";
      g.fillText(String(p.talismans), 24, 4);

      // 하단: 포수 잔탄 / 무사 검심
      g.textAlign = "center";
      if (p.classId === "gunner") {
        const effMag = BES.Entities.getEffectiveMagSize(p) || 8;
        const ammoTxt = p.reloading ? "장전중" : (p.ammo <= 0 && p.galeTimer <= 0 ? "탄없음[R]" : (p.ammo + "/" + effMag));
        g.fillStyle = p.reloading ? "#ffe26a" : (p.ammo <= 0 && p.galeTimer <= 0 ? "#ff5c5c" : (p.silverBullets > 0 ? "#8ae8ff" : "#fff1c2"));
        g.fillText(ammoTxt, 0, 22);
      } else if (p.swordSoulReady) {
        g.fillStyle = "#ffe26a";
        g.fillText("★검심", 0, 22);
      } else if (p.monkKarmaReady) {
        g.fillStyle = "#ffae42";
        g.fillText("★법력", 0, 22);
      }

      // 대시 쿨타임 바
      if (p.dashCd > 0) {
        const bw = 26;
        const by = (p.classId === "gunner" || p.swordSoulReady) ? 25 : 16;
        const dr = Math.max(0, Math.min(1, 1 - p.dashCd / Math.max(0.1, p.dashMaxCd || 1.5)));
        g.fillStyle = "rgba(8, 12, 20, 0.78)";
        g.fillRect(-bw / 2, by, bw, 3.5);
        g.fillStyle = "#67e8ff";
        g.fillRect(-bw / 2, by, bw * dr, 3.5);
      }
    }
    g.restore();
  }


  // v2.0 실시간 블룸(발광) & 바닥 반사광 가산 합성 레이어
  function drawBloomAndLighting(g, state, time, cam) {
    const b = state.building;
    if (!b) return;
    g.save();
    g.globalCompositeOperation = "lighter";

    // 1) 화톳불 바닥 반사광 (사전 베이킹 스프라이트 + 뷰포트 컬링)
    const brKey = b.conceptId === "miasma" ? "br_miasma" : (b.conceptId === "frenzy" ? "br_frenzy" : "br_norm");
    const brSpr = b.conceptId === "miasma"
      ? getGlowSprite(brKey, "rgba(110, 230, 95, 0.22)")
      : (b.conceptId === "frenzy"
        ? getGlowSprite(brKey, "rgba(255, 82, 56, 0.28)")
        : getGlowSprite(brKey, "rgba(255, 168, 68, 0.25)"));
    for (let i = 0; i < b.braziers.length; i++) {
      const br = b.braziers[i];
      if (!isInView(br.x, br.y + 4, 130, cam)) continue;
      const fl = 0.90 + Math.sin(time * 11 + i * 2.1) * 0.10;
      const rad = 118 * fl;
      g.drawImage(brSpr, br.x - rad, br.y + 4 - rad, rad * 2, rad * 2);
    }

    // 2) 중앙 악령핵 발광 반사
    const c = b.core;
    const coreRad = (b.eyeState === "open" ? 165 : ((b.corePhase || 1) >= 3 ? 150 : 120)) * (0.94 + Math.sin(time * 7) * 0.06);
    if (isInView(c.cx, c.cy, coreRad + 20, cam)) {
      const coreSpr = (b.eyeState === "open" || b.isolated)
        ? getGlowSprite("core_open", "rgba(255, 224, 106, 0.34)", "rgba(255, 82, 68, 0.14)")
        : getGlowSprite("core_norm", "rgba(235, 58, 72, 0.26)");
      g.drawImage(coreSpr, c.cx - coreRad, c.cy - coreRad, coreRad * 2, coreRad * 2);
    }

    // 3) 투사체 블룸 (사전 베이킹 스프라이트 + 뷰포트 컬링)
    for (let i = 0; i < state.projectiles.length; i++) {
      const pr = state.projectiles[i];
      if (!isInView(pr.x, pr.y, 48, cam)) continue;
      let spr, r = 24;
      if (pr.kind === "talisman") { spr = getGlowSprite("pr_tal", "rgba(255, 226, 106, 0.44)"); r = 28; }
      else if (pr.kind === "reflected") { spr = getGlowSprite("pr_ref", "rgba(124, 242, 200, 0.52)"); r = 34; }
      else if (pr.kind === "swordWave") { spr = getGlowSprite("pr_sw", "rgba(124, 242, 200, 0.48)"); r = 42; }
      else if (pr.kind === "bullet") {
        spr = pr.silver
          ? getGlowSprite("pr_silv", "rgba(140, 236, 255, 0.48)")
          : getGlowSprite("pr_bul", "rgba(255, 224, 130, 0.28)");
        r = pr.silver ? 28 : 18;
      } else {
        spr = getGlowSprite("pr_mag", "rgba(205, 115, 255, 0.32)"); r = 22;
      }
      g.drawImage(spr, pr.x - r, pr.y - r, r * 2, r * 2);
    }

    // 4) 바닥 드랍 아이템(부적·영혼석) 반사광 (사전 베이킹 + 뷰포트 컬링)
    const talGlow = getGlowSprite("dr_tal", "rgba(255, 226, 106, 0.30)");
    const soulGlow = getGlowSprite("dr_soul", "rgba(103, 214, 255, 0.34)");
    for (let i = 0; i < state.drops.length; i++) {
      const dr = state.drops[i];
      if (!isInView(dr.x, dr.y, 34, cam)) continue;
      const r = (dr.value || 1) > 1 ? 30 : 24;
      g.drawImage(dr.kind === "talisman" ? talGlow : soulGlow, dr.x - r, dr.y - r, r * 2, r * 2);
    }

    // 5) 주작·연쇄 광선 글로우
    for (let i = 0; i < state.beams.length; i++) {
      const bm = state.beams[i];
      g.globalAlpha = (bm.life / bm.maxLife) * 0.45;
      g.strokeStyle = bm.color;
      g.lineWidth = bm.width * 3.2;
      g.beginPath(); g.moveTo(bm.x1, bm.y1); g.lineTo(bm.x2, bm.y2); g.stroke();
    }

    g.restore();
  }
  // v2.0 6종 전각 테마별 고유 환경 공기감 (한지 조각·향 연기·대나무 잎·저주 불씨·음파 먼지)
  function drawThemeAtmosphere(g, b, time) {
    const A = b.arena;
    const w = A.right - A.left;
    const h = A.bottom - A.top;
    const dec = b.decor || "shoji";
    g.save();
    if (dec === "bookshelf") {
      // 옛 서원: 바람에 흩날리는 한지 조각
      for (let i = 0; i < 12; i++) {
        const px = A.left + ((i * 173 + time * 24 + Math.sin(time * 1.7 + i) * 30) % w);
        const py = A.top + ((i * 119 + time * 16) % h);
        g.save();
        g.translate(px, py);
        g.rotate(time * 1.4 + i);
        g.fillStyle = "rgba(232, 222, 198, 0.28)";
        g.fillRect(-3, -2, 6, 4);
        g.restore();
      }
    } else if (dec === "shrine") {
      // 단청 사당: 은은히 피어오르는 향 연기
      for (let i = 0; i < 10; i++) {
        const sx = A.left + ((i + 0.5) * w) / 10;
        const lift = (time * 22 + i * 37) % 140;
        g.fillStyle = "rgba(242, 232, 212, " + ((1 - lift / 140) * 0.16) + ")";
        g.beginPath();
        g.arc(sx + Math.sin(time * 2 + i) * 12, A.bottom - 30 - lift, 7 + lift * 0.08, 0, Math.PI * 2);
        g.fill();
      }
    } else if (dec === "screen") {
      // 기와 누각: 비취빛 대나무 잎
      for (let i = 0; i < 12; i++) {
        const lx = A.left + ((i * 151 + time * 30) % w);
        const ly = A.top + ((i * 97 + time * 20) % h);
        g.save();
        g.translate(lx, ly);
        g.rotate(Math.sin(time * 2 + i) * 0.8 + 0.5);
        g.fillStyle = "rgba(130, 232, 188, 0.26)";
        g.beginPath(); g.ellipse(0, 0, 5, 2, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    } else if (dec === "altar") {
      // 대악령전: 바닥에서 솟는 저주 불씨
      for (let i = 0; i < 14; i++) {
        const ax = A.left + ((i * 139 + Math.sin(time * 2 + i) * 20 + w) % w);
        const ay = A.bottom - ((time * 38 + i * 53) % h);
        g.fillStyle = i % 2 === 0 ? "rgba(255, 76, 118, 0.42)" : "rgba(255, 198, 92, 0.36)";
        g.fillRect(ax, ay, 2.5, 2.5);
      }
    } else if (dec === "bell") {
      // 폐종각: 은은한 금빛 음파 먼지
      for (let i = 0; i < 12; i++) {
        const bx = A.left + ((i * 163 + Math.cos(time * 1.4 + i) * 24 + w) % w);
        const by = A.top + ((i * 107 + Math.sin(time * 1.6 + i) * 18 + h) % h);
        g.fillStyle = "rgba(240, 208, 115, " + (0.18 + Math.sin(time * 3 + i) * 0.12) + ")";
        g.beginPath(); g.arc(bx, by, 2.2, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }

  // v2.0 타격감 색수차 후처리 (치명타·개안 약점·검기 반사·강화 봉인 해제 시 짧은 RGB 분리 충격)
  function drawChromaticPostFX(ctx, state) {
    if (!state.chromaTimer || state.chromaTimer <= 0) return;
    if (BES.Input && BES.Input.getState().touchMode) return;
    const ratio = Math.min(1, state.chromaTimer / 0.12);
    const off = Math.max(1.5, (state.chromaStrength || 3.5) * ratio);
    fxCtx.clearRect(0, 0, C.WIDTH, C.HEIGHT);
    fxCtx.drawImage(ctx.canvas, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.22 * ratio;
    ctx.drawImage(fxCanvas, -off, 0);
    ctx.drawImage(fxCanvas, off, 0);
    ctx.restore();
  }

  // ---------------------------------------------------------
  // 노지(야외) 장면 렌더링
  // ---------------------------------------------------------
  function drawOutdoorScene(ctx, state, time) {
    const out = state.outdoor;
    ctx.drawImage(BES.Sprites.getOutdoorBg(out), 0, 0);

    // 정문 문짝 (입장 전환 중 양쪽으로 열리는 애니메이션!)
    const dv = out.doorVisual;
    const openProg = state.scene === "entering" ? Math.min(1, state.enterAnim / 0.65) : 0;
    const halfW = dv.w / 2;

    // 문 안쪽 붉은 음기 발광
    const innerG = ctx.createRadialGradient(dv.x + halfW, dv.y + dv.h * 0.55, 6, dv.x + halfW, dv.y + dv.h * 0.55, 66);
    innerG.addColorStop(0, "rgba(255, 82, 72, " + (0.45 + openProg * 0.45) + ")");
    innerG.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = innerG;
    ctx.fillRect(dv.x - 24, dv.y - 10, dv.w + 48, dv.h + 30);

    // 좌/우 문짝
    const slide = Math.round(openProg * (halfW - 4));
    ctx.fillStyle = "#3a1b1f";
    ctx.fillRect(dv.x - slide, dv.y, halfW - 1, dv.h);
    ctx.fillRect(dv.x + halfW + 1 + slide, dv.y, halfW - 1, dv.h);
    ctx.strokeStyle = "#c99d47";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(dv.x - slide + 2, dv.y + 2, halfW - 5, dv.h - 4);
    ctx.strokeRect(dv.x + halfW + 3 + slide, dv.y + 2, halfW - 5, dv.h - 4);
    // 문고리
    ctx.fillStyle = "#f0c259";
    ctx.fillRect(dv.x + halfW - 8 - slide, dv.y + Math.round(dv.h * 0.52), 4, 6);
    ctx.fillRect(dv.x + halfW + 4 + slide, dv.y + Math.round(dv.h * 0.52), 4, 6);

    // 바닥 입장 안내 화살표 & 빛나는 문턱
    if (state.mode === "playing" && state.scene === "outdoor") {
      const bob = Math.sin(time * 5.5) * 5;
      const cx = dv.x + halfW;
      const ay = dv.y + dv.h + 24 + bob;
      ctx.save();
      ctx.fillStyle = "rgba(240, 194, 89, 0.22)";
      ctx.beginPath();
      ctx.ellipse(cx, dv.y + dv.h + 6, 46, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe26a";
      ctx.beginPath();
      ctx.moveTo(cx, ay - 14);
      ctx.lineTo(cx - 12, ay);
      ctx.lineTo(cx + 12, ay);
      ctx.closePath();
      ctx.fill();
      ctx.font = "900 14px 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#0a0810";
      ctx.lineWidth = 4;
      ctx.strokeText("▲ 정문으로 걸어 들어가 퇴마 개시", cx, ay + 20);
      ctx.fillStyle = "#ffe999";
      ctx.fillText("▲ 정문으로 걸어 들어가 퇴마 개시", cx, ay + 20);
      ctx.restore();
    }

    // 노지 위 플레이어
    if (state.player) drawPlayer(ctx, state, time);

    // 떠다니는 밤숲 도깨비불
    for (let i = 0; i < 16; i++) {
      const w = wisps[i];
      const wx = (w.x + time * w.spd * 0.45 + Math.sin(time + w.phase) * 24) % C.WIDTH;
      const wy = (w.y - time * w.spd * 0.35 + C.HEIGHT * 4) % C.HEIGHT;
      ctx.fillStyle = w.col;
      ctx.globalAlpha = 0.28 + Math.sin(time * 3 + w.phase) * 0.15;
      ctx.fillRect(wx, wy, w.r, w.r);
    }
    ctx.globalAlpha = 1;

    // 문 열림 암전 전환 효과
    if (state.scene === "entering") {
      const fade = Math.max(0, (state.enterAnim - 0.35) / 0.35);
      if (fade > 0) {
        ctx.fillStyle = "rgba(5, 6, 12, " + Math.min(1, fade) + ")";
        ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
      }
    }
  }

  // ---------------------------------------------------------
  // 건물 내부 전장 렌더링 (카메라 변환 + Y-Sorting + 3종 컨셉 연출 + 미니맵)
  // ---------------------------------------------------------
  // v2.8.0 압사 전각 수축 내벽 렌더링 (안전 구역 경계선 + 안쪽 화살표 + 밀어냄 플래시)
  function drawCrushingWalls(g, b, time) {
    if (!b || !b.crushing || !b.crushing.active || !b.baseArena) return;
    const B = b.baseArena;
    const A = b.arena;
    const cr = b.crushing;
    const pushed = (cr.pushFlash || 0) > 0;
    g.save();
    g.fillStyle = pushed ? "rgba(255, 226, 106, 0.24)" : "rgba(42, 8, 18, 0.78)";
    if (A.top > B.top) g.fillRect(B.left, B.top, B.right - B.left, A.top - B.top);
    if (A.bottom < B.bottom) g.fillRect(B.left, A.bottom, B.right - B.left, B.bottom - A.bottom);
    if (A.left > B.left) g.fillRect(B.left, A.top, A.left - B.left, A.bottom - A.top);
    if (A.right < B.right) g.fillRect(A.right, A.top, B.right - A.right, A.bottom - A.top);

    const pulse = 0.65 + Math.sin(time * 8) * 0.35;
    g.strokeStyle = pushed ? "#ffe26a" : ("rgba(255, 68, 92, " + pulse.toFixed(2) + ")");
    g.lineWidth = 4;
    g.strokeRect(A.left, A.top, A.right - A.left, A.bottom - A.top);

    g.font = "900 13px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.fillStyle = pushed ? "#ffe26a" : "#ff6b85";
    g.strokeStyle = "#0a0810";
    g.lineWidth = 3;
    const midX = (A.left + A.right) * 0.5;
    const midY = (A.top + A.bottom) * 0.5;
    const warnTxt = pushed ? "🧱 벽 밀어냄!" : "▼ 압사 진행 중 (벽 타격으로 밀어내기) ▼";
    g.strokeText(warnTxt, midX, A.top + 18);
    g.fillText(warnTxt, midX, A.top + 18);
    g.fillText("▶", A.left + 12, midY);
    g.fillText("◀", A.right - 12, midY);
    g.restore();
  }

  // v2.8.0 기둥 간 저주 광선 (예고 점선 -> 붉은 고압 광선)
  function drawPillarBeams(g, b, time) {
    if (!b || !b.pillarBeams || b.pillarBeams.length === 0) return;
    g.save();
    for (let i = 0; i < b.pillarBeams.length; i++) {
      const bm = b.pillarBeams[i];
      if (bm.phase === "idle") continue;
      if (bm.phase === "warn") {
        const blink = 0.45 + Math.sin(time * 22) * 0.40;
        g.strokeStyle = "rgba(255, 82, 118, " + blink.toFixed(2) + ")";
        g.lineWidth = 3;
        g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(bm.x1, bm.y1); g.lineTo(bm.x2, bm.y2); g.stroke();
        g.setLineDash([]);
        g.fillStyle = "#ff5c77";
        g.beginPath(); g.arc(bm.x1, bm.y1, 7, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(bm.x2, bm.y2, 7, 0, Math.PI * 2); g.fill();
      } else if (bm.phase === "active") {
        g.strokeStyle = "rgba(255, 42, 85, 0.45)";
        g.lineWidth = 18;
        g.beginPath(); g.moveTo(bm.x1, bm.y1); g.lineTo(bm.x2, bm.y2); g.stroke();
        g.strokeStyle = "#ff3b5c";
        g.lineWidth = 8;
        g.beginPath(); g.moveTo(bm.x1, bm.y1); g.lineTo(bm.x2, bm.y2); g.stroke();
        g.strokeStyle = "#fff1b8";
        g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(bm.x1, bm.y1); g.lineTo(bm.x2, bm.y2); g.stroke();
      }
    }
    g.restore();
  }

  // v2.8.0 후반 돌발 미션 '붉은 촛대 3개' 렌더링
  function drawMissionCandles(g, b, time) {
    if (!b || !b.mission || b.mission.kind !== "candles" || !b.mission.candles) return;
    g.save();
    for (let i = 0; i < b.mission.candles.length; i++) {
      const cd = b.mission.candles[i];
      if (!cd.lit) {
        g.fillStyle = "rgba(90, 90, 105, 0.55)";
        g.fillRect(cd.x - 5, cd.y - 6, 10, 14);
        continue;
      }
      const fl = 0.8 + Math.sin(time * 16 + i * 2) * 0.2;
      const glow = getGlowSprite("candle_red", "rgba(255, 72, 92, 0.58)", "rgba(255, 190, 72, 0.22)");
      g.drawImage(glow, cd.x - 36 * fl, cd.y - 36 * fl, 72 * fl, 72 * fl);
      g.strokeStyle = "#ffe26a";
      g.lineWidth = 2;
      g.beginPath(); g.arc(cd.x, cd.y, 18 + Math.sin(time * 8) * 3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#5c2a1e";
      g.fillRect(cd.x - 7, cd.y + 4, 14, 6);
      g.fillStyle = "#d92b44";
      g.fillRect(cd.x - 4, cd.y - 8, 8, 13);
      g.fillStyle = "#ffe26a";
      g.beginPath(); g.ellipse(cd.x, cd.y - 13, 4.5, 7 * fl, 0, 0, Math.PI * 2); g.fill();
      g.font = "900 10.5px 'Malgun Gothic', sans-serif";
      g.textAlign = "center";
      g.strokeStyle = "#0a0810"; g.lineWidth = 3;
      g.strokeText("🕯 촛대 끄기", cd.x, cd.y - 24);
      g.fillStyle = "#ffe26a";
      g.fillText("🕯 촛대 끄기", cd.x, cd.y - 24);
    }
    g.restore();
  }

  // v2.8.0 원혼 합체 예고 소용돌이선 & 진행 링
  function drawMergeCluster(g, b, time) {
    if (!b || !b.mergeCluster || !b.mergeCluster.pts || b.mergeCluster.pts.length < 3) return;
    const mc = b.mergeCluster;
    const prog = Math.min(1, mc.timer / Math.max(0.1, mc.maxTimer || 2.5));
    g.save();
    g.strokeStyle = "rgba(210, 110, 255, 0.85)";
    g.lineWidth = 2.5;
    g.setLineDash([6, 4]);
    g.lineDashOffset = -time * 40;
    for (let i = 0; i < mc.pts.length; i++) {
      g.beginPath();
      g.moveTo(mc.pts[i].x, mc.pts[i].y);
      g.lineTo(mc.x, mc.y);
      g.stroke();
    }
    g.setLineDash([]);
    g.strokeStyle = "#e2a6ff";
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(mc.x, mc.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
    g.stroke();
    g.font = "900 11px 'Malgun Gothic', sans-serif";
    g.textAlign = "center";
    g.strokeStyle = "#0a0810"; g.lineWidth = 3.5;
    g.strokeText("⚠ 원혼 합체 임박!", mc.x, mc.y - 32);
    g.fillStyle = "#f2b8ff";
    g.fillText("⚠ 원혼 합체 임박!", mc.x, mc.y - 32);
    g.restore();
  }

  // v2.8.2 모바일 공격 드래그 조준선 (후퇴 사격/카이팅 시 직관적 조준)
  function drawMobileAttackAim(g, state, time) {
    const p = state.player;
    if (!p || p.dead || state.mode !== "playing") return;
    const inp = BES.Input.getState();
    if (!inp || !inp.attackAiming || (inp.attackAimPower || 0) < 0.25) {
      // v2.8.4 모바일 모드 스마트 오토 에임 대상 은은한 락온 표시 (수동 드래그 비활성 시)
      if (state.isMobileMode && BES.Entities && BES.Entities.computeMobileAutoAim) {
        const at = BES.Entities.computeMobileAutoAim(state, p);
        if (at) {
          g.save();
          g.strokeStyle = "rgba(103, 214, 255, 0.52)";
          g.lineWidth = 2;
          g.setLineDash([5, 5]);
          g.lineDashOffset = -time * 24;
          g.beginPath(); g.arc(at.x, at.y, 26 + Math.sin(time * 7) * 2.5, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]);
          g.restore();
        }
      }
      return;
    }
    const ang = inp.attackAimAngle;
    const len = p.classId === "gunner" ? 280 : (p.classId === "warrior" ? 135 : 95);
    const ex = p.x + Math.cos(ang) * len;
    const ey = p.y + Math.sin(ang) * len;
    g.save();
    g.strokeStyle = "rgba(255, 118, 88, 0.22)";
    g.lineWidth = 12;
    g.lineCap = "round";
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = "rgba(255, 194, 102, 0.85)";
    g.lineWidth = 2.4;
    g.setLineDash([8, 6]);
    g.lineDashOffset = -time * 42;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ex, ey); g.stroke();
    g.setLineDash([]);
    g.fillStyle = "#ffae42";
    g.beginPath(); g.arc(ex, ey, 4.5, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // v2.8.2 1채 10초 초보자 현장 말풍선 안내 (핵 타격·첫 성불 시 자동 종료)
  function drawStage1FieldGuide(g, state, time) {
    const b = state.building;
    if (!b || b.stageNum !== 1 || !state.fieldGuideTimer || state.fieldGuideTimer <= 0 || state.mode !== "playing") return;
    const alpha = Math.min(1, state.fieldGuideTimer / 1.2);
    const bob = Math.sin(time * 5.5) * 3;

    function drawBubble(x, y, text, borderCol, textCol) {
      g.save();
      g.globalAlpha = alpha;
      g.font = "900 12px 'Malgun Gothic', sans-serif";
      const tw = g.measureText(text).width;
      const bw = tw + 18, bh = 24;
      const bx = x - bw / 2, by = y - bh;
      g.fillStyle = "rgba(12, 11, 22, 0.90)";
      g.strokeStyle = borderCol;
      g.lineWidth = 2;
      g.beginPath();
      if (g.roundRect) g.roundRect(bx, by, bw, bh, 6);
      else g.rect(bx, by, bw, bh);
      g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.lineTo(x, y + 7); g.closePath();
      g.fill();
      g.textAlign = "center";
      g.fillStyle = textCol;
      g.fillText(text, x, by + 16);
      g.restore();
    }

    if (!state.fieldGuideCoreDone && b.core) {
      drawBubble(b.core.cx, b.core.y - 16 + bob, "⚔ 여기를 공격해 부적 획득!", "#ffe26a", "#ffe26a");
    }
    if (!state.fieldGuideHostageDone && state.hostages && state.hostages.length > 0) {
      const fh = state.hostages[0];
      if (fh && !fh.isMimic) {
        drawBubble(fh.x, fh.y - 34 + bob, "📜 무기 금지 · 부적으로 성불!", "#7cf2c8", "#a6ffde");
      }
    }
  }

  function drawIndoorScene(ctx, state, time) {
    const b = state.building;
    const cam = BES.Camera.get();

    ctx.fillStyle = "#08080e";
    ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    ctx.save();
    if (state.zoomPulse > 0.01) {
      const zs = 1 + state.zoomPulse * 0.032;
      ctx.translate(C.WIDTH / 2, C.HEIGHT / 2);
      ctx.scale(zs, zs);
      ctx.translate(-C.WIDTH / 2, -C.HEIGHT / 2);
    }
    // 1. 카메라 오프셋 + 화면 흔들림
    let sx = -Math.round(cam.x);
    let sy = -Math.round(cam.y);
    if (state.shake > 0.2) {
      sx += (Math.random() - 0.5) * state.shake * 2;
      sy += (Math.random() - 0.5) * state.shake * 2;
    }
    ctx.translate(sx, sy);

    // 2. 사전 베이킹된 클래식 2D 실내 전장 (3구역 바닥 · 북측 5단 입면 · 소품 · 남측 정문 달빛)
    ctx.drawImage(BES.Sprites.getIndoorBg(b), 0, 0);

    // 3. 사방 내벽 피격 번쩍임/누적 균열 + 건물 붕괴/정문 그림자 + 중앙 8각 팔괘 봉인진
    drawWallFlashes(ctx, b, time);
    drawBuildingCollapse(ctx, b, state, time);
    drawSealCircle(ctx, b, time, state);

    // 4. 바닥 데칼 + 속박 주술줄 덫 + 소환진 + 돌진 예고선 + 장판/혈맥 파동 + 부적 조준 표식
    drawDecals(ctx, state.decals, cam);
    drawBindTraps(ctx, state.bindTraps, time);
    drawSummonPortals(ctx, state.summonPortals, time);
    drawLungeTelegraphs(ctx, state.hostages);
    drawVeinPulses(ctx, state.veinPulses);
    drawHazardsAndProjectiles(ctx, state, time);
    drawDrops(ctx, state.drops, time, cam);
    drawCrushingWalls(ctx, b, time);
    drawPillarBeams(ctx, b, time);
    drawMissionCandles(ctx, b, time);
    drawMergeCluster(ctx, b, time);
    drawSealBarrierChains(ctx, b, state, time);
    drawHostageDangerRings(ctx, state, time);
    drawMobileAttackAim(ctx, state, time);
    drawTalismanHighlight(ctx, state, time);

    // 5. Y-Sorting 깊이 정렬 리스트 (기둥 · 악령핵 · 화톳불 · 신수 · 인질 · 플레이어)
    const drawList = [];
    for (let i = 0; i < b.braziers.length; i++) {
      const br = b.braziers[i];
      drawList.push({ y: br.y + 8, fn: function () { drawBrazier(ctx, br.x, br.y, time, b.conceptId); } });
    }
    for (let i = 0; i < b.pillars.length; i++) {
      const pl = b.pillars[i];
      drawList.push({ y: pl.y + pl.h, fn: function () { drawPillar(ctx, pl, state.player, b.conceptId, b.decor); } });
    }
    drawList.push({ y: b.core.y + b.core.h, fn: function () { drawCore(ctx, b, state, time); } });
    if (b.mirrorShield) {
      drawList.push({ y: b.mirrorShield.y + b.mirrorShield.h + 2, fn: function () { drawMirrorShield(ctx, b, time); } });
    }
    if (b.mirrorClones) {
      for (let i = 0; i < b.mirrorClones.length; i++) {
        const cl = b.mirrorClones[i];
        if (cl.alive) drawList.push({ y: cl.y + cl.h, fn: function () { drawMirrorClone(ctx, cl, b, state, time); } });
      }
    }
    if (b.bell) {
      drawList.push({ y: b.bell.y + 18, fn: function () { drawBellOne(ctx, b.bell, time); } });
    }
    if (b.incense) {
      drawList.push({ y: b.incense.y + 16, fn: function () { drawIncenseOne(ctx, b.incense, time); } });
    }
    for (let i = 0; i < state.beasts.length; i++) {
      const bs = state.beasts[i];
      drawList.push({ y: bs.y + 18, fn: function () { drawBeastOne(ctx, bs); } });
    }
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      drawList.push({ y: h.y + 15 * h.scale, fn: function () { drawHostageOne(ctx, h, state.player); } });
    }
    if (state.allies && state.allies.length > 0) {
      for (let i = 0; i < state.allies.length; i++) {
        const al = state.allies[i];
        drawList.push({ y: al.y + 15 * (al.scale || 1), fn: function () { drawAllyOne(ctx, al, time); } });
      }
    }
    if (b.chests) {
      for (let i = 0; i < b.chests.length; i++) {
        const ch = b.chests[i];
        drawList.push({ y: ch.y + 13, fn: function () { drawChestOne(ctx, ch, time); } });
      }
    }
    if (state.decoy && state.decoy.life > 0) {
      const dc = state.decoy;
      drawList.push({ y: dc.y + 14, fn: function () { drawDecoyOne(ctx, dc, time); } });
    }
    if (state.player) {
      drawList.push({ y: state.player.y + 16, fn: function () { drawPlayer(ctx, state, time); } });
    }
    drawList.sort(function (a, c) { return a.y - c.y; });
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    // 6. 광선 · 파동 · 파티클 · 승천 영혼 · 치명타 스파크 · 플로팅 텍스트
    for (let i = 0; i < state.beams.length; i++) {
      const bm = state.beams[i];
      ctx.save();
      ctx.globalAlpha = bm.life / bm.maxLife;
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = bm.width;
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
      ctx.restore();
    }
    if (state.rings.length > 0) {
      ctx.lineWidth = 4;
      for (let i = 0; i < state.rings.length; i++) {
        const rg = state.rings[i];
        if (!isInView(rg.x, rg.y, (rg.r || 40) + 12, cam)) continue;
        ctx.globalAlpha = Math.max(0, rg.life / (rg.maxLife || 1));
        ctx.strokeStyle = rg.color;
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!isInView(pt.x, pt.y, 18, cam)) continue;
      const a = Math.max(0, pt.life / pt.maxLife);
      if (pt.kind === "smoke") {
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * 0.65, 0, Math.PI * 2); ctx.fill();
      } else if (pt.kind === "petal") {
        ctx.globalAlpha = a * 0.92;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y, pt.size, pt.size * 0.55, pt.phase || 0, 0, Math.PI * 2); ctx.fill();
      } else if (pt.kind === "dust") {
        ctx.globalAlpha = a * 0.55;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * 0.55, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
    }
    ctx.globalAlpha = 1;
    drawDebris(ctx, state.debris);
    drawAscensions(ctx, state.ascensions, time);
    drawCritSparks(ctx, state.critSparks);

    // v2.0 실시간 블룸·바닥 반사광 & 6종 전각 테마 공기감
    drawBloomAndLighting(ctx, state, time, cam);
    drawThemeAtmosphere(ctx, b, time);

    // v2.8.1 환경 분위기 레이어 (모바일·고부하 시 입자 자동 경량화)
    const lowFx = !!(BES.Input && BES.Input.getState().touchMode) || (state.hostages && state.hostages.length >= 9);
    if (b.southDoor) {
      const sd = b.southDoor;
      const mCnt = lowFx ? 5 : 10;
      for (let mi = 0; mi < mCnt; mi++) {
        const mx = sd.x + ((mi * 29 + Math.sin(time * 1.2 + mi) * 18) % sd.w);
        const my = b.arena.bottom - 10 - ((time * 16 + mi * 19) % 135);
        ctx.fillStyle = "#cce8ff";
        ctx.globalAlpha = 0.22 + Math.sin(time * 2.5 + mi) * 0.12;
        ctx.fillRect(mx, my, 2.2, 2.2);
      }
    }
    if ((b.corePhase || 1) >= 3) {
      const eCnt = lowFx ? 8 : 18;
      for (let ei = 0; ei < eCnt; ei++) {
        const ex = b.arena.left + ((ei * 137 + time * 26) % (b.arena.right - b.arena.left));
        const ey = b.arena.top + ((time * 78 + ei * 67) % (b.arena.bottom - b.arena.top));
        ctx.fillStyle = ei % 2 === 0 ? "#ff6b3d" : "#ffe26a";
        ctx.globalAlpha = 0.52;
        ctx.fillRect(ex + Math.sin(time * 5 + ei) * 8, ey, 3, 3);
      }
    }
    // 컨셉별 부유 입자 (독기의 사당: 녹빛 포자 / 광란의 제단: 붉은 불씨 / 암흑: 푸른 도깨비불)
    const pCol = b.conceptId === "miasma" ? "#8bf26b" : (b.conceptId === "frenzy" ? "#ff6b4a" : "#78c8ff");
    const wStep = lowFx ? 2 : 1;
    for (let i = 0; i < wisps.length; i += wStep) {
      const w = wisps[i];
      const wx = (w.x + time * w.spd * 0.4 + Math.sin(time + w.phase) * 20) % b.worldW;
      const wy = (w.y - time * w.spd * 0.45 + b.worldH * 4) % b.worldH;
      ctx.fillStyle = pCol;
      ctx.globalAlpha = 0.24 + Math.sin(time * 3.2 + w.phase) * 0.14;
      ctx.fillRect(wx, wy, w.r, w.r);
    }
    ctx.globalAlpha = 1;

    drawStage1FieldGuide(ctx, state, time);

    // 플로팅 텍스트 (뷰포트 컬링 + 상태 전환 최소화)
    if (state.floatTexts.length > 0) {
      ctx.textAlign = "center";
      ctx.strokeStyle = "#0a0810";
      ctx.lineWidth = 4;
      let lastBig = null;
      for (let i = 0; i < state.floatTexts.length; i++) {
        const ft = state.floatTexts[i];
        if (!isInView(ft.x, ft.y, 90, cam)) continue;
        const isBig = !!ft.big;
        if (isBig !== lastBig) {
          ctx.font = (isBig ? "900 16px" : "800 13px") + " 'Malgun Gothic', sans-serif";
          lastBig = isBig;
        }
        ctx.globalAlpha = Math.min(1, (ft.life / (ft.maxLife || 1)) * 1.4);
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore(); // 월드 변환 종료 → 스크린 공간 레이어

    // 7. 컨셉 동적 어둠 마스크 (암흑의 장막 등) + 안개 톤
    drawDarknessOverlay(ctx, state, cam);

    if (b.concept.palette.fogColor) {
      ctx.fillStyle = b.concept.palette.fogColor;
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    }

    // 청룡 시계 정지 푸른 서리 / 60초 긴장 등불 / 저체력 붉은 맥박
    if (state.timeFreezeTimer > 0) {
      ctx.strokeStyle = "rgba(103, 214, 255, 0.72)";
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, C.WIDTH - 14, C.HEIGHT - 14);
    }
    if (state.mode === "playing" && (state.timeLeft <= 45 || state.stageTimeLeft <= C.URGENT_STAGE_SEC) && state.timeFreezeTimer <= 0) {
      if (state.stageTimeLeft <= 10.0) {
        const bp = BES.Audio.getBeatPulse();
        const kwBoost = bp.isKwang ? 1.55 : 1.0;
        const a = Math.min(0.82, 0.16 + bp.pulse * 0.36 * kwBoost);
        const lw = Math.round(8 + bp.pulse * (bp.isKwang ? 18 : 9));
        ctx.strokeStyle = bp.isKwang ? ("rgba(255, 42, 68, " + a + ")") : ("rgba(235, 76, 48, " + a + ")");
        ctx.lineWidth = lw;
        ctx.strokeRect(lw / 2, lw / 2, C.WIDTH - lw, C.HEIGHT - lw);
      } else {
        const a = 0.14 + Math.abs(Math.sin(time * 4.2)) * 0.16;
        ctx.strokeStyle = "rgba(230, 88, 42, " + a + ")";
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, C.WIDTH - 10, C.HEIGHT - 10);
      }
    }
    if (state.mode === "playing" && state.player && state.player.hp / state.player.maxHp <= 0.3) {
      const a = 0.24 + Math.abs(Math.sin(time * 5)) * 0.28;
      ctx.strokeStyle = "rgba(230, 55, 55, " + a + ")";
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, C.WIDTH - 16, C.HEIGHT - 16);
    }

    // v1.2.2 정화 막타 임팩트 프레임 (0.15초 먹색·금빛 강렬 대비) → 옥빛·금빛 정화 광휘
    if (state.impactFrameTimer > 0) {
      ctx.save();
      ctx.fillStyle = state.impactFrameTimer > 0.075 ? "rgba(8, 6, 14, 0.82)" : "rgba(255, 232, 128, 0.78)";
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
      const sc = BES.Camera.worldToScreen(b.core.cx, b.core.cy);
      ctx.strokeStyle = state.impactFrameTimer > 0.075 ? "#ffe26a" : "#120d16";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(sc.x - 160, sc.y); ctx.lineTo(sc.x + 160, sc.y);
      ctx.moveTo(sc.x, sc.y - 160); ctx.lineTo(sc.x, sc.y + 160);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(sc.x, sc.y, 72, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (state.purifyAnim > 0) {
      const prog = Math.max(0, Math.min(1, state.purifyAnim / 0.90));
      const pAlpha = Math.sin(prog * Math.PI) * 0.44;
      ctx.fillStyle = prog > 0.45
        ? ("rgba(124, 242, 200, " + Math.max(0, pAlpha) + ")")
        : ("rgba(255, 240, 175, " + Math.max(0, pAlpha) + ")");
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    }

    // 7.5 타격감 색수차 후처리 (HUD/미니맵 아래 게임 월드에만 깔끔 적용)
    drawChromaticPostFX(ctx, state);

    // 8. 우측 미니맵 & 화면 밖 핵심 방향 화살표 + 무피격 기세 뱃지
    BES.Camera.drawMinimap(ctx, state, time);
    drawComboBadge(ctx, state);
    drawExorciseComboHud(ctx, state);

    // 8.5 보스 클리어 3초 파밍 카운트다운 (화면 상단 비가림 배너)
    if (state.bossLootTimer > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(18, 14, 24, 0.86)";
      ctx.strokeStyle = "#ffe26a";
      ctx.lineWidth = 2;
      const bw = 420, bh = 36, bx = (C.WIDTH - bw) / 2, by = 92;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.font = "900 15px 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe26a";
      ctx.fillText("✨ 보스 전리품 파밍! " + state.bossLootTimer.toFixed(1) + "초 후 정화 완료 (자동 흡수)", C.WIDTH / 2, by + 23);
      ctx.restore();
    }

    // 9. PC 조준 십자선
    drawReticle(ctx, state);
  }

  function drawAll(ctx, state, time) {
    ctx.imageSmoothingEnabled = false;
    if (state.scene === "indoor" && state.building) {
      drawIndoorScene(ctx, state, time);
    } else if (state.outdoor) {
      drawOutdoorScene(ctx, state, time);
    }
  }

  return {
    drawAll: drawAll
  };
})();
