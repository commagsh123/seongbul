/* =========================================================
   map_builder.js — 성불시켜드립니다 v1.0 노지(야외) & 가변 실내 전장 생성기
   ========================================================= */
window.BES = window.BES || {};

BES.MapBuilder = (function () {
  const C = BES.CONFIG;

  function makeRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // ---------------------------------------------------------
  // 1. 노지(야외) 장면 데이터 생성 — 인원수·채에 비례해 커지는 악령 건물 외관
  // ---------------------------------------------------------
  function createOutdoorMap(stageNum, partySize) {
    const pSize = Math.max(1, Math.min(C.MAX_PARTY_SLOTS, partySize || 1));
    const spec = C.PARTY_ARENA_SPECS[pSize] || C.PARTY_ARENA_SPECS[1];
    const themeObj = C.BUILDING_THEMES[(stageNum - 1) % C.BUILDING_THEMES.length];
    const themeName = themeObj.name;

    // 인원수에 비례해 노지에 서 있는 건물 외관 자체가 거대해짐
    const bw = 380 + (pSize - 1) * 76;
    const bh = 165 + (spec.floors - 1) * 44;
    const bx = Math.round((C.WIDTH - bw) / 2);
    const by = Math.max(76, 308 - bh);

    const doorW = 84;
    const doorH = 74;
    const doorX = Math.round(C.WIDTH / 2 - doorW / 2);
    const doorY = by + bh - doorH;

    return {
      stageNum: stageNum,
      partySize: pSize,
      floors: spec.floors,
      houseLabel: spec.houseLabel,
      themeName: themeName,
      worldW: C.WIDTH,
      worldH: C.HEIGHT,
      // 플레이어가 노지에서 걸어 다닐 수 있는 앞마당 공터
      walkBounds: {
        left: 110,
        right: C.WIDTH - 110,
        top: by + bh - 6,
        bottom: C.HEIGHT - 74
      },
      buildingRect: { x: bx, y: by, w: bw, h: bh },
      // 정문 입장 판정 구역 (직접 걸어가 닿으면 문 열리며 실내 입장!)
      doorRect: { x: doorX - 8, y: doorY + doorH - 22, w: doorW + 16, h: 42 },
      doorVisual: { x: doorX, y: doorY, w: doorW, h: doorH },
      spawnPos: { x: Math.round(C.WIDTH / 2), y: C.HEIGHT - 135 },
      fastSpawnPos: { x: Math.round(C.WIDTH / 2), y: Math.min(C.HEIGHT - 135, doorY + doorH + 92) }
    };
  }

  // ---------------------------------------------------------
  // 2. 건물 내부 전장 생성 — 사방 내벽 · 8자 드리블 기둥 · 중앙 핵심 · 화톳불 · 소품
  // ---------------------------------------------------------
  function createIndoorBuilding(stageSpec, diffCfg, opts) {
    const o = opts || {};
    if (BES.RNG && BES.RNG.isDaily()) BES.RNG.reseed("BUILD_" + stageSpec.num + "_" + stageSpec.partySize);
    const rng = (BES.RNG && BES.RNG.isDaily()) ? BES.RNG.next : Math.random;
    const arSpec = stageSpec.arenaSpec;
    const worldW = arSpec.worldW;
    const worldH = arSpec.worldH;

    // 3/4 탑다운 5단 북측 입면 내벽(144px) + 좌/우/남 절단 내벽(64px)
    const wallNorth = 144;
    const wallSide = 64;
    const wallSouth = 68;

    const arena = {
      left: wallSide,
      right: worldW - wallSide,
      top: wallNorth,
      bottom: worldH - wallSouth
    };

    const innerW = arena.right - arena.left;
    const innerH = arena.bottom - arena.top;
    const cx = Math.round(worldW / 2);
    const cy = Math.round(arena.top + innerH / 2);

    const isBoss = (stageSpec.num % 3 === 0);
    // v2.7.1 보스 유형 3종 랜덤 추첨 (직전 보스 중복 제외 · 멀티 호스트 지정 지원)
    let bossGimmick = null;
    if (isBoss) {
      if (o.bossGimmick) {
        bossGimmick = o.bossGimmick;
      } else {
        const pool = (C.BOSS_GIMMICKS || ["seal_pillars", "moving_core", "mirror_room"]).filter(function (g) {
          return g !== o.lastBossGimmick;
        });
        bossGimmick = pool[Math.floor(rng() * pool.length)] || "seal_pillars";
      }
    }

    // v2.8.0 6채 이상 보스 전각 복합 기믹 (직전 3채 보스 패턴에 보조 기믹 1종 동시 결합!)
    let bossSubGimmick = null;
    if (isBoss && stageSpec.num >= 6) {
      if (bossGimmick === "seal_pillars") bossSubGimmick = "rotating_mirror";
      else if (bossGimmick === "moving_core") bossSubGimmick = "seal_pillars";
      else if (bossGimmick === "mirror_room") bossSubGimmick = "pillar_beams";
    }
    const baseArena = { left: arena.left, right: arena.right, top: arena.top, bottom: arena.bottom };

    // 핵심 체력: 인원수에 정비례 (+ 챕터 분기 영혼의 맥 보정)
    const chHpMult = (o.chapterMod && o.chapterMod.id === "soul_rush") ? 1.10 : 1.0;
    const maxHp = Math.round(stageSpec.coreHpBase * diffCfg.coreHpMult * stageSpec.partySize * chHpMult);

    // v2.7.1 일반 채 악령핵 위치 랜덤 전술 프리셋 (5곳 중 택1 · 정문 안전거리 보장)
    // v2.7.7 거울의 방 보스도 입장 순간부터 3곳(중앙·좌상·우상) 중 완전 랜덤 배치!
    let coreCx = cx;
    let coreCy = cy;
    let mirrorCloneSpots = [];
    if (!isBoss) {
      const presets = [
        { x: cx, y: cy },
        { x: cx, y: Math.round(arena.top + innerH * 0.30) },
        { x: Math.round(arena.left + innerW * 0.30), y: Math.round(cy - innerH * 0.05) },
        { x: Math.round(arena.right - innerW * 0.30), y: Math.round(cy - innerH * 0.05) },
        { x: Math.round(cx + (rng() < 0.5 ? -1 : 1) * innerW * 0.21), y: Math.round(arena.top + innerH * 0.33) }
      ];
      const pick = presets[Math.floor(rng() * presets.length)];
      coreCx = pick.x;
      coreCy = pick.y;
    } else if (bossGimmick === "mirror_room") {
      const offX = Math.round(Math.min(260, innerW * 0.24));
      const offY = Math.round(Math.min(115, innerH * 0.16));
      const spots = [
        { x: cx, y: cy + Math.round(offY * 0.45) },
        { x: cx - offX, y: cy - offY },
        { x: cx + offX, y: cy - offY }
      ];
      for (let si = spots.length - 1; si > 0; si--) {
        const sj = Math.floor(rng() * (si + 1));
        const tmp = spots[si]; spots[si] = spots[sj]; spots[sj] = tmp;
      }
      coreCx = spots[0].x;
      coreCy = spots[0].y;
      mirrorCloneSpots = [spots[1], spots[2]];
    }

    // 중앙(또는 전술 위치) 악령핵 (피해 100%, 성불부적 드랍)
    const core = {
      kind: "core",
      label: "악령핵",
      x: coreCx - 44,
      y: coreCy - 44,
      w: 88,
      h: 88,
      cx: coreCx,
      cy: coreCy,
      hitFlash: 0,
      eyeHitTimer: 0,
      eyeWinceTimer: 0
    };

    // v2.7.1 / v2.8.0 1면 거울 방패 (요경 · 4채 이상 4초마다 회전 · 6채+ 보스 복합 지원)
    let mirrorShield = null;
    const forceBossMirror = (bossSubGimmick === "rotating_mirror");
    if (forceBossMirror || (!isBoss && stageSpec.num >= 2)) {
      const mirrorProb = forceBossMirror ? 1.0 : Math.min(0.75, 0.25 + (stageSpec.num - 2) * 0.10);
      if (rng() < mirrorProb) {
        const sides = ["N", "E", "S", "W"];
        const side = sides[Math.floor(rng() * sides.length)];
        const off = 56;
        let mx = coreCx, my = coreCy, mw = 86, mh = 16;
        if (side === "N") { my = coreCy - off; mw = 86; mh = 16; }
        else if (side === "S") { my = coreCy + off; mw = 86; mh = 16; }
        else if (side === "W") { mx = coreCx - off; mw = 16; mh = 86; }
        else { mx = coreCx + off; mw = 16; mh = 86; }
        mirrorShield = {
          side: side,
          cx: mx, cy: my,
          x: Math.round(mx - mw / 2),
          y: Math.round(my - mh / 2),
          w: mw, h: mh,
          hitFlash: 0,
          rotates: forceBossMirror || (stageSpec.num >= 4),
          rotTimer: 4.0,
          rotWarn: false
        };
      }
    }

    // 내부 기둥 배치 (일반 채: 핵심과 겹침 회피 회랑형 / 보스 채: 3종 레이아웃 랜덤 + 랜덤 오프셋)
    const pillars = [];
    const pairs = arSpec.pillarPairs; // 한 줄당 기둥 쌍 수 (2 ~ 6 → 총 4 ~ 12개)
    const topRowY = Math.round(arena.top + innerH * 0.27) - 32;
    const botRowY = Math.round(arena.top + innerH * 0.73) - 32;
    const marginX = Math.round(innerW * 0.17);
    const usableW = innerW - marginX * 2;
    const pw = 44;
    const ph = 64; // 2.5D 세로 입체 기둥

    function tryAddPillar(px0, py0, idxLabel) {
      let px = Math.max(arena.left + 84, Math.min(arena.right - 84 - pw, Math.round(px0)));
      let py = Math.max(arena.top + 64, Math.min(arena.bottom - 92 - ph, Math.round(py0)));
      const pcx = px + pw / 2;
      const pcy = py + ph * 0.65;
      // 악령핵 또는 거울 방패와 너무 가까우면 바깥으로 밀어냄
      const minCoreDist = mirrorShield ? 142 : 122;
      if (Math.hypot(pcx - coreCx, pcy - coreCy) < minCoreDist) {
        const ang = Math.atan2(pcy - coreCy, pcx - coreCx) || 0.7;
        px = Math.max(arena.left + 84, Math.min(arena.right - 84 - pw, Math.round(coreCx + Math.cos(ang) * (minCoreDist + 14) - pw / 2)));
        py = Math.max(arena.top + 64, Math.min(arena.bottom - 92 - ph, Math.round(coreCy + Math.sin(ang) * (minCoreDist + 14) - ph * 0.65)));
      }
      // 남쪽 정문 입장 스폰 지점과 겹침 방지
      if (Math.hypot((px + pw / 2) - cx, (py + ph * 0.65) - (arena.bottom - 58)) < 110) {
        py = Math.max(arena.top + 64, py - 95);
      }
      // 기존 기둥과 너무 가까우면 스킵
      for (let k = 0; k < pillars.length; k++) {
        if (Math.hypot((px + pw / 2) - (pillars[k].x + pw / 2), (py + ph / 2) - (pillars[k].y + ph / 2)) < 96) {
          return;
        }
      }
      pillars.push({
        kind: "pillar",
        label: "내부 기둥 " + idxLabel,
        x: px, y: py, w: pw, h: ph,
        hitFlash: 0, dmgTaken: 0,
        poisonCd: 3.5 + (idxLabel % 3) * 2.0
      });
    }

    let pIdx = 1;
    if (isBoss) {
      const targetCount = pairs * 2;
      const layoutMode = ["corridor", "diamond", "asymmetric"][Math.floor(rng() * 3)];
      if (layoutMode === "diamond") {
        const rx = innerW * 0.30;
        const ry = innerH * 0.30;
        const rotOff = rng() * Math.PI * 0.5;
        for (let i = 0; i < targetCount; i++) {
          const a = rotOff + (Math.PI * 2 * i) / targetCount;
          const jx = (rng() - 0.5) * 44;
          const jy = (rng() - 0.5) * 34;
          tryAddPillar(cx + Math.cos(a) * rx + jx - pw / 2, cy + Math.sin(a) * ry + jy - ph / 2, pIdx++);
        }
      } else if (layoutMode === "asymmetric") {
        for (let i = 0; i < targetCount; i++) {
          for (let tries = 0; tries < 25; tries++) {
            const rx = arena.left + 110 + rng() * (innerW - 220 - pw);
            const ry = arena.top + 74 + rng() * (innerH - 170 - ph);
            if (Math.hypot(rx + pw / 2 - coreCx, ry + ph * 0.65 - coreCy) < 150) continue;
            if (Math.hypot(rx + pw / 2 - cx, ry + ph * 0.65 - (arena.bottom - 58)) < 120) continue;
            const prevLen = pillars.length;
            tryAddPillar(rx, ry, pIdx);
            if (pillars.length > prevLen) { pIdx++; break; }
          }
        }
      } else {
        for (let i = 0; i < pairs; i++) {
          const t = pairs === 1 ? 0.5 : i / (pairs - 1);
          const basePx = Math.round(arena.left + marginX + usableW * t - pw / 2);
          const nudge = Math.abs(basePx + pw / 2 - cx) < 76 ? (basePx + pw / 2 < cx ? -68 : 68) : 0;
          tryAddPillar(basePx + nudge + (rng() - 0.5) * 54, topRowY + (rng() - 0.5) * 48, pIdx++);
          tryAddPillar(basePx + nudge + (rng() - 0.5) * 54, botRowY + (rng() - 0.5) * 48, pIdx++);
        }
      }
      // 만약 랜덤 충돌로 기둥이 2개 미만이면 안전 폴백
      if (pillars.length < 2) {
        tryAddPillar(arena.left + 150, topRowY, pIdx++);
        tryAddPillar(arena.right - 150 - pw, botRowY, pIdx++);
      }
    } else {
      for (let i = 0; i < pairs; i++) {
        const t = pairs === 1 ? 0.5 : i / (pairs - 1);
        const px = Math.round(arena.left + marginX + usableW * t - pw / 2);
        const nudge = Math.abs(px + pw / 2 - cx) < 76 ? (px + pw / 2 < cx ? -68 : 68) : 0;
        tryAddPillar(px + nudge, topRowY, pIdx++);
        tryAddPillar(px + nudge, botRowY, pIdx++);
      }
    }

    // v2.7.1 / v2.8.0 봉인 기둥 보스 (+ 6채+ 이동 핵 복합 기믹: 보조 봉인 기둥 1개)
    if ((bossGimmick === "seal_pillars" || bossSubGimmick === "seal_pillars") && pillars.length >= 2) {
      const isSubSeal = (bossGimmick !== "seal_pillars");
      const sHp = Math.max(90, Math.round(maxHp * (isSubSeal ? 0.11 : 0.14)));
      const idxs = pillars.map(function (_, i) { return i; });
      for (let i = idxs.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = idxs[i]; idxs[i] = idxs[j]; idxs[j] = tmp;
      }
      const sealCount = isSubSeal ? 1 : Math.min(pillars.length, stageSpec.partySize >= 4 ? 3 : 2);
      for (let k = 0; k < sealCount; k++) {
        const pl = pillars[idxs[k]];
        pl.sealPillar = true;
        pl.sealHp = sHp;
        pl.sealMaxHp = sHp;
        pl.sealBroken = false;
      }
    }

    // v2.8.2 후반부 기믹 교통정리: '압사 전각'과 '기둥 저주 광선'은 상호 배타로 배치해 시각 과부하 원천 차단!
    let crushing = null;
    if (!isBoss && stageSpec.num >= 6 && rng() < 0.36) {
      let maxInX = Math.min(145, Math.floor((innerW - 560) * 0.42));
      let maxInY = Math.min(92, Math.floor((innerH - 350) * 0.42));
      for (let pi = 0; pi < pillars.length; pi++) {
        const pl = pillars[pi];
        maxInX = Math.min(maxInX, (pl.x - arena.left) - 56, (arena.right - (pl.x + pl.w)) - 56);
        maxInY = Math.min(maxInY, (pl.y - arena.top) - 48, (arena.bottom - (pl.y + pl.h)) - 54);
      }
      maxInX = Math.min(maxInX, (coreCx - 44 - arena.left) - 105, (arena.right - (coreCx + 44)) - 105);
      maxInY = Math.min(maxInY, (coreCy - 44 - arena.top) - 90, (arena.bottom - (coreCy + 44)) - 95);
      if (maxInX >= 34 && maxInY >= 24) {
        crushing = {
          active: true,
          insetX: 0,
          insetY: 0,
          maxInsetX: Math.round(maxInX),
          maxInsetY: Math.round(maxInY),
          speedX: 4.8 + Math.min(2.6, (stageSpec.num - 6) * 0.35),
          speedY: 3.1 + Math.min(1.8, (stageSpec.num - 6) * 0.22),
          pushFlash: 0
        };
        if (!forceBossMirror && rng() < 0.70) mirrorShield = null;
      }
    }

    // 7채 이상 일반 채(압사 전각 미발동 시) 및 보스 복합 기믹(pillar_beams): 기둥 간 주기적 저주 광선
    const pillarBeams = [];
    if (((!isBoss && !crushing && stageSpec.num >= 7) || bossSubGimmick === "pillar_beams") && pillars.length >= 2) {
      const candPairs = [];
      for (let i = 0; i < pillars.length; i++) {
        for (let j = i + 1; j < pillars.length; j++) {
          const ax = pillars[i].x + pillars[i].w / 2, ay = pillars[i].y + pillars[i].h * 0.6;
          const bx = pillars[j].x + pillars[j].w / 2, by = pillars[j].y + pillars[j].h * 0.6;
          const d = Math.hypot(bx - ax, by - ay);
          if (d < 150 || d > 540) continue;
          const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
          if (Math.hypot(mx - coreCx, my - coreCy) < 70) continue;
          candPairs.push({ i: i, j: j, x1: Math.round(ax), y1: Math.round(ay), x2: Math.round(bx), y2: Math.round(by) });
        }
      }
      for (let k = candPairs.length - 1; k > 0; k--) {
        const rj = Math.floor(rng() * (k + 1));
        const tmp = candPairs[k]; candPairs[k] = candPairs[rj]; candPairs[rj] = tmp;
      }
      const maxBeams = (bossSubGimmick === "pillar_beams") ? 2 : 1;
      for (let k = 0; k < Math.min(maxBeams, candPairs.length); k++) {
        const pr = candPairs[k];
        pillarBeams.push({
          x1: pr.x1, y1: pr.y1, x2: pr.x2, y2: pr.y2,
          phase: "idle",
          timer: 2.8 + k * 1.6,
          hitCd: 0
        });
      }
    }

    // v2.8.2 후반 돌발 미션 교통정리: 기믹이 이미 몰린 채는 미션 과밀 억제, 촛대는 비압사 전각 전용
    let mission = null;
    const majorCount = (crushing ? 1 : 0) + (pillarBeams.length > 0 ? 1 : 0) + (mirrorShield ? 1 : 0);
    const missionProb = majorCount >= 2 ? 0.32 : (crushing ? 0.35 : 0.62);
    if (stageSpec.num >= 5 && rng() < missionProb) {
      if (!crushing && rng() < 0.55) {
        const candles = [];
        const padX = 115, padY = 92;
        for (let ci = 0; ci < 3; ci++) {
          let spot = null;
          for (let tries = 0; tries < 50; tries++) {
            const rx = Math.round(arena.left + padX + rng() * Math.max(80, innerW - padX * 2));
            const ry = Math.round(arena.top + padY + rng() * Math.max(80, innerH - padY * 2));
            if (Math.hypot(rx - coreCx, ry - coreCy) < 130) continue;
            if (Math.hypot(rx - cx, ry - (arena.bottom - 58)) < 110) continue;
            let clash = false;
            for (let pi = 0; pi < pillars.length; pi++) {
              const pl = pillars[pi];
              if (Math.hypot(rx - (pl.x + pl.w / 2), ry - (pl.y + pl.h * 0.65)) < 68) { clash = true; break; }
            }
            if (clash) continue;
            for (let k = 0; k < candles.length; k++) {
              if (Math.hypot(rx - candles[k].x, ry - candles[k].y) < 150) { clash = true; break; }
            }
            if (clash) continue;
            spot = { x: rx, y: ry, lit: true, r: 18 };
            break;
          }
          if (!spot) {
            const ang = (Math.PI * 2 * ci) / 3 + 0.4;
            spot = {
              x: Math.round(Math.max(arena.left + 95, Math.min(arena.right - 95, coreCx + Math.cos(ang) * 195))),
              y: Math.round(Math.max(arena.top + 85, Math.min(arena.bottom - 105, coreCy + Math.sin(ang) * 140))),
              lit: true, r: 18
            };
          }
          candles.push(spot);
        }
        mission = {
          kind: "candles",
          status: "active",
          timer: 15.0,
          maxTimer: 15.0,
          candles: candles,
          doneCount: 0,
          totalCount: 3
        };
      } else {
        mission = {
          kind: "golden_hostage",
          status: "pending",
          spawnDelay: 2.2,
          timer: 16.0,
          maxTimer: 16.0
        };
      }
    }

    // 사방 내벽 상태 객체 (공격 시 3~5% 피해, 벽면 균열 + 핵심까지 혈맥 파동!)
    const walls = {
      north: { kind: "wall", side: "north", label: "북측 내벽", hitFlash: 0, dmgTaken: 0 },
      south: { kind: "wall", side: "south", label: "남측 내벽", hitFlash: 0, dmgTaken: 0 },
      west:  { kind: "wall", side: "west",  label: "서측 내벽", hitFlash: 0, dmgTaken: 0 },
      east:  { kind: "wall", side: "east",  label: "동측 내벽", hitFlash: 0, dmgTaken: 0 }
    };

    // 방금 걸어 들어온 남쪽 열린 정문 (바깥 달빛 유입 위치)
    const southDoor = {
      x: cx - 54,
      y: arena.bottom - 4,
      w: 108,
      h: 24
    };

    // 실내 화톳불 배치 (4개 모서리 + 대형 건물일수록 중앙 외곽 추가)
    const braziers = [
      { x: arena.left + 58,  y: arena.top + 48 },
      { x: arena.right - 58, y: arena.top + 48 },
      { x: arena.left + 58,  y: arena.bottom - 48 },
      { x: arena.right - 58, y: arena.bottom - 48 }
    ];
    if (stageSpec.partySize >= 3) {
      braziers.push({ x: cx, y: arena.top + 46 });
      braziers.push({ x: arena.left + 58, y: cy });
      braziers.push({ x: arena.right - 58, y: cy });
    }

    // 수호 신수 단상 좌표 (실내 회랑 안전 구석)
    const beastPositions = {
      nw: { x: arena.left + 122,  y: arena.top + 102 },
      sw: { x: arena.left + 122,  y: arena.bottom - 108 },
      ne: { x: arena.right - 122, y: arena.top + 102 }
    };

    // 인질 소환 지점 (건물 사방 내벽·회랑 외곽에 분산)
    const spawnPoints = [
      { x: arena.left + 72,   y: arena.top + 135 },
      { x: arena.right - 72,  y: arena.top + 135 },
      { x: arena.left + 72,   y: cy },
      { x: arena.right - 72,  y: cy },
      { x: arena.left + 72,   y: arena.bottom - 155 },
      { x: arena.right - 72,  y: arena.bottom - 155 },
      { x: cx - Math.round(innerW * 0.26), y: arena.top + 74 },
      { x: cx + Math.round(innerW * 0.26), y: arena.top + 74 }
    ];

    // 비충돌 실내 소품 생성 (외곽 회랑 중심 — 클래식 2D 실내 밀도감, 이동 방해 없음)
    const rand = makeRand(stageSpec.num * 7919 + stageSpec.partySize * 313 + stageSpec.conceptId.charCodeAt(0) * 97);
    const props = [];
    const propKinds = ["brokenJar", "fallenCandle", "talismanScrap", "cobweb", "scroll", "moss"];
    const propCount = 24 + stageSpec.partySize * 10;
    for (let i = 0; i < propCount; i++) {
      const px = Math.round(arena.left + 26 + rand() * (innerW - 52));
      const py = Math.round(arena.top + 26 + rand() * (innerH - 52));
      if (Math.hypot(px - cx, py - cy) < 135) continue;
      if (Math.abs(px - cx) < 56 && py > cy) continue;
      let kind = propKinds[Math.floor(rand() * propKinds.length)];
      if (stageSpec.conceptId === "miasma" && rand() < 0.42) kind = "moss";
      if (stageSpec.conceptId === "shroud" && rand() < 0.35) kind = "cobweb";
      props.push({ x: px, y: py, kind: kind, flip: rand() < 0.5 ? 1 : -1 });
    }

    return {
      stageNum: stageSpec.num,
      stageSpec: stageSpec,
      entryLevel: stageSpec.entryLevel || 1,
      entryLvAdd: stageSpec.entryLvAdd || 0,
      decor: stageSpec.decor || "shoji",
      name: stageSpec.name,
      shortName: stageSpec.shortName,
      conceptId: stageSpec.conceptId,
      concept: stageSpec.concept,
      partySize: stageSpec.partySize,
      worldW: worldW,
      worldH: worldH,
      arena: arena,
      baseArena: baseArena,
      bossSubGimmick: bossSubGimmick,
      pillarBeams: pillarBeams,
      crushing: crushing,
      mission: mission,
      missionScoreMult: 1.0,
      mimicSpawned: 0,
      mimicDelayTimer: (stageSpec.num >= 3) ? (3.2 + rng() * 3.0) : 9999,
      mergeCluster: null,
      cx: cx,
      cy: cy,
      hallRect: { left: arena.left + 112, right: arena.right - 112, top: arena.top + 88, bottom: arena.bottom - 88 },
      chests: (function () {
        const list = [];
        const count = stageSpec.partySize >= 3 ? 2 : 1;
        const padX = 58, padY = 54;
        for (let ci = 0; ci < count; ci++) {
          let chosen = null;
          for (let tries = 0; tries < 60; tries++) {
            const rx = Math.round(arena.left + padX + rng() * (innerW - padX * 2));
            const ry = Math.round(arena.top + padY + rng() * (innerH - padY * 2));
            if (Math.hypot(rx - coreCx, ry - coreCy) < 156) continue;
            if (Math.hypot(rx - cx, ry - (arena.bottom - 58)) < 120) continue;
            let clash = false;
            for (let pi = 0; pi < pillars.length; pi++) {
              const pl = pillars[pi];
              if (Math.hypot(rx - (pl.x + pl.w / 2), ry - (pl.y + pl.h * 0.65)) < 66) { clash = true; break; }
            }
            if (clash) continue;
            for (let bi = 0; bi < braziers.length; bi++) {
              if (Math.hypot(rx - braziers[bi].x, ry - braziers[bi].y) < 58) { clash = true; break; }
            }
            if (clash) continue;
            for (let li = 0; li < list.length; li++) {
              if (Math.hypot(rx - list[li].x, ry - list[li].y) < 220) { clash = true; break; }
            }
            if (clash) continue;
            chosen = { x: rx, y: ry };
            break;
          }
          if (!chosen) {
            chosen = {
              x: ci % 2 === 0 ? arena.left + 76 : arena.right - 76,
              y: Math.round(arena.top + 110 + rng() * Math.max(80, innerH - 220))
            };
          }
          const nearCore = Math.hypot(chosen.x - coreCx, chosen.y - coreCy) < 255;
          let nearPillar = false;
          for (let pi = 0; pi < pillars.length; pi++) {
            if (Math.hypot(chosen.x - (pillars[pi].x + pillars[pi].w / 2), chosen.y - (pillars[pi].y + pillars[pi].h * 0.65)) < 115) { nearPillar = true; break; }
          }
          list.push({ x: chosen.x, y: chosen.y, r: 18, opened: false, openAnim: 0, risky: nearCore || nearPillar });
        }
        return list;
      })(),
      incense: (function () {
        if (isBoss) return null;
        const padX = 82, padY = 74;
        for (let tries = 0; tries < 60; tries++) {
          const rx = Math.round(arena.left + padX + rng() * (innerW - padX * 2));
          const ry = Math.round(arena.top + padY + rng() * (innerH - padY * 2));
          if (Math.hypot(rx - coreCx, ry - coreCy) < 174) continue;
          if (Math.hypot(rx - cx, ry - (arena.bottom - 58)) < 130) continue;
          let clash = false;
          for (let pi = 0; pi < pillars.length; pi++) {
            const pl = pillars[pi];
            if (Math.hypot(rx - (pl.x + pl.w / 2), ry - (pl.y + pl.h * 0.65)) < 76) { clash = true; break; }
          }
          if (clash) continue;
          for (let bi = 0; bi < braziers.length; bi++) {
            if (Math.hypot(rx - braziers[bi].x, ry - braziers[bi].y) < 68) { clash = true; break; }
          }
          if (clash) continue;
          return { x: rx, y: ry, r: 20, used: false, anim: 0 };
        }
        return { x: arena.left + 96, y: Math.round(cy), r: 20, used: false, anim: 0 };
      })(),
      bell: (function () {
        const padX = 72, padY = 64;
        for (let tries = 0; tries < 60; tries++) {
          const rx = Math.round(arena.left + padX + rng() * (innerW - padX * 2));
          const ry = Math.round(arena.top + padY + rng() * (innerH - padY * 2));
          if (Math.hypot(rx - coreCx, ry - coreCy) < 178) continue;
          if (Math.hypot(rx - cx, ry - (arena.bottom - 58)) < 130) continue;
          let clash = false;
          for (let pi = 0; pi < pillars.length; pi++) {
            const pl = pillars[pi];
            if (Math.hypot(rx - (pl.x + pl.w / 2), ry - (pl.y + pl.h * 0.65)) < 74) { clash = true; break; }
          }
          if (clash) continue;
          for (let bi = 0; bi < braziers.length; bi++) {
            if (Math.hypot(rx - braziers[bi].x, ry - braziers[bi].y) < 62) { clash = true; break; }
          }
          if (clash) continue;
          return { x: rx, y: ry, r: 22, rung: false, ringAnim: 0, resonanceTimer: 0, resonanceUsed: false };
        }
        return { x: arena.right - 92, y: Math.round(cy), r: 22, rung: false, ringAnim: 0, resonanceTimer: 0, resonanceUsed: false };
      })(),
      hp: maxHp,
      maxHp: maxHp,
      corePhase: 1,
      bossGimmick: bossGimmick,
      mirrorShield: mirrorShield,
      mirrorClones: (function () {
        if (bossGimmick !== "mirror_room") return [];
        return mirrorCloneSpots.map(function (sp) {
          return { kind: "mirror_clone", x: sp.x - 44, y: sp.y - 44, w: 88, h: 88, cx: sp.x, cy: sp.y, alive: true, hitFlash: 0 };
        });
      })(),
      mirrorShuffleTimer: 13.0,
      eyeState: "closed",
      eyeTimer: 12.0,
      eyeHitDuringOpen: false,
      luckyTimer: 10.0 + rng() * 14.0,
      luckySpawned: 0,
      coreMoveTimer: 10.5,
      coreTelegraph: 0,
      coreNextPos: null,
      bossHazardTimer: 5.5,
      bossHazardToggle: 0,
      bossPhase2Triggered: false,
      sealBrokenNotified: false,
      scoreMult: stageSpec.scoreMult || 1.0,
      slainKarmaCount: 0,
      aiTier: stageSpec.aiTier || 1,
      isolated: false,
      totalPool: stageSpec.totalPool,
      remainingPool: stageSpec.totalPool,
      maxConcurrent: stageSpec.maxConcurrent,
      baseSpawnInterval: Math.max(1.05, stageSpec.spawnInterval * (diffCfg.spawnIntervalMult || 1.0)),
      spawnTimer: 1.4,
      dropCooldown: 0,
      core: core,
      pillars: pillars,
      walls: walls,
      southDoor: southDoor,
      braziers: braziers,
      beastPositions: beastPositions,
      spawnPoints: spawnPoints,
      props: props,
      entrySpawnPos: { x: cx, y: arena.bottom - 58 }
    };
  }

  return {
    createOutdoorMap: createOutdoorMap,
    createIndoorBuilding: createIndoorBuilding
  };
})();
