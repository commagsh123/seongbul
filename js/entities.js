/* =========================================================
   entities.js — 성불시켜드립니다 v1.0 전투 엔진
   팩토리얼 업보(k!) · 지능형 AI 연동 · 전술기[F] · 직업 고유 특성 · 유물/패시브/소모품[C] · 물리 파편 · 발소리
   ========================================================= */
window.BES = window.BES || {};

BES.Entities = (function () {
  const C = BES.CONFIG;

  function emitNetSfx(state, key, arg) {
    if (!state || !state.isMulti || !state.netSfxQueue) return;
    state.netSfxSeq = (state.netSfxSeq || 0) + 1;
    state.netSfxQueue.push({ id: state.netSfxSeq, key: key, arg: arg === undefined ? null : arg });
    if (state.netSfxQueue.length > 16) state.netSfxQueue.shift();
  }

  function findPlayerByPid(state, pid) {
    if (!pid || !state) return state ? state.player : null;
    if (state.players && state.players.length > 0) {
      for (let i = 0; i < state.players.length; i++) {
        if (state.players[i].pid === pid) return state.players[i];
      }
    }
    return state.player;
  }

  function ensureMStats(pl) {
    if (!pl) return null;
    if (!pl.mStats) pl.mStats = { dmgDealt: 0, exorcised: 0, healed: 0, karma: 0, coop: 0 };
    return pl.mStats;
  }

  function processBufferedActions(state, p, dt, inp) {
    if (!p || !inp) return;
    if (!p._buf) p._buf = { dash: 0, talisman: 0, tacticalF: 0, skillQ: 0, consumable: 0, reload: 0, swapWeapon: 0 };
    const buf = p._buf;
    const BUF_WIN = 0.12;
    if (inp.dashPressed) { buf.dash = BUF_WIN; inp.dashPressed = false; }
    if (inp.talismanPressed) {
      buf.talisman = BUF_WIN;
      buf.talismanAngle = (typeof inp.talismanAngleOverride === "number") ? inp.talismanAngleOverride : null;
      inp.talismanPressed = false;
      inp.talismanAngleOverride = null;
    }
    if (inp.tacticalFPressed) { buf.tacticalF = BUF_WIN; inp.tacticalFPressed = false; }
    if (inp.skillQPressed) { buf.skillQ = BUF_WIN; inp.skillQPressed = false; }
    if (inp.consumablePressed) { buf.consumable = BUF_WIN; inp.consumablePressed = false; }
    if (inp.reloadPressed) { buf.reload = BUF_WIN; inp.reloadPressed = false; }
    if (inp.swapWeaponPressed) { buf.swapWeapon = BUF_WIN; inp.swapWeaponPressed = false; }

    if (buf.dash > 0 && p.dashCd <= 0 && p.dashTimer <= 0) {
      performDash(state, inp.moveX || 0, inp.moveY || 0);
      buf.dash = 0;
    }
    if (buf.talisman > 0 && state.scene === "indoor" && state.purifyAnim <= 0) {
      throwTalisman(state, buf.talismanAngle);
      buf.talisman = 0;
      buf.talismanAngle = null;
    }
    if (buf.tacticalF > 0 && p.tacticalCd <= 0 && state.scene === "indoor" && state.purifyAnim <= 0) {
      performTacticalF(state);
      buf.tacticalF = 0;
    }
    if (buf.skillQ > 0 && state.scene === "indoor" && state.purifyAnim <= 0) {
      performSkillQ(state);
      buf.skillQ = 0;
    }
    if (buf.consumable > 0 && state.scene === "indoor" && state.purifyAnim <= 0) {
      useConsumable(state);
      buf.consumable = 0;
    }
    if (buf.reload > 0 && state.scene === "indoor") {
      startReload(state);
      buf.reload = 0;
    }
    if (buf.swapWeapon > 0 && state.scene === "indoor") {
      swapWeapon(state);
      buf.swapWeapon = 0;
    }

    if (buf.dash > 0) buf.dash = Math.max(0, buf.dash - dt);
    if (buf.talisman > 0) buf.talisman = Math.max(0, buf.talisman - dt);
    if (buf.tacticalF > 0) buf.tacticalF = Math.max(0, buf.tacticalF - dt);
    if (buf.skillQ > 0) buf.skillQ = Math.max(0, buf.skillQ - dt);
    if (buf.consumable > 0) buf.consumable = Math.max(0, buf.consumable - dt);
    if (buf.reload > 0) buf.reload = Math.max(0, buf.reload - dt);
    if (buf.swapWeapon > 0) buf.swapWeapon = Math.max(0, buf.swapWeapon - dt);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

  function resolveCircleRect(ent, r, rect) {
    const cx = clamp(ent.x, rect.x, rect.x + rect.w);
    const cy = clamp(ent.y, rect.y, rect.y + rect.h);
    const dx = ent.x - cx;
    const dy = ent.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      const d = Math.sqrt(d2) || 0.001;
      const push = r - d;
      ent.x += (dx / d) * push;
      ent.y += (dy / d) * push;
      return true;
    }
    return false;
  }

  function circleHitsRect(cx, cy, r, rect) {
    const nx = clamp(cx, rect.x, rect.x + rect.w);
    const ny = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy <= r * r;
  }

  function getPillarHitbox(pl) {
    return { x: pl.x + 2, y: pl.y + Math.round(pl.h * 0.42), w: pl.w - 4, h: Math.round(pl.h * 0.58) };
  }

  function pointToSegDist(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1, vy = y2 - y1;
    const len2 = vx * vx + vy * vy || 1;
    const t = clamp(((px - x1) * vx + (py - y1) * vy) / len2, 0, 1);
    return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
  }

  function segHitsRect(x1, y1, x2, y2, pad, rect) {
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      if (circleHitsRect(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, pad, rect)) return true;
    }
    return false;
  }

  function isUsingSpecialWeapon(p) {
    return !!(p && p.equip && p.equip.weaponOwned && p.equip.activeWeapon === "special");
  }

  function getEffectiveMagSize(p) {
    if (!p || p.classId !== "gunner") return 0;
    return isUsingSpecialWeapon(p) ? Math.max(5, Math.round((p.magSize || 8) * 0.75)) : (p.magSize || 8);
  }

  function getEffectiveReloadTime(p) {
    if (!p || p.classId !== "gunner") return 0;
    return isUsingSpecialWeapon(p) ? (p.reloadTime * 1.08) : p.reloadTime;
  }

  function getComboMult(combo) {
    if (combo >= 50) return 1.5;
    if (combo >= 25) return 1.25;
    if (combo >= 10) return 1.1;
    return 1.0;
  }

  function getDeathExpMult(totalDeaths) {
    return Math.min(C.SCALING.deathExpBoostMax, 1 + (totalDeaths || 0) * C.SCALING.deathExpBoostStep);
  }

  function getHostageShieldRatio(state) {
    if (!state || !state.hostages) return 0;
    let nonAnimalCount = 0;
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      if (!h.isAnimal && !h.isMimic && !h.isMissionGolden && h.role !== "lucky") nonAnimalCount++;
    }
    const excess = nonAnimalCount - (C.SCALING.hostageShieldGraceCount || 0);
    if (excess <= 0) return 0;
    return Math.min(C.SCALING.hostageShieldMax, excess * C.SCALING.hostageShieldPerUnit);
  }

  // v2.8.0 노데스 연승 광기 보정 (2연승부터 활성 · 최대 8연승 스케일)
  function getStreakBonus(state) {
    const st = (state && state.streak) ? state.streak : 0;
    if (st < 2) return { active: false, streak: st, aspdMult: 1, spdMult: 1, scoreMult: 1, enemySpdMult: 1 };
    const k = Math.min(8, st);
    return {
      active: true,
      streak: st,
      aspdMult: 1 + k * 0.04,
      spdMult: 1 + k * 0.025,
      scoreMult: 1 + k * 0.10,
      enemySpdMult: 1 + k * 0.035
    };
  }

  // v2.8.0 장비 +5강 초월 각성 판정
  function isWeaponTranscended(p) {
    return !!(p && p.equip && p.equip.weaponOwned && p.equip.weaponLevel >= 5 && isUsingSpecialWeapon(p));
  }
  function isShieldTranscended(p) {
    return !!(p && p.equip && p.equip.shieldLevel >= 5);
  }

  // v2.8.7 모바일 모드: 부적 스마트 타겟팅 (320px 이내 우선순위 + 시야선 LOS 우선 · 의태 귀신 제외!)
  function pickSmartTalismanTarget(state, p) {
    if (!state || !p || !state.hostages || state.hostages.length === 0) return null;
    const b = state.building;
    const hasAI = !!(BES.AI && BES.AI.hasLineOfSight && b);
    let bestH = null, bestScore = Infinity;
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      if (!h || h.isMimic) continue;
      const d = dist(p.x, p.y, h.x, h.y);
      const los = hasAI ? BES.AI.hasLineOfSight(b, p.x, p.y, h.x, h.y) : true;
      // 320px 이내에서만 특수 우선순위 적용 (맵 반대편 먼 적 오조준 방지)
      let pri = 4;
      if (d <= 320) {
        if (h.role === "lucky") pri = 1;
        else if (h.isMissionGolden) pri = 2;
        else if (h.isMergedGiant) pri = 3;
      }
      // 시야선 확보(0) > 장애물 가림(10000), 그 안에서 우선순위(pri*1000) + 거리(d)
      const score = (los ? 0 : 10000) + pri * 1000 + d;
      if (score < bestScore) {
        bestScore = score;
        bestH = h;
      }
    }
    return bestH;
  }

  // v2.8.4 모바일 모드 공격 스마트 오토 에임 (안 A: 사선 인질 체크로 오폭 방지 + 거울의 방 스포일러 원천 차단!)
  function computeMobileAutoAim(state, p) {
    if (!state || !state.isMobileMode || !p || p.dead || state.scene !== "indoor") return null;
    const b = state.building;
    if (!b || b.hp <= 0) return null;

    // 파계승은 인질 오폭이 없으므로 가장 가까운 인질/의태 귀신을 자동 조준
    if (p.classId === "monk") {
      const maxR = isUsingSpecialWeapon(p) ? 145 : 95;
      let bestH = null, bestD = maxR;
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        const d = dist(p.x, p.y, h.x, h.y);
        if (d < bestD) { bestD = d; bestH = h; }
      }
      return bestH ? { x: bestH.x, y: bestH.y, angle: Math.atan2(bestH.y - p.y, bestH.x - p.x), label: "인질" } : null;
    }

    const isGunner = (p.classId === "gunner");
    const useSpec = isUsingSpecialWeapon(p);
    const maxRange = isGunner ? 520 : (useSpec ? 160 : 108);
    const ignoreHostageBlock = (p.feverTimer > 0) || (isGunner && p.silverBullets > 0);

    function hasHostageOnPath(tx, ty) {
      if (ignoreHostageBlock) return false;
      const segLen = dist(p.x, p.y, tx, ty);
      const tAng = Math.atan2(ty - p.y, tx - p.x);
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        if (!h || h.isMimic || h.isAnimal || h.immunePhysical) continue;
        const hd = dist(p.x, p.y, h.x, h.y);
        if (hd > segLen + 14) continue;
        if (!isGunner && !useSpec) {
          // 무사 조선도(넓은 부채꼴): 부채꼴 반경 안에 일반 인질이 있으면 오토 에임 금지
          if (hd <= C.CLASSES.warrior.base.range + h.r + 6) {
            let da = Math.atan2(h.y - p.y, h.x - p.x) - tAng;
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            if (Math.abs(da) <= C.CLASSES.warrior.base.arc * 0.55) return true;
          }
        } else {
          const pad = isGunner ? (h.r + 10) : (h.r + 14);
          if (pointToSegDist(h.x, h.y, p.x, p.y, tx, ty) <= pad) return true;
        }
      }
      return false;
    }

    const candidates = [];
    // 1순위: 살아있는 봉인 기둥
    for (let i = 0; i < b.pillars.length; i++) {
      const pl = b.pillars[i];
      if (pl.sealPillar && !pl.sealBroken) {
        const px = pl.x + pl.w / 2, py = pl.y + pl.h * 0.6;
        const d = dist(p.x, p.y, px, py);
        if (d <= maxRange) candidates.push({ pri: 1, d: d, x: px, y: py, label: "봉인 기둥" });
      }
    }
    // 2순위: 의태 귀신
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      if (h.isMimic) {
        const d = dist(p.x, p.y, h.x, h.y);
        if (d <= maxRange) candidates.push({ pri: 2, d: d, x: h.x, y: h.y, label: "의태 귀신" });
      }
    }
    // 3순위: 악령핵 (거울의 방에서는 진짜/가짜 구분 없이 무조건 가장 가까운 핵을 동등 후보로!)
    const aliveClones = (b.bossGimmick === "mirror_room" && b.mirrorClones)
      ? b.mirrorClones.filter(function (cl) { return cl.alive; })
      : [];
    const coreD = dist(p.x, p.y, b.core.cx, b.core.cy);
    if (coreD <= maxRange + 40) {
      candidates.push({ pri: 3, d: coreD, x: b.core.cx, y: b.core.cy, label: aliveClones.length > 0 ? "핵 후보" : "악령핵" });
    }
    for (let ci = 0; ci < aliveClones.length; ci++) {
      const cl = aliveClones[ci];
      const cd = dist(p.x, p.y, cl.cx, cl.cy);
      if (cd <= maxRange + 40) {
        candidates.push({ pri: 3, d: cd, x: cl.cx, y: cl.cy, label: "핵 후보" });
      }
    }

    candidates.sort(function (a, b2) { return a.pri !== b2.pri ? (a.pri - b2.pri) : (a.d - b2.d); });
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!hasHostageOnPath(c.x, c.y)) {
        return { x: c.x, y: c.y, angle: Math.atan2(c.y - p.y, c.x - p.x), label: c.label };
      }
    }
    return null;
  }

  // +5강 초월 방패: 완전방어 발동 시 주변 인질 1명 자동 성불!
  function triggerShieldTranscendExorcise(state, p) {
    if (!isShieldTranscended(p) || !state.hostages || state.hostages.length === 0) return;
    let bestIdx = -1, bestD = 230;
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      if (h.isMimic || h.role === "lucky" || h.isMissionGolden) continue;
      const d = dist(p.x, p.y, h.x, h.y);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    if (bestIdx !== -1) {
      const targetH = state.hostages[bestIdx];
      state.beams.push({ x1: p.x, y1: p.y, x2: targetH.x, y2: targetH.y, color: "#ffe26a", life: 0.42, maxLife: 0.42, width: 4 });
      exorciseHostage(state, targetH, bestIdx, "✨ 초월 방패 성불!", true, true, false, p.pid);
    }
  }

  // v2.8.0 돌발 미션(폭주 황금 인질) 성공 보상: 보유 장비 +1강 즉시 강화!
  function grantMissionEquipUpgrade(state, actorP) {
    const p = actorP || state.player;
    if (!p || !p.equip) return;
    const eqCls = C.EQUIPMENT && C.EQUIPMENT[p.classId];
    if (!eqCls) return;
    const maxEnh = C.EQUIPMENT.maxEnhance || 5;
    let msg = "";
    if (!p.equip.weaponOwned) {
      p.equip.weaponOwned = true;
      p.equip.weaponLevel = 0;
      p.equip.activeWeapon = "special";
      if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.weapon.id, 0);
      msg = "⭐ 돌발 미션 성공! [" + eqCls.weapon.name + "] 획득!";
    } else if (p.equip.weaponLevel < maxEnh) {
      p.equip.weaponLevel += 1;
      if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.weapon.id, p.equip.weaponLevel);
      msg = "⭐ 돌발 미션 성공! [" + eqCls.weapon.name + " +" + p.equip.weaponLevel + "] 강화!";
    } else if (p.equip.shieldLevel < 0) {
      p.equip.shieldLevel = 0;
      if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.shield.id, 0);
      recalcPlayerStats(p, p.upgrades || state.upgrades, state.hiddenBuffStacks, p.relics || state.relics, p.passives || state.passives);
      msg = "⭐ 돌발 미션 성공! [" + eqCls.shield.name + "] 획득!";
    } else if (p.equip.shieldLevel < maxEnh) {
      p.equip.shieldLevel += 1;
      if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.shield.id, p.equip.shieldLevel);
      recalcPlayerStats(p, p.upgrades || state.upgrades, state.hiddenBuffStacks, p.relics || state.relics, p.passives || state.passives);
      msg = "⭐ 돌발 미션 성공! [" + eqCls.shield.name + " +" + p.equip.shieldLevel + "] 강화!";
    } else {
      p.soulStones += 15;
      state.stats.stageScore += 500;
      state.stats.totalScore += 500;
      msg = "⭐ 돌발 미션 성공! 장비 만강 보상: 영혼석 +15 · 공적 +500!";
    }
    if (BES.Audio.equipAcquireFanfare) BES.Audio.equipAcquireFanfare();
    else BES.Audio.allExorcised();
    emitNetSfx(state, "equipAcquireFanfare");
    addFloatText(state, p.x, p.y - 54, msg, "#ffe26a", true);
    if (state.onToast) state.onToast(msg);
  }

  // v2.8.0 돌발 미션(붉은 촛대) 끄기 처리
  function extinguishMissionCandle(state, candle) {
    const b = state.building;
    if (!b || !b.mission || b.mission.kind !== "candles" || b.mission.status !== "active" || !candle || !candle.lit) return;
    candle.lit = false;
    b.mission.doneCount = (b.mission.doneCount || 0) + 1;
    if (BES.Audio.candleOut) BES.Audio.candleOut(); else BES.Audio.pickup();
    addBurst(state, candle.x, candle.y, "#ff5c77", 14);
    state.rings.push({ x: candle.x, y: candle.y, r: 8, maxR: 52, color: "#ffe26a", life: 0.34, maxLife: 0.34 });
    addFloatText(state, candle.x, candle.y - 24, "🕯 촛대 끔! (" + b.mission.doneCount + "/3)", "#ffe26a", true);
    if (b.mission.doneCount >= b.mission.totalCount) {
      b.mission.status = "done";
      b.missionScoreMult = 1.5;
      const diffCap = (C.DIFFICULTIES[state.diffId] && C.DIFFICULTIES[state.diffId].stageTimeLimit) || C.STAGE_TIME_LIMIT;
      state.stageTimeLeft = Math.min(diffCap, state.stageTimeLeft + 8.0);
      BES.Audio.allExorcised();
      emitNetSfx(state, "allExorcised");
      addShake(state, 5);
      addFloatText(state, b.core.cx, b.core.cy - 86, "🕯 돌발 미션 성공! 공적 ×1.5 · +8초!", "#ffe26a", true);
      if (state.onToast) state.onToast("🕯 붉은 촛대 3개 소등 성공! 이번 채 공적 ×1.5 & 정화 시간 +8초!");
    }
  }

  // v2.8.0 의태 귀신(가짜 인질) 소환 & 퇴치 (무기 직타 처치 · 업보 없음 · 부적 튕김 환급)
  function spawnMimicGhost(state) {
    const b = state.building;
    if (!b || b.hp <= 0) return null;
    const A = b.arena;
    const disguises = ["melee1", "melee2", "ranged1"];
    const typeId = disguises[Math.floor(Math.random() * disguises.length)];
    const def = C.HOSTAGE_TYPES[typeId] || C.HOSTAGE_TYPES.melee1;
    const stageScale = 1 + Math.max(0, b.stageNum - 1) * 0.14;
    let sx = b.cx, sy = b.cy;
    for (let tries = 0; tries < 24; tries++) {
      const rx = A.left + 68 + Math.random() * Math.max(80, (A.right - A.left) - 136);
      const ry = A.top + 64 + Math.random() * Math.max(80, (A.bottom - A.top) - 140);
      if (Math.hypot(rx - b.core.cx, ry - b.core.cy) < 110) continue;
      if (state.player && Math.hypot(rx - state.player.x, ry - state.player.y) < 155) continue;
      sx = rx; sy = ry; break;
    }
    const maxHp = Math.round(def.hp * 1.35 * stageScale);
    const h = {
      id: ++state.nextEntityId,
      typeId: typeId,
      name: "의태 귀신",
      role: "melee",
      elite: false,
      broken: false,
      isMimic: true,
      mimicRevealed: false,
      mimicGlitchClock: Math.random() * 1.5,
      scale: 1.04,
      x: sx, y: sy, r: 15,
      hp: maxHp, maxHp: maxHp,
      atk: Math.round(def.atk * 1.15 * stageScale),
      def: 2,
      spd: computeHostageSpeed(state, def.spd * 1.06, typeId, false),
      aspd: def.aspd,
      reach: def.reach,
      score: 320, exp: 38, soulValue: 2,
      attackCd: 0.9, contactCd: 0, aiTimer: 0.5, flankSign: 1, flanker: true,
      lungePhase: "none", lungeTimer: 0, lungeMaxWindup: C.SCALING.meleeLungeWindup,
      lungeVx: 0, lungeVy: 0, lungeTargetX: sx, lungeTargetY: sy,
      chargeTimer: 0, chargeMax: C.SCALING.rangedChargeTime, chargeAimX: 0, chargeAimY: 0,
      stunTimer: 0, bindTimer: 0, fearTimer: 0, knockVx: 0, knockVy: 0,
      tauntTimer: 0, confused: false, facingAngle: Math.PI / 2,
      enraged: false, enrageTimer: 0, fleeTimer: 0, hurtFlash: 0,
      bobPhase: Math.random() * 6.28, animTime: 0,
      talismanHp: 1, talismanMaxHp: 1, sealBreakEnrageTimer: 0
    };
    state.hostages.push(h);
    state.rings.push({ x: sx, y: sy, r: 8, maxR: 46, color: "#ff3b5c", life: 0.36, maxLife: 0.36 });
    addBurst(state, sx, sy, "#b84dff", 12);
    return h;
  }

  function killMimicGhost(state, h, idx, actorPid) {
    state.hostages.splice(idx, 1);
    if (BES.Audio.eliteExorcise) BES.Audio.eliteExorcise(); else BES.Audio.gearBreak();
    emitNetSfx(state, "eliteExorcise");
    addHitstop(state, 0.042);
    addShake(state, 7);
    state.stats.stageScore += 320;
    state.stats.totalScore += 320;
    const ms = ensureMStats(findPlayerByPid(state, actorPid));
    if (ms) ms.exorcised += 1;
    gainExp(state, 38);
    spawnDrop(state, "soul", h.x, h.y, 2);
    state.rings.push({ x: h.x, y: h.y, r: 10, maxR: 210, color: "#ff4d6d", life: 0.45, maxLife: 0.45 });
    addBurst(state, h.x, h.y, "#ff3b5c", 22);
    addBurst(state, h.x, h.y, "#ffe26a", 14);
    for (let i = 0; i < state.hostages.length; i++) {
      const oh = state.hostages[i];
      if (dist(h.x, h.y, oh.x, oh.y) <= 210) {
        oh.stunTimer = Math.max(oh.stunTimer, 1.8);
        oh.lungePhase = "none";
        oh.chargeTimer = 0;
      }
    }
    addFloatText(state, h.x, h.y - 30, "👹 의태 귀신 퇴치! 주변 인질 기절!", "#ffe26a", true);
  }

  // ---------------------------------------------------------
  // 플레이어 생성 및 통합 스탯 파이프라인 연동 (노힐 원칙 엄수!)
  // ---------------------------------------------------------
  function createPlayer(classId, diffId, upgrades, keepProgress, hiddenBuffStacks, relics, passives, equip) {
    const cls = C.CLASSES[classId];
    const diff = C.DIFFICULTIES[diffId] || C.DIFFICULTIES.normal;

    const p = {
      pid: 1,
      nick: cls.name,
      dead: false,
      deaths: 0,
      mStats: { dmgDealt: 0, exorcised: 0, healed: 0, karma: 0, coop: 0 },
      _buf: { dash: 0, talisman: 0, tacticalF: 0, skillQ: 0, consumable: 0, reload: 0, swapWeapon: 0 },
      pingText: "",
      pingColor: "#ffe26a",
      pingTimer: 0,
      upgrades: upgrades || null,
      readyNext: false,
      classId: classId,
      name: cls.name,
      x: 640, y: 580,
      vx: 0, vy: 0,
      r: 14,
      facing: 1,
      aimAngle: -Math.PI / 2,
      walkTime: 0,
      stepTimer: 0,

      level: keepProgress ? keepProgress.level : 1,
      exp: keepProgress ? keepProgress.exp : 0,
      expNext: Math.round(58 * Math.pow(1.32, (keepProgress ? keepProgress.level : 1) - 1)),

      relics: relics || {},
      passives: passives || [],
      equip: equip || { weaponOwned: false, weaponLevel: -1, activeWeapon: "default", shieldLevel: -1 },
      shieldGuardCd: 0,
      thrustVisual: 0,
      thrustLen: 118,
      thrustWide: false,
      beadPunchVisual: 0,
      moktakVisual: 0,
      monkKarmaCount: 0,
      monkKarmaReady: false,
      noCoreWarnCd: 0,
      swapBonusTimer: 0,
      synergyWardCd: 0,
      dashCdMult: 1.0,
      consumable: keepProgress ? (keepProgress.consumable || null) : null,

      hp: 0,
      maxHp: 100,
      atk: 20,
      def: 5,
      spd: 184,
      aspd: 2.35,
      critChance: 0.15,
      critDmgMult: 1.45,
      coreDmgMult: 1.0,
      wallDmgMult: 0.05,
      wallDropChance: 0.0,
      talismanDropAdd: 0.0,
      talismanSaveChance: 0.0,
      talismanSpdMult: 1.0,
      talismanRadiusMult: 1.0,
      awakenedVows: (keepProgress && keepProgress.awakenedVows) ? Object.assign({}, keepProgress.awakenedVows) : {},
      pickupRadius: 64,
      dropLifetimeAdd: 0,
      slowResist: 0.0,
      poisonDurMult: 1.0,
      poisonDmgMult: 1.0,
      dmgTakenMult: 1.0,
      enemyProjSpdMult: 1.0,
      visionBonusMult: 1.0,
      lungeWindupAdd: 0.0,

      // 직업 고유 특성 상태
      swordSoulCount: 0,       // 무사 검심 (5타마다 확정 치명+범위 확장)
      swordSoulReady: false,
      silverBullets: 0,        // 포수 퇴마 은탄 (완벽 장전 후 2발 인질 관통)
      focusTimer: 0,           // 포수 정지 집중 사격 타이머 (0.4초+)
      isFocused: false,
      prevMoveX: 0,
      prevMoveY: 0,
      dustCd: 0,
      poisonFootTimer: 0,
      poisonFootStepCd: 0,

      ammo: 0,
      magSize: 0,
      reloadTime: 0,
      reloading: false,
      reloadElapsed: 0,
      reloadCuePlayed: false,
      activeReloadUsed: false,
      activeCritTimer: 0,
      penanceStack: 0,
      penanceReady: false,
      talismanChainCd: 0,

      guardReady: classId === "warrior" && diff.warriorGuardInterval > 0,
      guardCooldown: 0,

      attackCd: 0,
      swingVisual: 0,
      swingDir: 1,
      swingWide: false,
      muzzleFlash: 0,
      gunRecoil: 0,

      // 전술 액티브 [F]
      tacticalCd: 0,
      tacticalMaxCd: cls.skillFCd || 10.0,

      // 회피(대시) & 선공의 기세 & 소모품 버프
      dashCd: 0,
      dashMaxCd: 1.5,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: -1,
      dashGrazeDone: false,
      dashStrikeTimer: 0,
      vanguardTimer: 0,       // 대시 입장 '선공의 기세' (3초 이속 +20%)
      exorciseCombo: 0,
      exorciseComboTimer: 0,
      feverTimer: 0,
      feverCount: 0,
      swiftAspdTimer: 0,      // 축지 신법 간발의 회피 공속 버프 (2초)
      wardCharges: keepProgress ? (keepProgress.wardCharges || 0) : 0, // 호신부 피격 1회 무효화
      stealthTimer: 0,        // 연막부 3초 은신
      galeTimer: 0,           // 광풍 부채 5초 공속+35% & 무탄약
      lastSeenX: 640,
      lastSeenY: 580,

      invulnTimer: 1.2,
      genbuInvuln: 0,
      hasteTimer: 0,
      hurtFlash: 0,

      poisonTimer: 0,
      poisonTick: 0,
      poisonDps: 0,

      talismans: keepProgress ? Math.max(2, keepProgress.talismans) : 2,
      soulStones: keepProgress ? keepProgress.soulStones : 0
    };

    recalcPlayerStats(p, upgrades, hiddenBuffStacks, relics, passives);

    // 노힐 원칙: 다음 채 이동 시 남은 체력 그대로 유지! 최초 출정/부활 시에만 100% 복구!
    if (keepProgress && typeof keepProgress.hp === "number" && keepProgress.hp > 0) {
      p.hp = Math.min(p.maxHp, keepProgress.hp);
    } else {
      p.hp = p.maxHp;
    }

    if (p.classId === "gunner") {
      const effMag = getEffectiveMagSize(p);
      p.ammo = (keepProgress && typeof keepProgress.ammo === "number")
        ? Math.min(effMag, keepProgress.ammo)
        : effMag;
    }
    return p;
  }

  function recalcPlayerStats(p, upgrades, hiddenBuffStacks, relics, passives) {
    if (relics) p.relics = relics;
    if (passives) p.passives = passives;
    const st = BES.Systems.computePlayerStats(p, upgrades, hiddenBuffStacks, p.relics, p.passives);
    p.maxHp = Math.round(st.maxHp);
    if (p.hp > 0) p.hp = Math.min(p.maxHp, p.hp); // 노힐: 최대 체력 증가 시 현재 체력 미회복!
    p.atk = Math.round(st.atk);
    p.def = Math.round(st.def);
    p.spd = Math.round(st.spd);
    p.aspd = st.aspd;
    p.critChance = st.critChance;
    p.critDmgMult = st.critDmgMult;
    p.coreDmgMult = st.coreDmgMult;
    p.wallDmgMult = st.wallDmgMult;
    p.wallDropChance = st.wallDropChance;
    p.talismanDropAdd = st.talismanDropAdd;
    p.talismanSaveChance = st.talismanSaveChance;
    p.talismanSpdMult = st.talismanSpdMult;
    p.talismanRadiusMult = st.talismanRadiusMult || 1.0;
    p.pickupRadius = st.pickupRadius;
    p.dropLifetimeAdd = st.dropLifetimeAdd;
    p.slowResist = st.slowResist;
    p.poisonDurMult = st.poisonDurMult;
    p.poisonDmgMult = st.poisonDmgMult;
    p.dmgTakenMult = st.dmgTakenMult || 1.0;
    p.enemyProjSpdMult = st.enemyProjSpdMult || 1.0;
    p.visionBonusMult = st.visionBonusMult;
    p.lungeWindupAdd = st.lungeWindupAdd;
    p.dashCdMult = st.dashCdMult || 1.0;
    p.dashMaxCd = Number((1.5 * p.dashCdMult).toFixed(2));

    if (p.classId === "gunner") {
      p.magSize = Math.round(st.magSize);
      p.reloadTime = st.reloadTime;
      if (p.ammo > p.magSize) p.ammo = p.magSize;
    }
  }

  // ---------------------------------------------------------
  // 인질 속도 & 입장 시점 단 비례 공식
  // ---------------------------------------------------------
  function getPlayerEffectiveSpd(state) {
    const rawSlow = (state.building && state.building.stageSpec) ? state.building.stageSpec.moveSlow : 0.02;
    const resist = state.player ? (state.player.slowResist || 0) : 0;
    const slow = rawSlow * (1 - resist);
    if (!state.player) return C.CLASSES[state.classId || "warrior"].base.spd * (1 - slow);
    return state.player.spd * (1 - slow);
  }

  function computeHostageSpeed(state, baseSpd, typeId, elite) {
    const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const sc = C.SCALING;
    const b = state.building;
    const stageIdx = Math.max(0, (b ? b.stageNum : (state.stageNum || 1)) - 1);
    const entryLvAdd = b ? (b.entryLvAdd || 0) : 0;
    const conceptSpd = (b && b.concept) ? b.concept.hostageSpdMult : 1.0;

    const progFactor = sc.stage1BaseSpdRatio + stageIdx * sc.stageSpdStep + entryLvAdd * sc.entryLevelSpdStep;
    const chSpdMult = (state.chapterMod && state.chapterMod.id === "tal_rich") ? 1.06 : 1.0;
    const stB = getStreakBonus(state);
    const rawSpd = baseSpd * progFactor * diff.enemySpdMult * conceptSpd * chSpdMult * stB.enemySpdMult * (elite ? 1.10 : 1.0);
    const pEffSpd = getPlayerEffectiveSpd(state);
    const isFast = elite || typeId === "melee4";
    const cap = pEffSpd * (isFast ? sc.fastSpdCapRatio : sc.normalSpdCapRatio) * (stB.active ? 1.08 : 1.0);
    return Math.round(Math.min(rawSpd, cap));
  }

  function getHostageScalingInfo(state) {
    const meleeSpd = computeHostageSpeed(state, C.HOSTAGE_TYPES.melee1.spd, "melee1", false);
    const pEff = Math.max(1, getPlayerEffectiveSpd(state));
    return {
      entryLevel: state.building ? (state.building.entryLevel || 1) : 1,
      entryLvAdd: state.building ? (state.building.entryLvAdd || 0) : 0,
      spdRatioPct: Math.round((meleeSpd / pEff) * 100)
    };
  }

  function pickHostageType(stageSpec) {
    const weights = stageSpec.weights;
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i].w;
    let r = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i].w;
      if (r <= 0) return weights[i].type;
    }
    return "melee1";
  }

  function spawnHostage(state, forcedType, forcedPos, ignoreCap) {
    const b = state.building;
    if (!b || b.remainingPool <= 0) return null;
    if (!ignoreCap && state.hostages.length >= b.maxConcurrent) return null;

    const stageSpec = b.stageSpec;
    const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const sc = C.SCALING;
    const typeId = forcedType || pickHostageType(stageSpec);
    const def = C.HOSTAGE_TYPES[typeId];
    const chEliteAdd = (state.chapterMod && state.chapterMod.id === "blood_hunt") ? 0.08 : 0;
    const eliteChance = stageSpec.baseEliteChance + diff.eliteBonusChance + chEliteAdd;
    const elite = Math.random() < eliteChance;
    const mult = elite ? 1.85 : 1.0;

    let pt = forcedPos;
    if (!pt) {
      let bestPts = [];
      for (let i = 0; i < b.spawnPoints.length; i++) {
        const spPt = b.spawnPoints[i];
        if (!state.player || dist(spPt.x, spPt.y, state.player.x, state.player.y) > 210) {
          bestPts.push(spPt);
        }
      }
      if (bestPts.length === 0) bestPts = b.spawnPoints;
      pt = bestPts[Math.floor(Math.random() * bestPts.length)];
    }

    const A = b.arena;
    const stageIdx = Math.max(0, b.stageNum - 1);
    const entryLvAdd = b.entryLvAdd || 0;
    const stageScale = 1 + stageIdx * 0.14;
    const entryHpScale = 1 + entryLvAdd * sc.entryLevelHostageHpStep;
    const entryAtkScale = 1 + entryLvAdd * sc.entryLevelHostageAtkStep;

    const maxHp = Math.round(def.hp * diff.enemyHpMult * stageScale * entryHpScale * mult);
    const atkVal = Math.round(def.atk * diff.enemyAtkMult * stageScale * entryAtkScale * mult);

    const hx = clamp(pt.x + (Math.random() - 0.5) * 44, A.left + 28, A.right - 28);
    const hy = clamp(pt.y + (Math.random() - 0.5) * 44, A.top + 28, A.bottom - 28);
    b.remainingPool = Math.max(0, b.remainingPool - 1);

    const h = {
      id: ++state.nextEntityId,
      typeId: typeId,
      name: (elite ? "강화 " : "") + def.name,
      role: def.role,
      elite: elite,
      broken: false,
      scale: elite ? 1.22 : 1.0,
      x: hx, y: hy,
      r: elite ? 17 : 14,
      hp: maxHp, maxHp: maxHp,
      atk: atkVal,
      def: Math.round(def.def * (elite ? 1.6 : 1.0)),
      spd: computeHostageSpeed(state, def.spd, typeId, elite),
      aspd: def.aspd * (elite ? 1.20 : 1.0),
      reach: def.reach,
      score: Math.round(def.score * (elite ? 2.0 : 1.0)),
      exp: Math.round(def.exp * (elite ? 2.0 : 1.0)),
      soulValue: elite ? def.soulValue * 2 : def.soulValue,

      attackCd: 0.85 + Math.random() * 0.75,
      contactCd: 0,
      aiTimer: 0.5 + Math.random() * 1.0,
      flankSign: Math.random() < 0.5 ? -1 : 1,
      flanker: (state.nextEntityId % 2 === 0) || def.tier >= 3, // 양각 포위 담당 여부
      lungePhase: "none",
      lungeTimer: 0,
      lungeMaxWindup: sc.meleeLungeWindup,
      lungeVx: 0, lungeVy: 0,
      lungeTargetX: hx, lungeTargetY: hy,
      chargeTimer: 0,          // 원거리/독항아리 차징 예고!
      chargeMax: sc.rangedChargeTime,
      chargeAimX: 0, chargeAimY: 0,
      stunTimer: 0,            // 칼등 쳐내기 기절
      bindTimer: 0,            // 속박 주술줄 속박
      fearTimer: 0,            // 파계승 사자후 공포 도주
      knockVx: 0, knockVy: 0,
      tauntTimer: 0,
      confused: false,         // 연막부 은신 시 '?' 수색 표시
      facingAngle: Math.PI / 2,
      enraged: false,
      enrageTimer: 0,
      fleeTimer: def.role === "lucky" ? 8.0 : 0,
      hurtFlash: 0,
      bobPhase: Math.random() * Math.PI * 2,
      animTime: Math.random() * 6.28,
      talismanHp: elite ? 2 : 1,
      talismanMaxHp: elite ? 2 : 1,
      sealBreakEnrageTimer: 0
    };

    state.hostages.push(h);
    state.summonPortals.push({
      x: h.x, y: h.y, r: elite ? 32 : 24,
      color: elite ? "#ff3b5c" : "#a87cff",
      life: 0.65, maxLife: 0.65
    });
    addBurst(state, h.x, h.y, elite ? "#ff3b5c" : "#8e6ee6", elite ? 14 : 7);
    return h;
  }

  // ---------------------------------------------------------
  // 시각 효과 / 데칼 / 물리 바운스 파편 / 플로팅 텍스트
  // ---------------------------------------------------------
  function addFloatText(state, x, y, text, color, big) {
    if (state.floatTexts.length >= 24) {
      let dropIdx = -1;
      for (let i = 0; i < state.floatTexts.length; i++) {
        if (!state.floatTexts[i].big) { dropIdx = i; break; }
      }
      state.floatTexts.splice(dropIdx >= 0 ? dropIdx : 0, 1);
    }
    state.floatTexts.push({
      id: ++state.nextEntityId,
      x: x, y: y, vy: big ? -48 : -34,
      text: text, color: color || "#fff", big: !!big,
      life: big ? 1.15 : 0.82, maxLife: big ? 1.15 : 0.82
    });
  }

  function addBurst(state, x, y, color, count) {
    const maxPt = (BES.Input && BES.Input.getState().touchMode) ? 55 : 90;
    const avail = Math.max(0, maxPt - state.particles.length);
    const n = Math.min(count, avail > 0 ? avail : Math.min(count, 4));
    if (avail === 0 && n > 0 && state.particles.length >= n) state.particles.splice(0, n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 135;
      state.particles.push({
        x: x, y: y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        size: 2 + Math.floor(Math.random() * 3), color: color,
        life: 0.25 + Math.random() * 0.35, maxLife: 0.6
      });
    }
  }

  function addDustPuff(state, x, y, count) {
    for (let i = 0; i < (count || 4); i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * 44;
      state.particles.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 8,
        y: y + 12 + (Math.random() - 0.5) * 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6 - 8,
        size: 3 + Math.floor(Math.random() * 3),
        color: "#b8b0a2",
        life: 0.26 + Math.random() * 0.18,
        maxLife: 0.44
      });
    }
  }

  function addGunSmoke(state, x, y, ang) {
    for (let i = 0; i < 4; i++) {
      state.particles.push({
        kind: "smoke",
        x: x + Math.cos(ang) * 4 + (Math.random() - 0.5) * 5,
        y: y + Math.sin(ang) * 4 + (Math.random() - 0.5) * 5,
        vx: Math.cos(ang) * (12 + Math.random() * 18) + (Math.random() - 0.5) * 14,
        vy: -24 - Math.random() * 24,
        size: 4 + Math.floor(Math.random() * 3),
        color: "#c8d0dc",
        life: 0.36 + Math.random() * 0.22,
        maxLife: 0.58
      });
    }
  }

  function addExorcisePetals(state, x, y, count) {
    for (let i = 0; i < (count || 6); i++) {
      state.particles.push({
        kind: "petal",
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 28,
        vy: -36 - Math.random() * 38,
        phase: Math.random() * 6.28,
        size: 3 + Math.floor(Math.random() * 2),
        color: i % 2 === 0 ? "#8ff7d0" : "#ffe999",
        life: 0.85 + Math.random() * 0.45,
        maxLife: 1.30
      });
    }
  }

  function addDecal(state, kind, x, y, angle, color) {
    state.decals.push({ kind: kind, x: x, y: y, angle: angle || 0, color: color || "#888", age: 0, maxAge: 34 });
    if (state.decals.length > C.MAX_DECALS) state.decals.shift();
  }

  // 장비 파손 시 포물선 물리 바운스 파편 생성!
  function addBounceDebris(state, x, y, color, kind, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const hSpd = 65 + Math.random() * 95;
      state.debris.push({
        x: x, y: y, z: 10 + Math.random() * 10,
        vx: Math.cos(a) * hSpd, vy: Math.sin(a) * hSpd,
        vz: 115 + Math.random() * 75,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 14,
        bounces: 0,
        color: color,
        kind: kind || "shard"
      });
    }
  }

  function addVeinPulse(state, x1, y1, x2, y2, color) {
    state.veinPulses.push({ x1: x1, y1: y1, x2: x2, y2: y2, color: color || "#d9364e", life: 0.42, maxLife: 0.42 });
  }

  function addShake(state, mag) {
    state.shake = Math.max(state.shake, mag);
    if (mag >= 3.5 && BES.Input && typeof BES.Input.vibrate === "function") {
      BES.Input.vibrate(Math.min(220, Math.round(mag * 18)), Math.min(0.85, mag / 12), Math.min(1.0, mag / 10));
    }
  }
  function addHitstop(state, sec) { state.hitstop = Math.max(state.hitstop, sec); }

  function spawnDrop(state, kind, x, y, value) {
    const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const A = state.building.arena;
    const extraLife = state.player ? (state.player.dropLifetimeAdd || 0) : 0;
    const nx = clamp(x, A.left + 24, A.right - 24);
    const ny = clamp(y, A.top + 24, A.bottom - 24);
    const addVal = Math.max(1, value || 1);
    const lifeSec = diff.dropLifetime + extraLife;

    // v2.7.7 드랍 자동 합치기 (부적·영혼석 44px 이내 병합 / 다발 시 160px 확장 병합)
    if (kind === "talisman" || kind === "soul") {
      const mergeR = state.drops.length >= 36 ? 160 : 44;
      const mergeR2 = mergeR * mergeR;
      let best = null;
      let bestD2 = mergeR2;
      for (let i = 0; i < state.drops.length; i++) {
        const dr = state.drops[i];
        if (dr.kind !== kind) continue;
        const dx = dr.x - nx, dy = dr.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestD2) {
          bestD2 = d2;
          best = dr;
        }
      }
      if (best) {
        best.value = (best.value || 1) + addVal;
        best.life = Math.max(best.life, lifeSec);
        best.maxLife = Math.max(best.maxLife, lifeSec);
        best.mergePop = 0.24;
        return;
      }
    }

    state.drops.push({
      kind: kind,
      x: nx,
      y: ny,
      value: addVal,
      life: lifeSec,
      maxLife: lifeSec,
      bob: Math.random() * Math.PI * 2,
      mergePop: 0
    });
  }

  // ---------------------------------------------------------
  // 플레이어 피해 / 경험치 (노힐 엄수 · 호신부 1회 무효화 · 해독 향낭)
  // ---------------------------------------------------------
  // v2.8.9 4대 히든 서약 파기 처리 (이미 각성한 서약은 연속 기록만 마감하고 각성 효과는 계속 유지!)
  function breakRunVow(state, vowId) {
    if (!state || !state.vows || !state.vows[vowId]) return false;
    const rv = state.vows[vowId];
    if (!rv.intact) return false;
    rv.intact = false;
    rv.brokenAtStage = state.stageNum || 1;
    const defs = (C && C.HIDDEN_VOWS) || [];
    const def = defs.find(function (d) { return d.id === vowId; });
    if (def) {
      if (!rv.awakened) {
        if (BES.Audio && BES.Audio.vowBreak) BES.Audio.vowBreak();
        if (state.player && state.scene === "indoor") {
          addFloatText(state, state.player.x, state.player.y - 46, "💔 서약 파기: " + def.name, "#ff8da3", false);
        }
        if (state.onToast) state.onToast("💔 [" + def.name + "] 서약이 깨졌습니다 (" + def.condText + ")");
      } else {
        if (state.onToast) state.onToast("📜 [" + def.name + "] 연속 기록 " + (rv.maxIntactStage || 0) + "채 마감 (각성 효과는 계속 유지)");
      }
    }
    if (typeof state.onVowChanged === "function") state.onVowChanged(vowId, "broken");
    return true;
  }

  function damagePlayer(state, rawDmg, sourceLabel, applyPoisonDps, srcX, srcY, targetP) {
    const p = targetP || state.player;
    if (!p || p.dead) return;
    if (state.mode !== "playing" || state.scene !== "indoor" || state.purifyAnim > 0) return;
    if (p.dashTimer > 0 || p.invulnTimer > 0 || p.genbuInvuln > 0) return;
    if (typeof srcX === "number" && typeof srcY === "number" && state.dmgIndicators) {
      state.dmgIndicators.push({
        angle: Math.atan2(srcY - p.y, srcX - p.x),
        life: 0.65,
        maxLife: 0.65
      });
    }

    // v2.6 파계승 전용 방패 '금강 가사': 주기적 피격 1회 완전 방어 + 주변 인질 1.2초 경직!
    if (p.classId === "monk" && p.equip && p.equip.shieldLevel >= 0 && p.shieldGuardCd <= 0) {
      const shCfg = C.EQUIPMENT.monk.shield;
      p.shieldGuardCd = Math.max(shCfg.minCd, shCfg.baseCd - p.equip.shieldLevel * shCfg.cdStep);
      p.invulnTimer = 0.60;
      if (BES.Audio.shieldGuard) BES.Audio.shieldGuard();
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 118, color: "#ff9d47", life: 0.40, maxLife: 0.40 });
      addBurst(state, p.x, p.y, "#ffe26a", 18);
      for (let hi = 0; hi < state.hostages.length; hi++) {
        const hh = state.hostages[hi];
        const hd = dist(p.x, p.y, hh.x, hh.y);
        if (hd <= 122) {
          hh.stunTimer = Math.max(hh.stunTimer, 1.2);
          hh.lungePhase = "none";
          hh.chargeTimer = 0;
        }
      }
      addFloatText(state, p.x, p.y - 32, "🛡 금강 가사 방어!", "#ff9d47", true);
      triggerShieldTranscendExorcise(state, p);
      return;
    }

    // v2.2 무사 전용 방패 '호신 등패': 주기적 피격 1회 완전 방어 + 주변 인질 피해 없이 밀침!
    if (p.classId === "warrior" && p.equip && p.equip.shieldLevel >= 0 && p.shieldGuardCd <= 0) {
      const shCfg = C.EQUIPMENT.warrior.shield;
      p.shieldGuardCd = Math.max(shCfg.minCd, shCfg.baseCd - p.equip.shieldLevel * shCfg.cdStep);
      p.invulnTimer = 0.55;
      if (BES.Audio.shieldGuard) BES.Audio.shieldGuard();
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 88, color: "#59d99b", life: 0.36, maxLife: 0.36 });
      addBurst(state, p.x, p.y, "#59d99b", 16);
      for (let hi = 0; hi < state.hostages.length; hi++) {
        const hh = state.hostages[hi];
        const hd = dist(p.x, p.y, hh.x, hh.y);
        if (hd <= 112) {
          const ang = Math.atan2(hh.y - p.y, hh.x - p.x);
          hh.knockVx = Math.cos(ang) * 380;
          hh.knockVy = Math.sin(ang) * 380;
          hh.lungePhase = "none";
        }
      }
      addFloatText(state, p.x, p.y - 32, "🛡 호신 등패 방어!", "#59d99b", true);
      triggerShieldTranscendExorcise(state, p);
      return;
    }

    // 소모품 '호신부' 결계 방어막: 피격 1회 완전 무효화! (노힐 원칙 준수)
    if (p.wardCharges > 0) {
      p.wardCharges -= 1;
      p.invulnTimer = 0.65;
      BES.Audio.wardBlock();
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 62, color: "#59d99b", life: 0.36, maxLife: 0.36 });
      addBurst(state, p.x, p.y, "#59d99b", 14);
      addFloatText(state, p.x, p.y - 30, "호신부 결계 방어!", "#59d99b", true);
      return;
    }

    let ironShieldMult = 1.0;
    if (p.classId === "gunner" && p.equip && p.equip.shieldLevel >= 0 && (p.reloading || p.isFocused)) {
      ironShieldMult = 0.60;
      addFloatText(state, p.x, p.y - 40, "🛡 철패 경감 -40%", "#67d6ff", false);
    }
    let dmg = Math.max(2, Math.round((rawDmg - p.def * 0.65) * (p.dmgTakenMult || 1.0) * ironShieldMult));

    if (p.classId === "warrior" && p.guardReady) {
      const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
      dmg = Math.max(1, Math.round(dmg * (1 - diff.warriorGuardReduce)));
      p.guardReady = false;
      p.guardCooldown = diff.warriorGuardInterval;
      BES.Audio.guardBlock();
      addFloatText(state, p.x, p.y - 26, "호신 가드! -" + dmg, "#59d99b", true);
      addBurst(state, p.x, p.y, "#59d99b", 12);
    } else {
      BES.Audio.playerHurt();
      emitNetSfx(state, "playerHurt");
      addFloatText(state, p.x, p.y - 24, "-" + dmg, "#ff5c5c", false);
    }

    p.hp = Math.max(0, p.hp - dmg);
    if (p === state.player) breakRunVow(state, "no_hit");
    p.hurtFlash = 0.28;
    p.invulnTimer = 0.45;
    state.combo = 0;
    state.stats.stageDmgTaken += dmg;
    state.stats.totalDmgTaken += dmg;
    addShake(state, 6);

    if (applyPoisonDps) {
      const pDur = 5.0 * (p.poisonDurMult || 1.0);
      const pDps = Math.max(2, Math.round(applyPoisonDps * (p.poisonDmgMult || 1.0)));
      p.poisonTimer = pDur;
      p.poisonTick = 0.85;
      p.poisonDps = Math.max(p.poisonDps, pDps);
      addFloatText(state, p.x, p.y - 42, "중독 (" + pDur.toFixed(1) + "초)!", "#b7ff59", true);
    }

    if (p.hp <= 0) state.onPlayerDeath("체력 소진", p);
  }

  function gainExpForOne(state, p, baseAmount) {
    if (!p || p.dead) return;
    const dCnt = state.isMulti ? (p.deaths || 0) : (state.stats.totalDeaths || 0);
    const expMult = getDeathExpMult(dCnt);
    const chExpMult = (state.chapterMod && state.chapterMod.id === "soul_rush") ? 1.25 : 1.0;
    const gained = Math.max(1, Math.round(baseAmount * expMult * chExpMult));
    p.exp += gained;

    while (p.exp >= p.expNext) {
      p.exp -= p.expNext;
      p.level += 1;
      p.expNext = Math.round(58 * Math.pow(1.32, p.level - 1));
      recalcPlayerStats(p, p.upgrades || state.upgrades, state.hiddenBuffStacks, p.relics || state.relics, p.passives || state.passives);

      BES.Audio.levelUp();
      emitNetSfx(state, "levelUp");
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 80, color: "#ffe26a", life: 0.44, maxLife: 0.44 });
      addFloatText(state, p.x, p.y - 38, (state.isMulti ? (p.nick + " ") : "") + "경지 상승! " + p.level + "단", "#ffe26a", true);
      addBurst(state, p.x, p.y, "#ffe26a", 18);
      BES.Systems.emit("onPlayerLevelUp", { state: state, player: p });
    }
  }

  function gainExp(state, baseAmount) {
    if (state.isMulti && state.players && state.players.length > 0) {
      for (let i = 0; i < state.players.length; i++) {
        if (!state.players[i].dead) gainExpForOne(state, state.players[i], baseAmount);
      }
      return;
    }
    gainExpForOne(state, state.player, baseAmount);
  }

  // ---------------------------------------------------------
  // 인질 성불 + 숨겨진 채별 비전 체크
  // ---------------------------------------------------------
  function checkHiddenBuffUnlock(state) {
    const b = state.building;
    if (!b) return;
    const stNum = b.stageNum;
    state.stageExorciseTotals[stNum] = (state.stageExorciseTotals[stNum] || 0) + 1;

    if (state.unlockedStageBuffs[stNum]) return;
    const threshold = C.getHiddenBuffThreshold(stNum, state.partySize);
    if (state.stageExorciseTotals[stNum] >= threshold) {
      state.unlockedStageBuffs[stNum] = true;
      const buff = C.getHiddenBuffForStage(stNum);
      state.hiddenBuffStacks[buff.id] = (state.hiddenBuffStacks[buff.id] || 0) + 1;
      const stacks = state.hiddenBuffStacks[buff.id];

      recalcPlayerStats(state.player, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);

      BES.Audio.hiddenUnlock();
      state.rings.push({ x: state.player.x, y: state.player.y, r: 12, maxR: 130, color: buff.color, life: 0.65, maxLife: 0.65 });
      addBurst(state, state.player.x, state.player.y, buff.color, 24);
      addFloatText(state, state.player.x, state.player.y - 48, "숨겨진 비전 개방! " + buff.name, buff.color, true);
      if (state.onHiddenBuffUnlock) state.onHiddenBuffUnlock(buff, stNum, stacks);
    }
  }

  function spawnAnimalForSlot(state, slot) {
    const b = state.building;
    if (!b || !slot) return null;
    const A = b.arena;
    const spec = C.HOSTAGE_TYPES[slot.typeId] || C.HOSTAGE_TYPES.dog1;
    // v2.7.7 스테이지 비례 성장 보정 (개/새 기본속도 상향 + 채당 +4% 성장 · 개 310 / 새 350 상한)
    const stIdx = Math.max(0, (b.stageNum || 2) - 2);
    const scaledHp = Math.round(spec.hp * (1 + stIdx * 0.16));
    const scaledAtk = Math.round(spec.atk * (1 + stIdx * 0.12));
    const spdCap = spec.id === "bird1" ? 350 : 310;
    const scaledSpd = Math.min(spdCap, Math.round(spec.spd * (1 + stIdx * 0.04)));

    let sx = b.cx, sy = b.cy;
    for (let tries = 0; tries < 24; tries++) {
      const rx = A.left + 76 + Math.random() * Math.max(80, (A.right - A.left) - 152);
      const ry = A.top + 68 + Math.random() * Math.max(80, (A.bottom - A.top) - 156);
      if (Math.hypot(rx - b.core.cx, ry - b.core.cy) < 110) continue;
      if (state.player && Math.hypot(rx - state.player.x, ry - state.player.y) < 150) continue;
      sx = rx; sy = ry;
      break;
    }
    const h = {
      id: ++state.nextEntityId,
      typeId: spec.id,
      name: spec.name,
      role: spec.role,
      tier: spec.tier,
      isAnimal: true,
      immunePhysical: true,
      animalSlotId: slot.slotId,
      imprintedPid: slot.imprintedPid || null,
      imprintedNick: slot.imprintedNick || "",
      elite: false,
      talismanHp: 1,
      x: sx, y: sy,
      r: spec.id === "bird1" ? 11 : 13,
      hp: scaledHp, maxHp: scaledHp,
      atk: scaledAtk, def: spec.def,
      baseSpd: scaledSpd, spd: scaledSpd,
      aspd: spec.aspd, reach: spec.reach,
      hasWeapon: false, hasArmor: false, hasJar: false,
      breakMode: null, score: spec.score, exp: spec.exp,
      soulValue: spec.soulValue || 2,
      color: spec.color,
      scale: spec.id === "bird1" ? 0.90 : 0.96,
      aiTier: b.aiTier || 1,
      aiRole: "chase",
      facing: 1,
      bobPhase: Math.random() * 6.28,
      animTime: 0,
      atkCd: 0.45,
      contactCd: 0,
      stunTimer: 0,
      slowTimer: 0,
      bindTimer: 0,
      hurtFlash: 0,
      dogCycle: 0,
      dogWarn: false,
      dogDash: false,
      dogBarkPlayed: false,
      retreatTimer: 0,
      lungeState: "none",
      lungeTimer: 0,
      lungeVx: 0, lungeVy: 0
    };
    state.hostages.push(h);
    state.rings.push({ x: sx, y: sy, r: 6, maxR: 38, color: spec.color, life: 0.30, maxLife: 0.30 });
    return h;
  }

  function initAnimalSlots(state) {
    const b = state.building;
    if (!b) return;
    b.animalSlots = [];
    b.animalDelayTimer = 0;
    b.animalsSpawned = false;
    // v2.7.5: 2채부터 스테이지·인원수 무관 1마리 고정 (입장 3.5초 뒤 소환 · 성불 시 5초 뒤 재소환)
    if ((b.stageNum || 1) < 2) return;
    const rngVal = (BES.RNG && BES.RNG.isDaily()) ? BES.RNG.next() : Math.random();
    const typeId = rngVal < 0.5 ? "dog1" : "bird1";
    b.animalSlots.push({
      slotId: 1,
      typeId: typeId,
      imprintedPid: null,
      imprintedNick: "",
      firstDropDone: false,
      respawnTimer: 0
    });
    b.animalDelayTimer = 3.5;
  }

  function checkAllExorcisedBonus(state) {
    const b = state.building;
    if (!b || b.isolated || b.hp <= 0) return;
    const nonAnimalLeft = state.hostages.some(function (xh) { return !xh.isAnimal; });
    if (b.remainingPool <= 0 && !nonAnimalLeft) {
      b.isolated = true;
      BES.Audio.allExorcised();
      state.rings.push({ x: b.core.cx, y: b.core.cy, r: 16, maxR: 170, color: "#ffe26a", life: 0.65, maxLife: 0.65 });
      addFloatText(state, b.core.cx, b.core.cy - 64, "인질 전원 성불! 핵심 피해 +20%", "#ffe26a", true);
      if (state.onToast) state.onToast("인질 전원 성불 완료! 악령핵 고립 — 핵심 피해 +20%");
    }
  }

  function exorciseHostage(state, h, idx, viaLabel, dropSoulStone, countForHidden, isBackstab, actorPid) {
    const p = state.player;
    state.hostages.splice(idx, 1);
    if (BES.Systems && BES.Systems.recordCodexHostage) BES.Systems.recordCodexHostage(h.typeId);
    const nextComboStep = (p ? (p.exorciseCombo || 0) : 0) + 1;
    if (h.elite && BES.Audio.eliteExorcise) {
      BES.Audio.eliteExorcise();
      emitNetSfx(state, "eliteExorcise");
      state.chromaTimer = Math.max(state.chromaTimer || 0, 0.11);
      state.chromaStrength = Math.max(state.chromaStrength || 0, 4.0);
    } else if (isBackstab) {
      BES.Audio.backstabExorcise();
      emitNetSfx(state, "backstabExorcise");
    } else {
      BES.Audio.exorcise(nextComboStep);
      emitNetSfx(state, "exorcise", nextComboStep);
    }
    if (state.building && state.building.core && state.purifyAnim <= 0) {
      state.building.core.eyeWinceTimer = Math.max(state.building.core.eyeWinceTimer || 0, 0.48);
    }
    addHitstop(state, 0.034);
    addShake(state, 4.0);

    state.combo += 1;
    const cMult = getComboMult(state.combo);
    const isCoopExo = !!(state.isMulti && h.assistTimer > 0 && h.assistPid && actorPid && h.assistPid !== actorPid && viaLabel !== "일괄 성불!" && viaLabel !== "주작 성불!");
    const chScoreMult = (state.chapterMod && state.chapterMod.id === "blood_hunt") ? 1.35 : 1.0;
    const scoreGain = Math.round(h.score * cMult * chScoreMult * (isCoopExo ? 1.5 : 1.0));

    state.stats.stageExorcised += 1;
    state.stats.totalExorcised += 1;
    state.fieldGuideHostageDone = true;
    if (viaLabel !== "일괄 성불!" && viaLabel !== "주작 성불!") {
      const actorP = findPlayerByPid(state, actorPid);
      const msActor = ensureMStats(actorP);
      if (msActor) {
        msActor.exorcised += 1;
        if (isCoopExo) msActor.coop = (msActor.coop || 0) + 1;
      }
      if (isCoopExo) {
        const assistP = findPlayerByPid(state, h.assistPid);
        const msAssist = ensureMStats(assistP);
        if (msAssist) msAssist.coop = (msAssist.coop || 0) + 1;
        if (BES.Audio.coopExorcise) BES.Audio.coopExorcise();
        emitNetSfx(state, "coopExorcise");
        state.rings.push({ x: h.x, y: h.y, r: 8, maxR: 72, color: "#67e8ff", life: 0.38, maxLife: 0.38 });
        addFloatText(state, h.x, h.y - 44, "⚡ 협동 성불! (+50%)", "#67e8ff", true);
      }
    }
    state.stats.stageScore += scoreGain;
    state.stats.totalScore += scoreGain;
    gainExp(state, h.exp);

    let timeBonusTxt = "";
    let finalLabel = viaLabel || "성불!";
    if (dropSoulStone && state.purifyAnim <= 0 && p) {
      p.exorciseCombo = (p.exorciseCombo || 0) + 1;
      p.exorciseComboTimer = 5.0;
      let bonusSec = C.SCALING.exorciseTimeBonusSec || 2.0;
      let soulDropVal = h.soulValue;
      if (h.elite && h.role !== "lucky") {
        if (Math.random() < 0.15) {
          soulDropVal = 5;
          addFloatText(state, h.x, h.y - 44, "✨ 강화 인질 대박! 영혼석 +5!", "#67e8ff", true);
          if (state.onToast) state.onToast("✨ 강화 인질 대박 드랍! 영혼석 5개!");
        } else {
          soulDropVal = 2;
        }
      }

      if (h.role === "lucky") {
        state.stats.totalLuckyExorcised = (state.stats.totalLuckyExorcised || 0) + 1;
        soulDropVal = 3;
        spawnDrop(state, "talisman", h.x - 16, h.y, 1);
        spawnDrop(state, "talisman", h.x + 16, h.y, 1);
        finalLabel = "✨ 복주머니 성불!";
        if (state.onToast) state.onToast("✨ 복주머니 동자 성불! 영혼석 3개 · 성불부적 2장 획득!");
      } else if (isBackstab) {
        state.stats.totalBackstabs = (state.stats.totalBackstabs || 0) + 1;
        state.zoomPulse = Math.max(state.zoomPulse || 0, 0.85);
        bonusSec += 1.0;
        soulDropVal += 1;
        finalLabel = "⚡ 급소 성불!";
        state.critSparks.push({ x: h.x, y: h.y, life: 0.28, maxLife: 0.28, color: "#ffe26a" });
      }

      if (p.exorciseCombo === 3) {
        state.stats.stageScore += 150; state.stats.totalScore += 150;
        bonusSec += 1.0;
        addFloatText(state, h.x, h.y - 44, "3연 성불! +150 · +1초", "#ffe26a", true);
      } else if (p.exorciseCombo >= 5 && p.feverTimer <= 0) {
        p.feverTimer = 6.0;
        p.feverCount = (p.feverCount || 0) + 1;
        p.exorciseCombo = 0;
        p.exorciseComboTimer = 0;
        bonusSec += 2.0;
        spawnDrop(state, "talisman", h.x, h.y, 1);
        BES.Audio.feverStinger();
        addShake(state, 8);
        state.rings.push({ x: p.x, y: p.y, r: 16, maxR: 160, color: "#ffe26a", life: 0.6, maxLife: 0.6 });
        addFloatText(state, p.x, p.y - 52, "🔥 퇴마 피버! (6초)", "#ffe26a", true);
        if (state.onToast) state.onToast("🔥 신명 강림 피버! 6초간 오폭 면제·공속+35%·치명+30%!");
      }
      if (state.building && state.building.slainKarmaCount > 0 && !p.penanceReady) {
        p.penanceStack = (p.penanceStack || 0) + 1;
        if (p.penanceStack >= 3) {
          p.penanceStack = 0;
          p.penanceReady = true;
          addFloatText(state, p.x, p.y - 46, "★ 역전 각인 충전! (다음 핵 +35%)", "#ffe26a", true);
          state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 62, color: "#ffe26a", life: 0.35, maxLife: 0.35 });
        }
      }
      const animalSlot = (h.isAnimal && state.building && state.building.animalSlots)
        ? state.building.animalSlots.find(function (sl) { return sl.slotId === h.animalSlotId; })
        : null;
      let allowSoulDrop = true;
      if (h.isAnimal && animalSlot) {
        if (animalSlot.firstDropDone) allowSoulDrop = false;
        else animalSlot.firstDropDone = true;
      }
      if (h.isMergedGiant) {
        bonusSec = 6.0;
        soulDropVal = Math.max(soulDropVal, 6);
        finalLabel = "💀 거대 원혼 성불!";
      }
      if (h.isMissionGolden && state.building && state.building.mission && state.building.mission.kind === "golden_hostage" && state.building.mission.status === "active") {
        state.building.mission.status = "done";
        grantMissionEquipUpgrade(state, findPlayerByPid(state, actorPid));
      }
      const mercyAwakened = !!((p.awakenedVows && p.awakenedVows.no_ff) || (state.vows && state.vows.no_ff && state.vows.no_ff.awakened));
      if (mercyAwakened) {
        soulDropVal += 1;
        bonusSec += 1.5;
      }
      if (allowSoulDrop) {
        if (state.chapterMod && state.chapterMod.id === "soul_rush") soulDropVal += 1;
        spawnDrop(state, "soul", h.x, h.y, soulDropVal);
      }
      // v2.7.1 성불 인질 확률적 아군 수호령 전환 (어그로·탱킹 · 동시 최대 2명 · 오폭 면역)
      if (h.role !== "lucky" && state.allies && state.allies.length < 2) {
        const allyChance = (state.chapterMod && state.chapterMod.id === "ally_grace") ? 0.36 : 0.18;
        if (Math.random() < allyChance) {
          const allyDur = (state.chapterMod && state.chapterMod.id === "ally_grace") ? 15.0 : 11.0;
          const allyHp = Math.max(95, Math.round(h.maxHp * 2.4));
          state.allies.push({
            id: ++state.nextEntityId,
            typeId: h.typeId,
            x: h.x, y: h.y,
            r: 14,
            hp: allyHp, maxHp: allyHp,
            life: allyDur, maxLife: allyDur,
            scale: h.scale || 1.0,
            bobPhase: Math.random() * 6.28,
            animTime: 0,
            hurtFlash: 0,
            spd: 118
          });
          if (BES.Audio.allySummon) BES.Audio.allySummon();
          emitNetSfx(state, "allySummon");
          state.rings.push({ x: h.x, y: h.y, r: 8, maxR: 62, color: "#7cf2c8", life: 0.42, maxLife: 0.42 });
          addFloatText(state, h.x, h.y - 40, "🛡 수호령 합류! (어그로 탱킹)", "#7cf2c8", true);
        }
      }
      if (state.stageTimeLeft > 0) {
        const diffCap = (C.DIFFICULTIES[state.diffId] && C.DIFFICULTIES[state.diffId].stageTimeLimit) || C.STAGE_TIME_LIMIT;
        state.stageTimeLeft = Math.min(diffCap, state.stageTimeLeft + bonusSec);
        timeBonusTxt = " (+" + (Math.abs(bonusSec - Math.round(bonusSec)) < 0.05 ? bonusSec.toFixed(0) : bonusSec.toFixed(1)) + "초)";
      }
    }

    addDecal(state, "ash", h.x, h.y, Math.random() * 6.28, "#7cf2c8");
    state.ascensions.push({
      x: h.x, y: h.y, vy: -60, scale: h.scale,
      color: (h.elite || isBackstab || h.role === "lucky") ? "#ffe26a" : "#7cf2c8",
      life: 0.95, maxLife: 0.95
    });
    state.rings.push({ x: h.x, y: h.y, r: 6, maxR: 44 * h.scale, color: "#ffe26a", life: 0.34, maxLife: 0.34 });
    addBurst(state, h.x, h.y, "#ffe26a", 14);
    addBurst(state, h.x, h.y, "#67d6ff", 10);
    addExorcisePetals(state, h.x, h.y, 7);
    addFloatText(state, h.x, h.y - 22, finalLabel + " +" + scoreGain + timeBonusTxt, (isBackstab || h.role === "lucky") ? "#ffe26a" : "#67f0b8", true);

    if (countForHidden !== false) checkHiddenBuffUnlock(state);
    if (h.isAnimal && viaLabel !== "일괄 성불!" && state.building && state.building.hp > 0 && state.building.animalSlots) {
      const rSlot = state.building.animalSlots.find(function (sl) { return sl.slotId === h.animalSlotId; });
      if (rSlot) rSlot.respawnTimer = 5.0;
    }
    checkAllExorcisedBonus(state);
  }

  // ---------------------------------------------------------
  // 인질 무기 피격 (오폭 시 악령 회복 + 50% 물리 파편 무장 해제 + 소멸 시 곱의 배수 k! 업보!)
  // ---------------------------------------------------------
  function hitHostageByWeapon(state, h, idx, rawDmg, actorPid) {
    if (h && (h.isAnimal || h.immunePhysical)) return;
    if (h && h.isMimic) {
      h.mimicRevealed = true;
      const mdmg = Math.max(2, Math.round(rawDmg));
      h.hp -= mdmg;
      h.hurtFlash = 0.22;
      if (BES.Audio.coreHit) BES.Audio.coreHit(false); else BES.Audio.slash();
      addBurst(state, h.x, h.y, "#ff4d6d", 8);
      addFloatText(state, h.x, h.y - 22, "👹 의태 -" + mdmg, "#ff85a1", false);
      if (h.hp <= 0) killMimicGhost(state, h, idx, actorPid);
      return;
    }
    if (!actorPid || (state.player && actorPid === state.player.pid)) {
      breakRunVow(state, "no_ff");
    }
    const dmg = Math.max(1, Math.round(rawDmg - h.def * 0.5));
    h.hp -= dmg;
    h.hurtFlash = 0.2;

    const b = state.building;
    b.hp = Math.min(b.maxHp, b.hp + dmg);
    BES.Audio.spiritHurtWarn();
    addFloatText(state, h.x, h.y - 20, "인질 피격! 악령 +" + dmg, "#ff6987", false);

    state.beams.push({
      x1: h.x, y1: h.y, x2: b.core.cx, y2: b.core.cy,
      color: "#ff385c", life: 0.35, maxLife: 0.35, width: 3
    });

    const baseDef = C.HOSTAGE_TYPES[h.typeId];
    if (!h.elite && !h.broken && h.hp > 0 && h.hp <= h.maxHp * 0.5 && baseDef.breakMode) {
      triggerGearBreak(state, h, baseDef);
    }

    if (h.hp <= 0) {
      state.hostages.splice(idx, 1);
      // v1.0 강화 업보: 3×k! (×3→×6→×18→×72) + 최소 건물 체력 비율(+15%/회) + 즉시 인질 2명 증원!
      b.slainKarmaCount = (b.slainKarmaCount || 0) + 1;
      state.stats.totalKarma = (state.stats.totalKarma || 0) + 1;
      const kActor = findPlayerByPid(state, actorPid);
      const kMs = ensureMStats(kActor);
      if (kMs) kMs.karma += 1;
      const karmaMult = C.getKarmaFactorial(b.slainKarmaCount);
      const minPctBoost = Math.round(b.maxHp * Math.min(0.65, C.SCALING.karmaMinHpPctStep * b.slainKarmaCount));
      const hpBoost = Math.max(Math.round(h.maxHp * karmaMult), minPctBoost);
      b.maxHp += hpBoost;
      b.hp = Math.min(b.maxHp, b.hp + hpBoost);
      const reinforceCnt = C.SCALING.karmaReinforceCount || 2;
      b.remainingPool += reinforceCnt;

      let spawnedReinf = 0;
      for (let ri = 0; ri < reinforceCnt; ri++) {
        if (spawnHostage(state, null, null, true)) spawnedReinf++;
      }

      BES.Audio.karmaStinger();
      emitNetSfx(state, "karmaStinger");
      if (state.player) { state.player.penanceStack = 0; }
      addShake(state, Math.min(15, 6.5 + b.slainKarmaCount * 2));
      addBurst(state, h.x, h.y, "#ff2a55", 24);
      addVeinPulse(state, h.x, h.y, b.core.cx, b.core.cy, "#ff1e4d");
      addFloatText(
        state, h.x, h.y - 30,
        "업보 " + b.slainKarmaCount + "회! 악령 +" + hpBoost.toLocaleString() + " · 증원 +" + spawnedReinf,
        "#ff425e", true
      );
      if (state.onToast) {
        const nextMult = C.getKarmaFactorial(b.slainKarmaCount + 1);
        state.onToast("⚠ 인질 소멸 업보 " + b.slainKarmaCount + "회! 체력 +" + hpBoost.toLocaleString() + " & 인질 " + spawnedReinf + "명 즉시 증원! (다음 ×" + nextMult + ")");
      }
      BES.Systems.emit("onHostageSlain", { state: state, hostage: h, hpBoost: hpBoost, karma: b.slainKarmaCount });
    }
  }

  // v2.6 파계승 전용: 인질 타격 시 오폭/업보 없이 체력 0에서 즉시 성불!
  function hitHostageByMonk(state, h, idx, rawDmg, isCrit) {
    const p = state.player;
    const critMult = isCrit ? 1.55 : 1.0;
    const dmg = Math.max(2, Math.round((rawDmg - h.def * 0.35) * critMult));
    h.hp -= dmg;
    h.hurtFlash = 0.2;

    if (p && !p.monkKarmaReady) {
      p.monkKarmaCount = (p.monkKarmaCount || 0) + 1;
      if (p.monkKarmaCount >= 4) {
        p.monkKarmaCount = 0;
        p.monkKarmaReady = true;
        addFloatText(state, p.x, p.y - 36, "📿 법력 충만! (다음 강타)", "#ffe26a", false);
      }
    }

    addBurst(state, h.x, h.y, isCrit ? "#ffe26a" : "#7cf2c8", isCrit ? 12 : 6);
    addFloatText(state, h.x, h.y - 20, (isCrit ? "법력 강타! -" : "성불타 -") + dmg, isCrit ? "#ffe26a" : "#8ff7d0", isCrit);

    const baseDef = C.HOSTAGE_TYPES[h.typeId];
    if (!h.elite && !h.broken && h.hp > 0 && h.hp <= h.maxHp * 0.5 && baseDef.breakMode) {
      triggerGearBreak(state, h, baseDef);
    }

    if (h.hp <= 0) {
      if (h.isMimic) killMimicGhost(state, h, idx, p ? p.pid : null);
      else exorciseHostage(state, h, idx, "📿 파계 성불!", true, true, false);
    }
  }

  function triggerGearBreak(state, h, baseDef) {
    h.broken = true;
    BES.Audio.gearBreak();
    addHitstop(state, 0.032);
    addShake(state, 4);

    const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const b = state.building;
    const stageScale = 1 + Math.max(0, b.stageNum - 1) * 0.14;
    const entryAtkScale = 1 + (b.entryLvAdd || 0) * C.SCALING.entryLevelHostageAtkStep;
    const m1 = C.HOSTAGE_TYPES.melee1;
    const r1 = C.HOSTAGE_TYPES.ranged1;

    // 포물선 물리 바운스 파편 (바닥에 2번 튀고 데칼화!)
    addBounceDebris(state, h.x, h.y, baseDef.hasJar ? "#7ae362" : "#cfdbe8", baseDef.hasJar ? "jar" : "metal", 5);
    addBounceDebris(state, h.x, h.y, "#d9a94e", "metal", 3);
    addBurst(state, h.x, h.y, baseDef.hasJar ? "#7ae362" : "#dce6f2", 12);

    if (baseDef.breakMode === "to_melee1_keep_hp") {
      h.atk = Math.round(m1.atk * diff.enemyAtkMult * stageScale * entryAtkScale);
      h.def = m1.def;
      h.spd = computeHostageSpeed(state, m1.spd, "melee1", h.elite);
      h.aspd = m1.aspd;
      h.reach = m1.reach;
      addFloatText(state, h.x, h.y - 32, "무장 해제!", "#ffe26a", true);
    } else if (baseDef.breakMode === "to_melee1_keep_hp_spd") {
      h.atk = Math.round(m1.atk * diff.enemyAtkMult * stageScale * entryAtkScale);
      h.def = m1.def;
      h.aspd = m1.aspd;
      h.reach = m1.reach;
      addFloatText(state, h.x, h.y - 32, "무장 해제!", "#ffe26a", true);
    } else if (baseDef.breakMode === "to_ranged1_keep_hp") {
      h.atk = Math.round(r1.atk * diff.enemyAtkMult * stageScale * entryAtkScale);
      h.def = r1.def;
      h.spd = computeHostageSpeed(state, r1.spd, "ranged1", h.elite);
      h.aspd = r1.aspd;
      h.reach = r1.reach;
      addFloatText(state, h.x, h.y - 32, "방어구 파손!", "#ffe26a", true);
    } else if (baseDef.breakMode === "def_only_ranged1") {
      h.def = r1.def;
      addFloatText(state, h.x, h.y - 32, "방어구 파손!", "#ffe26a", true);
    } else if (baseDef.breakMode === "poison_curse_and_def") {
      h.def = r1.def;
      addFloatText(state, h.x, h.y - 34, "독항아리 파손! 저주 중독!", "#a6ff6b", true);
      const p = state.player;
      p.poisonTimer = 5.0 * (p.poisonDurMult || 1.0);
      p.poisonTick = 0.85;
      p.poisonDps = Math.max(p.poisonDps, Math.max(3, Math.round(h.atk * 0.65 * (p.poisonDmgMult || 1.0))));
      state.beams.push({ x1: h.x, y1: h.y, x2: p.x, y2: p.y, color: "#7ae362", life: 0.45, maxLife: 0.45, width: 3 });
    }
  }

  // ---------------------------------------------------------
  // 건물 부위 피격 (핵심 100%+검심+요령+막판15초 / 벽·기둥 장인정신 반영)
  // ---------------------------------------------------------
  function spawnBossLoot(state) {
    const b = state.building;
    if (!b) return;
    const spec = C.getBossLootSpec(b.stageNum);
    const A = b.arena;
    const cx = b.core.cx, cy = b.core.cy;
    const soulCnt = Math.round(spec.supplyCount * 0.6);
    const talCnt = Math.max(1, spec.supplyCount - soulCnt);
    for (let i = 0; i < spec.supplyCount; i++) {
      const ang = (Math.PI * 2 * i) / spec.supplyCount + (Math.random() - 0.5) * 0.35;
      const rad = 72 + Math.random() * 115;
      const dx = clamp(cx + Math.cos(ang) * rad, A.left + 36, A.right - 36);
      const dy = clamp(cy + Math.sin(ang) * rad, A.top + 36, A.bottom - 36);
      spawnDrop(state, i < soulCnt ? "soul" : "talisman", dx, dy, 1);
    }

    const eqCls = C.EQUIPMENT[state.classId] || C.EQUIPMENT.warrior;
    let equipDroppedNames = [];
    if (Math.random() < spec.equipChance) {
      const lv = C.rollBossEnhanceLevel(b.stageNum);
      const ang = Math.random() * Math.PI * 2;
      state.drops.push({
        kind: "equip_weapon",
        equipId: eqCls.weapon.id,
        imgKey: eqCls.weapon.imgKey,
        name: eqCls.weapon.name,
        color: eqCls.weapon.color,
        enhanceLv: lv,
        x: clamp(cx + Math.cos(ang) * 105, A.left + 44, A.right - 44),
        y: clamp(cy + Math.sin(ang) * 95, A.top + 44, A.bottom - 44),
        value: 1, life: 12.0, maxLife: 12.0, bob: Math.random() * 6.28
      });
      equipDroppedNames.push(eqCls.weapon.name + (lv > 0 ? (" +" + lv) : ""));
    }
    if (Math.random() < spec.equipChance) {
      const lv = C.rollBossEnhanceLevel(b.stageNum);
      const ang = Math.random() * Math.PI * 2;
      state.drops.push({
        kind: "equip_shield",
        equipId: eqCls.shield.id,
        imgKey: eqCls.shield.imgKey,
        name: eqCls.shield.name,
        color: eqCls.shield.color,
        enhanceLv: lv,
        x: clamp(cx + Math.cos(ang) * 105, A.left + 44, A.right - 44),
        y: clamp(cy + Math.sin(ang) * 95, A.top + 44, A.bottom - 44),
        value: 1, life: 12.0, maxLife: 12.0, bob: Math.random() * 6.28
      });
      equipDroppedNames.push(eqCls.shield.name + (lv > 0 ? (" +" + lv) : ""));
    }

    const supLabel = "영혼석 " + soulCnt + "개 · 성불부적 " + talCnt + "장";
    if (equipDroppedNames.length > 0) {
      if (BES.Audio.equipDrop) BES.Audio.equipDrop();
      if (state.onToast) state.onToast("✨ 보스 대박 드랍! [" + equipDroppedNames.join(", ") + "] + " + supLabel + " (3초 파밍!)");
      addFloatText(state, cx, cy - 88, "★ 장비 드랍! " + equipDroppedNames.join(" & "), "#ffe26a", true);
    } else {
      if (state.onToast) state.onToast("✨ 보스 정화 보상! " + supLabel + " 드랍 — 3초 안에 회수하세요!");
    }
  }

  function swapWeapon(state) {
    const p = state.player;
    if (!p || !p.equip || !p.equip.weaponOwned) return;
    p.equip.activeWeapon = (p.equip.activeWeapon === "special") ? "default" : "special";
    p.swapBonusTimer = 1.5;
    if (p.classId === "warrior" || p.classId === "monk") {
      p.attackCd = 0; // 스위칭 콤보: 공격 쿨타임 즉시 초기화!
    } else if (p.classId === "gunner") {
      p.reloading = false;
      const effMag = getEffectiveMagSize(p);
      p.ammo = Math.min(effMag, Math.max(p.ammo, 0));
    }
    if (BES.Audio.weaponSwap) BES.Audio.weaponSwap();
    const eqCls = C.EQUIPMENT[p.classId];
    const wName = p.equip.activeWeapon === "special"
      ? (eqCls.weapon.name + (p.equip.weaponLevel > 0 ? (" +" + p.equip.weaponLevel) : ""))
      : (p.classId === "warrior" ? "한국의 도" : (p.classId === "monk" ? "염주" : "개조 권총"));
    const bonusTxt = p.classId === "gunner" ? " (첫 발 확정 치명!)" : " (첫 타 +25%!)";
    addFloatText(state, p.x, p.y - 36, "⚡ " + wName + bonusTxt, "#ffe26a", true);
    state.rings.push({ x: p.x, y: p.y, r: 8, maxR: 54, color: "#7cf2c8", life: 0.28, maxLife: 0.28 });
  }

  function triggerForbiddenIncense(state) {
    const b = state.building;
    const p = state.player;
    if (!b || !p || !b.incense || b.incense.used || state.purifyAnim > 0) return false;
    b.incense.used = true;
    b.incense.anim = 1.0;
    p.soulStones += 5;
    const diffCap = (C.DIFFICULTIES[state.diffId] && C.DIFFICULTIES[state.diffId].stageTimeLimit) || C.STAGE_TIME_LIMIT;
    state.stageTimeLeft = Math.min(diffCap, state.stageTimeLeft + 5.0);
    b.remainingPool += 2;
    let spawned = 0;
    for (let i = 0; i < 2; i++) {
      if (spawnHostage(state, null, null, true)) spawned++;
    }
    if (BES.Audio.incenseIgnite) BES.Audio.incenseIgnite(); else BES.Audio.chestOpen();
    emitNetSfx(state, "incenseIgnite");
    addShake(state, 5.5);
    state.rings.push({ x: b.incense.x, y: b.incense.y, r: 12, maxR: 130, color: "#ff6bd6", life: 0.50, maxLife: 0.50 });
    state.rings.push({ x: b.incense.x, y: b.incense.y, r: 8, maxR: 85, color: "#ffe26a", life: 0.38, maxLife: 0.38 });
    addBurst(state, b.incense.x, b.incense.y, "#ff6bd6", 18);
    addBurst(state, b.incense.x, b.incense.y, "#ffe26a", 14);
    addFloatText(state, b.incense.x, b.incense.y - 34, "🔥 금단의 향로! 영석 +5 · +5초 (인질 +" + spawned + ")", "#ff9ee5", true);
    if (state.onToast) state.onToast("🔥 금단의 향로 점화! 영혼석 +5개 · 정화 +5초 (인질 " + spawned + "명 증원!)");
    return true;
  }

  function hitBuildingPart(state, part, rawDmg, hitX, hitY, isCrit, actorPid) {
    const b = state.building;
    const p = state.player;
    if (b.hp <= 0 || state.purifyAnim > 0) return;

    const isLastStand = BES.Systems.hasPassive(state.passives, "last_stand") && (p.hp / p.maxHp <= 0.40);
    const atkBonusMult = isLastStand ? 1.20 : 1.0;

    const isSealPillarActive = (part.kind === "pillar" && part.sealPillar && !part.sealBroken);
    const hasActiveSeal = (b.bossGimmick === "seal_pillars" || b.bossSubGimmick === "seal_pillars") && b.pillars.some(function (pl) { return pl.sealPillar && !pl.sealBroken; });
    const basePartMult = (part.kind === "core" || isSealPillarActive) ? 1.0 : ((p.wallDmgMult || 0.05) * (0.6 + Math.random() * 0.4));
    const critMult = isCrit ? (p.critDmgMult || 1.45) : 1.0;
    let totalMult = basePartMult * critMult * atkBonusMult;

    if (part.kind === "core") {
      totalMult *= (p.coreDmgMult || 1.0);
      if (p.penanceReady) {
        p.penanceReady = false;
        totalMult *= 1.35;
        addFloatText(state, hitX, hitY - 40, "★ 역전 각인! (+35%)", "#ffe26a", true);
        state.rings.push({ x: b.core.cx, y: b.core.cy, r: 14, maxR: 96, color: "#ffe26a", life: 0.36, maxLife: 0.36 });
      }
      if (b.bell && b.bell.resonanceTimer > 0 && !b.bell.resonanceUsed) {
        b.bell.resonanceUsed = true;
        b.bell.resonanceTimer = 0;
        BES.Audio.bronzeBell();
        state.rings.push({ x: b.core.cx, y: b.core.cy, r: 18, maxR: 360, color: "#7cf2c8", life: 0.55, maxLife: 0.55 });
        for (let hi = 0; hi < state.hostages.length; hi++) {
          state.hostages[hi].stunTimer = Math.max(state.hostages[hi].stunTimer, 1.4);
        }
        addFloatText(state, b.core.cx, b.core.cy - 44, "🔔 범종 공명! 경직 연장", "#7cf2c8", true);
      }
      if (b.eyeState === "open") {
        totalMult *= 1.50;
        b.eyeHitDuringOpen = true;
      }
      if (hasActiveSeal) totalMult *= 0.20;
      const shieldReduce = getHostageShieldRatio(state);
      if (shieldReduce > 0) totalMult *= (1 - shieldReduce);
      if (b.isolated) totalMult *= (1 + C.SCALING.isolatedCoreDmgBonus);
    }

    const finalDmg = Math.max(1, Math.round(rawDmg * totalMult));
    b.hp = Math.max(0, b.hp - finalDmg);
    part.hitFlash = 0.16;
    if (part.dmgTaken !== undefined) part.dmgTaken += finalDmg;

    state.stats.stageDmgDealt += finalDmg;
    state.stats.totalDmgDealt += finalDmg;
    const dmgActor = findPlayerByPid(state, actorPid);
    const dmgMs = ensureMStats(dmgActor);
    if (dmgMs) dmgMs.dmgDealt += finalDmg;

    const isUrgent = state.stageTimeLeft <= C.URGENT_STAGE_SEC;

    if (part.kind === "core") {
      state.combo += 1;
      state.fieldGuideCoreDone = true;
      b.core.eyeHitTimer = 0.28;
      if (hasActiveSeal) {
        BES.Audio.sealDeflect();
        addFloatText(state, hitX, hitY - 28, "결계 보호! 보라색 기둥 먼저 파괴", "#e2a6ff", true);
        state.rings.push({ x: b.core.cx, y: b.core.cy, r: 24, maxR: 72, color: "#d48cff", life: 0.28, maxLife: 0.28 });
        const actSeal = b.pillars.find(function (pl) { return pl.sealPillar && !pl.sealBroken; });
        if (actSeal) {
          state.beams.push({ x1: b.core.cx, y1: b.core.cy, x2: actSeal.x + actSeal.w / 2, y2: actSeal.y + actSeal.h * 0.45, color: "#e2a6ff", life: 0.40, maxLife: 0.40, width: 4 });
        }
      } else if (b.eyeState === "open") {
        BES.Audio.coreWeakHit(isCrit);
        emitNetSfx(state, "coreWeakHit", !!isCrit);
        state.chromaTimer = Math.max(state.chromaTimer || 0, isCrit ? 0.12 : 0.07);
        state.chromaStrength = Math.max(state.chromaStrength || 0, isCrit ? 5.0 : 3.0);
        if (isCrit) state.zoomPulse = Math.max(state.zoomPulse || 0, 1.0);
      } else {
        BES.Audio.coreHit(isCrit);
        if (isCrit) emitNetSfx(state, "coreHit", true);
        if (isCrit) {
          state.chromaTimer = Math.max(state.chromaTimer || 0, 0.065);
          state.chromaStrength = Math.max(state.chromaStrength || 0, 2.8);
        }
      }
      addShake(state, isCrit ? 5.2 : 2.2);
      if (isCrit) addHitstop(state, 0.028);
      addBurst(state, hitX, hitY, isCrit ? "#ffe26a" : "#ff754a", isCrit ? 14 : 7);
      if (isCrit) state.critSparks.push({ x: hitX, y: hitY, life: 0.24, maxLife: 0.24, color: "#ffe26a" });
      addFloatText(
        state, hitX, hitY - 14,
        (isCrit ? "치명타! " : "") + finalDmg + (b.isolated ? " ★" : ""),
        isCrit ? "#ffe26a" : "#ffb56b",
        isCrit
      );

      // v2.4 시너지 공명 [배수의 진]: 체력 40%↓ 치명타 시 8초마다 피격 1회 방어막 자동 생성
      if (isCrit && (p.hp / Math.max(1, p.maxHp) <= 0.40) && p.synergyWardCd <= 0 &&
          BES.Systems.hasSynergy(state.relics, state.passives, "back_to_wall")) {
        p.synergyWardCd = 8.0;
        if (p.wardCharges < 2) p.wardCharges += 1;
        BES.Audio.wardBlock();
        state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 68, color: "#ff6b57", life: 0.38, maxLife: 0.38 });
        addBurst(state, p.x, p.y, "#ff6b57", 12);
        addFloatText(state, p.x, p.y - 46, "🔥 배수의 진! 결계 방어막", "#ff6b57", true);
      }

      // 무사 고유 특성 '검심': 핵심 5회 타격마다 다음 1타 확정 치명타+범위 확장!
      if (p.classId === "warrior" && !p.swordSoulReady) {
        p.swordSoulCount += 1;
        if (p.swordSoulCount >= 5) {
          p.swordSoulCount = 0;
          p.swordSoulReady = true;
          addFloatText(state, p.x, p.y - 36, "⚔ 검심 충전!", "#ffe26a", true);
          state.rings.push({ x: p.x, y: p.y, r: 8, maxR: 52, color: "#ffe26a", life: 0.30, maxLife: 0.30 });
        }
      }

      // 성불부적 드랍 (기본 + 컨셉 + 비전 + 유물 황금요령 + 막판 15초 역전 보정)
      const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
      const chTalAdd = (state.chapterMod && state.chapterMod.id === "tal_rich") ? 0.12 : 0;
      const dropChance = diff.talismanDropChance + (b.concept.talismanDropBonus || 0) +
        (p.talismanDropAdd || 0) + chTalAdd + (isUrgent ? C.SCALING.urgentDropBonus : 0) + (b.eyeState === "open" ? 0.14 : 0);
      if (b.dropCooldown <= 0 && Math.random() < dropChance) {
        b.dropCooldown = 0.45;
        const angle = Math.random() * Math.PI * 2;
        const distOut = 78 + Math.random() * 64;
        spawnDrop(state, "talisman", b.core.cx + Math.cos(angle) * distOut, b.core.cy + Math.sin(angle) * distOut, 1);
        addFloatText(state, b.core.cx, b.core.cy - 52, "성불부적 드랍!", "#59d99b", false);
        if (state.relics && state.relics.golden_bell > 0) BES.Audio.goldenBell();
      }
    } else {
      BES.Audio.wallHit();
      addBurst(state, hitX, hitY, part.kind === "pillar" ? "#c94a44" : "#9c94a8", 6);
      addBurst(state, hitX, hitY, "#e6d8c3", 3);
      addDecal(state, "crack", hitX, hitY, Math.random() * 6.28, "#160d14");
      addVeinPulse(state, hitX, hitY, b.core.cx, b.core.cy, "#cc334d");
      if (isSealPillarActive) {
        part.sealHp = Math.max(0, part.sealHp - finalDmg);
        addFloatText(state, hitX, hitY - 16, "봉인 기둥 -" + finalDmg, "#e2a6ff", true);
        if (part.sealHp <= 0) {
          part.sealBroken = true;
          BES.Audio.gearBreak();
          addHitstop(state, 0.045);
          state.zoomPulse = Math.max(state.zoomPulse || 0, 0.95);
          addShake(state, 7);
          addBurst(state, part.x + part.w / 2, part.y + part.h / 2, "#e2a6ff", 22);
          addFloatText(state, part.x + part.w / 2, part.y - 12, "봉인 기둥 파괴!", "#ffe26a", true);
          const stillLocked = b.pillars.some(function (pl) { return pl.sealPillar && !pl.sealBroken; });
          if (!stillLocked && !b.sealBrokenNotified) {
            b.sealBrokenNotified = true;
            state.stageTimeLeft = Math.min(C.STAGE_TIME_LIMIT, state.stageTimeLeft + 3.0);
            BES.Audio.allExorcised();
            if (state.onToast) state.onToast("🔮 모든 봉인 기둥 파괴! 악령핵 결계 해제 (+3초)");
          }
        }
      } else {
        addFloatText(state, hitX, hitY - 12, finalDmg + (part.kind === "pillar" ? " (기둥)" : " (내벽)"), "#bdb6c9", false);
        // v2.8.0 압사 전각 대응: 내벽을 타격하면 수축하던 벽을 뒤로 밀어냄!
        if (part.kind === "wall" && b.crushing && b.crushing.active && (b.crushing.insetX > 1 || b.crushing.insetY > 1)) {
          b.crushing.insetX = Math.max(0, b.crushing.insetX - 26);
          b.crushing.insetY = Math.max(0, b.crushing.insetY - 17);
          b.crushing.pushFlash = 0.45;
          if (b.baseArena) {
            b.arena.left = Math.round(b.baseArena.left + b.crushing.insetX);
            b.arena.right = Math.round(b.baseArena.right - b.crushing.insetX);
            b.arena.top = Math.round(b.baseArena.top + b.crushing.insetY);
            b.arena.bottom = Math.round(b.baseArena.bottom - b.crushing.insetY);
          }
          state.rings.push({ x: hitX, y: hitY, r: 8, maxR: 62, color: "#ffe26a", life: 0.34, maxLife: 0.34 });
          if (BES.Audio.crushPush) BES.Audio.crushPush();
          addFloatText(state, hitX, hitY - 28, "🧱 내벽 밀어냄!", "#ffe26a", true);
        }
      }

      // 패시브 '장인 정신' 보유 시 벽/기둥 타격에서도 5% 확률로 부적 드랍!
      if (p.wallDropChance > 0 && b.dropCooldown <= 0 && Math.random() < p.wallDropChance) {
        b.dropCooldown = 0.6;
        spawnDrop(state, "talisman", hitX, hitY, 1);
        addFloatText(state, hitX, hitY - 26, "장인 정신 — 부적 드랍!", "#c7a3ff", false);
      }
    }

    // v2.4 보스 전각(3·6·9채...) 체력 50% 이하 강화 페이즈 2 패턴 1회 발동!
    const hpRatio = b.hp / Math.max(1, b.maxHp);
    if (b.bossGimmick && !b.bossPhase2Triggered && b.hp > 0 && hpRatio <= 0.50) {
      b.bossPhase2Triggered = true;
      if (BES.Audio.bossCutin) BES.Audio.bossCutin(); else BES.Audio.phaseShift();
      addShake(state, 9.5);
      const A2 = b.arena;
      const p2Dmg = 20 + b.stageNum * 2;
      state.rings.push({ x: b.core.cx, y: b.core.cy, r: 18, maxR: 220, color: "#ff3b5c", life: 0.62, maxLife: 0.62 });
      if (b.bossGimmick === "seal_pillars") {
        const brokenPl = b.pillars.find(function (pl) { return pl.sealPillar && pl.sealBroken; });
        if (brokenPl) {
          brokenPl.sealBroken = false;
          brokenPl.sealHp = Math.round(brokenPl.sealMaxHp * 0.70);
          b.sealBrokenNotified = false;
          addBurst(state, brokenPl.x + brokenPl.w / 2, brokenPl.y + brokenPl.h / 2, "#e2a6ff", 24);
          addFloatText(state, brokenPl.x + brokenPl.w / 2, brokenPl.y - 16, "🔮 봉인 기둥 재각성!", "#e2a6ff", true);
        }
        state.hazards.push({ kind: "bossCross", x: b.core.cx, y: b.core.cy, halfW: 32, delay: 1.25, maxDelay: 1.25, dmg: p2Dmg });
        addFloatText(state, b.core.cx, b.core.cy - 76, "⚠ 보스 페이즈 2! 봉인 재각성 · 십자 저주파!", "#ff5c77", true);
        if (state.onToast) state.onToast("⚠ 보스 체력 50% 이하! 봉인 기둥 재각성 & 십자 저주파 발동!");
      } else if (b.bossGimmick === "moving_core") {
        b.coreMoveTimer = Math.min(b.coreMoveTimer, 1.2);
        const dirs4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (let d4 = 0; d4 < 4; d4++) {
          const rx = clamp(b.core.cx + dirs4[d4][0] * 175, A2.left + 80, A2.right - 80);
          const ry = clamp(b.core.cy + dirs4[d4][1] * 145, A2.top + 80, A2.bottom - 80);
          state.hazards.push({ kind: "bossRing", x: rx, y: ry, r: 80, delay: 1.25, maxDelay: 1.25, dmg: p2Dmg });
        }
        addFloatText(state, b.core.cx, b.core.cy - 76, "⚠ 보스 페이즈 2! 4방향 저주파 폭발!", "#ff5c77", true);
        if (state.onToast) state.onToast("⚠ 보스 체력 50% 이하! 4방향 저주파 장판 & 핵 급속 전이!");
      } else if (b.bossGimmick === "mirror_room") {
        shuffleMirrorRoom(state);
        state.hazards.push({ kind: "bossCross", x: b.core.cx, y: b.core.cy, halfW: 30, delay: 1.25, maxDelay: 1.25, dmg: p2Dmg });
        addFloatText(state, b.core.cx, b.core.cy - 76, "⚠ 보스 페이즈 2! 거울 대재배치 · 십자 저주파!", "#ff5c77", true);
        if (state.onToast) state.onToast("⚠ 보스 체력 50% 이하! 거울의 방 환영 재배치 & 십자 저주파!");
      }
    }

    // 악령핵 페이즈 전환 (60% / 30%) + 붕괴 불똥
    const nextPhase = hpRatio <= 0.30 ? 3 : (hpRatio <= 0.60 ? 2 : 1);
    if (b.hp > 0 && nextPhase > b.corePhase) {
      b.corePhase = nextPhase;
      BES.Audio.phaseShift();
      BES.Audio.demonScream("phase");
      emitNetSfx(state, "phaseShift");
      addShake(state, 7.5);
      state.rings.push({
        x: b.core.cx, y: b.core.cy, r: 16, maxR: 155,
        color: nextPhase === 3 ? "#ffe26a" : "#ff4d6d",
        life: 0.55, maxLife: 0.55
      });
      addFloatText(
        state, b.core.cx, b.core.cy - 58,
        nextPhase === 3 ? "악령핵 균열 임계!" : "악령핵 외피 손상!",
        nextPhase === 3 ? "#ffe26a" : "#ff85a1", true
      );
      let burstSpawned = 0;
      for (let k = 0; k < 2; k++) {
        if (b.remainingPool > 0 && state.hostages.length < b.maxConcurrent + 2) {
          if (spawnHostage(state, null, null, true)) burstSpawned++;
        }
      }
      if (burstSpawned > 0 && state.onToast) {
        state.onToast("악령이 동요하며 인질 " + burstSpawned + "명을 끌어올립니다!");
      }
    }

    // 건물 체력 0 → 정화 대폭발 연출! (보스 전각이면 3.0초 파밍 타임 + 티어별 보상 드랍)
    if (b.hp <= 0) {
      state.purifyAnim = 1.05;
      if (b.bossGimmick) {
        state.bossLootTimer = 3.0;
        state.timeLeft += 10.0;
        addFloatText(state, b.core.cx, b.core.cy - 110, "⏱ 보스 정화 보너스! 전체 +10초", "#67e8ff", true);
        spawnBossLoot(state);
      }
      addHitstop(state, 0.05);
      state.zoomPulse = Math.max(state.zoomPulse || 0, 1.15);
      state.impactFrameTimer = 0.15;
      state.chromaTimer = 0.18;
      state.chromaStrength = 6.0;
      BES.Audio.buildingPurifyImpact();
      emitNetSfx(state, "buildingPurifyImpact");
      addShake(state, 12);
      state.rings.push({ x: b.core.cx, y: b.core.cy, r: 18, maxR: 380, color: "#ffe26a", life: 0.85, maxLife: 0.85 });
      state.rings.push({ x: b.core.cx, y: b.core.cy, r: 10, maxR: 260, color: "#7cf2c8", life: 0.72, maxLife: 0.72 });
      addBurst(state, b.core.cx, b.core.cy, "#ffe26a", 34);
      addBurst(state, b.core.cx, b.core.cy, "#7cf2c8", 24);
      addFloatText(state, b.core.cx, b.core.cy - 64, "제 " + b.stageNum + " 채 악령 정화!", "#ffe26a", true);
      while (state.hostages.length > 0) {
        exorciseHostage(state, state.hostages[0], 0, "일괄 성불!", false, false);
      }
      state.allies = [];
      state.hazards = [];
      state.projectiles = [];
    }
  }

  // ---------------------------------------------------------
  // 플레이어 액션: 공격 / 전술기[F] / 소모품[C] / 부적 / 회피 / 비기[Q] / 장전[R]
  // ---------------------------------------------------------
  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function ringBronzeBell(state) {
    const b = state.building;
    if (!b || !b.bell || b.bell.rung) return false;
    b.bell.rung = true;
    b.bell.ringAnim = 1.0;
    b.bell.resonanceTimer = 3.0;
    b.bell.resonanceUsed = false;
    state.stats.totalBellsRung = (state.stats.totalBellsRung || 0) + 1;
    BES.Audio.bronzeBell();
    BES.Audio.coreWince();
    emitNetSfx(state, "bronzeBell");
    if (b.core) b.core.eyeWinceTimer = Math.max(b.core.eyeWinceTimer || 0, 0.95);
    addShake(state, 7);
    state.rings.push({ x: b.bell.x, y: b.bell.y, r: 16, maxR: 540, color: "#ffe26a", life: 0.75, maxLife: 0.75 });
    state.rings.push({ x: b.bell.x, y: b.bell.y, r: 10, maxR: 340, color: "#7cf2c8", life: 0.55, maxLife: 0.55 });
    addBurst(state, b.bell.x, b.bell.y, "#ffe26a", 24);
    let stunned = 0;
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      h.stunTimer = Math.max(h.stunTimer, 2.5);
      h.lungePhase = "none";
      h.chargeTimer = 0;
      stunned++;
    }
    addFloatText(state, b.bell.x, b.bell.y - 32, "🔔 청동 범종! 전원 2.5초 경직 (" + stunned + "명)", "#ffe26a", true);
    if (state.onToast) state.onToast("🔔 청동 범종 울림! 실내 모든 인질 2.5초 경직!");
    return true;
  }

  function hitMirrorClone(state, cl, hx, hy) {
    if (!cl || !cl.alive) return;
    cl.alive = false;
    BES.Audio.gearBreak();
    addHitstop(state, 0.04);
    state.zoomPulse = Math.max(state.zoomPulse || 0, 0.85);
    addShake(state, 6);
    if (BES.Audio.glassShatter) BES.Audio.glassShatter();
    emitNetSfx(state, "glassShatter");
    addBurst(state, cl.cx, cl.cy, "#d8f6ff", 28);
    state.rings.push({ x: cl.cx, y: cl.cy, r: 10, maxR: 92, color: "#d8f6ff", life: 0.34, maxLife: 0.34 });
    spawnDrop(state, "talisman", cl.cx, cl.cy, 1);
    if (state.player) state.player.entryBoostTimer = Math.max(state.player.entryBoostTimer || 0, 1.5);
    addFloatText(state, hx, hy - 18, "💎 환영 파쇄! 부적 +1", "#aef0ff", true);
  }

  function shuffleMirrorRoom(state) {
    const b = state.building;
    if (!b || b.bossGimmick !== "mirror_room") return;
    const innerW = b.arena.right - b.arena.left;
    const innerH = b.arena.bottom - b.arena.top;
    const offX = Math.round(Math.min(260, innerW * 0.24));
    const offY = Math.round(Math.min(115, innerH * 0.16));
    const spots = [
      { x: b.cx, y: b.cy + Math.round(offY * 0.45) },
      { x: b.cx - offX, y: b.cy - offY },
      { x: b.cx + offX, y: b.cy - offY }
    ];
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = spots[i]; spots[i] = spots[j]; spots[j] = tmp;
    }
    b.core.cx = spots[0].x; b.core.cy = spots[0].y;
    b.core.x = b.core.cx - b.core.w / 2; b.core.y = b.core.cy - b.core.h / 2;
    b.mirrorClones = [
      { kind: "mirror_clone", x: spots[1].x - 44, y: spots[1].y - 44, w: 88, h: 88, cx: spots[1].x, cy: spots[1].y, alive: true, hitFlash: 0 },
      { kind: "mirror_clone", x: spots[2].x - 44, y: spots[2].y - 44, w: 88, h: 88, cx: spots[2].x, cy: spots[2].y, alive: true, hitFlash: 0 }
    ];
    BES.Audio.phaseShift();
    state.rings.push({ x: b.core.cx, y: b.core.cy, r: 10, maxR: 90, color: "#d48cff", life: 0.42, maxLife: 0.42 });
    addFloatText(state, b.cx, b.cy - 40, "🪞 거울의 방 — 환영 재배치!", "#ddb8ff", true);
    BES.AI.buildGrid(b);
    if (state.player) BES.AI.updateFlowField(0, state.player.x, state.player.y, true);
  }

  function detectWallHitForSlash(arena, x, y, r) {
    if (y - r <= arena.top + 8) return { side: "north", hx: clamp(x, arena.left + 8, arena.right - 8), hy: arena.top + 4 };
    if (y + r >= arena.bottom - 8) return { side: "south", hx: clamp(x, arena.left + 8, arena.right - 8), hy: arena.bottom - 4 };
    if (x - r <= arena.left + 8) return { side: "west", hx: arena.left + 4, hy: clamp(y, arena.top + 8, arena.bottom - 8) };
    if (x + r >= arena.right - 8) return { side: "east", hx: arena.right - 4, hy: clamp(y, arena.top + 8, arena.bottom - 8) };
    return null;
  }

  function triggerMirrorDeflect(state, hx, hy) {
    const b = state.building;
    if (b && b.mirrorShield) b.mirrorShield.hitFlash = 0.24;
    if (BES.Audio.mirrorDeflect) BES.Audio.mirrorDeflect(); else BES.Audio.sealDeflect();
    emitNetSfx(state, "mirrorDeflect");
    addBurst(state, hx, hy, "#aef0ff", 10);
    state.rings.push({ x: hx, y: hy, r: 6, maxR: 36, color: "#aef0ff", life: 0.24, maxLife: 0.24 });
    addFloatText(state, hx, hy - 18, "허상!", "#c7f2ff", true);
  }

  function isMeleeBlockedByMirror(b, p, useSpear, tipX, tipY, slashX, slashY, slashR) {
    if (!b || !b.mirrorShield) return false;
    const ms = b.mirrorShield;
    const touched = useSpear
      ? segHitsRect(p.x, p.y, tipX, tipY, 14, ms)
      : circleHitsRect(slashX, slashY, slashR, ms);
    if (!touched) return false;
    // 공격자가 거울 쪽 방위에 있으면 핵심 공격이 거울에 막혀 허상 처리됨
    if (ms.side === "N" && p.y < b.core.cy - 10) return true;
    if (ms.side === "S" && p.y > b.core.cy + 10) return true;
    if (ms.side === "W" && p.x < b.core.cx - 10) return true;
    if (ms.side === "E" && p.x > b.core.cx + 10) return true;
    return false;
  }

  function performAttack(state) {
    const p = state.player;
    if (p.attackCd > 0 || state.scene !== "indoor" || state.purifyAnim > 0) return;
    const b = state.building;
    // v2.8.10 모바일 모드 스마트 오토 에임 (원격 참가자 입력 격리 · 수동 드래그 중이 아닐 때 · 사선 인질 회피 · 거울의 방 비스포일러)
    const inpNow = state._remoteInp || (BES.Input ? BES.Input.getState() : null);
    const manualDragAtk = !!(inpNow && inpNow.attackAiming && (inpNow.attackAimPower || 0) >= 0.25);
    if (state.isMobileMode && !manualDragAtk) {
      const autoTgt = computeMobileAutoAim(state, p);
      if (autoTgt) {
        p.aimAngle = autoTgt.angle;
        p._autoAimAngle = autoTgt.angle;
        p._autoAimLockTimer = 0.24;
        p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
      }
    }
    // v1.1.4: 포수·무사 모두 조준 방향(마우스/조이스틱) 그대로 사격·베기 (핵 강제 고정 제거)
    const galeMult = p.galeTimer > 0 ? 1.35 : 1.0;
    const swiftMult = p.swiftAspdTimer > 0 ? 1.20 : 1.0;
    const feverAspd = p.feverTimer > 0 ? 1.35 : 1.0;
    const rapidFocusMult = (p.classId === "gunner" && p.isFocused && BES.Systems.hasPassive(state.passives, "rapid_focus")) ? 1.25 : 1.0;
    const stBonus = getStreakBonus(state);
    const effAspd = p.aspd * (1 - b.stageSpec.reloadSlow) * galeMult * swiftMult * feverAspd * rapidFocusMult * stBonus.aspdMult;

    const isLastStand = BES.Systems.hasPassive(state.passives, "last_stand") && (p.hp / p.maxHp <= 0.40);
    const isUrgent = state.stageTimeLeft <= C.URGENT_STAGE_SEC;
    const chCritAdd = (state.chapterMod && state.chapterMod.id === "blood_hunt") ? 0.12 : 0;
    const bonusCrit = (isLastStand ? 0.10 : 0) + chCritAdd + (isUrgent ? C.SCALING.urgentCritBonus : 0) + (p.feverTimer > 0 ? 0.30 : 0);

    if (p.classId === "warrior") {
      const useSpear = isUsingSpecialWeapon(p);
      const wLv = (p.equip && p.equip.weaponLevel > 0) ? p.equip.weaponLevel : 0;
      // v2.8.1 밸런스: 조선도(속1.0·공1.3·폭1.5) vs 조선창(속1.2·공1.2·사거리1.5·폭1.0)
      const wAtkMult = useSpear ? (1.20 * (1 + wLv * 0.15)) : 1.30;
      const wCritAdd = useSpear ? (0.10 + wLv * 0.04) : 0;
      const isSwapStrike = p.swapBonusTimer > 0;
      if (isSwapStrike) {
        p.swapBonusTimer = 0;
        addFloatText(state, p.x, p.y - 42, "⚡ 발도 스위칭! (+25%)", "#ffe26a", false);
      }
      const effAtk = Math.round(p.atk * wAtkMult * (isSwapStrike ? 1.25 : 1.0));
      p.attackCd = 1 / (useSpear ? (effAspd * 1.20) : effAspd);
      if (useSpear) {
        if (isSwapStrike && BES.Audio.swapStrikeWarrior) BES.Audio.swapStrikeWarrior();
        else if (BES.Audio.spearThrust) BES.Audio.spearThrust(); else BES.Audio.slash();
      } else {
        p.swingVisual = 0.19;
        p.swingDir *= -1;
        if (isSwapStrike && BES.Audio.swapStrikeWarrior) BES.Audio.swapStrikeWarrior();
        else BES.Audio.slash();
      }

      const isDashStrike = p.dashStrikeTimer > 0;
      if (isDashStrike) {
        p.dashStrikeTimer = 0;
        if (BES.Systems.hasPassive(state.passives, "iaido_wave")) {
          const wSpd = 580;
          state.projectiles.push({
            owner: "player",
            ownerPid: p.pid,
            kind: "swordWave",
            x: p.x + Math.cos(p.aimAngle) * 26,
            y: p.y + Math.sin(p.aimAngle) * 26,
            vx: Math.cos(p.aimAngle) * wSpd,
            vy: Math.sin(p.aimAngle) * wSpd,
            angle: p.aimAngle,
            r: 22,
            dmg: Math.round(p.atk * 1.15),
            crit: true,
            hitCore: false,
            hitPillars: {},
            life: 0.62
          });
          if (BES.Audio.swordWave) BES.Audio.swordWave();
          addFloatText(state, p.x, p.y - 36, "⚔ 발도 검기!", "#7cf2c8", true);
        } else {
          addFloatText(state, p.x, p.y - 34, "⚡ 질풍 베기!", "#67e8ff", false);
        }
      }
      const useSwordSoul = p.swordSoulReady;
      p.swingWide = useSwordSoul || isDashStrike;
      if (useSwordSoul) p.swordSoulReady = false;

      const reach = useSpear
        ? (126 + (useSwordSoul ? 38 : 0) + (isDashStrike ? 24 : 0))
        : (C.CLASSES.warrior.base.range + (useSwordSoul ? 18 : 0) + (isDashStrike ? 22 : 0));
      const halfArc = (C.CLASSES.warrior.base.arc + (useSwordSoul ? 0.35 : 0)) * 0.5;
      const tipX = p.x + Math.cos(p.aimAngle) * reach;
      const tipY = p.y + Math.sin(p.aimAngle) * reach;
      const slashX = p.x + Math.cos(p.aimAngle) * (reach * 0.68);
      const slashY = p.y + Math.sin(p.aimAngle) * (reach * 0.68);
      if (useSpear) {
        p.thrustVisual = 0.20;
        p.thrustLen = reach;
        p.thrustWide = useSwordSoul || isDashStrike;
      } else {
        addDecal(state, "slash", slashX, slashY, p.aimAngle, useSwordSoul ? "rgba(255,226,106,0.42)" : (isDashStrike ? "rgba(103,232,255,0.42)" : "rgba(210,225,245,0.28)"));
      }

      const isCrit = useSwordSoul || isDashStrike || (Math.random() < (p.critChance + bonusCrit + wCritAdd));

      // v1.2.0 무사 마기탄 검기 반사(패링)
      for (let pi = 0; pi < state.projectiles.length; pi++) {
        const pr = state.projectiles[pi];
        if (pr.owner !== "enemy") continue;
        const pd = dist(p.x, p.y, pr.x, pr.y);
        if (pd <= reach + 16 + pr.r) {
          const pang = Math.atan2(pr.y - p.y, pr.x - p.x);
          if (Math.abs(angleDiff(pang, p.aimAngle)) <= halfArc + 0.25) {
            const cAng = Math.atan2(b.core.cy - pr.y, b.core.cx - pr.x);
            pr.owner = "player";
            pr.ownerPid = p.pid;
            pr.kind = "reflected";
            pr.vx = Math.cos(cAng) * 680;
            pr.vy = Math.sin(cAng) * 680;
            pr.r = 8;
            pr.dmg = Math.round(p.atk * 1.45 + (pr.dmg || 15));
            pr.crit = true;
            pr.color = "#7cf2c8";
            pr.life = 1.45;
            state.stats.totalParries = (state.stats.totalParries || 0) + 1;
            BES.Audio.parryReflect();
            state.zoomPulse = Math.max(state.zoomPulse || 0, 1.0);
            state.chromaTimer = Math.max(state.chromaTimer || 0, 0.11);
            state.chromaStrength = Math.max(state.chromaStrength || 0, 4.5);
            addHitstop(state, 0.04);
            addShake(state, 5);
            state.rings.push({ x: pr.x, y: pr.y, r: 6, maxR: 54, color: "#7cf2c8", life: 0.28, maxLife: 0.28 });
            addBurst(state, pr.x, pr.y, "#ffe26a", 12);
            addFloatText(state, pr.x, pr.y - 22, "⚔ 검기 반사!", "#7cf2c8", true);
          }
        }
      }

      const hitBell = useSpear
        ? (b.bell && !b.bell.rung && pointToSegDist(b.bell.x, b.bell.y, p.x, p.y, tipX, tipY) <= 18 + b.bell.r)
        : (b.bell && !b.bell.rung && dist(slashX, slashY, b.bell.x, b.bell.y) <= (useSwordSoul ? 48 : 38) + b.bell.r);
      if (hitBell) ringBronzeBell(state);
      const hitIncense = useSpear
        ? (b.incense && !b.incense.used && pointToSegDist(b.incense.x, b.incense.y, p.x, p.y, tipX, tipY) <= 18 + b.incense.r)
        : (b.incense && !b.incense.used && dist(slashX, slashY, b.incense.x, b.incense.y) <= (useSwordSoul ? 48 : 38) + b.incense.r);
      if (hitIncense) triggerForbiddenIncense(state);
      if (b.mission && b.mission.kind === "candles" && b.mission.status === "active") {
        for (let ci = 0; ci < b.mission.candles.length; ci++) {
          const cd = b.mission.candles[ci];
          if (!cd.lit) continue;
          const hitCd = useSpear
            ? (pointToSegDist(cd.x, cd.y, p.x, p.y, tipX, tipY) <= 18 + cd.r)
            : (dist(slashX, slashY, cd.x, cd.y) <= (useSwordSoul ? 48 : 38) + cd.r);
          if (hitCd) extinguishMissionCandle(state, cd);
        }
      }
      // v2.8.0 퇴마 장창 +5강 초월 각성: 창끝 충격파 폭발 (핵·봉인기둥·의태귀신 추가 +35% · 인질 오폭 없음)
      if (useSpear && isWeaponTranscended(p)) {
        if (BES.Audio.transcendBurst) BES.Audio.transcendBurst();
        const swDmg = Math.max(4, Math.round(effAtk * 0.35));
        state.rings.push({ x: tipX, y: tipY, r: 10, maxR: 88, color: "#ffe26a", life: 0.30, maxLife: 0.30 });
        addBurst(state, tipX, tipY, "#7cf2c8", 10);
        if (!isMeleeBlockedByMirror(b, p, true, tipX, tipY, tipX, tipY, 88) && circleHitsRect(tipX, tipY, 84, b.core)) {
          hitBuildingPart(state, b.core, swDmg, tipX, tipY, true, p.pid);
        }
        for (let pi = 0; pi < b.pillars.length; pi++) {
          const pl = b.pillars[pi];
          if (pl.sealPillar && !pl.sealBroken && circleHitsRect(tipX, tipY, 84, getPillarHitbox(pl))) {
            hitBuildingPart(state, pl, swDmg, pl.x + pl.w / 2, pl.y + pl.h / 2, true, p.pid);
          }
        }
        for (let hi = state.hostages.length - 1; hi >= 0; hi--) {
          const hh = state.hostages[hi];
          if (hh.isMimic && dist(tipX, tipY, hh.x, hh.y) <= 88 + hh.r) {
            hitHostageByWeapon(state, hh, hi, swDmg, p.pid);
          }
        }
      }

      if (b.mirrorClones && b.mirrorClones.length > 0) {
        for (let ci = 0; ci < b.mirrorClones.length; ci++) {
          const cl = b.mirrorClones[ci];
          const hitCl = useSpear
            ? (cl.alive && segHitsRect(p.x, p.y, tipX, tipY, 16, cl))
            : (cl.alive && circleHitsRect(slashX, slashY, useSwordSoul ? 44 : 34, cl));
          if (hitCl) hitMirrorClone(state, cl, useSpear ? cl.cx : slashX, useSpear ? cl.cy : slashY);
        }
      }

      const hitCore = useSpear
        ? segHitsRect(p.x, p.y, tipX, tipY, useSwordSoul ? 22 : 16, b.core)
        : circleHitsRect(slashX, slashY, useSwordSoul ? 44 : 34, b.core);
      const blockedMirror = isMeleeBlockedByMirror(b, p, useSpear, tipX, tipY, slashX, slashY, useSwordSoul ? 44 : 34);
      if (blockedMirror) {
        triggerMirrorDeflect(state, b.mirrorShield.cx, b.mirrorShield.cy);
      } else if (hitCore) {
        if (useSwordSoul) {
          addHitstop(state, 0.038);
          state.zoomPulse = Math.max(state.zoomPulse || 0, 0.78);
        }
        hitBuildingPart(state, b.core, effAtk, useSpear ? b.core.cx : slashX, useSpear ? b.core.cy : slashY, isCrit, p.pid);
      } else {
        let hitStruct = false;
        for (let i = 0; i < b.pillars.length; i++) {
          const hb = getPillarHitbox(b.pillars[i]);
          const hitPl = useSpear ? segHitsRect(p.x, p.y, tipX, tipY, 14, hb) : circleHitsRect(slashX, slashY, 30, hb);
          if (hitPl) {
            hitBuildingPart(state, b.pillars[i], effAtk, useSpear ? (hb.x + hb.w / 2) : slashX, useSpear ? (hb.y + hb.h / 2) : slashY, false);
            hitStruct = true;
            break;
          }
        }
        if (!hitStruct) {
          const wallHit = detectWallHitForSlash(b.arena, useSpear ? tipX : slashX, useSpear ? tipY : slashY, useSpear ? 18 : 32);
          if (wallHit) hitBuildingPart(state, b.walls[wallHit.side], effAtk, wallHit.hx, wallHit.hy, false);
        }
      }

      for (let i = state.hostages.length - 1; i >= 0; i--) {
        const h = state.hostages[i];
        const ang = Math.atan2(h.y - p.y, h.x - p.x);
        let hitH = false;
        if (useSpear) {
          // 장창은 좁은 직선 폭(14px)만 타격 → 옆에 붙은 인질 오폭 최소화!
          hitH = pointToSegDist(h.x, h.y, p.x + Math.cos(p.aimAngle) * 14, p.y + Math.sin(p.aimAngle) * 14, tipX, tipY) <= 13 + h.r * 0.72;
        } else {
          const d = dist(p.x, p.y, h.x, h.y);
          if (d <= reach + h.r) {
            let diffAng = ang - p.aimAngle;
            while (diffAng > Math.PI) diffAng -= Math.PI * 2;
            while (diffAng < -Math.PI) diffAng += Math.PI * 2;
            if (Math.abs(diffAng) <= halfArc) hitH = true;
          }
        }
        if (hitH) {
          if (h.isMimic) {
            hitHostageByWeapon(state, h, i, effAtk, p.pid);
          } else if (p.feverTimer > 0) {
            h.knockVx = Math.cos(ang) * 260; h.knockVy = Math.sin(ang) * 260;
          } else if (h.role === "shield" && !h.broken && h.stunTimer <= 0 && h.bindTimer <= 0 && Math.abs(angleDiff(Math.atan2(p.y - h.y, p.x - h.x), h.facingAngle)) < 1.13) {
            BES.Audio.shieldBlock();
            addBurst(state, h.x, h.y, "#c8dce8", 6);
            addFloatText(state, h.x, h.y - 24, "방패 막힘!", "#9eb8cf", false);
            h.knockVx = Math.cos(ang) * 140; h.knockVy = Math.sin(ang) * 140;
          } else {
            hitHostageByWeapon(state, h, i, effAtk);
          }
        }
      }
    } else if (p.classId === "monk") {
      const useMoktak = isUsingSpecialWeapon(p);
      const wLv = (p.equip && p.equip.weaponLevel > 0) ? p.equip.weaponLevel : 0;
      // v2.8.1 밸런스: 염주(속1.15·공1.0·단일) vs 퇴마 목탁(속1.0·공1.2·광역 폭1.7+경직)
      const wAtkMult = useMoktak ? (1.20 * (1 + wLv * 0.15)) : 1.0;
      const wCritAdd = useMoktak ? (0.08 + wLv * 0.04) : 0;
      const hasMercy = BES.Systems.hasPassive(p.passives || state.passives, "mercy_aura");
      const isSwapStrike = p.swapBonusTimer > 0;
      if (isSwapStrike) {
        p.swapBonusTimer = 0;
        addFloatText(state, p.x, p.y - 42, "⚡ 법구 교체! (+25%)", "#ffe26a", false);
      }
      const usePower = !!p.monkKarmaReady;
      if (usePower) p.monkKarmaReady = false;

      const effAtk = Math.round(p.atk * wAtkMult * (hasMercy ? 1.25 : 1.0) * (isSwapStrike ? 1.25 : 1.0));
      p.attackCd = 1 / (useMoktak ? effAspd : (effAspd * 1.15));
      const isCrit = usePower || (Math.random() < (p.critChance + bonusCrit + wCritAdd));

      if (useMoktak) {
        p.moktakVisual = 0.24;
        if (BES.Audio.moktakHit) BES.Audio.moktakHit(); else BES.Audio.slash();
      } else {
        p.beadPunchVisual = 0.18;
        if (BES.Audio.beadPunch) BES.Audio.beadPunch(); else BES.Audio.slash();
      }

      // 범종/향로 상호작용은 보조 역할로 허용
      const mokTrans = useMoktak && isWeaponTranscended(p);
      const reach = useMoktak ? ((mokTrans ? 124 : 96) + (usePower ? 24 : 0)) : (C.CLASSES.monk.base.range + (usePower ? 14 : 0));
      const punchX = p.x + Math.cos(p.aimAngle) * (useMoktak ? 24 : 32);
      const punchY = p.y + Math.sin(p.aimAngle) * (useMoktak ? 24 : 32);
      if (b.bell && !b.bell.rung && dist(punchX, punchY, b.bell.x, b.bell.y) <= reach * 0.7 + b.bell.r) ringBronzeBell(state);
      if (b.incense && !b.incense.used && dist(punchX, punchY, b.incense.x, b.incense.y) <= reach * 0.7 + b.incense.r) triggerForbiddenIncense(state);
      if (b.mission && b.mission.kind === "candles" && b.mission.status === "active") {
        for (let ci = 0; ci < b.mission.candles.length; ci++) {
          const cd = b.mission.candles[ci];
          if (cd.lit && dist(punchX, punchY, cd.x, cd.y) <= reach * 0.8 + cd.r) extinguishMissionCandle(state, cd);
        }
      }

      let hitCount = 0;
      if (useMoktak) {
        // 추가 무기 [퇴마 목탁]: 근접 범위 내 모든 인질 동시 성불 타격 + 경직 (+5 초월: 범위 120 · 경직 0.85초 · 파티 이속 버프)
        state.rings.push({ x: p.x, y: p.y, r: 12, maxR: reach, color: mokTrans ? "#ffe26a" : (isCrit ? "#ffe26a" : "#f5b841"), life: 0.28, maxLife: 0.28 });
        for (let i = state.hostages.length - 1; i >= 0; i--) {
          const h = state.hostages[i];
          if (dist(p.x, p.y, h.x, h.y) <= reach + h.r) {
            h.stunTimer = Math.max(h.stunTimer, mokTrans ? 0.85 : 0.35);
            const pushAng = Math.atan2(h.y - p.y, h.x - p.x);
            h.knockVx = Math.cos(pushAng) * 140;
            h.knockVy = Math.sin(pushAng) * 140;
            hitHostageByMonk(state, h, i, effAtk, isCrit);
            hitCount++;
          }
        }
        if (mokTrans && hitCount > 0) {
          const team = state.isMulti ? getAlivePlayers(state) : [p];
          for (let ti = 0; ti < team.length; ti++) {
            team[ti].vanguardTimer = Math.max(team[ti].vanguardTimer || 0, 2.5);
          }
        }
      } else {
        // 기본 무기 [염주]: 주먹에 쥔 초근접 단일 개체 타격 (조준 방향 가장 가까운 인질 1명)
        let bestIdx = -1, bestDist = Infinity;
        for (let i = 0; i < state.hostages.length; i++) {
          const h = state.hostages[i];
          const d = dist(p.x, p.y, h.x, h.y);
          if (d <= reach + h.r) {
            const ang = Math.atan2(h.y - p.y, h.x - p.x);
            if (d <= 32 + h.r || Math.abs(angleDiff(ang, p.aimAngle)) <= 1.05) {
              if (d < bestDist) { bestDist = d; bestIdx = i; }
            }
          }
        }
        if (bestIdx !== -1) {
          const h = state.hostages[bestIdx];
          const ang = Math.atan2(h.y - p.y, h.x - p.x);
          h.knockVx = Math.cos(ang) * 165;
          h.knockVy = Math.sin(ang) * 165;
          hitHostageByMonk(state, h, bestIdx, effAtk, isCrit);
          hitCount = 1;
        }
      }

      // 핵/건물 공격 불가 안내 (핵 바로 앞에서 헛스윙 시)
      if (hitCount === 0 && circleHitsRect(punchX, punchY, 34, b.core) && p.noCoreWarnCd <= 0) {
        p.noCoreWarnCd = 1.6;
        addFloatText(state, b.core.cx, b.core.cy - 36, "파계승은 핵 공격 불가 (인질 전담)", "#ffd08a", false);
      }
    } else {
      if (p.reloading) return;
      if (p.ammo <= 0 && p.galeTimer <= 0) {
        if (state.isMobileMode) {
          startReload(state);
          return;
        }
        p.attackCd = 0.25;
        BES.Audio.dryFire();
        addFloatText(state, p.x, p.y - 28, "[R] 수동 장전!", "#ffae42", false);
        return;
      }

      // v2.8.1 포수 밸런스: 개조 권총(속1.2·공1.0·사거리3.0) vs 곡사 도탄총(속1.0·직사1.1/도탄1.5·벽/기둥 반사 유도!)
      const useRicochetGun = isUsingSpecialWeapon(p);
      const wLv = (p.equip && p.equip.weaponLevel > 0) ? p.equip.weaponLevel : 0;
      const isRicTrans = useRicochetGun && isWeaponTranscended(p);
      if (p.galeTimer <= 0) p.ammo -= 1;
      p.attackCd = 1 / (useRicochetGun ? effAspd : (effAspd * 1.20));
      p.muzzleFlash = useRicochetGun ? 0.13 : 0.08;
      p.gunRecoil = useRicochetGun ? 0.17 : 0.11;
      if (p.swapBonusTimer > 0 && BES.Audio.swapShotGunner) {
        BES.Audio.swapShotGunner();
        addShake(state, useRicochetGun ? 4.2 : 3.0);
      } else if (useRicochetGun) {
        if (BES.Audio.shotgunBlast) BES.Audio.shotgunBlast(); else BES.Audio.gunshot();
        addShake(state, 2.8);
      } else {
        BES.Audio.gunshot();
      }

      const isSilver = p.silverBullets > 0;
      if (isSilver) p.silverBullets -= 1;

      const bx = p.x + Math.cos(p.aimAngle) * 18;
      const by = p.y + Math.sin(p.aimAngle) * 18;
      addGunSmoke(state, bx, by, p.aimAngle);
      const focusBonus = p.isFocused ? 0.15 : 0;
      const focusSpdMult = p.isFocused ? 1.20 : 1.0;
      const wCritAdd = useRicochetGun ? (wLv * 0.04) : 0;
      const critChance = p.critChance + bonusCrit + focusBonus + wCritAdd + (p.activeCritTimer > 0 ? 0.22 : 0);
      const bSpd = (useRicochetGun ? (isSilver ? 740 : 640) : (isSilver ? 780 : 680)) * focusSpdMult;

      const isSwapShot = p.swapBonusTimer > 0;
      if (isSwapShot) {
        p.swapBonusTimer = 0;
        addFloatText(state, p.x, p.y - 44, "⚡ 속사 스위칭! (확정 치명)", "#ffe26a", false);
      }
      const isDashBurst = p.dashStrikeTimer > 0;
      if (isDashBurst) {
        p.dashStrikeTimer = 0;
        addFloatText(state, p.x, p.y - 34, useRicochetGun ? "⚡ 도탄 2연사!" : "⚡ 속사 2점사!", "#67e8ff", false);
      }
      const burstOffsets = isDashBurst ? (useRicochetGun ? [-0.06, 0.06] : [-0.045, 0.045]) : [0];
      const bulletDmg = useRicochetGun
        ? Math.max(1, Math.round(p.atk * 1.10 * (1 + wLv * 0.15)))
        : p.atk;
      for (let bi = 0; bi < burstOffsets.length; bi++) {
        const ang = p.aimAngle + burstOffsets[bi];
        state.projectiles.push({
          owner: "player",
          ownerPid: p.pid,
          kind: "bullet",
          silver: isSilver,
          ricochetGun: useRicochetGun,
          ricochetLeft: useRicochetGun ? (isRicTrans ? 2 : 1) : 0,
          ricochetCount: 0,
          focused: !!p.isFocused,
          x: bx + Math.cos(ang) * (bi * 6),
          y: by + Math.sin(ang) * (bi * 6),
          vx: Math.cos(ang) * bSpd,
          vy: Math.sin(ang) * bSpd,
          r: isSilver ? 5 : (useRicochetGun ? 4.8 : (p.isFocused ? 4.5 : 4)),
          dmg: bulletDmg,
          crit: isSilver || isSwapShot || (Math.random() < critChance),
          life: useRicochetGun ? 0.78 : 0.96
        });
      }

      const sideAng = p.aimAngle + Math.PI * 0.55;
      addDecal(state, "casing", p.x + Math.cos(sideAng) * 14, p.y + Math.sin(sideAng) * 14, Math.random() * 6.28, isSilver ? "#d8f2ff" : "#d9a94e");
    }
  }

  function startReload(state) {
    const p = state.player;
    if (p.classId !== "gunner" || state.scene !== "indoor") return;
    const effMag = getEffectiveMagSize(p);
    const effRel = getEffectiveReloadTime(p);
    if (p.reloading) {
      if (!p.activeReloadUsed) {
        const ratio = p.reloadElapsed / Math.max(0.1, effRel);
        p.activeReloadUsed = true;
        const arMin = state.isMobileMode ? 0.42 : 0.50;
        const arMax = state.isMobileMode ? 0.82 : 0.76;
        if (ratio >= arMin && ratio <= arMax) {
          p.reloading = false;
          p.ammo = effMag;
          p.activeCritTimer = 3.2;
          p.silverBullets = 2; // 포수 고유 특성 '퇴마 은탄' 2발 장전!
          BES.Audio.reloadSuccess(true);
          state.critSparks.push({ x: p.x, y: p.y - 4, life: 0.34, maxLife: 0.34, color: "#aef0ff" });
          state.rings.push({ x: p.x, y: p.y, r: 8, maxR: 58, color: "#aef0ff", life: 0.32, maxLife: 0.32 });
          addFloatText(state, p.x, p.y - 34, "완벽 장전! 퇴마 은탄 2발!", "#d8f5ff", true);
          addBurst(state, p.x, p.y, "#d8f5ff", 14);
          BES.Systems.emit("onReload", { state: state, player: p, perfect: true });
        } else {
          BES.Audio.dryFire();
          addFloatText(state, p.x, p.y - 26, "장전 어긋남", "#ff7a7a", false);
        }
      }
      return;
    }
    if (p.ammo >= effMag) return;
    p.reloading = true;
    p.reloadElapsed = 0;
    p.reloadCuePlayed = false;
    p.activeReloadUsed = false;
    BES.Audio.reloadStart();
  }

  // 전술 액티브 스킬 [F] (피해 0 · 인질 안전 통제!)
  function performTacticalF(state) {
    const p = state.player;
    if (state.scene !== "indoor" || state.purifyAnim > 0) return;
    if (p.tacticalCd > 0) return;

    p.tacticalCd = p.tacticalMaxCd;
    if (p.classId === "monk") {
      // 파계승 [F] 사자후: 주변 인질을 공포 상태로 만들어 사방으로 흩어지게 함!
      const hasEcho = BES.Systems.hasPassive(p.passives || state.passives, "roar_echo");
      if (hasEcho) p.tacticalCd = Math.max(4.0, p.tacticalMaxCd - 2.5);
      const fearDur = hasEcho ? 4.4 : 3.2;
      const radius = 270;
      if (BES.Audio.lionRoar) BES.Audio.lionRoar(); else BES.Audio.tacticalF(true);
      emitNetSfx(state, "lionRoar");
      let cnt = 0;
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        const d = dist(p.x, p.y, h.x, h.y);
        if (d <= radius + h.r) {
          h.fearTimer = Math.max(h.fearTimer || 0, fearDur);
          h.assistPid = p.pid || 1;
          h.assistTimer = Math.max(h.assistTimer || 0, fearDur + 1.5);
          h.lungePhase = "none";
          h.chargeTimer = 0;
          const ang = Math.atan2(h.y - p.y, h.x - p.x);
          h.knockVx = Math.cos(ang) * 320;
          h.knockVy = Math.sin(ang) * 320;
          addBurst(state, h.x, h.y, "#ffae42", 7);
          cnt++;
        }
      }
      state.rings.push({ x: p.x, y: p.y, r: 16, maxR: radius, color: "#ffae42", life: 0.45, maxLife: 0.45 });
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: radius * 0.65, color: "#ffe26a", life: 0.34, maxLife: 0.34 });
      addShake(state, 6.5);
      addFloatText(state, p.x, p.y - 38, "🦁 사자후! (" + cnt + "명 분산)", "#ffae42", true);
      return;
    }
    BES.Audio.tacticalF(p.classId === "warrior");

    if (p.classId === "warrior") {
      // 무사 [F] 칼등 쳐내기: 전방 부채꼴(반경 122px) 인질 피해 0 밀침 + 1.5초 기절!
      const reach = 122;
      const halfArc = 1.05;
      const hasChain = BES.Systems.hasPassive(state.passives, "chain_parry");
      const stunDur = hasChain ? 2.0 : 1.5;
      let hitCnt = 0;
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        const d = dist(p.x, p.y, h.x, h.y);
        if (d <= reach + h.r) {
          const ang = Math.atan2(h.y - p.y, h.x - p.x);
          let da = ang - p.aimAngle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          if (Math.abs(da) <= halfArc || d < 42) {
            h.stunTimer = Math.max(h.stunTimer, stunDur);
            h.assistPid = p.pid || 1;
            h.assistTimer = Math.max(h.assistTimer || 0, stunDur + 1.5);
            h.lungePhase = "none";
            h.chargeTimer = 0;
            h.knockVx = Math.cos(ang) * 460;
            h.knockVy = Math.sin(ang) * 460;
            addBurst(state, h.x, h.y, "#ffe26a", 6);
            hitCnt++;
          }
        }
      }
      let cdNote = "";
      if (hasChain && hitCnt > 0) {
        const cut = Math.min(6.0, hitCnt * 1.5);
        p.tacticalCd = Math.max(2.0, p.tacticalCd - cut);
        cdNote = " · 쿨 -" + cut.toFixed(1) + "s";
      }
      state.rings.push({ x: p.x + Math.cos(p.aimAngle) * 34, y: p.y + Math.sin(p.aimAngle) * 34, r: 14, maxR: 112, color: "#7cf2c8", life: 0.30, maxLife: 0.30 });
      addShake(state, 4.5);
      addFloatText(state, p.x, p.y - 34, "칼등 쳐내기! (" + hitCnt + "명" + cdNote + ")", "#7cf2c8", true);
    } else {
      // 포수 [F] 짚인형 투척: 4.2초간 인질 시선 집중 허수아비 설치!
      const b = state.building;
      const A = b.arena;
      const tx = clamp(p.x + Math.cos(p.aimAngle) * 155, A.left + 32, A.right - 32);
      const ty = clamp(p.y + Math.sin(p.aimAngle) * 155, A.top + 32, A.bottom - 32);
      const dec = { x: tx, y: ty, r: 16, life: 4.2, maxLife: 4.2, bob: 0, ownerPid: p.pid || 1 };
      resolveCircleRect(dec, dec.r + 4, b.core);
      for (let i = 0; i < b.pillars.length; i++) resolveCircleRect(dec, dec.r + 4, getPillarHitbox(b.pillars[i]));
      state.decoy = dec;
      state.rings.push({ x: dec.x, y: dec.y, r: 10, maxR: 96, color: "#ffae42", life: 0.38, maxLife: 0.38 });
      addBurst(state, dec.x, dec.y, "#ffe26a", 12);
      addFloatText(state, dec.x, dec.y - 28, "짚인형 설치! (4초 유인)", "#ffae42", true);
      BES.AI.updateFlowField(0, dec.x, dec.y, true);
    }
  }

  // 소모품 사용 [C] (노힐 전략 아이템 4종)
  function useConsumable(state) {
    const p = state.player;
    if (state.scene !== "indoor" || state.purifyAnim > 0) return;
    if (!p.consumable) {
      addFloatText(state, p.x, p.y - 26, "보유 소모품 없음", "#a69e8e", false);
      return;
    }
    const id = p.consumable;
    const def = C.CONSUMABLES[id];
    p.consumable = null;
    BES.Audio.consumableUse();

    if (id === "ward_charm") {
      p.wardCharges += 1;
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 60, color: "#59d99b", life: 0.36, maxLife: 0.36 });
      addFloatText(state, p.x, p.y - 34, "호신부 발동! 피격 1회 무효", "#59d99b", true);
    } else if (id === "smoke_charm") {
      p.stealthTimer = 3.0;
      p.lastSeenX = p.x;
      p.lastSeenY = p.y;
      addBurst(state, p.x, p.y, "#b8c7db", 22);
      addFloatText(state, p.x, p.y - 34, "연막부! 3초 은신", "#cfe2ff", true);
    } else if (id === "bind_rope") {
      state.bindTraps.push({ x: p.x, y: p.y, r: 58, life: 5.0, maxLife: 5.0, charges: 3 });
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 62, color: "#f26bc7", life: 0.36, maxLife: 0.36 });
      addFloatText(state, p.x, p.y - 34, "속박 주술줄 설치!", "#f26bc7", true);
    } else if (id === "gale_fan") {
      p.galeTimer = 5.0;
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 72, color: "#ffe26a", life: 0.38, maxLife: 0.38 });
      addFloatText(state, p.x, p.y - 34, "광풍 부채! 5초 공속+35%", "#ffe26a", true);
    }
    BES.Systems.emit("onConsumableUse", { state: state, item: def });
  }

  function throwTalisman(state, overrideAngle) {
    const p = state.player;
    if (state.scene !== "indoor" || state.purifyAnim > 0) return;
    if (p.talismans <= 0) {
      addFloatText(state, p.x, p.y - 26, "성불부적 없음!", "#ff9c7a", false);
      return;
    }
    breakRunVow(state, "no_talisman");

    // 패시브 '부적 도사': 25% 확률로 부적 미소모!
    if (p.talismanSaveChance > 0 && Math.random() < p.talismanSaveChance) {
      addFloatText(state, p.x, p.y - 36, "부적 도사 — 미소모!", "#ffe26a", false);
    } else {
      p.talismans -= 1;
    }
    BES.Audio.talismanThrow();

    const hasExplicitAngle = (typeof overrideAngle === "number");
    let angle = hasExplicitAngle ? overrideAngle : p.aimAngle;
    const diffCfg = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const useSmartTal = !hasExplicitAngle && state.hostages.length > 0 && (
      state.isMobileMode ||
      (diffCfg.talismanAutoTarget && BES.Input.getState().touchMode && state.settings && state.settings.smartAim)
    );
    if (useSmartTal) {
      const bestH = pickSmartTalismanTarget(state, p);
      if (bestH) angle = Math.atan2(bestH.y - p.y, bestH.x - p.x);
    }
    const spd = 455 * (p.talismanSpdMult || 1.0);
    const extraR = BES.Systems.hasPassive(state.passives, "talisman_master") ? 4 : 0;

    state.projectiles.push({
      owner: "player",
      ownerPid: p.pid,
      kind: "talisman",
      x: p.x + Math.cos(angle) * 14,
      y: p.y + Math.sin(angle) * 14,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      r: Math.round((9 + extraR) * (p.talismanRadiusMult || 1.0)),
      life: 1.5
    });
  }

  function performDash(state, moveX, moveY) {
    const p = state.player;
    if (p.dashCd > 0 || p.dashTimer > 0) return;
    let dx = moveX, dy = moveY;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = Math.cos(p.aimAngle); dy = Math.sin(p.aimAngle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
    }
    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = 0.19;
    if (state.isMobileMode) p.invulnTimer = Math.max(p.invulnTimer || 0, 0.25);
    p.dashCd = p.dashMaxCd;
    p.dashStrikeTimer = 0.45;
    p.dashGrazeDone = false;
    addDustPuff(state, p.x, p.y, 6);
    BES.Audio.dustScuff();
    BES.Audio.dash();
  }

  function checkCloseDodge(state) {
    const p = state.player;
    if (p.dashTimer <= 0 || p.dashGrazeDone) return;
    let grazed = false;
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      if (dist(p.x, p.y, h.x, h.y) <= p.r + h.r + 24) { grazed = true; break; }
    }
    if (!grazed) {
      for (let i = 0; i < state.projectiles.length; i++) {
        const pr = state.projectiles[i];
        if (pr.owner === "enemy" && dist(p.x, p.y, pr.x, pr.y) <= p.r + pr.r + 26) { grazed = true; break; }
      }
    }
    if (!grazed) {
      for (let i = 0; i < state.hazards.length; i++) {
        const hz = state.hazards[i];
        if (hz.kind === "hex" && hz.delay < 0.45 && dist(p.x, p.y, hz.x, hz.y) <= hz.r + 16) { grazed = true; break; }
      }
    }

    if (grazed) {
      p.dashGrazeDone = true;
      p.dashCd = Math.max(0.35, p.dashCd - 0.65);
      p.invulnTimer = Math.max(p.invulnTimer, 0.22);
      if (BES.Systems.hasPassive(state.passives, "swift_step")) {
        p.swiftAspdTimer = 2.0;
      }
      // v2.4 시너지 공명 [신출귀몰]: 간발의 회피 시 주변 인질 1초 경직
      if (BES.Systems.hasSynergy(state.relics, state.passives, "phantom_step")) {
        for (let hi = 0; hi < state.hostages.length; hi++) {
          const hh = state.hostages[hi];
          if (dist(p.x, p.y, hh.x, hh.y) <= 190) {
            hh.stunTimer = Math.max(hh.stunTimer, 1.0);
            hh.lungePhase = "none";
            hh.chargeTimer = 0;
          }
        }
        state.rings.push({ x: p.x, y: p.y, r: 12, maxR: 190, color: "#67e8ff", life: 0.36, maxLife: 0.36 });
        addFloatText(state, p.x, p.y - 46, "👻 신출귀몰! 주변 1초 경직", "#67e8ff", true);
      }
      state.combo += 2;
      state.stats.totalCloseDodges = (state.stats.totalCloseDodges || 0) + 1;
      state.stats.stageScore += 50;
      state.stats.totalScore += 50;
      BES.Audio.closeDodge();
      state.rings.push({ x: p.x, y: p.y, r: 8, maxR: 52, color: "#ffe26a", life: 0.28, maxLife: 0.28 });
      addBurst(state, p.x, p.y, "#ffe26a", 8);
      addFloatText(state, p.x, p.y - 30, "간발의 회피! +50", "#ffe26a", false);
    }
  }

  function getSkillQRadius(soulStones) {
    const cost = Math.max(1, Math.floor(soulStones / 2));
    return 130 + Math.min(230, cost * 26);
  }

  function performSkillQ(state) {
    const p = state.player;
    if (state.scene !== "indoor" || state.purifyAnim > 0) return;
    if (p.soulStones < 1) {
      addFloatText(state, p.x, p.y - 28, "영혼석 부족!", "#ff9c7a", false);
      return;
    }
    const cost = Math.max(1, Math.floor(p.soulStones / 2));
    const radius = getSkillQRadius(p.soulStones);
    p.soulStones -= cost;
    breakRunVow(state, "no_spend");
    BES.Audio.skillQ();
    addShake(state, 5);

    if (p.classId === "monk") {
      // 파계승 [Q] 자비의 대원력: 소모한 영석에 비례해 생존 파티원 전체 체력 회복!
      const hasMercy = BES.Systems.hasPassive(p.passives || state.passives, "mercy_aura");
      const healPct = Math.min(0.65, 0.12 + cost * 0.08 + (hasMercy ? 0.15 : 0));
      if (BES.Audio.partyHeal) BES.Audio.partyHeal();
      emitNetSfx(state, "partyHeal");
      state.rings.push({ x: p.x, y: p.y, r: 14, maxR: 260, color: "#59d99b", life: 0.55, maxLife: 0.55 });
      const aliveTargets = getAlivePlayers(state);
      for (let ai = 0; ai < aliveTargets.length; ai++) {
        const tp = aliveTargets[ai];
        const amt = Math.max(10, Math.round(tp.maxHp * healPct));
        const before = tp.hp;
        tp.hp = Math.min(tp.maxHp, tp.hp + amt);
        const realHeal = Math.round(tp.hp - before);
        const hMs = ensureMStats(p);
        if (hMs) hMs.healed += (realHeal > 0 ? realHeal : Math.round(amt * 0.5));
        state.rings.push({ x: tp.x, y: tp.y, r: 10, maxR: 72, color: "#8ff7d0", life: 0.42, maxLife: 0.42 });
        addBurst(state, tp.x, tp.y, "#59d99b", 14);
        addFloatText(state, tp.x, tp.y - 38, "💚 자비 회복 +" + (realHeal > 0 ? realHeal : amt), "#59d99b", true);
      }
      addFloatText(state, p.x, p.y - 56, "📿 파티 전체 " + Math.round(healPct * 100) + "% 회복 (-" + cost + "석)", "#ffe26a", true);
      return;
    }

    state.rings.push({
      x: p.x, y: p.y, r: 12, maxR: radius,
      color: p.classId === "warrior" ? "#ffe26a" : "#67d6ff",
      life: 0.45, maxLife: 0.45
    });

    if (p.classId === "warrior") {
      let count = 0;
      for (let i = state.hostages.length - 1; i >= 0; i--) {
        const h = state.hostages[i];
        if (dist(p.x, p.y, h.x, h.y) <= radius) {
          if (h.isMimic) killMimicGhost(state, h, i, p.pid);
          else exorciseHostage(state, h, i, "대성불진!", false, true);
          count++;
        }
      }
      addFloatText(state, p.x, p.y - 34, "대성불진! (" + count + "명 성불)", "#ffe26a", true);
    } else {
      p.hasteTimer = 6.0;
      let count = 0;
      for (let i = 0; i < state.hostages.length; i++) {
        const h = state.hostages[i];
        if (dist(p.x, p.y, h.x, h.y) <= radius) {
          h.tauntTimer = 6.0;
          count++;
        }
      }
      addFloatText(state, p.x, p.y - 34, "영혼 도발! 이속+45% (" + count + "명)", "#67d6ff", true);
    }
  }

  function updateBeasts(state, dt) {
    for (let i = 0; i < state.beasts.length; i++) {
      const b = state.beasts[i];
      b.bob += dt * 3.0;
      if (b.procGlow > 0) b.procGlow -= dt;
      b.timer -= dt;
      if (b.timer > 0) continue;

      const cfg = C.BEASTS[b.id];
      b.timer = cfg.interval;
      if (Math.random() > cfg.chance) continue;

      if (b.id === "suzaku") {
        if (state.hostages.length === 0) continue;
        const idx = Math.floor(Math.random() * state.hostages.length);
        const target = state.hostages[idx];
        b.procGlow = 1.1;
        BES.Audio.beastProc("suzaku");
        state.beams.push({ x1: b.x, y1: b.y - 10, x2: target.x, y2: target.y, color: "#ff6b4a", life: 0.55, maxLife: 0.55, width: 5 });
        exorciseHostage(state, target, idx, "주작 성불!", false, true);
        state.onBeastProc("suzaku", "주작 발동 — 인질 1명 즉시 성불!");
      } else if (b.id === "genbu") {
        b.procGlow = 1.1;
        if (state.isMulti && state.players && state.players.length > 0) {
          for (let pi = 0; pi < state.players.length; pi++) {
            if (!state.players[pi].dead) state.players[pi].genbuInvuln = Math.max(state.players[pi].genbuInvuln, cfg.duration);
          }
        } else if (state.player) {
          state.player.genbuInvuln = Math.max(state.player.genbuInvuln, cfg.duration);
        }
        BES.Audio.beastProc("genbu");
        state.rings.push({ x: state.player.x, y: state.player.y, r: 16, maxR: 68, color: "#59d99b", life: 0.45, maxLife: 0.45 });
        addFloatText(state, state.player.x, state.player.y - 36, "현무 수호진! 4초 무적", "#59d99b", true);
        state.onBeastProc("genbu", "현무 발동 — 4초간 무적 보호막!");
      } else if (b.id === "seiryu") {
        b.procGlow = 1.1;
        state.timeFreezeTimer = Math.max(state.timeFreezeTimer, cfg.duration);
        BES.Audio.beastProc("seiryu");
        addFloatText(state, b.x, b.y - 34, "청룡 시공정지! (5분·45초 정지)", "#67d6ff", true);
        state.onBeastProc("seiryu", "청룡 발동 — 5분·45초 시계 6초 정지!");
      }
    }
  }

  // ---------------------------------------------------------
  // 노지(야외) 이동 & 정문 입장 (대시 상태 돌입 시 '선공의 기세' 전달!)
  // ---------------------------------------------------------
  function updateOutdoor(state, dt, input) {
    const p = state.player;
    const out = state.outdoor;
    if (!p || !out) return;

    if (p.dashCd > 0) p.dashCd -= dt;
    if (input.dashPressed) {
      performDash(state, input.moveX, input.moveY);
      input.dashPressed = false;
    }
    input.talismanPressed = false;
    input.skillQPressed = false;
    input.tacticalFPressed = false;
    input.consumablePressed = false;
    input.reloadPressed = false;

    const prevX = p.x, prevY = p.y;
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.x += p.dashDirX * p.spd * 2.6 * dt;
      p.y += p.dashDirY * p.spd * 2.6 * dt;
      state.afterimages.push({ x: p.x, y: p.y, facing: p.facing, classId: p.classId, life: 0.18, maxLife: 0.18 });
    } else {
      const mx = input.moveX, my = input.moveY;
      const mlen = Math.hypot(mx, my);
      if (mlen > 0.05) {
        p.x += (mx / Math.max(1, mlen)) * p.spd * dt;
        p.y += (my / Math.max(1, mlen)) * p.spd * dt;
        p.walkTime += dt * 9;
      }
    }
    p.vx = (p.x - prevX) / Math.max(0.001, dt);
    p.vy = (p.y - prevY) / Math.max(0.001, dt);

    if (input.hasAimAngle) {
      p.aimAngle = input.aimAngle;
      p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
    }

    const wb = out.walkBounds;
    p.x = clamp(p.x, wb.left + p.r, wb.right - p.r);
    p.y = clamp(p.y, wb.top, wb.bottom - p.r);

    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }

    if (circleHitsRect(p.x, p.y, p.r + 4, out.doorRect)) {
      state.onEnterBuilding(p.dashTimer > 0);
    }
  }

  // ---------------------------------------------------------
  // 시각 효과 & 물리 바운스 파편 전용 틱
  // ---------------------------------------------------------
  function tickVisualFx(state, dt) {
    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      if (pt.kind === "petal") {
        pt.phase = (pt.phase || 0) + dt * 6;
        pt.x += (pt.vx + Math.sin(pt.phase) * 24) * dt;
        pt.y += pt.vy * dt;
      } else if (pt.kind === "smoke") {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.95;
        pt.size += dt * 4.5;
      } else {
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        pt.vx *= 0.92; pt.vy *= 0.92;
      }
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    // 물리 바운스 파편 (중력 + 바닥 2회 바운스 후 데칼 정착)
    for (let i = state.debris.length - 1; i >= 0; i--) {
      const db = state.debris[i];
      db.x += db.vx * dt;
      db.y += db.vy * dt;
      db.vz -= 480 * dt;
      db.z += db.vz * dt;
      db.rot += db.vrot * dt;
      if (db.z <= 0) {
        db.z = 0;
        db.bounces += 1;
        if (db.bounces >= 2) {
          addDecal(state, "shard", db.x, db.y, db.rot, db.color);
          state.debris.splice(i, 1);
          continue;
        }
        db.vz = Math.abs(db.vz) * 0.45;
        db.vx *= 0.58;
        db.vy *= 0.58;
        db.vrot *= 0.5;
      }
    }
    for (let i = state.beams.length - 1; i >= 0; i--) {
      state.beams[i].life -= dt;
      if (state.beams[i].life <= 0) state.beams.splice(i, 1);
    }
    for (let i = state.veinPulses.length - 1; i >= 0; i--) {
      state.veinPulses[i].life -= dt;
      if (state.veinPulses[i].life <= 0) state.veinPulses.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const rg = state.rings[i];
      rg.life -= dt;
      rg.r = rg.maxR * (1 - rg.life / rg.maxLife);
      if (rg.life <= 0) state.rings.splice(i, 1);
    }
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }
    for (let i = state.decals.length - 1; i >= 0; i--) {
      state.decals[i].age += dt;
      if (state.decals[i].age >= state.decals[i].maxAge) state.decals.splice(i, 1);
    }
    for (let i = state.ascensions.length - 1; i >= 0; i--) {
      const as = state.ascensions[i];
      as.y += as.vy * dt;
      as.life -= dt;
      if (as.life <= 0) state.ascensions.splice(i, 1);
    }
    for (let i = state.summonPortals.length - 1; i >= 0; i--) {
      state.summonPortals[i].life -= dt;
      if (state.summonPortals[i].life <= 0) state.summonPortals.splice(i, 1);
    }
    for (let i = state.critSparks.length - 1; i >= 0; i--) {
      state.critSparks[i].life -= dt;
      if (state.critSparks[i].life <= 0) state.critSparks.splice(i, 1);
    }
    if (state.dmgIndicators) {
      for (let i = state.dmgIndicators.length - 1; i >= 0; i--) {
        state.dmgIndicators[i].life -= dt;
        if (state.dmgIndicators[i].life <= 0) state.dmgIndicators.splice(i, 1);
      }
    }
    // v2.8.1 모바일/후반 폭딜 프레임 방어용 동적 시각 이펙트 상한선(Cap)
    const isMobFx = !!(BES.Input && BES.Input.getState().touchMode);
    const capPt = isMobFx ? 55 : 90;
    const capRg = isMobFx ? 12 : 18;
    const capFt = isMobFx ? 18 : 24;
    const capCs = isMobFx ? 12 : 20;
    const capAi = isMobFx ? 10 : 18;
    if (state.particles.length > capPt) state.particles.splice(0, state.particles.length - capPt);
    if (state.rings.length > capRg) state.rings.splice(0, state.rings.length - capRg);
    if (state.floatTexts.length > capFt) state.floatTexts.splice(0, state.floatTexts.length - capFt);
    if (state.critSparks.length > capCs) state.critSparks.splice(0, state.critSparks.length - capCs);
    if (state.afterimages.length > capAi) state.afterimages.splice(0, state.afterimages.length - capAi);
  }

  // ---------------------------------------------------------
  // 건물 내부 전장 전체 프레임 업데이트 (지능형 AI + 목궤짝 + 짚인형 + 덫 + 발소리)
  // ---------------------------------------------------------
  function collectDrop(state, dr) {
    const p = state.player;
    if (!p || !dr) return;
    if (dr.kind === "talisman") {
      BES.Audio.pickup();
      p.talismans += dr.value;
      addFloatText(state, dr.x, dr.y - 16, "+부적 " + dr.value, "#ffe26a", false);
    } else if (dr.kind === "soul") {
      BES.Audio.pickup();
      p.soulStones += dr.value;
      addFloatText(state, dr.x, dr.y - 16, "+영혼석 " + dr.value, "#67d6ff", false);
    } else if (dr.kind === "equip_weapon") {
      const lv = dr.enhanceLv || 0;
      const myEq = (C.EQUIPMENT[p.classId] || C.EQUIPMENT.warrior).weapon;
      if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(myEq.id, lv);
      const curLv = p.equip.weaponOwned ? p.equip.weaponLevel : -1;
      if (lv > curLv) {
        const wasOwned = p.equip.weaponOwned;
        p.equip.weaponOwned = true;
        p.equip.weaponLevel = lv;
        p.equip.activeWeapon = "special";
        if (p.classId === "gunner") { p.reloading = false; p.ammo = getEffectiveMagSize(p); }
        if (BES.Audio.equipAcquireFanfare) BES.Audio.equipAcquireFanfare();
        else if (BES.Audio.equipDrop) BES.Audio.equipDrop();
        emitNetSfx(state, "equipAcquireFanfare");
        const tag = myEq.name + (lv > 0 ? (" +" + lv) : "");
        addFloatText(state, p.x, p.y - 36, "★ " + tag + " 장착! [Tab/V 교체]", "#ffe26a", true);
        if (state.onEquipBanner) {
          state.onEquipBanner({
            kind: "weapon",
            isUpgrade: wasOwned,
            prevLv: curLv,
            nextLv: lv,
            icon: myEq.icon,
            name: myEq.name,
            color: myEq.color,
            desc: myEq.shortDesc + " · [Tab/V] 무기 교체"
          });
        }
      } else {
        const enhCosts = C.EQUIPMENT.enhanceCosts || [10, 18, 28, 40, 55];
        const refund = lv > 0 ? (enhCosts[lv - 1] || 55) : (C.EQUIPMENT.shopCost || 25);
        p.soulStones += refund;
        BES.Audio.pickup();
        addFloatText(state, p.x, p.y - 30, "중복 무기(+" + lv + ") → 영혼석 +" + refund, "#67d6ff", true);
      }
    } else if (dr.kind === "equip_shield") {
      const lv = dr.enhanceLv || 0;
      const mySh = (C.EQUIPMENT[p.classId] || C.EQUIPMENT.warrior).shield;
      if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(mySh.id, lv);
      const curLv = p.equip.shieldLevel;
      if (lv > curLv) {
        const wasOwned = curLv >= 0;
        p.equip.shieldLevel = lv;
        recalcPlayerStats(p, p.upgrades || state.upgrades, state.hiddenBuffStacks, p.relics || state.relics, p.passives || state.passives);
        if (BES.Audio.equipAcquireFanfare) BES.Audio.equipAcquireFanfare();
        else if (BES.Audio.equipDrop) BES.Audio.equipDrop();
        emitNetSfx(state, "equipAcquireFanfare");
        const tag = mySh.name + (lv > 0 ? (" +" + lv) : "");
        const effDef = (mySh.baseDef || 3) + lv * 2;
        const effCd = Math.max(mySh.minCd || 2.0, (mySh.baseCd || 6.0) - lv * (mySh.cdStep || 0.8));
        addFloatText(state, p.x, p.y - 36, "🛡 " + tag + " 장착!", "#59d99b", true);
        if (state.onEquipBanner) {
          state.onEquipBanner({
            kind: "shield",
            isUpgrade: wasOwned,
            prevLv: curLv,
            nextLv: lv,
            icon: mySh.icon,
            name: mySh.name,
            color: mySh.color,
            desc: "방어력 +" + effDef + " · " + effCd.toFixed(1) + "초마다 피격 방어 효과 발동!"
          });
        }
      } else {
        const enhCosts = C.EQUIPMENT.enhanceCosts || [10, 18, 28, 40, 55];
        const refund = lv > 0 ? (enhCosts[lv - 1] || 55) : (C.EQUIPMENT.shopCost || 25);
        p.soulStones += refund;
        BES.Audio.pickup();
        addFloatText(state, p.x, p.y - 30, "중복 방패(+" + lv + ") → 영혼석 +" + refund, "#67d6ff", true);
      }
    }
  }

  function updateIndoor(state, dt, input) {
    if (state.impactFrameTimer > 0) {
      state.impactFrameTimer = Math.max(0, state.impactFrameTimer - dt);
    }
    if (state.purifyAnim > 0) {
      state.purifyAnim -= dt;
      if (state.impactFrameTimer <= 0) tickVisualFx(state, dt * 0.55);
      if (state.purifyAnim <= 0) {
        state.purifyAnim = 0;
        if (!(state.bossLootTimer > 0)) {
          state.onStageClear();
        }
      }
      return;
    }

    // v2.2 보스 전각 클리어 후 3.0초 자유 이동 파밍 타임 (시계 정지 · 마감 0.45초 전 자동 흡수!)
    if (state.bossLootTimer > 0) {
      state.bossLootTimer -= dt;
      const pL = state.player;
      const bL = state.building;
      const AL = bL.arena;
      if (pL.dashCd > 0) pL.dashCd -= dt;
      if (input.dashPressed) { performDash(state, input.moveX, input.moveY); input.dashPressed = false; }
      if (input.swapWeaponPressed) { swapWeapon(state); input.swapWeaponPressed = false; }
      input.talismanPressed = false; input.skillQPressed = false; input.tacticalFPressed = false;
      input.consumablePressed = false; input.reloadPressed = false;
      if (pL.dashTimer > 0) {
        pL.dashTimer -= dt;
        pL.x += pL.dashDirX * pL.spd * 2.85 * dt;
        pL.y += pL.dashDirY * pL.spd * 2.85 * dt;
        state.afterimages.push({ x: pL.x, y: pL.y, facing: pL.facing, classId: pL.classId, life: 0.2, maxLife: 0.2 });
      } else {
        const mlen = Math.hypot(input.moveX, input.moveY);
        if (mlen > 0.05) {
          pL.x += (input.moveX / Math.max(1, mlen)) * pL.spd * 1.15 * dt;
          pL.y += (input.moveY / Math.max(1, mlen)) * pL.spd * 1.15 * dt;
          pL.walkTime += dt * 9;
        }
      }
      pL.x = clamp(pL.x, AL.left + pL.r, AL.right - pL.r);
      pL.y = clamp(pL.y, AL.top + pL.r, AL.bottom - pL.r);
      resolveCircleRect(pL, pL.r, bL.core);
      for (let k = 0; k < bL.pillars.length; k++) resolveCircleRect(pL, pL.r, getPillarHitbox(bL.pillars[k]));
      if (input.hasAimAngle) { pL.aimAngle = input.aimAngle; pL.facing = Math.cos(pL.aimAngle) >= 0 ? 1 : -1; }

      const magnetAll = state.bossLootTimer <= 0.48;
      const pullR2 = magnetAll ? 9999 : Math.max(110, pL.pickupRadius || 95);
      for (let i = state.drops.length - 1; i >= 0; i--) {
        const dr = state.drops[i];
        dr.bob += dt * 5;
        const d = dist(dr.x, dr.y, pL.x, pL.y);
        if (d < pullR2) {
          const pullSpd = magnetAll ? 820 : 340;
          dr.x += ((pL.x - dr.x) / (d || 1)) * pullSpd * dt;
          dr.y += ((pL.y - dr.y) / (d || 1)) * pullSpd * dt;
        }
        if (d < pL.r + 20 || (state.bossLootTimer <= 0.05)) {
          collectDrop(state, dr);
          state.drops.splice(i, 1);
        }
      }
      tickVisualFx(state, dt);
      if (state.bossLootTimer <= 0) {
        state.bossLootTimer = 0;
        while (state.drops.length > 0) {
          collectDrop(state, state.drops.pop());
        }
        state.onStageClear();
      }
      return;
    }

    const p = state.player;
    const b = state.building;
    const diff = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const A = b.arena;

    if (b.dropCooldown > 0) b.dropCooldown -= dt;
    if (b.core.hitFlash > 0) b.core.hitFlash -= dt;
    if (b.animalDelayTimer > 0 && !b.animalsSpawned && b.animalSlots && b.animalSlots.length > 0) {
      b.animalDelayTimer -= dt;
      if (b.animalDelayTimer <= 0) {
        b.animalsSpawned = true;
        for (let ai = 0; ai < b.animalSlots.length; ai++) spawnAnimalForSlot(state, b.animalSlots[ai]);
        addFloatText(state, b.cx, b.cy - 54, "🐾 저주받은 짐승 출현! (부적·파계승 전용)", "#c984ff", false);
      }
    } else if (b.animalsSpawned && b.animalSlots && b.animalSlots.length > 0) {
      for (let ai = 0; ai < b.animalSlots.length; ai++) {
        const sl = b.animalSlots[ai];
        if (sl.respawnTimer > 0) {
          sl.respawnTimer -= dt;
          if (sl.respawnTimer <= 0) {
            sl.respawnTimer = 0;
            spawnAnimalForSlot(state, sl);
          }
        }
      }
    }
    if (b.mirrorShield && b.mirrorShield.hitFlash > 0) b.mirrorShield.hitFlash = Math.max(0, b.mirrorShield.hitFlash - dt);
    // v2.8.0 4채 이상(및 6채+ 보스 복합) 회전 요경: 4초마다 시계 방향 90도 회전!
    if (b.mirrorShield && b.mirrorShield.rotates && b.hp > 0) {
      const ms = b.mirrorShield;
      ms.rotTimer = (ms.rotTimer !== undefined ? ms.rotTimer : 4.0) - dt;
      ms.rotWarn = ms.rotTimer <= 0.85;
      if (ms.rotTimer <= 0) {
        ms.rotTimer = 4.0;
        ms.rotWarn = false;
        const order = ["N", "E", "S", "W"];
        const nextSide = order[(order.indexOf(ms.side) + 1) % 4];
        const off = 56;
        let mx = b.core.cx, my = b.core.cy, mw = 86, mh = 16;
        if (nextSide === "N") { my = b.core.cy - off; mw = 86; mh = 16; }
        else if (nextSide === "S") { my = b.core.cy + off; mw = 86; mh = 16; }
        else if (nextSide === "W") { mx = b.core.cx - off; mw = 16; mh = 86; }
        else { mx = b.core.cx + off; mw = 16; mh = 86; }
        ms.side = nextSide; ms.cx = mx; ms.cy = my;
        ms.x = Math.round(mx - mw / 2); ms.y = Math.round(my - mh / 2);
        ms.w = mw; ms.h = mh;
        state.rings.push({ x: ms.cx, y: ms.cy, r: 8, maxR: 48, color: "#8ae8ff", life: 0.28, maxLife: 0.28 });
        addFloatText(state, ms.cx, ms.cy - 22, "🪞 요경 회전!", "#8ae8ff", false);
      }
    }
    // v2.8.0 6채 이상 압사 전각: 사방 내벽 서서히 수축 (내벽 타격 시 밀어냄)
    if (b.crushing && b.crushing.active && b.hp > 0) {
      const cr = b.crushing;
      if (cr.pushFlash > 0) cr.pushFlash = Math.max(0, cr.pushFlash - dt);
      cr.insetX = Math.min(cr.maxInsetX, cr.insetX + cr.speedX * dt);
      cr.insetY = Math.min(cr.maxInsetY, cr.insetY + cr.speedY * dt);
      if (b.baseArena) {
        A.left = Math.round(b.baseArena.left + cr.insetX);
        A.right = Math.round(b.baseArena.right - cr.insetX);
        A.top = Math.round(b.baseArena.top + cr.insetY);
        A.bottom = Math.round(b.baseArena.bottom - cr.insetY);
      }
    }
    // v2.8.0 7채 이상 기둥 간 저주 광선 점멸 (idle -> warn -> active)
    if (b.pillarBeams && b.pillarBeams.length > 0 && b.hp > 0) {
      const bTgts = state.isMulti ? getAlivePlayers(state) : [p];
      for (let bi = 0; bi < b.pillarBeams.length; bi++) {
        const bm = b.pillarBeams[bi];
        if (bm.hitCd > 0) bm.hitCd = Math.max(0, bm.hitCd - dt);
        bm.timer -= dt;
        if (bm.phase === "idle" && bm.timer <= 0) {
          bm.phase = "warn";
          bm.timer = 1.3;
        } else if (bm.phase === "warn" && bm.timer <= 0) {
          bm.phase = "active";
          bm.timer = 2.0;
          if (BES.Audio.bossHazardBlast) BES.Audio.bossHazardBlast();
        } else if (bm.phase === "active") {
          if (bm.hitCd <= 0) {
            for (let ti = 0; ti < bTgts.length; ti++) {
              const tp = bTgts[ti];
              if (!tp || tp.dead) continue;
              if (pointToSegDist(tp.x, tp.y, bm.x1, bm.y1, bm.x2, bm.y2) <= tp.r + 7) {
                bm.hitCd = 0.65;
                damagePlayer(state, Math.round(15 + b.stageNum * 1.4), "기둥 저주 광선", 0, (bm.x1 + bm.x2) * 0.5, (bm.y1 + bm.y2) * 0.5, tp);
                break;
              }
            }
          }
          if (bm.timer <= 0) {
            bm.phase = "idle";
            bm.timer = 3.6;
          }
        }
      }
    }
    // v2.8.0 5채 이상 후반 돌발 미션 업데이트 (붉은 촛대 / 폭주 황금 인질)
    if (b.mission && b.hp > 0) {
      const m = b.mission;
      if (m.kind === "candles" && m.status === "active") {
        m.timer -= dt;
        const mPlayers = state.isMulti ? getAlivePlayers(state) : [p];
        for (let ci = 0; ci < m.candles.length; ci++) {
          const cd = m.candles[ci];
          if (!cd.lit) continue;
          for (let pi = 0; pi < mPlayers.length; pi++) {
            const mp = mPlayers[pi];
            if (mp && !mp.dead && dist(mp.x, mp.y, cd.x, cd.y) <= mp.r + cd.r + 10) {
              extinguishMissionCandle(state, cd);
              break;
            }
          }
        }
        if (m.status === "active" && m.timer <= 0) {
          m.status = "failed";
          addFloatText(state, b.core.cx, b.core.cy - 68, "🕯 돌발 미션 시간 초과!", "#ff85a1", false);
        }
      } else if (m.kind === "golden_hostage") {
        if (m.status === "pending") {
          m.spawnDelay -= dt;
          if (m.spawnDelay <= 0) {
            m.status = "active";
            b.remainingPool += 1;
            const gh = spawnHostage(state, "melee2", null, true);
            if (gh) {
              gh.isMissionGolden = true;
              gh.elite = true;
              gh.name = "폭주 황금 인질";
              gh.scale = 1.24;
              gh.r = 17;
              gh.talismanHp = 2;
              gh.talismanMaxHp = 2;
              gh.spd = Math.max(gh.spd, 205);
              gh.score = 420;
              gh.soulValue = 3;
              BES.Audio.luckySpawn();
              if (state.onToast) state.onToast("⭐ 돌발 미션! 폭주 황금 인질 출현 — 부적 2장으로 성불 시 장비 +1강!");
            }
          }
        } else if (m.status === "active") {
          m.timer -= dt;
          if (m.timer <= 0) {
            m.status = "failed";
            for (let hi = state.hostages.length - 1; hi >= 0; hi--) {
              if (state.hostages[hi].isMissionGolden) {
                addBurst(state, state.hostages[hi].x, state.hostages[hi].y, "#ffe26a", 12);
                state.hostages.splice(hi, 1);
              }
            }
            addFloatText(state, b.core.cx, b.core.cy - 68, "⭐ 황금 인질 도주! 미션 실패", "#ff85a1", false);
          }
        }
      }
    }
    // v2.8.0 3채 이상 의태 귀신(가짜 인질) 출현 (채당 1체)
    if (b.stageNum >= 3 && b.mimicSpawned < 1 && b.hp > 0) {
      b.mimicDelayTimer -= dt;
      if (b.mimicDelayTimer <= 0) {
        b.mimicSpawned = 1;
        spawnMimicGhost(state);
        if (state.onToast) state.onToast("👁 인질 무리에 [의태 귀신]이 숨어들었습니다! 글리치를 포착해 무기로 처치하세요!");
      }
    }
    // v2.8.0 4채 이상 원혼 합체 (일반 인질 3명 74px 이내 2.5초 밀집 → 거대 원혼 합체!)
    if (b.stageNum >= 4 && b.hp > 0) {
      if (b.mergeCluster) {
        const mc = b.mergeCluster;
        const members = [];
        for (let mi = 0; mi < mc.ids.length; mi++) {
          const found = state.hostages.find(function (xh) {
            return xh.id === mc.ids[mi] && xh.stunTimer <= 0 && xh.bindTimer <= 0 && xh.fearTimer <= 0;
          });
          if (found) members.push(found);
        }
        if (members.length < 3) {
          b.mergeCluster = null;
        } else {
          const mx = (members[0].x + members[1].x + members[2].x) / 3;
          const my = (members[0].y + members[1].y + members[2].y) / 3;
          const maxSpread = Math.max(
            dist(members[0].x, members[0].y, mx, my),
            dist(members[1].x, members[1].y, mx, my),
            dist(members[2].x, members[2].y, mx, my)
          );
          if (maxSpread > 115) {
            b.mergeCluster = null;
          } else {
            mc.x = mx; mc.y = my;
            mc.pts = members.map(function (mm) { return { x: mm.x, y: mm.y }; });
            mc.timer += dt;
            if (mc.timer >= mc.maxTimer) {
              let sumHp = 0, maxAtk = 0, sumSpd = 0;
              const baseType = members[0].typeId;
              for (let mi = 0; mi < members.length; mi++) {
                sumHp += members[mi].maxHp;
                if (members[mi].atk > maxAtk) maxAtk = members[mi].atk;
                sumSpd += members[mi].spd;
                const rIdx = state.hostages.indexOf(members[mi]);
                if (rIdx !== -1) state.hostages.splice(rIdx, 1);
              }
              b.mergeCluster = null;
              b.remainingPool += 1;
              const giant = spawnHostage(state, baseType, { x: mx, y: my }, true);
              if (giant) {
                giant.isMergedGiant = true;
                giant.elite = true;
                giant.name = "거대 원혼";
                giant.scale = 1.60;
                giant.r = 22;
                giant.hp = Math.round(sumHp * 0.72);
                giant.maxHp = giant.hp;
                giant.atk = Math.round(maxAtk * 1.35);
                giant.spd = Math.round((sumSpd / 3) * 0.90);
                giant.talismanHp = 2;
                giant.talismanMaxHp = 2;
                giant.score = 480;
                giant.soulValue = 6;
                if (BES.Audio.giantMerge) BES.Audio.giantMerge(); else BES.Audio.phaseShift();
                addShake(state, 7);
                state.rings.push({ x: mx, y: my, r: 12, maxR: 110, color: "#c96bff", life: 0.48, maxLife: 0.48 });
                addBurst(state, mx, my, "#c96bff", 24);
                addFloatText(state, mx, my - 46, "💀 원혼 합체! 부적 2장 성불 시 영석×6 · +6초!", "#e2a6ff", true);
              }
            }
          }
        }
      } else {
        b.mergeScanCd = (b.mergeScanCd || 0) - dt;
        if (b.mergeScanCd <= 0) {
          b.mergeScanCd = 0.32;
          const elig = state.hostages.filter(function (xh) {
            return !xh.isAnimal && !xh.isMimic && !xh.isMergedGiant && !xh.isMissionGolden &&
              xh.role !== "lucky" && xh.stunTimer <= 0 && xh.bindTimer <= 0 && xh.fearTimer <= 0;
          });
          if (elig.length >= 3) {
            for (let ei = 0; ei < elig.length; ei++) {
              const c0 = elig[ei];
              const group = [c0];
              for (let ej = 0; ej < elig.length; ej++) {
                if (ei === ej) continue;
                if (dist(c0.x, c0.y, elig[ej].x, elig[ej].y) <= 74) {
                  group.push(elig[ej]);
                  if (group.length >= 3) break;
                }
              }
              if (group.length >= 3) {
                b.mergeCluster = {
                  ids: [group[0].id, group[1].id, group[2].id],
                  timer: 0,
                  maxTimer: 2.5,
                  x: (group[0].x + group[1].x + group[2].x) / 3,
                  y: (group[0].y + group[1].y + group[2].y) / 3,
                  pts: group.map(function (mm) { return { x: mm.x, y: mm.y }; })
                };
                addFloatText(state, b.mergeCluster.x, b.mergeCluster.y - 34, "⚠ 원혼 합체 임박!", "#e2a6ff", true);
                break;
              }
            }
          }
        }
      }
    }
    if (b.core.eyeHitTimer > 0) b.core.eyeHitTimer -= dt;
    if (b.core.eyeWinceTimer > 0) b.core.eyeWinceTimer -= dt;
    ["north", "south", "west", "east"].forEach(function (side) {
      if (b.walls[side].hitFlash > 0) b.walls[side].hitFlash -= dt;
    });
    for (let i = 0; i < b.pillars.length; i++) {
      if (b.pillars[i].hitFlash > 0) b.pillars[i].hitFlash -= dt;
    }

    if (p.attackCd > 0) p.attackCd -= dt;
    if (p.tacticalCd > 0) p.tacticalCd -= dt;
    if (p.shieldGuardCd > 0) p.shieldGuardCd = Math.max(0, p.shieldGuardCd - dt);
    if (p.swingVisual > 0) p.swingVisual -= dt;
    if (p.thrustVisual > 0) p.thrustVisual -= dt;
    if (p.beadPunchVisual > 0) p.beadPunchVisual -= dt;
    if (p.moktakVisual > 0) p.moktakVisual -= dt;
    if (p.noCoreWarnCd > 0) p.noCoreWarnCd -= dt;
    if (p.swapBonusTimer > 0) p.swapBonusTimer = Math.max(0, p.swapBonusTimer - dt);
    if (p.synergyWardCd > 0) p.synergyWardCd = Math.max(0, p.synergyWardCd - dt);
    if (b.incense && b.incense.anim > 0) b.incense.anim = Math.max(0, b.incense.anim - dt * 1.4);
    if (p.muzzleFlash > 0) p.muzzleFlash -= dt;
    if (p.gunRecoil > 0) p.gunRecoil -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.dashStrikeTimer > 0) p.dashStrikeTimer -= dt;
    if (p.talismanChainCd > 0) p.talismanChainCd = Math.max(0, p.talismanChainCd - dt);
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.genbuInvuln > 0) p.genbuInvuln -= dt;
    if (p.hasteTimer > 0) p.hasteTimer -= dt;
    if (p.vanguardTimer > 0) p.vanguardTimer -= dt;
    if (p.swiftAspdTimer > 0) p.swiftAspdTimer -= dt;
    if (p.stealthTimer > 0) p.stealthTimer -= dt;
    if (p.galeTimer > 0) p.galeTimer -= dt;
    if (p.hurtFlash > 0) p.hurtFlash -= dt;
    if (p.activeCritTimer > 0) p.activeCritTimer -= dt;

    if (p.reloading) {
      const effRel = getEffectiveReloadTime(p);
      const effMag = getEffectiveMagSize(p);
      p.reloadElapsed += dt;
      if (!p.reloadCuePlayed && (p.reloadElapsed / Math.max(0.1, effRel)) >= 0.50) {
        p.reloadCuePlayed = true;
        BES.Audio.reloadCue();
      }
      if (p.reloadElapsed >= effRel) {
        p.reloading = false;
        p.ammo = effMag;
        BES.Audio.reloadSuccess(false);
        addFloatText(state, p.x, p.y - 24, "장전 완료", "#ffe26a", false);
      }
    }

    if (p.poisonTimer > 0) {
      p.poisonTimer -= dt;
      p.poisonTick -= dt;
      if (p.poisonTick <= 0) {
        p.poisonTick = 0.95;
        const pd = Math.max(2, Math.round(p.poisonDps));
        p.hp = Math.max(0, p.hp - pd);
        breakRunVow(state, "no_hit");
        state.stats.stageDmgTaken += pd;
        state.stats.totalDmgTaken += pd;
        addFloatText(state, p.x, p.y - 20, "독 -" + pd, "#b7ff59", false);
        addBurst(state, p.x, p.y, "#a855f7", 4);
        if (p.hp <= 0) { state.onPlayerDeath("중독"); return; }
      }
    }

    // 축지 신법: 반경 150px 내 인질 3명 이상 인접 시 이속 +18%
    let swiftCrowdMult = 1.0;
    if (BES.Systems.hasPassive(state.passives, "swift_step")) {
      let nearCnt = 0;
      for (let i = 0; i < state.hostages.length; i++) {
        if (dist(p.x, p.y, state.hostages[i].x, state.hostages[i].y) <= 150) nearCnt++;
      }
      if (nearCnt >= 3) swiftCrowdMult = 1.18;
    }

    const effSlow = b.stageSpec.moveSlow * (1 - (p.slowResist || 0));
    if (p.exorciseComboTimer > 0) {
      p.exorciseComboTimer -= dt;
      if (p.exorciseComboTimer <= 0) { p.exorciseComboTimer = 0; p.exorciseCombo = 0; }
    }
    if (p.feverTimer > 0) p.feverTimer = Math.max(0, p.feverTimer - dt);

    const streakInfo = getStreakBonus(state);
    const speedMult = (1 - effSlow) *
      (p.hasteTimer > 0 ? 1.45 : 1.0) *
      (p.vanguardTimer > 0 ? 1.20 : 1.0) *
      (p.feverTimer > 0 ? 1.20 : 1.0) *
      swiftCrowdMult *
      streakInfo.spdMult;

    const prevX = p.x, prevY = p.y;
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.x += p.dashDirX * p.spd * 2.85 * dt;
      p.y += p.dashDirY * p.spd * 2.85 * dt;
      state.afterimages.push({ x: p.x, y: p.y, facing: p.facing, classId: p.classId, life: 0.2, maxLife: 0.2 });
      checkCloseDodge(state);
    } else {
      const mx = input.moveX, my = input.moveY;
      const mlen = Math.hypot(mx, my);
      if (p.dustCd > 0) p.dustCd -= dt;
      if (p.poisonFootTimer > 0) {
        p.poisonFootTimer -= dt;
        p.poisonFootStepCd -= dt;
        if (mlen > 0.1 && p.poisonFootStepCd <= 0) {
          p.poisonFootStepCd = 0.22;
          addDecal(state, "poisonFoot", p.x, p.y + 13, Math.atan2(my, mx), "#a855f7");
        }
      }
      if (mlen > 0.05) {
        const nmx = mx / Math.max(1, mlen);
        const nmy = my / Math.max(1, mlen);
        if (p.dustCd <= 0 && (p.prevMoveX * nmx + p.prevMoveY * nmy) < -0.35) {
          p.dustCd = 0.28;
          addDustPuff(state, p.x, p.y, 4);
          BES.Audio.dustScuff();
        }
        p.prevMoveX = nmx;
        p.prevMoveY = nmy;
        p.x += nmx * p.spd * speedMult * dt;
        p.y += nmy * p.spd * speedMult * dt;
        p.walkTime += dt * 9;
        // 재질별 발소리 (외곽 회랑 우물마루 vs 중앙 주전 청석!)
        p.stepTimer -= dt;
        if (p.stepTimer <= 0) {
          p.stepTimer = 0.28;
          const hr = b.hallRect;
          const inHall = hr && p.x >= hr.left && p.x <= hr.right && p.y >= hr.top && p.y <= hr.bottom;
          if (inHall) BES.Audio.stepStone(); else BES.Audio.stepWood();
        }
      }
    }

    p.x = clamp(p.x, A.left + p.r, A.right - p.r);
    p.y = clamp(p.y, A.top + p.r, A.bottom - p.r);
    resolveCircleRect(p, p.r, b.core);
    for (let i = 0; i < b.pillars.length; i++) {
      resolveCircleRect(p, p.r, getPillarHitbox(b.pillars[i]));
    }
    p.vx = (p.x - prevX) / Math.max(0.001, dt);
    p.vy = (p.y - prevY) / Math.max(0.001, dt);

    // v1.2.0 포수 정지 집중 사격 (0.4초 이상 정지 시 치명타 +15% · 탄속 +20%)
    if (p.classId === "gunner") {
      if (p.dashTimer <= 0 && Math.hypot(p.vx, p.vy) < 14) {
        p.focusTimer = Math.min(0.45, (p.focusTimer || 0) + dt);
      } else {
        p.focusTimer = Math.max(0, (p.focusTimer || 0) - dt * 2.8);
      }
      const wasFocused = !!p.isFocused;
      const focusNeed = BES.Systems.hasPassive(state.passives, "rapid_focus") ? 0.28 : 0.40;
      p.isFocused = p.focusTimer >= focusNeed;
      if (p.isFocused && !wasFocused) BES.Audio.focusLock();
    } else {
      p.focusTimer = 0;
      p.isFocused = false;
    }
    if (b.bell && b.bell.ringAnim > 0) b.bell.ringAnim = Math.max(0, b.bell.ringAnim - dt * 1.6);
    if (b.bell && b.bell.resonanceTimer > 0) b.bell.resonanceTimer = Math.max(0, b.bell.resonanceTimer - dt);

    if (p.stealthTimer <= 0) {
      p.lastSeenX = p.x;
      p.lastSeenY = p.y;
    }

    if (p._autoAimLockTimer > 0) p._autoAimLockTimer = Math.max(0, p._autoAimLockTimer - dt);
    const manualDragLocal = !!(input.attackAiming && (input.attackAimPower || 0) >= 0.25);
    const swingingLocal = (p.swingVisual > 0 || p.thrustVisual > 0 || p.beadPunchVisual > 0 || p.moktakVisual > 0);
    let autoLockedLocal = false;
    if (state.isMobileMode && !manualDragLocal && (input.attackHeld || swingingLocal || p._autoAimLockTimer > 0)) {
      const liveTgtLocal = computeMobileAutoAim(state, p);
      if (liveTgtLocal) {
        p.aimAngle = liveTgtLocal.angle;
        p._autoAimAngle = liveTgtLocal.angle;
        p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
        autoLockedLocal = true;
      } else if ((swingingLocal || p._autoAimLockTimer > 0) && typeof p._autoAimAngle === "number") {
        p.aimAngle = p._autoAimAngle;
        p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
        autoLockedLocal = true;
      }
    }
    if (!autoLockedLocal && input.hasAimAngle) {
      p.aimAngle = input.aimAngle;
      p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
    }

    if (p.pingTimer > 0) p.pingTimer = Math.max(0, p.pingTimer - dt);
    if (!p.dead) {
      if (input.attackHeld) performAttack(state);
      processBufferedActions(state, p, dt, input);
    } else {
      input.dashPressed = false; input.talismanPressed = false; input.skillQPressed = false;
      input.tacticalFPressed = false; input.consumablePressed = false; input.reloadPressed = false; input.swapWeaponPressed = false;
    }

    // v2.3 일반 채 금단의 향로 접촉 체크
    if (b.incense && !b.incense.used && dist(p.x, p.y, b.incense.x, b.incense.y) < p.r + b.incense.r + 8) {
      triggerForbiddenIncense(state);
    }

    // 외곽 회랑 봉인 목궤짝 접촉 체크
    if (b.chests) {
      for (let i = 0; i < b.chests.length; i++) {
        const ch = b.chests[i];
        if (ch.opened) continue;
        if (dist(p.x, p.y, ch.x, ch.y) < p.r + ch.r + 8) {
          ch.opened = true;
          BES.Audio.chestOpen();
          addBurst(state, ch.x, ch.y, "#ffe26a", 16);
          const cid = C.CONSUMABLE_IDS[Math.floor(Math.random() * C.CONSUMABLE_IDS.length)];
          const cdef = C.CONSUMABLES[cid];
          let bonusTxt = "";
          if (ch.risky) {
            if (Math.random() < 0.5) { p.talismans += 2; bonusTxt = " + 부적 2장!"; }
            else { p.soulStones += 2; bonusTxt = " + 영석 2개!"; }
          }
          if (!p.consumable) {
            p.consumable = cid;
            addFloatText(state, ch.x, ch.y - 26, (ch.risky ? "★ 위험 궤짝! [" : "봉인 궤짝! [") + cdef.name + "]" + bonusTxt, ch.risky ? "#ffe26a" : cdef.color, true);
          } else {
            p.consumable = cid;
            p.talismans += 2;
            addFloatText(state, ch.x, ch.y - 26, "[" + cdef.name + "] 교체 + 부적 2장" + bonusTxt, "#ffe26a", true);
          }
        }
      }
    }

    // v2.7.1 아군 수호령 업데이트 (주변 인질 쪽으로 다가가 어그로 탱킹 · 11~15초 후 승천)
    if (state.allies && state.allies.length > 0) {
      for (let ai = state.allies.length - 1; ai >= 0; ai--) {
        const al = state.allies[ai];
        al.life -= dt;
        al.bobPhase = (al.bobPhase || 0) + dt * 6;
        al.animTime = (al.animTime || 0) + dt * 7;
        if (al.hurtFlash > 0) al.hurtFlash = Math.max(0, al.hurtFlash - dt);
        if (al.life <= 0 || al.hp <= 0) {
          addBurst(state, al.x, al.y, "#7cf2c8", 12);
          state.ascensions.push({ x: al.x, y: al.y, vy: -58, scale: al.scale || 1, color: "#7cf2c8", life: 0.7, maxLife: 0.7 });
          addFloatText(state, al.x, al.y - 20, "수호령 승천", "#7cf2c8", false);
          state.allies.splice(ai, 1);
          continue;
        }
        // 가장 가까운 적 인질을 향해 이동해 앞을 가로막고 어그로 유지
        let nearH = null, nearHD = 340;
        for (let hi = 0; hi < state.hostages.length; hi++) {
          const hh = state.hostages[hi];
          if (hh.role === "lucky") continue;
          const hd = dist(al.x, al.y, hh.x, hh.y);
          if (hd < nearHD) { nearHD = hd; nearH = hh; }
        }
        if (nearH && nearHD > 34) {
          const adx = (nearH.x - al.x) / nearHD;
          const ady = (nearH.y - al.y) / nearHD;
          al.x += adx * (al.spd || 118) * dt;
          al.y += ady * (al.spd || 118) * dt;
          if (Math.abs(adx) > 0.14) al.facing = adx < 0 ? -1 : 1;
        }
        al.x = clamp(al.x, A.left + al.r, A.right - al.r);
        al.y = clamp(al.y, A.top + al.r, A.bottom - al.r);
        resolveCircleRect(al, al.r, b.core);
        for (let pi = 0; pi < b.pillars.length; pi++) resolveCircleRect(al, al.r, getPillarHitbox(b.pillars[pi]));
      }
    }

    // 짚인형(포수 전술기) 타이머 & 속박 주술줄 덫 업데이트
    if (state.decoy) {
      state.decoy.life -= dt;
      state.decoy.bob += dt * 7;
      if (state.decoy.life <= 0) {
        addBurst(state, state.decoy.x, state.decoy.y, "#d9b664", 12);
        state.decoy = null;
      }
    }
    for (let i = state.bindTraps.length - 1; i >= 0; i--) {
      const tr = state.bindTraps[i];
      tr.life -= dt;
      if (tr.life <= 0 || tr.charges <= 0) { state.bindTraps.splice(i, 1); continue; }
      for (let k = 0; k < state.hostages.length && tr.charges > 0; k++) {
        const h = state.hostages[k];
        if (h.bindTimer <= 0 && dist(tr.x, tr.y, h.x, h.y) <= tr.r) {
          h.bindTimer = 4.5;
          h.lungePhase = "none";
          tr.charges -= 1;
          addBurst(state, h.x, h.y, "#f26bc7", 10);
          addFloatText(state, h.x, h.y - 24, "속박!", "#f26bc7", false);
        }
      }
    }

    // 1.5 특수 전각(6/12채) 이동하는 악령핵 기믹
    if (b.bossGimmick === "moving_core" && b.hp > 0) {
      if (b.coreTelegraph > 0) {
        b.coreTelegraph -= dt;
        if (b.coreTelegraph <= 0 && b.coreNextPos) {
          b.core.cx = b.coreNextPos.x;
          b.core.cy = b.coreNextPos.y;
          b.core.x = b.core.cx - b.core.w / 2;
          b.core.y = b.core.cy - b.core.h / 2;
          b.coreNextPos = null;
          b.coreMoveTimer = 11.0;
          BES.Audio.phaseShift();
          state.rings.push({ x: b.core.cx, y: b.core.cy, r: 10, maxR: 120, color: "#d48cff", life: 0.45, maxLife: 0.45 });
          addBurst(state, b.core.cx, b.core.cy, "#d48cff", 20);
          BES.AI.buildGrid(b);
          BES.AI.updateFlowField(0, p.x, p.y, true);
        }
      } else {
        b.coreMoveTimer -= dt;
        if (b.coreMoveTimer <= 0) {
          const spots = [
            { x: b.cx, y: b.cy },
            { x: b.cx - 210, y: b.cy - 90 },
            { x: b.cx + 210, y: b.cy - 90 },
            { x: b.cx - 210, y: b.cy + 90 },
            { x: b.cx + 210, y: b.cy + 90 }
          ].filter(function (sp) { return Math.hypot(sp.x - b.core.cx, sp.y - b.core.cy) > 80; });
          b.coreNextPos = spots[Math.floor(Math.random() * spots.length)] || { x: b.cx, y: b.cy };
          b.coreTelegraph = 1.5;
          addFloatText(state, b.core.cx, b.core.cy - 54, "악령핵 전이 예고!", "#d48cff", true);
        }
      }
    }

    // 1.6 악령핵 개안(약점 노출) 패턴: 12초마다 3.2초 개안 (피해 ×1.5 · 부적+, 방치 시 인질 1명 광폭화)
    if (b.hp > 0) {
      b.eyeTimer -= dt;
      if (b.eyeState === "closed" && b.eyeTimer <= 0) {
        b.eyeState = "telegraph";
        b.eyeTimer = 1.2 + (p.lungeWindupAdd || 0);
        addFloatText(state, b.core.cx, b.core.cy - 56, "👁 악령핵 개안 임박!", "#ff85a1", true);
      } else if (b.eyeState === "telegraph" && b.eyeTimer <= 0) {
        b.eyeState = "open";
        b.eyeTimer = 3.2;
        b.eyeHitDuringOpen = false;
        BES.Audio.eyeOpen();
        state.rings.push({ x: b.core.cx, y: b.core.cy, r: 14, maxR: 135, color: "#ff3b5c", life: 0.45, maxLife: 0.45 });
        addFloatText(state, b.core.cx, b.core.cy - 58, "👁 약점 개안! (피해 ×1.5 · 부적+)", "#ffe26a", true);
      } else if (b.eyeState === "open" && b.eyeTimer <= 0) {
        b.eyeState = "closed";
        b.eyeTimer = 12.0;
        if (!b.eyeHitDuringOpen && state.hostages.length > 0) {
          const cands = state.hostages.filter(function (xh) { return xh.role !== "lucky" && !xh.enraged; });
          if (cands.length > 0) {
            const targetH = cands[Math.floor(Math.random() * cands.length)];
            targetH.enraged = true;
            targetH.enrageTimer = 7.0;
            BES.Audio.demonScream("enrage");
            addBurst(state, targetH.x, targetH.y, "#ff3b5c", 14);
            addFloatText(state, targetH.x, targetH.y - 30, "개안 방치 — 인질 광폭화!", "#ff425e", true);
          }
        }
      }
    }

    // 1.65 보스 전각(3·6·9채) 전용 바닥 십자/원형 저주파 장판 패턴 (1.25초 예고 → 폭발)
    if (b.bossGimmick && b.hp > 0) {
      b.bossHazardTimer = (b.bossHazardTimer !== undefined ? b.bossHazardTimer : 5.5) - dt;
      if (b.bossHazardTimer <= 0) {
        b.bossHazardTimer = (state.diffId === "hard") ? 7.5 : 8.5;
        const hzDmg = 18 + b.stageNum * 2;
        if ((b.bossHazardToggle || 0) % 2 === 0) {
          state.hazards.push({
            kind: "bossCross",
            x: b.core.cx, y: b.core.cy,
            halfW: 28,
            delay: 1.25, maxDelay: 1.25,
            dmg: hzDmg
          });
          addFloatText(state, b.core.cx, b.core.cy - 68, "⚠ 보스 십자 저주파 예고!", "#ff5c77", true);
        } else {
          state.hazards.push({ kind: "bossRing", x: p.x, y: p.y, r: 76, delay: 1.25, maxDelay: 1.25, dmg: hzDmg });
          const baseAng = Math.random() * Math.PI * 2;
          for (let ri = 0; ri < 2; ri++) {
            const ang = baseAng + ri * Math.PI;
            const rx = clamp(b.core.cx + Math.cos(ang) * 185, A.left + 80, A.right - 80);
            const ry = clamp(b.core.cy + Math.sin(ang) * 145, A.top + 80, A.bottom - 80);
            state.hazards.push({ kind: "bossRing", x: rx, y: ry, r: 76, delay: 1.25, maxDelay: 1.25, dmg: hzDmg });
          }
          addFloatText(state, p.x, p.y - 44, "⚠ 보스 원형 저주파 예고!", "#ff5c77", true);
        }
        b.bossHazardToggle = ((b.bossHazardToggle || 0) + 1) % 2;
      }
    }

    // 1.7 특수 전각 '거울의 방' 환영 재배치
    if (b.bossGimmick === "mirror_room" && b.hp > 0) {
      b.mirrorShuffleTimer -= dt;
      if (b.mirrorShuffleTimer <= 0) {
        b.mirrorShuffleTimer = 13.5;
        shuffleMirrorRoom(state);
      }
    }

    // 1.8 보너스 인질 '복주머니 동자' 출현 (채당 최대 1회, 8초 도주)
    if (b.luckySpawned < 1 && b.hp > 0) {
      b.luckyTimer -= dt;
      if (b.luckyTimer <= 0) {
        b.luckySpawned += 1;
        b.remainingPool += 1;
        const lh = spawnHostage(state, "lucky1", null, true);
        if (lh) {
          BES.Audio.luckySpawn();
          if (state.onToast) state.onToast("✨ 복주머니 동자 출현! 8초 안에 부적으로 성불시키세요!");
        }
      }
    }

    // 2. 인질 주기 소환
    b.spawnTimer -= dt;
    if (b.spawnTimer <= 0) {
      b.spawnTimer = b.baseSpawnInterval;
      if (b.remainingPool > 0 && state.hostages.length < b.maxConcurrent) spawnHostage(state);
    }

    if (b.concept.pillarPoisonInterval > 0) {
      for (let i = 0; i < b.pillars.length; i++) {
        const pl = b.pillars[i];
        pl.poisonCd -= dt;
        if (pl.poisonCd <= 0) {
          pl.poisonCd = b.concept.pillarPoisonInterval + Math.random() * 3.5;
          const ang = Math.random() * Math.PI * 2;
          const px = clamp(pl.x + pl.w / 2 + Math.cos(ang) * 48, A.left + 38, A.right - 38);
          const py = clamp(pl.y + pl.h * 0.7 + Math.sin(ang) * 44, A.top + 38, A.bottom - 38);
          state.hazards.push({ kind: "poisonPool", x: px, y: py, r: 36, life: 4.0, maxLife: 4.0, dmg: 7, tickCd: 0 });
          addBurst(state, px, py, "#7ae362", 6);
        }
      }
    }

    // 3. 수호 신수 업데이트
    updateBeasts(state, dt);

    // 3.5 멀티플레이어 원격 파티원 업데이트 (Host 전용)
    if (state.isMulti && state.players && state.players.length > 1 && BES.Net && BES.Net.isHost()) {
      for (let pi = 0; pi < state.players.length; pi++) {
        const rp = state.players[pi];
        if (rp === p || rp.dead) continue;
        updateRemotePlayerStep(state, rp, dt, BES.Net.getRemoteInput(rp.pid));
      }
    }

    // 4. 지능형 인질 AI 흐름장 갱신 (목표 우선순위: 짚인형 > 생존 플레이어 / 은신 시 마지막 목격 위치)
    const flowTargetP = (state.isMulti && p.dead) ? (getAlivePlayers(state)[0] || p) : p;
    const flowGoalX = state.decoy ? state.decoy.x : (flowTargetP.stealthTimer > 0 ? flowTargetP.lastSeenX : flowTargetP.x);
    const flowGoalY = state.decoy ? state.decoy.y : (flowTargetP.stealthTimer > 0 ? flowTargetP.lastSeenY : flowTargetP.y);
    BES.AI.updateFlowField(dt, flowGoalX, flowGoalY, false);

    const aiTier = b.aiTier || 1;
    const windupTime = C.SCALING.meleeLungeWindup + (p.lungeWindupAdd || 0);

    for (let i = state.hostages.length - 1; i >= 0; i--) {
      const h = state.hostages[i];
      h.bobPhase += dt * 5;
      if (h.stunTimer <= 0 && h.bindTimer <= 0) h.animTime = (h.animTime || 0) + dt * 7.5;
      if (h.hurtFlash > 0) h.hurtFlash -= dt;
      if (h.contactCd > 0) h.contactCd -= dt;
      if (h.isMimic) h.mimicGlitchClock = ((h.mimicGlitchClock || 0) + dt) % 1.5;
      if (h.tauntTimer > 0) h.tauntTimer -= dt;
      if (h.attackCd > 0) h.attackCd -= dt;
      if (h.enrageTimer > 0) {
        h.enrageTimer -= dt;
        if (h.enrageTimer <= 0) h.enraged = false;
      }
      if (h.sealBreakEnrageTimer > 0 && h.stunTimer <= 0) {
        h.sealBreakEnrageTimer = Math.max(0, h.sealBreakEnrageTimer - dt);
      }
      const effSpd = h.spd * (h.enraged ? 1.28 : 1.0) * (h.sealBreakEnrageTimer > 0 ? 1.18 : 1.0);
      const prevHx = h.x, prevHy = h.y;

      // 복주머니 동자: 8초간 플레이어 반대로 도주 후 소멸
      if (h.role === "lucky") {
        h.fleeTimer -= dt;
        if (h.fleeTimer <= 0) {
          addBurst(state, h.x, h.y, "#ffe26a", 12);
          addFloatText(state, h.x, h.y - 20, "복주머니 도주!", "#ffe596", false);
          state.hostages.splice(i, 1);
          checkAllExorcisedBonus(state);
          continue;
        }
        if (h.stunTimer > 0) { h.stunTimer -= dt; continue; }
        if (h.bindTimer > 0) { h.bindTimer -= dt; continue; }
        const fdx = h.x - p.x, fdy = h.y - p.y;
        const flen = Math.hypot(fdx, fdy) || 1;
        let rx = fdx / flen, ry = fdy / flen;
        if (h.x < A.left + 85) rx += 0.9;
        if (h.x > A.right - 85) rx -= 0.9;
        if (h.y < A.top + 85) ry += 0.9;
        if (h.y > A.bottom - 85) ry -= 0.9;
        const rlen = Math.hypot(rx, ry) || 1;
        const st = BES.AI.steerAroundObstacles(b, h.x, h.y, rx / rlen, ry / rlen, h.r);
        h.x = clamp(h.x + st.x * effSpd * dt, A.left + h.r, A.right - h.r);
        h.y = clamp(h.y + st.y * effSpd * dt, A.top + h.r, A.bottom - h.r);
        resolveCircleRect(h, h.r, b.core);
        for (let k = 0; k < b.pillars.length; k++) resolveCircleRect(h, h.r, getPillarHitbox(b.pillars[k]));
        h.facingAngle = Math.atan2(st.y, st.x);
        continue;
      }

      // 밀침(넉백) 감쇠 이동
      if (Math.hypot(h.knockVx, h.knockVy) > 10) {
        h.x += h.knockVx * dt;
        h.y += h.knockVy * dt;
        h.knockVx *= Math.pow(0.05, dt);
        h.knockVy *= Math.pow(0.05, dt);
      }

      // 기절 또는 속박 상태면 행동 중단
      if (h.stunTimer > 0) {
        h.stunTimer -= dt;
        h.x = clamp(h.x, A.left + h.r, A.right - h.r);
        h.y = clamp(h.y, A.top + h.r, A.bottom - h.r);
        resolveCircleRect(h, h.r, b.core);
        for (let k = 0; k < b.pillars.length; k++) resolveCircleRect(h, h.r, getPillarHitbox(b.pillars[k]));
        continue;
      }
      if (h.bindTimer > 0) {
        h.bindTimer -= dt;
        continue;
      }

      // v2.6 파계승 사자후 공포 상태: 가장 가까운 플레이어 반대 방향으로 사방으로 흩어져 도주!
      if (h.fearTimer > 0) {
        h.fearTimer -= dt;
        h.lungePhase = "none";
        h.chargeTimer = 0;
        const fp = state.isMulti ? (getNearestAlivePlayer(state, h.x, h.y) || p) : p;
        const fdx = h.x - fp.x, fdy = h.y - fp.y;
        const flen = Math.hypot(fdx, fdy) || 1;
        let rx = fdx / flen, ry = fdy / flen;
        if (h.x < A.left + 75) rx += 0.9;
        if (h.x > A.right - 75) rx -= 0.9;
        if (h.y < A.top + 75) ry += 0.9;
        if (h.y > A.bottom - 75) ry -= 0.9;
        const rlen = Math.hypot(rx, ry) || 1;
        const st = BES.AI.steerAroundObstacles(b, h.x, h.y, rx / rlen, ry / rlen, h.r);
        h.x = clamp(h.x + st.x * effSpd * 1.15 * dt, A.left + h.r, A.right - h.r);
        h.y = clamp(h.y + st.y * effSpd * 1.15 * dt, A.top + h.r, A.bottom - h.r);
        resolveCircleRect(h, h.r, b.core);
        for (let k = 0; k < b.pillars.length; k++) resolveCircleRect(h, h.r, getPillarHitbox(b.pillars[k]));
        h.facingAngle = Math.atan2(st.y, st.x);
        continue;
      }

      // 은신(연막부) 반응: 짚인형이 없으면 유저를 놓치고 '?' 수색 배회!
      if (h.assistTimer > 0) h.assistTimer = Math.max(0, h.assistTimer - dt);
      const targetingDecoy = !!(state.decoy && dist(h.x, h.y, state.decoy.x, state.decoy.y) <= 380);
      if (targetingDecoy && state.decoy.ownerPid) {
        h.assistPid = state.decoy.ownerPid;
        h.assistTimer = Math.max(h.assistTimer || 0, 1.8);
      }
      if (!targetingDecoy && p.stealthTimer > 0) {
        h.confused = true;
        h.lungePhase = "none";
        h.chargeTimer = 0;
        const fl = BES.AI.sampleFlow(h.x, h.y, p.lastSeenX, p.lastSeenY);
        if (dist(h.x, h.y, p.lastSeenX, p.lastSeenY) > 48) {
          h.x += fl.x * h.spd * 0.55 * dt;
          h.y += fl.y * h.spd * 0.55 * dt;
        }
        h.x = clamp(h.x, A.left + h.r, A.right - h.r);
        h.y = clamp(h.y, A.top + h.r, A.bottom - h.r);
        resolveCircleRect(h, h.r, b.core);
        for (let k = 0; k < b.pillars.length; k++) resolveCircleRect(h, h.r, getPillarHitbox(b.pillars[k]));
        continue;
      }
      h.confused = false;

      let nearAlly = null;
      if (!targetingDecoy && state.allies && state.allies.length > 0) {
        let bestAD = 245;
        for (let ai = 0; ai < state.allies.length; ai++) {
          const al = state.allies[ai];
          if (al.hp <= 0) continue;
          const ad = dist(h.x, h.y, al.x, al.y);
          if (ad < bestAD) { bestAD = ad; nearAlly = al; }
        }
      }
      let nearP = state.isMulti ? (getNearestAlivePlayer(state, h.x, h.y) || p) : p;
      if (h.isAnimal) {
        if (!h.imprintedPid && nearP) {
          h.imprintedPid = nearP.pid || 1;
          h.imprintedNick = nearP.nick || nearP.name || "";
          if (b.animalSlots) {
            const sl = b.animalSlots.find(function (x) { return x.slotId === h.animalSlotId; });
            if (sl) { sl.imprintedPid = h.imprintedPid; sl.imprintedNick = h.imprintedNick; }
          }
        }
        if (state.isMulti && h.imprintedPid) {
          const impP = findPlayerByPid(state, h.imprintedPid);
          if (impP && !impP.dead) {
            nearP = impP;
            h.imprintedNick = impP.nick || impP.name || h.imprintedNick;
          }
        }
        // v2.7.5 개: 3.5초 추적 → 0.25초 '!' 예고+짖음 → 0.45초 돌진(×1.49) → 0.8초 숨 고르기 / 새: 접촉 후 1.2초 치고 빠지기
        if (h.typeId === "dog1") {
          const prevC = h.dogCycle || 0;
          h.dogCycle = (prevC + dt) % 5.0;
          if (h.dogCycle < prevC) h.dogBarkPlayed = false;
          if (h.dogCycle >= 3.5 && h.dogCycle < 3.75) {
            h.dogWarn = true;
            h.dogDash = false;
            h.spd = h.baseSpd * 0.45;
            if (!h.dogBarkPlayed) {
              h.dogBarkPlayed = true;
              if (BES.Audio.dogBark) BES.Audio.dogBark();
              emitNetSfx(state, "dogBark");
            }
          } else if (h.dogCycle >= 3.75 && h.dogCycle < 4.20) {
            h.dogWarn = false;
            h.dogDash = true;
            h.spd = h.baseSpd * 1.49;
          } else if (h.dogCycle >= 4.20) {
            h.dogWarn = false;
            h.dogDash = false;
            h.spd = h.baseSpd * 0.35;
          } else {
            h.dogWarn = false;
            h.dogDash = false;
            h.spd = h.baseSpd;
          }
        } else if (h.typeId === "bird1") {
          if (h.retreatTimer > 0) {
            h.retreatTimer = Math.max(0, h.retreatTimer - dt);
            const rAng = Math.atan2(h.y - nearP.y, h.x - nearP.x);
            h.x += Math.cos(rAng) * h.baseSpd * 1.05 * dt;
            h.y += Math.sin(rAng) * h.baseSpd * 1.05 * dt;
            h.spd = h.baseSpd * 0.12;
          } else {
            h.spd = h.baseSpd;
          }
        }
      }
      const tgtX = targetingDecoy ? state.decoy.x : (nearAlly ? nearAlly.x : nearP.x);
      const tgtY = targetingDecoy ? state.decoy.y : (nearAlly ? nearAlly.y : nearP.y);
      const tgtVx = (targetingDecoy || nearAlly) ? 0 : nearP.vx;
      const tgtVy = (targetingDecoy || nearAlly) ? 0 : nearP.vy;
      const dToT = dist(h.x, h.y, tgtX, tgtY) || 1;
      const dx = (tgtX - h.x) / dToT;
      const dy = (tgtY - h.y) / dToT;
      const hasLOS = BES.AI.hasLineOfSight(b, h.x, h.y, tgtX, tgtY);
      const sep = BES.AI.computeSeparation(h, state.hostages);

      // v1.0 제1원칙: 배회·버벅임 없이 끝까지 끈질기게 유저를 추격하며 장애물을 매끄럽게 슬라이딩!
      if (h.role === "melee" || h.role === "shield") {
        if (h.lungePhase === "windup") {
          h.lungeTimer -= dt;
          if (h.lungeTimer <= 0) {
            h.lungePhase = "dash";
            h.lungeTimer = 0.22;
            const ldx = h.lungeTargetX - h.x, ldy = h.lungeTargetY - h.y;
            const lLen = Math.hypot(ldx, ldy) || 1;
            const lSpd = h.spd * C.SCALING.meleeLungeMult;
            h.lungeVx = (ldx / lLen) * lSpd;
            h.lungeVy = (ldy / lLen) * lSpd;
          }
        } else if (h.lungePhase === "dash") {
          h.lungeTimer -= dt;
          h.x += h.lungeVx * dt;
          h.y += h.lungeVy * dt;
          if (h.lungeTimer <= 0) {
            h.lungePhase = "none";
            h.attackCd = 0.85 / h.aspd;
          }
        } else {
          const fl = BES.AI.sampleFlow(h.x, h.y, tgtX, tgtY);
          let mx = fl.x;
          let my = fl.y;
          if (hasLOS && dToT < 260) {
            let aimX = tgtX, aimY = tgtY;
            // 포위 담당은 유저 이동 방향 앞쪽을 끊임없이 가로막고, 직격 담당은 최단거리로 파고듦
            if (h.flanker && dToT > 65 && !targetingDecoy) {
              aimX = clamp(tgtX + tgtVx * 0.45 - dy * 42 * h.flankSign, A.left + 26, A.right - 26);
              aimY = clamp(tgtY + tgtVy * 0.45 + dx * 42 * h.flankSign, A.top + 26, A.bottom - 26);
            }
            const adx = aimX - h.x, ady = aimY - h.y;
            const al = Math.hypot(adx, ady) || 1;
            mx = adx / al; my = ady / al;
          }
          mx += sep.x * 0.58;
          my += sep.y * 0.58;
          const ml = Math.hypot(mx, my) || 1;
          const st = BES.AI.steerAroundObstacles(b, h.x, h.y, mx / ml, my / ml, h.r);
          h.x += st.x * effSpd * dt;
          h.y += st.y * effSpd * dt;

          if (h.role === "melee" && hasLOS && dToT < 138 && h.attackCd <= 0) {
            h.lungePhase = "windup";
            h.lungeMaxWindup = windupTime;
            h.lungeTimer = windupTime;
            const dashDist = h.spd * C.SCALING.meleeLungeMult * 0.24;
            const leadX = targetingDecoy ? tgtX : (tgtX + tgtVx * 0.16);
            const leadY = targetingDecoy ? tgtY : (tgtY + tgtVy * 0.16);
            const ldx = leadX - h.x, ldy = leadY - h.y;
            const ll = Math.hypot(ldx, ldy) || 1;
            h.lungeTargetX = clamp(h.x + (ldx / ll) * dashDist, A.left + 20, A.right - 20);
            h.lungeTargetY = clamp(h.y + (ldy / ll) * dashDist, A.top + 20, A.bottom - 20);
          }
        }
      } else if (h.role === "ranged") {
        // 원거리: 어정쩡한 배회·후퇴 제거! 시야 막히거나 사거리 밖이면 최단거리로 집요하게 추격
        if (h.chargeTimer > 0) {
          h.chargeTimer -= dt;
          if (h.chargeTimer <= 0) {
            h.attackCd = 0.92 / h.aspd;
            const shotSpd = (h.typeId === "ranged3" ? 295 : 240) * (p.enemyProjSpdMult || 1.0);
            let sdx = dx, sdy = dy;
            if (aiTier >= 2 && !targetingDecoy) {
              const leadFactor = aiTier >= 3 ? 0.85 : 0.52;
              const lead = BES.AI.computeLeadAim(h.x, h.y, tgtX, tgtY, tgtVx, tgtVy, shotSpd, leadFactor);
              sdx = lead.dx; sdy = lead.dy;
            }
            state.projectiles.push({
              owner: "enemy", kind: "miasma",
              x: h.x, y: h.y, vx: sdx * shotSpd, vy: sdy * shotSpd,
              r: h.typeId === "ranged3" ? 7 : 6,
              dmg: h.atk,
              color: h.typeId === "ranged3" ? "#6cd8f5" : "#c58eff",
              life: 2.3
            });
          }
        } else {
          const fl = BES.AI.sampleFlow(h.x, h.y, tgtX, tgtY);
          let mx = fl.x, my = fl.y;
          if (hasLOS && dToT < h.reach * 0.85) {
            // 사거리 안에서도 멈추지 않고 대각 전진 압박 (초근접 95px 미만일 때만 각도 유지)
            const fwd = dToT < 95 ? 0.05 : 0.65;
            mx = dx * fwd - dy * 0.45 * h.flankSign;
            my = dy * fwd + dx * 0.45 * h.flankSign;
          }
          mx += sep.x * 0.52;
          my += sep.y * 0.52;
          const ml = Math.hypot(mx, my) || 1;
          const st = BES.AI.steerAroundObstacles(b, h.x, h.y, mx / ml, my / ml, h.r);
          h.x += st.x * h.spd * dt;
          h.y += st.y * h.spd * dt;

          if (hasLOS && dToT < h.reach && h.attackCd <= 0) {
            h.chargeTimer = C.SCALING.rangedChargeTime;
            h.chargeMax = C.SCALING.rangedChargeTime;
            h.chargeAimX = tgtX;
            h.chargeAimY = tgtY;
          }
        }
      } else if (h.role === "caster") {
        // 주술 인질: 도망가지 않고 흐름장으로 집요하게 추격하며 진행 경로+핵심 앞 동선 봉쇄!
        const fl = BES.AI.sampleFlow(h.x, h.y, tgtX, tgtY);
        let mx = fl.x, my = fl.y;
        if (hasLOS && dToT < 170) {
          mx = dx * 0.35 - dy * 0.65 * h.flankSign;
          my = dy * 0.35 + dx * 0.65 * h.flankSign;
        }
        mx += sep.x * 0.52; my += sep.y * 0.52;
        const ml = Math.hypot(mx, my) || 1;
        const st = BES.AI.steerAroundObstacles(b, h.x, h.y, mx / ml, my / ml, h.r);
        h.x += st.x * h.spd * dt;
        h.y += st.y * h.spd * dt;

        if (h.attackCd <= 0) {
          h.attackCd = 0.92 / h.aspd;
          const p1x = clamp(tgtX + tgtVx * 0.50, A.left + 48, A.right - 48);
          const p1y = clamp(tgtY + tgtVy * 0.50, A.top + 48, A.bottom - 48);
          state.hazards.push({ kind: "hex", x: p1x, y: p1y, r: 44, delay: 1.05, maxDelay: 1.05, dmg: h.atk });

          const cAng = Math.atan2(tgtY - b.core.cy, tgtX - b.core.cx);
          const p2x = clamp(b.core.cx + Math.cos(cAng) * 86, A.left + 48, A.right - 48);
          const p2y = clamp(b.core.cy + Math.sin(cAng) * 86, A.top + 48, A.bottom - 48);
          state.hazards.push({ kind: "hex", x: p2x, y: p2y, r: 44, delay: 1.05, maxDelay: 1.05, dmg: h.atk });
        }
      } else if (h.role === "poison") {
        // 독항아리 인질: 끈질기게 추격하며 유저 발밑/부적 주변에 독장판 투척
        if (h.chargeTimer > 0) {
          h.chargeTimer -= dt;
          if (h.chargeTimer <= 0) {
            h.attackCd = 0.90 / h.aspd;
            let tx = h.chargeAimX, ty = h.chargeAimY;
            if (state.drops.length > 0) {
              for (let di = 0; di < state.drops.length; di++) {
                if (state.drops[di].kind === "talisman" && dist(h.x, h.y, state.drops[di].x, state.drops[di].y) < 260) {
                  tx = state.drops[di].x; ty = state.drops[di].y; break;
                }
              }
            }
            tx = clamp(tx, A.left + 32, A.right - 32);
            ty = clamp(ty, A.top + 32, A.bottom - 32);
            state.hazards.push({ kind: "poisonPool", x: tx, y: ty, r: 42, life: 4.5, maxLife: 4.5, dmg: h.atk, tickCd: 0 });
            addBurst(state, tx, ty, "#7ae362", 8);
          }
        } else {
          const fl = BES.AI.sampleFlow(h.x, h.y, tgtX, tgtY);
          let mx = fl.x + sep.x * 0.55;
          let my = fl.y + sep.y * 0.55;
          const ml = Math.hypot(mx, my) || 1;
          const st = BES.AI.steerAroundObstacles(b, h.x, h.y, mx / ml, my / ml, h.r);
          h.x += st.x * h.spd * dt;
          h.y += st.y * h.spd * dt;

          if (!h.broken && dToT < h.reach && h.attackCd <= 0) {
            h.chargeTimer = C.SCALING.rangedChargeTime;
            h.chargeMax = C.SCALING.rangedChargeTime;
            h.chargeAimX = tgtX * 0.72 + b.core.cx * 0.28;
            h.chargeAimY = tgtY * 0.72 + b.core.cy * 0.28;
          }
        }
      }

      h.x = clamp(h.x, A.left + h.r, A.right - h.r);
      h.y = clamp(h.y, A.top + h.r, A.bottom - h.r);
      resolveCircleRect(h, h.r, b.core);
      for (let k = 0; k < b.pillars.length; k++) resolveCircleRect(h, h.r, getPillarHitbox(b.pillars[k]));

      const movedD = Math.hypot(h.x - prevHx, h.y - prevHy);
      if (h.role === "shield" || (hasLOS && dToT < 240)) {
        h.facingAngle = Math.atan2(tgtY - h.y, tgtX - h.x);
      } else if (movedD > 0.4) {
        h.facingAngle = Math.atan2(h.y - prevHy, h.x - prevHx);
      }

      // 아군 수호령과 접촉 시 수호령이 대신 탱킹!
      let hitAlly = false;
      if (state.allies && state.allies.length > 0 && h.contactCd <= 0) {
        for (let ai = 0; ai < state.allies.length; ai++) {
          const al = state.allies[ai];
          if (al.hp > 0 && dist(h.x, h.y, al.x, al.y) < h.r + al.r + 6) {
            h.contactCd = 0.78;
            al.hp = Math.max(0, al.hp - h.atk);
            al.hurtFlash = 0.20;
            addBurst(state, al.x, al.y, "#7cf2c8", 5);
            addFloatText(state, al.x, al.y - 20, "탱킹 -" + h.atk, "#7cf2c8", false);
            hitAlly = true;
            break;
          }
        }
      }
      const contactTargets = hitAlly ? [] : (state.isMulti ? getAlivePlayers(state) : [p]);
      for (let ci = 0; ci < contactTargets.length; ci++) {
        const cp = contactTargets[ci];
        if (!cp || cp.dead) continue;
        if (dist(h.x, h.y, cp.x, cp.y) < h.r + cp.r + ((h.role === "melee" || h.role === "shield") ? 4 : 0) && h.contactCd <= 0) {
          h.contactCd = 0.78;
          damagePlayer(state, h.atk, h.name, h.role === "poison" ? Math.max(3, Math.round(h.atk * 0.6)) : 0, h.x, h.y, cp);
          break;
        }
      }
    }

    // 5. 투사체 업데이트 (포수 '퇴마 은탄' 인질 무피해 관통!)
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      if (b.hp <= 0 || state.purifyAnim > 0) break;
      const pr = state.projectiles[i];
      if (!pr) continue;
      pr.life -= dt;
      if (pr.life <= 0) { state.projectiles.splice(i, 1); continue; }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      let hitSide = null;
      if (pr.y <= A.top) hitSide = "north";
      else if (pr.y >= A.bottom) hitSide = "south";
      else if (pr.x <= A.left) hitSide = "west";
      else if (pr.x >= A.right) hitSide = "east";

      if (hitSide) {
        if (pr.owner === "player" && pr.kind === "bullet") {
          const hx = clamp(pr.x, A.left + 4, A.right - 4);
          const hy = clamp(pr.y, A.top + 4, A.bottom - 4);
          hitBuildingPart(state, b.walls[hitSide], pr.dmg, hx, hy, false, pr.ownerPid);
          if (pr.ricochetLeft > 0) {
            pr.ricochetLeft -= 1;
            pr.ricochetCount = (pr.ricochetCount || 0) + 1;
            pr.x = clamp(pr.x, A.left + 10, A.right - 10);
            pr.y = clamp(pr.y, A.top + 10, A.bottom - 10);
            const rAng = Math.atan2(b.core.cy - pr.y, b.core.cx - pr.x);
            const sp = Math.max(700, Math.hypot(pr.vx, pr.vy) * 1.12);
            pr.vx = Math.cos(rAng) * sp;
            pr.vy = Math.sin(rAng) * sp;
            pr.dmg = Math.round(pr.dmg * (pr.ricochetCount >= 2 ? 1.25 : 1.35));
            pr.color = pr.ricochetCount >= 2 ? "#7cf2c8" : "#ffe26a";
            pr.r = 5.4;
            pr.life = Math.max(pr.life, 0.72);
            if (BES.Audio.ricochetBounce) BES.Audio.ricochetBounce(pr.ricochetCount); else if (BES.Audio.silverRicochet) BES.Audio.silverRicochet();
            addBurst(state, pr.x, pr.y, pr.color, 9);
            addFloatText(state, pr.x, pr.y - 16, pr.ricochetCount >= 2 ? "★ 2단 초월 도탄!" : "★ 벽 도탄 +35%!", pr.color, false);
            continue;
          }
          if (pr.silver && !pr.bounced && BES.Systems.hasPassive(state.passives, "ricochet_silver")) {
            pr.bounced = true;
            pr.x = clamp(pr.x, A.left + 8, A.right - 8);
            pr.y = clamp(pr.y, A.top + 8, A.bottom - 8);
            const rAng = Math.atan2(b.core.cy - pr.y, b.core.cx - pr.x);
            pr.vx = Math.cos(rAng) * 780;
            pr.vy = Math.sin(rAng) * 780;
            pr.dmg = Math.round(pr.dmg * 1.25);
            pr.life = Math.max(pr.life, 0.85);
            if (BES.Audio.silverRicochet) BES.Audio.silverRicochet();
            addBurst(state, pr.x, pr.y, "#8ae8ff", 10);
            addFloatText(state, pr.x, pr.y - 16, "★ 은탄 도탄!", "#8ae8ff", false);
            continue;
          }
        }
        state.projectiles.splice(i, 1);
        continue;
      }

      if (pr.owner === "player" && (pr.kind === "bullet" || pr.kind === "reflected")) {
        let consumed = false;
        if (b.bell && !b.bell.rung && dist(pr.x, pr.y, b.bell.x, b.bell.y) <= pr.r + b.bell.r) {
          ringBronzeBell(state);
          consumed = true;
        }
        if (!consumed && b.incense && !b.incense.used && dist(pr.x, pr.y, b.incense.x, b.incense.y) <= pr.r + b.incense.r) {
          triggerForbiddenIncense(state);
          consumed = true;
        }
        if (!consumed && b.mission && b.mission.kind === "candles" && b.mission.status === "active") {
          for (let ci = 0; ci < b.mission.candles.length; ci++) {
            const cd = b.mission.candles[ci];
            if (cd.lit && dist(pr.x, pr.y, cd.x, cd.y) <= pr.r + cd.r) {
              extinguishMissionCandle(state, cd);
              consumed = true;
              break;
            }
          }
        }
        if (!consumed && b.mirrorClones && b.mirrorClones.length > 0) {
          for (let ci = 0; ci < b.mirrorClones.length; ci++) {
            const cl = b.mirrorClones[ci];
            if (cl.alive && circleHitsRect(pr.x, pr.y, pr.r, cl)) {
              hitMirrorClone(state, cl, pr.x, pr.y);
              consumed = true;
              break;
            }
          }
        }
        if (!consumed && b.mirrorShield && circleHitsRect(pr.x, pr.y, pr.r + 3, b.mirrorShield)) {
          triggerMirrorDeflect(state, pr.x, pr.y);
          consumed = true;
        }
        if (!consumed && circleHitsRect(pr.x, pr.y, pr.r, b.core)) {
          hitBuildingPart(state, b.core, pr.dmg, pr.x, pr.y, pr.crit, pr.ownerPid);
          consumed = true;
        } else if (!consumed) {
          for (let k = 0; k < b.pillars.length; k++) {
            if (circleHitsRect(pr.x, pr.y, pr.r, getPillarHitbox(b.pillars[k]))) {
              hitBuildingPart(state, b.pillars[k], pr.dmg, pr.x, pr.y, false, pr.ownerPid);
              if (pr.kind === "bullet" && pr.ricochetLeft > 0) {
                pr.ricochetLeft -= 1;
                pr.ricochetCount = (pr.ricochetCount || 0) + 1;
                const rAng = Math.atan2(b.core.cy - pr.y, b.core.cx - pr.x);
                const sp = Math.max(700, Math.hypot(pr.vx, pr.vy) * 1.12);
                pr.vx = Math.cos(rAng) * sp;
                pr.vy = Math.sin(rAng) * sp;
                pr.x += Math.cos(rAng) * 18;
                pr.y += Math.sin(rAng) * 18;
                pr.dmg = Math.round(pr.dmg * (pr.ricochetCount >= 2 ? 1.25 : 1.35));
                pr.color = pr.ricochetCount >= 2 ? "#7cf2c8" : "#ffe26a";
                pr.r = 5.4;
                pr.life = Math.max(pr.life, 0.72);
                if (BES.Audio.ricochetBounce) BES.Audio.ricochetBounce(pr.ricochetCount); else if (BES.Audio.silverRicochet) BES.Audio.silverRicochet();
                addBurst(state, pr.x, pr.y, pr.color, 9);
                addFloatText(state, pr.x, pr.y - 16, pr.ricochetCount >= 2 ? "★ 2단 초월 도탄!" : "★ 기둥 도탄 +35%!", pr.color, false);
              } else if (pr.kind === "bullet" && pr.silver && !pr.bounced && BES.Systems.hasPassive(state.passives, "ricochet_silver")) {
                pr.bounced = true;
                const rAng = Math.atan2(b.core.cy - pr.y, b.core.cx - pr.x);
                pr.vx = Math.cos(rAng) * 780;
                pr.vy = Math.sin(rAng) * 780;
                pr.x += Math.cos(rAng) * 14;
                pr.y += Math.sin(rAng) * 14;
                pr.dmg = Math.round(pr.dmg * 1.25);
                pr.life = Math.max(pr.life, 0.85);
                if (BES.Audio.silverRicochet) BES.Audio.silverRicochet();
                addBurst(state, pr.x, pr.y, "#8ae8ff", 10);
                addFloatText(state, pr.x, pr.y - 16, "★ 은탄 도탄!", "#8ae8ff", false);
              } else {
                consumed = true;
              }
              break;
            }
          }
        }
        if (!consumed && pr.kind === "bullet") {
          for (let k = state.hostages.length - 1; k >= 0; k--) {
            const mh = state.hostages[k];
            if (mh.isMimic && dist(pr.x, pr.y, mh.x, mh.y) <= pr.r + mh.r) {
              hitHostageByWeapon(state, mh, k, pr.dmg, pr.ownerPid);
              consumed = true;
              break;
            }
          }
        }
        if (!consumed && pr.kind === "bullet" && !pr.silver && p.feverTimer <= 0) {
          for (let k = state.hostages.length - 1; k >= 0; k--) {
            const h = state.hostages[k];
            if (h.isAnimal || h.immunePhysical) continue;
            if (dist(pr.x, pr.y, h.x, h.y) <= pr.r + h.r) {
              if (h.role === "shield" && !h.broken && h.stunTimer <= 0 && h.bindTimer <= 0) {
                const inAng = Math.atan2(-pr.vy, -pr.vx);
                if (Math.abs(angleDiff(inAng, h.facingAngle)) < 1.13) {
                  BES.Audio.shieldBlock();
                  addBurst(state, pr.x, pr.y, "#c8dce8", 6);
                  addFloatText(state, h.x, h.y - 24, "방패 막힘!", "#9eb8cf", false);
                  consumed = true;
                  break;
                }
              }
              hitHostageByWeapon(state, h, k, pr.dmg, pr.ownerPid);
              consumed = true;
              break;
            }
          }
        }
        if (b.hp <= 0 || state.purifyAnim > 0) break;
        if (consumed && state.projectiles[i] === pr) state.projectiles.splice(i, 1);
      } else if (pr.owner === "player" && pr.kind === "swordWave") {
        // 무사 각성 '발도 검기': 인질 무피해 관통 · 범종/환영/악령핵/봉인기둥 직격
        if (b.bell && !b.bell.rung && dist(pr.x, pr.y, b.bell.x, b.bell.y) <= pr.r + b.bell.r) {
          ringBronzeBell(state);
        }
        if (b.incense && !b.incense.used && dist(pr.x, pr.y, b.incense.x, b.incense.y) <= pr.r + b.incense.r) {
          triggerForbiddenIncense(state);
        }
        if (b.mirrorClones && b.mirrorClones.length > 0) {
          for (let ci = 0; ci < b.mirrorClones.length; ci++) {
            const cl = b.mirrorClones[ci];
            if (cl.alive && circleHitsRect(pr.x, pr.y, pr.r, cl)) {
              hitMirrorClone(state, cl, pr.x, pr.y);
            }
          }
        }
        if (!pr.hitCore && b.mirrorShield && circleHitsRect(pr.x, pr.y, pr.r * 0.7, b.mirrorShield)) {
          pr.hitCore = true;
          triggerMirrorDeflect(state, b.mirrorShield.cx, b.mirrorShield.cy);
          state.projectiles.splice(i, 1);
          continue;
        }
        if (!pr.hitCore && circleHitsRect(pr.x, pr.y, pr.r, b.core)) {
          pr.hitCore = true;
          hitBuildingPart(state, b.core, pr.dmg, pr.x, pr.y, true, pr.ownerPid);
        }
        for (let k = 0; k < b.pillars.length; k++) {
          const pl = b.pillars[k];
          if (pl.sealPillar && !pl.sealBroken && !pr.hitPillars[k] && circleHitsRect(pr.x, pr.y, pr.r, getPillarHitbox(pl))) {
            pr.hitPillars[k] = true;
            hitBuildingPart(state, pl, pr.dmg, pr.x, pr.y, true, pr.ownerPid);
          }
        }
      } else if (pr.owner === "player" && pr.kind === "talisman") {
        let hit = false;
        for (let k = 0; k < b.pillars.length; k++) {
          if (circleHitsRect(pr.x, pr.y, pr.r * 0.7, getPillarHitbox(b.pillars[k]))) {
            addBurst(state, pr.x, pr.y, "#ffe26a", 6);
            BES.Audio.wallHit();
            hit = true;
            break;
          }
        }
        // v1.2.5 성불부적은 청동 범종을 치지 않음 (무기 공격 전용)
        if (!hit) {
          for (let k = state.hostages.length - 1; k >= 0; k--) {
            const h = state.hostages[k];
            if (dist(pr.x, pr.y, h.x, h.y) <= pr.r + h.r + 6) {
              if (h.isMimic) {
                h.mimicRevealed = true;
                h.stunTimer = Math.max(h.stunTimer, 0.70);
                h.hurtFlash = 0.25;
                const talOwner = findPlayerByPid(state, pr.ownerPid) || p;
                if (talOwner) talOwner.talismans += 1;
                if (BES.Audio.mimicReveal) BES.Audio.mimicReveal(); else if (BES.Audio.mirrorDeflect) BES.Audio.mirrorDeflect();
                state.rings.push({ x: h.x, y: h.y, r: 8, maxR: 54, color: "#ff4d6d", life: 0.34, maxLife: 0.34 });
                addBurst(state, h.x, h.y, "#ff4d6d", 14);
                addFloatText(state, h.x, h.y - 32, "👹 가짜다! 부적 환급 · 무기로 처치!", "#ffe26a", true);
                hit = true;
                break;
              }
              const inAng = Math.atan2(-pr.vy, -pr.vx);
              const isBackstab = (h.role !== "lucky") && (Math.abs(angleDiff(inAng, h.facingAngle)) >= 1.13);
              const hx0 = h.x, hy0 = h.y;
              // v2.0-beta 강화 인질 부적 2타 성불: 1타 적중 시 강화 봉인 해제(경직 0.55초 + 밀침)
              if (h.talismanHp > 1) {
                h.talismanHp -= 1;
                h.stunTimer = Math.max(h.stunTimer, 0.55);
                h.sealBreakEnrageTimer = 3.5;
                h.lungePhase = "none";
                h.chargeTimer = 0;
                h.hurtFlash = 0.25;
                const pushAng = Math.atan2(pr.vy, pr.vx);
                h.knockVx = Math.cos(pushAng) * 240;
                h.knockVy = Math.sin(pushAng) * 240;
                if (BES.Audio.eliteSealBreak) BES.Audio.eliteSealBreak();
                else { BES.Audio.sealDeflect(); BES.Audio.gearBreak(); }
                addShake(state, 5.2);
                addHitstop(state, 0.032);
                state.chromaTimer = Math.max(state.chromaTimer || 0, 0.10);
                state.chromaStrength = Math.max(state.chromaStrength || 0, 4.2);
                state.rings.push({ x: h.x, y: h.y, r: 8, maxR: 58, color: "#ffe26a", life: 0.36, maxLife: 0.36 });
                addBurst(state, h.x, h.y, "#ffe26a", 18);
                addFloatText(state, h.x, h.y - 30, "강화 봉인 해제! 부적 1장 더!", "#ffe26a", true);
              } else {
                const canChain = (p.talismanChainCd <= 0) && (isBackstab || h.stunTimer > 0 || h.bindTimer > 0);
                exorciseHostage(state, h, k, "성불!", true, true, isBackstab, pr.ownerPid);
                // v1.2.8 부적 연쇄 도약(A+B): 급소/기절/속박 적중 + 내부 쿨타임 5초 + 밀착 반경 52px 내 1명만 도약
                if (canChain) {
                  let nearIdx = -1, nearD = 52;
                  for (let j = 0; j < state.hostages.length; j++) {
                    const oh = state.hostages[j];
                    if (oh.role === "lucky") continue;
                    const od = dist(hx0, hy0, oh.x, oh.y);
                    if (od < nearD) { nearD = od; nearIdx = j; }
                  }
                  if (nearIdx !== -1) {
                    p.talismanChainCd = 5.0;
                    const oh = state.hostages[nearIdx];
                    state.beams.push({ x1: hx0, y1: hy0, x2: oh.x, y2: oh.y, color: "#ffe26a", life: 0.34, maxLife: 0.34, width: 3.5 });
                    if (oh.talismanHp > 1) {
                      oh.talismanHp -= 1;
                      oh.stunTimer = Math.max(oh.stunTimer, 0.55);
                      oh.sealBreakEnrageTimer = 3.5;
                      oh.lungePhase = "none";
                      oh.chargeTimer = 0;
                      oh.hurtFlash = 0.25;
                      if (BES.Audio.eliteSealBreak) BES.Audio.eliteSealBreak();
                      else BES.Audio.sealDeflect();
                      state.rings.push({ x: oh.x, y: oh.y, r: 8, maxR: 48, color: "#ffe26a", life: 0.32, maxLife: 0.32 });
                      addBurst(state, oh.x, oh.y, "#ffe26a", 12);
                      addFloatText(state, oh.x, oh.y - 28, "⚡ 연쇄 봉인 1/2!", "#ffe26a", true);
                    } else {
                      exorciseHostage(state, oh, nearIdx, "⚡ 연쇄 성불!", false, true, false, pr.ownerPid);
                    }
                  }
                }
              }
              hit = true;
              break;
            }
          }
        }
        if (hit) state.projectiles.splice(i, 1);
      } else if (pr.owner === "enemy") {
        let blocked = false;
        for (let k = 0; k < b.pillars.length; k++) {
          if (circleHitsRect(pr.x, pr.y, pr.r, getPillarHitbox(b.pillars[k]))) {
            addBurst(state, pr.x, pr.y, pr.color || "#c58eff", 4);
            blocked = true;
            break;
          }
        }
        if (blocked) { state.projectiles.splice(i, 1); continue; }
        let allyBlocked = false;
        if (state.allies && state.allies.length > 0) {
          for (let ai = 0; ai < state.allies.length; ai++) {
            const al = state.allies[ai];
            if (al.hp > 0 && dist(pr.x, pr.y, al.x, al.y) <= pr.r + al.r + 3) {
              al.hp = Math.max(0, al.hp - pr.dmg);
              al.hurtFlash = 0.20;
              addBurst(state, pr.x, pr.y, "#7cf2c8", 6);
              addFloatText(state, al.x, al.y - 20, "🛡 막음 -" + pr.dmg, "#7cf2c8", false);
              state.projectiles.splice(i, 1);
              allyBlocked = true;
              break;
            }
          }
        }
        if (allyBlocked) continue;
        const projTargets = state.isMulti ? getAlivePlayers(state) : [p];
        for (let ti = 0; ti < projTargets.length; ti++) {
          const tp = projTargets[ti];
          if (!tp || tp.dead) continue;
          if (dist(pr.x, pr.y, tp.x, tp.y) <= pr.r + tp.r) {
            if (tp.classId === "gunner" && tp.equip && tp.equip.shieldLevel >= 0 && tp.shieldGuardCd <= 0) {
              const shCfg = C.EQUIPMENT.gunner.shield;
              tp.shieldGuardCd = Math.max(shCfg.minCd, shCfg.baseCd - tp.equip.shieldLevel * shCfg.cdStep);
              if (BES.Audio.shieldGuard) BES.Audio.shieldGuard();
              state.rings.push({ x: tp.x, y: tp.y, r: 8, maxR: 54, color: "#67d6ff", life: 0.30, maxLife: 0.30 });
              addBurst(state, pr.x, pr.y, "#67d6ff", 12);
              addFloatText(state, tp.x, tp.y - 30, "🛡 철패 마기탄 상쇄!", "#67d6ff", true);
              triggerShieldTranscendExorcise(state, tp);
            } else {
              damagePlayer(state, pr.dmg, "마기탄", 0, pr.x - pr.vx * 0.05, pr.y - pr.vy * 0.05, tp);
            }
            state.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }

    // 6. 장판 / 주술진 / 보스 저주파 업데이트
    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const hz = state.hazards[i];
      if (hz.kind === "hex") {
        hz.delay -= dt;
        if (hz.delay <= 0) {
          addBurst(state, hz.x, hz.y, "#f26bc7", 14);
          const hTgts = state.isMulti ? getAlivePlayers(state) : [p];
          for (let hi = 0; hi < hTgts.length; hi++) {
            const tp = hTgts[hi];
            if (tp && !tp.dead && dist(hz.x, hz.y, tp.x, tp.y) <= hz.r + tp.r * 0.6) damagePlayer(state, hz.dmg, "주술 폭발", 0, hz.x, hz.y, tp);
          }
          state.hazards.splice(i, 1);
        }
      } else if (hz.kind === "bossCross") {
        hz.delay -= dt;
        if (hz.delay <= 0) {
          if (BES.Audio.bossHazardBlast) BES.Audio.bossHazardBlast();
          addShake(state, 6.5);
          state.beams.push({ x1: A.left, y1: hz.y, x2: A.right, y2: hz.y, color: "#ff3b5c", life: 0.28, maxLife: 0.28, width: hz.halfW * 1.4 });
          state.beams.push({ x1: hz.x, y1: A.top, x2: hz.x, y2: A.bottom, color: "#ff3b5c", life: 0.28, maxLife: 0.28, width: hz.halfW * 1.4 });
          addBurst(state, hz.x, hz.y, "#ff5c77", 20);
          const cTgts = state.isMulti ? getAlivePlayers(state) : [p];
          for (let hi = 0; hi < cTgts.length; hi++) {
            const tp = cTgts[hi];
            if (tp && !tp.dead && (Math.abs(tp.x - hz.x) <= hz.halfW + tp.r * 0.5 || Math.abs(tp.y - hz.y) <= hz.halfW + tp.r * 0.5)) {
              damagePlayer(state, hz.dmg, "보스 십자 저주파", 0, hz.x, hz.y, tp);
            }
          }
          state.hazards.splice(i, 1);
        }
      } else if (hz.kind === "bossRing") {
        hz.delay -= dt;
        if (hz.delay <= 0) {
          if (BES.Audio.bossHazardBlast) BES.Audio.bossHazardBlast();
          addShake(state, 5.5);
          state.rings.push({ x: hz.x, y: hz.y, r: 10, maxR: hz.r + 14, color: "#ff3b5c", life: 0.32, maxLife: 0.32 });
          addBurst(state, hz.x, hz.y, "#ff5c77", 18);
          const rTgts = state.isMulti ? getAlivePlayers(state) : [p];
          for (let hi = 0; hi < rTgts.length; hi++) {
            const tp = rTgts[hi];
            if (tp && !tp.dead && dist(hz.x, hz.y, tp.x, tp.y) <= hz.r + tp.r * 0.5) {
              damagePlayer(state, hz.dmg, "보스 원형 저주파", 0, hz.x, hz.y, tp);
            }
          }
          state.hazards.splice(i, 1);
        }
      } else if (hz.kind === "poisonPool") {
        hz.life -= dt;
        if (hz.tickCd > 0) hz.tickCd -= dt;
        if (dist(hz.x, hz.y, p.x, p.y) <= hz.r) {
          if (p.poisonFootTimer <= 0.4) BES.Audio.poisonSizzle();
          p.poisonFootTimer = 2.2;
          if (hz.tickCd <= 0) {
            hz.tickCd = 0.85;
            damagePlayer(state, hz.dmg, "독기", Math.max(3, Math.round(hz.dmg * 0.65)), hz.x, hz.y);
          }
        }
        if (hz.life <= 0) state.hazards.splice(i, 1);
      }
    }

    // 7. 바닥 드랍 아이템 회수 (영혼 자석 반영)
    const pullR = Math.round((p.pickupRadius || 64) * (state.isMobileMode ? 1.25 : 1.0));
    for (let i = state.drops.length - 1; i >= 0; i--) {
      const dr = state.drops[i];
      dr.life -= dt;
      dr.bob += dt * 5;
      if (dr.mergePop > 0) dr.mergePop = Math.max(0, dr.mergePop - dt);
      if (dr.life <= 0) { addBurst(state, dr.x, dr.y, "#888", 4); state.drops.splice(i, 1); continue; }
      const d = dist(dr.x, dr.y, p.x, p.y);
      if (d < pullR) {
        dr.x += ((p.x - dr.x) / (d || 1)) * 290 * dt;
        dr.y += ((p.y - dr.y) / (d || 1)) * 290 * dt;
      }
      if (d < p.r + 16) {
        collectDrop(state, dr);
        state.drops.splice(i, 1);
      }
    }

    // 8. 시각 효과 + 물리 바운스 파편 업데이트
    tickVisualFx(state, dt);
  }


  // ---------------------------------------------------------
  // v2.5 LAN 멀티플레이어: 생존 파티원 목록 & 원격 플레이어 입력/피격/드랍 처리
  // ---------------------------------------------------------
  function getAlivePlayers(state) {
    if (state.isMulti && state.players && state.players.length > 0) {
      const out = [];
      for (let i = 0; i < state.players.length; i++) {
        if (!state.players[i].dead) out.push(state.players[i]);
      }
      return out;
    }
    return (state.player && !state.player.dead) ? [state.player] : [];
  }

  function getNearestAlivePlayer(state, x, y) {
    const alive = getAlivePlayers(state);
    if (alive.length === 0) return state.player;
    let best = alive[0], bestD = dist(x, y, best.x, best.y);
    for (let i = 1; i < alive.length; i++) {
      const d = dist(x, y, alive[i].x, alive[i].y);
      if (d < bestD) { bestD = d; best = alive[i]; }
    }
    return best;
  }

  function updateRemotePlayerStep(state, pl, dt, inp) {
    if (!pl || pl.dead || !inp) return;
    const b = state.building;
    const A = b.arena;
    const savedPlayer = state.player;
    const savedMobileMode = state.isMobileMode;
    const savedRemoteInp = state._remoteInp;
    state.player = pl;
    state.isMobileMode = !!(inp && inp.isMobileMode);
    state._remoteInp = inp;
    try {
      if (pl.attackCd > 0) pl.attackCd -= dt;
      if (pl.tacticalCd > 0) pl.tacticalCd -= dt;
      if (pl.shieldGuardCd > 0) pl.shieldGuardCd = Math.max(0, pl.shieldGuardCd - dt);
      if (pl.swingVisual > 0) pl.swingVisual -= dt;
      if (pl.thrustVisual > 0) pl.thrustVisual -= dt;
      if (pl.beadPunchVisual > 0) pl.beadPunchVisual -= dt;
      if (pl.moktakVisual > 0) pl.moktakVisual -= dt;
      if (pl.noCoreWarnCd > 0) pl.noCoreWarnCd -= dt;
      if (pl.swapBonusTimer > 0) pl.swapBonusTimer = Math.max(0, pl.swapBonusTimer - dt);
      if (pl.synergyWardCd > 0) pl.synergyWardCd = Math.max(0, pl.synergyWardCd - dt);
      if (pl.muzzleFlash > 0) pl.muzzleFlash -= dt;
      if (pl.gunRecoil > 0) pl.gunRecoil -= dt;
      if (pl.dashCd > 0) pl.dashCd -= dt;
      if (pl.dashStrikeTimer > 0) pl.dashStrikeTimer -= dt;
      if (pl.talismanChainCd > 0) pl.talismanChainCd = Math.max(0, pl.talismanChainCd - dt);
      if (pl.invulnTimer > 0) pl.invulnTimer -= dt;
      if (pl.genbuInvuln > 0) pl.genbuInvuln -= dt;
      if (pl.hasteTimer > 0) pl.hasteTimer -= dt;
      if (pl.vanguardTimer > 0) pl.vanguardTimer -= dt;
      if (pl.swiftAspdTimer > 0) pl.swiftAspdTimer -= dt;
      if (pl.stealthTimer > 0) pl.stealthTimer -= dt;
      if (pl.galeTimer > 0) pl.galeTimer -= dt;
      if (pl.hurtFlash > 0) pl.hurtFlash -= dt;
      if (pl.activeCritTimer > 0) pl.activeCritTimer -= dt;
      if (pl.exorciseComboTimer > 0) {
        pl.exorciseComboTimer -= dt;
        if (pl.exorciseComboTimer <= 0) { pl.exorciseComboTimer = 0; pl.exorciseCombo = 0; }
      }
      if (pl.feverTimer > 0) pl.feverTimer = Math.max(0, pl.feverTimer - dt);

      if (pl.reloading) {
        const effRel = getEffectiveReloadTime(pl);
        const effMag = getEffectiveMagSize(pl);
        pl.reloadElapsed += dt;
        if (pl.reloadElapsed >= effRel) {
          pl.reloading = false;
          pl.ammo = effMag;
        }
      }

      if (pl.poisonTimer > 0) {
        pl.poisonTimer -= dt;
        pl.poisonTick -= dt;
        if (pl.poisonTick <= 0) {
          pl.poisonTick = 0.95;
          const pd = Math.max(2, Math.round(pl.poisonDps));
          pl.hp = Math.max(0, pl.hp - pd);
          addFloatText(state, pl.x, pl.y - 20, "독 -" + pd, "#b7ff59", false);
          if (pl.hp <= 0) { state.onPlayerDeath("중독", pl); return; }
        }
      }

      const effSlow = b.stageSpec.moveSlow * (1 - (pl.slowResist || 0));
      const speedMult = (1 - effSlow) *
        (pl.hasteTimer > 0 ? 1.45 : 1.0) *
        (pl.vanguardTimer > 0 ? 1.20 : 1.0) *
        (pl.feverTimer > 0 ? 1.20 : 1.0);

      const prevX = pl.x, prevY = pl.y;
      if (pl.dashTimer > 0) {
        pl.dashTimer -= dt;
        pl.x += pl.dashDirX * pl.spd * 2.85 * dt;
        pl.y += pl.dashDirY * pl.spd * 2.85 * dt;
        state.afterimages.push({ x: pl.x, y: pl.y, facing: pl.facing, classId: pl.classId, life: 0.2, maxLife: 0.2 });
        checkCloseDodge(state);
      } else {
        const mx = inp.moveX || 0, my = inp.moveY || 0;
        const mlen = Math.hypot(mx, my);
        if (mlen > 0.05) {
          pl.x += (mx / Math.max(1, mlen)) * pl.spd * speedMult * dt;
          pl.y += (my / Math.max(1, mlen)) * pl.spd * speedMult * dt;
          pl.walkTime += dt * 9;
        }
      }
      pl.x = clamp(pl.x, A.left + pl.r, A.right - pl.r);
      pl.y = clamp(pl.y, A.top + pl.r, A.bottom - pl.r);
      resolveCircleRect(pl, pl.r, b.core);
      for (let i = 0; i < b.pillars.length; i++) resolveCircleRect(pl, pl.r, getPillarHitbox(b.pillars[i]));
      pl.vx = (pl.x - prevX) / Math.max(0.001, dt);
      pl.vy = (pl.y - prevY) / Math.max(0.001, dt);

      if (pl.classId === "gunner") {
        if (pl.dashTimer <= 0 && Math.hypot(pl.vx, pl.vy) < 14) pl.focusTimer = Math.min(0.45, (pl.focusTimer || 0) + dt);
        else pl.focusTimer = Math.max(0, (pl.focusTimer || 0) - dt * 2.8);
        pl.isFocused = pl.focusTimer >= 0.40;
      }
      if (pl.stealthTimer <= 0) { pl.lastSeenX = pl.x; pl.lastSeenY = pl.y; }
      if (pl._autoAimLockTimer > 0) pl._autoAimLockTimer = Math.max(0, pl._autoAimLockTimer - dt);
      const manualDragNow = !!(inp.attackAiming && (inp.attackAimPower || 0) >= 0.25);
      const swingingNow = (pl.swingVisual > 0 || pl.thrustVisual > 0 || pl.beadPunchVisual > 0 || pl.moktakVisual > 0);
      let autoLockedAim = false;
      if (state.isMobileMode && !manualDragNow && (inp.attackHeld || swingingNow || pl._autoAimLockTimer > 0)) {
        const liveTgt = computeMobileAutoAim(state, pl);
        if (liveTgt) {
          pl.aimAngle = liveTgt.angle;
          pl._autoAimAngle = liveTgt.angle;
          pl.facing = Math.cos(pl.aimAngle) >= 0 ? 1 : -1;
          autoLockedAim = true;
        } else if ((swingingNow || pl._autoAimLockTimer > 0) && typeof pl._autoAimAngle === "number") {
          pl.aimAngle = pl._autoAimAngle;
          pl.facing = Math.cos(pl.aimAngle) >= 0 ? 1 : -1;
          autoLockedAim = true;
        }
      }
      if (!autoLockedAim && inp.hasAimAngle) {
        pl.aimAngle = inp.aimAngle;
        pl.facing = Math.cos(pl.aimAngle) >= 0 ? 1 : -1;
      }

      if (pl.pingTimer > 0) pl.pingTimer = Math.max(0, pl.pingTimer - dt);
      if (inp.attackHeld) performAttack(state);
      processBufferedActions(state, pl, dt, inp);

      if (b.incense && !b.incense.used && dist(pl.x, pl.y, b.incense.x, b.incense.y) < pl.r + b.incense.r + 8) {
        triggerForbiddenIncense(state);
      }
      if (b.chests) {
        for (let i = 0; i < b.chests.length; i++) {
          const ch = b.chests[i];
          if (ch.opened) continue;
          if (dist(pl.x, pl.y, ch.x, ch.y) < pl.r + ch.r + 8) {
            ch.opened = true;
            addBurst(state, ch.x, ch.y, "#ffe26a", 16);
            const cid = C.CONSUMABLE_IDS[Math.floor(Math.random() * C.CONSUMABLE_IDS.length)];
            pl.consumable = cid;
            addFloatText(state, ch.x, ch.y - 26, pl.nick + " 궤짝 획득!", "#ffe26a", false);
          }
        }
      }
      // 드랍 회수 (모바일 모드 1.25배 자석 반경 반영)
      const pullR = Math.round((pl.pickupRadius || 64) * (state.isMobileMode ? 1.25 : 1.0));
      for (let i = state.drops.length - 1; i >= 0; i--) {
        const dr = state.drops[i];
        const d = dist(dr.x, dr.y, pl.x, pl.y);
        if (d < pullR) {
          dr.x += ((pl.x - dr.x) / (d || 1)) * 290 * dt;
          dr.y += ((pl.y - dr.y) / (d || 1)) * 290 * dt;
        }
        if (d < pl.r + 16) {
          collectDrop(state, dr);
          state.drops.splice(i, 1);
        }
      }
    } finally {
      state.player = savedPlayer;
      state.isMobileMode = savedMobileMode;
      state._remoteInp = savedRemoteInp;
    }
  }

  return {
    createPlayer: createPlayer,
    getAlivePlayers: getAlivePlayers,
    getNearestAlivePlayer: getNearestAlivePlayer,
    updateRemotePlayerStep: updateRemotePlayerStep,
    damagePlayer: damagePlayer,
    recalcPlayerStats: recalcPlayerStats,
    spawnHostage: spawnHostage,
    getSkillQRadius: getSkillQRadius,
    getHostageScalingInfo: getHostageScalingInfo,
    getComboMult: getComboMult,
    getDeathExpMult: getDeathExpMult,
    getHostageShieldRatio: getHostageShieldRatio,
    gainExp: gainExp,
    updateOutdoor: updateOutdoor,
    updateIndoor: updateIndoor,
    swapWeapon: swapWeapon,
    isUsingSpecialWeapon: isUsingSpecialWeapon,
    getEffectiveMagSize: getEffectiveMagSize,
    getEffectiveReloadTime: getEffectiveReloadTime,
    initAnimalSlots: initAnimalSlots,
    emitNetSfx: emitNetSfx,
    addFloatText: addFloatText,
    getStreakBonus: getStreakBonus,
    isWeaponTranscended: isWeaponTranscended,
    isShieldTranscended: isShieldTranscended,
    pickSmartTalismanTarget: pickSmartTalismanTarget,
    computeMobileAutoAim: computeMobileAutoAim,
    breakRunVow: breakRunVow
  };
})();
