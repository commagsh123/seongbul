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
  function createIndoorBuilding(stageSpec, diffCfg) {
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

    // 핵심 체력: 인원수에 정비례! (유저 단/레벨과는 무관)
    const maxHp = Math.round(stageSpec.coreHpBase * diffCfg.coreHpMult * stageSpec.partySize);

    // 중앙 악령핵 (피해 100%, 성불부적 드랍)
    const core = {
      kind: "core",
      label: "악령핵",
      x: cx - 44,
      y: cy - 44,
      w: 88,
      h: 88,
      cx: cx,
      cy: cy,
      hitFlash: 0,
      eyeHitTimer: 0,
      eyeWinceTimer: 0
    };

    // 내부 8자 드리블 회랑형 기둥 배치 (인원수별 4 ~ 12개, 피해 35%, 부적 무드랍)
    const pillars = [];
    const pairs = arSpec.pillarPairs; // 한 줄당 기둥 쌍 수 (2 ~ 6 → 총 4 ~ 12개)
    const topRowY = Math.round(arena.top + innerH * 0.27) - 32;
    const botRowY = Math.round(arena.top + innerH * 0.73) - 32;
    const marginX = Math.round(innerW * 0.17);
    const usableW = innerW - marginX * 2;
    const pw = 44;
    const ph = 64; // 2.5D 세로 입체 기둥

    let pIdx = 1;
    for (let i = 0; i < pairs; i++) {
      const t = pairs === 1 ? 0.5 : i / (pairs - 1);
      const px = Math.round(arena.left + marginX + usableW * t - pw / 2);
      // 중앙 진입로(비단길) 위에는 기둥을 피해서 깔끔한 대칭 회랑 확보
      const nudge = Math.abs(px + pw / 2 - cx) < 76 ? (px + pw / 2 < cx ? -68 : 68) : 0;
      pillars.push({
        kind: "pillar",
        label: "내부 기둥 " + (pIdx++),
        x: px + nudge,
        y: topRowY,
        w: pw,
        h: ph,
        hitFlash: 0,
        dmgTaken: 0,
        poisonCd: 3.5 + (i % 3) * 2.0
      });
      pillars.push({
        kind: "pillar",
        label: "내부 기둥 " + (pIdx++),
        x: px + nudge,
        y: botRowY,
        w: pw,
        h: ph,
        hitFlash: 0,
        dmgTaken: 0,
        poisonCd: 5.0 + ((i + 1) % 3) * 2.0
      });
    }

    if (stageSpec.num % 9 === 3 && pillars.length >= 2) {
      const sHp = Math.max(90, Math.round(maxHp * 0.14));
      pillars[0].sealPillar = true;
      pillars[0].sealHp = sHp;
      pillars[0].sealMaxHp = sHp;
      pillars[0].sealBroken = false;
      const lastP = pillars[pillars.length - 1];
      lastP.sealPillar = true;
      lastP.sealHp = sHp;
      lastP.sealMaxHp = sHp;
      lastP.sealBroken = false;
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
      // 중앙 핵심 제단과 비단길 정중앙은 깔끔하게 비움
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
            const rx = Math.round(arena.left + padX + Math.random() * (innerW - padX * 2));
            const ry = Math.round(arena.top + padY + Math.random() * (innerH - padY * 2));
            if (Math.hypot(rx - cx, ry - cy) < 148) continue;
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
              y: Math.round(arena.top + 110 + Math.random() * Math.max(80, innerH - 220))
            };
          }
          const nearCore = Math.hypot(chosen.x - cx, chosen.y - cy) < 255;
          let nearPillar = false;
          for (let pi = 0; pi < pillars.length; pi++) {
            if (Math.hypot(chosen.x - (pillars[pi].x + pillars[pi].w / 2), chosen.y - (pillars[pi].y + pillars[pi].h * 0.65)) < 115) { nearPillar = true; break; }
          }
          list.push({ x: chosen.x, y: chosen.y, r: 18, opened: false, openAnim: 0, risky: nearCore || nearPillar });
        }
        return list;
      })(),
      incense: (function () {
        // v2.3 일반 채(3·6·9채 보스 전각 제외) 리스크·리턴 기믹: 금단의 향로
        if (stageSpec.num % 3 === 0) return null;
        const padX = 82, padY = 74;
        for (let tries = 0; tries < 60; tries++) {
          const rx = Math.round(arena.left + padX + Math.random() * (innerW - padX * 2));
          const ry = Math.round(arena.top + padY + Math.random() * (innerH - padY * 2));
          if (Math.hypot(rx - cx, ry - cy) < 170) continue;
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
          const rx = Math.round(arena.left + padX + Math.random() * (innerW - padX * 2));
          const ry = Math.round(arena.top + padY + Math.random() * (innerH - padY * 2));
          if (Math.hypot(rx - cx, ry - cy) < 175) continue;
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
      bossGimmick: (stageSpec.num % 9 === 0) ? "mirror_room" : ((stageSpec.num % 9 === 6) ? "moving_core" : ((stageSpec.num % 9 === 3) ? "seal_pillars" : null)),
      mirrorClones: (function () {
        if (stageSpec.num % 9 !== 0) return [];
        const offX = Math.round(Math.min(260, innerW * 0.24));
        const offY = Math.round(Math.min(115, innerH * 0.16));
        return [
          { kind: "mirror_clone", x: cx - offX - 44, y: cy - offY - 44, w: 88, h: 88, cx: cx - offX, cy: cy - offY, alive: true, hitFlash: 0 },
          { kind: "mirror_clone", x: cx + offX - 44, y: cy - offY - 44, w: 88, h: 88, cx: cx + offX, cy: cy - offY, alive: true, hitFlash: 0 }
        ];
      })(),
      mirrorShuffleTimer: 13.0,
      eyeState: "closed",
      eyeTimer: 12.0,
      eyeHitDuringOpen: false,
      luckyTimer: 10.0 + Math.random() * 14.0,
      luckySpawned: 0,
      coreMoveTimer: 10.5,
      coreTelegraph: 0,
      coreNextPos: null,
      bossHazardTimer: 5.5,
      bossHazardToggle: 0,
      bossPhase2Triggered: false,
      sealBrokenNotified: false,
      scoreMult: stageSpec.scoreMult || 1.0,
      slainKarmaCount: 0, // 이번 채에서 무기로 소멸시킨 인질 수 k → 다음 소멸 배수 (k+1)!
      aiTier: stageSpec.aiTier || 1,
      isolated: false, // 인질 전원 성불 시 true → 핵심 피해 +20%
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
