/* =========================================================
   systems.js — 성불시켜드립니다 v1.0 확장형 코어
   이벤트 버스 · 통합 스탯 파이프라인(유물·패시브·비전·상점) · 채 정화 3택 1 보상 생성 · 최고 기록
   ========================================================= */
window.BES = window.BES || {};

BES.Systems = (function () {
  const RECORD_KEY = "seongbul_v1_0_best_records";
  const listeners = {};

  function on(eventName, handler) {
    if (!listeners[eventName]) listeners[eventName] = [];
    listeners[eventName].push(handler);
  }

  function off(eventName, handler) {
    const arr = listeners[eventName];
    if (!arr) return;
    const idx = arr.indexOf(handler);
    if (idx !== -1) arr.splice(idx, 1);
  }

  function emit(eventName, payload) {
    const arr = listeners[eventName];
    if (!arr || arr.length === 0) return;
    for (let i = 0; i < arr.length; i++) {
      try { arr[i](payload); }
      catch (err) {
        if (BES.ErrorLogger) {
          BES.ErrorLogger.record("EVENT_BUS", eventName + ": " + String(err), err && err.stack ? err.stack : "");
        }
      }
    }
  }

  function getRelicRank(relics, id) {
    return (relics && relics[id]) ? relics[id] : 0;
  }

  function hasPassive(passives, id) {
    return Array.isArray(passives) && passives.indexOf(id) !== -1;
  }

  function getActiveSynergies(relics, passives) {
    const list = (BES.CONFIG && BES.CONFIG.SYNERGIES) || [];
    const active = [];
    for (let i = 0; i < list.length; i++) {
      const sy = list[i];
      if (getRelicRank(relics, sy.relicId) > 0 && hasPassive(passives, sy.passiveId)) {
        active.push(sy);
      }
    }
    return active;
  }

  function hasSynergy(relics, passives, id) {
    const list = getActiveSynergies(relics, passives);
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return true;
    }
    return false;
  }

  // 통합 스탯 파이프라인 (5대 기본 능력치 확정 성장 + v1.0 조율 영혼상점 + 숨겨진 비전 + 유물 + 공용 패시브)
  function computePlayerStats(player, upgrades, hiddenBuffStacks, relics, passives) {
    const C = BES.CONFIG;
    const cls = C.CLASSES[player.classId];
    const up = upgrades || { atk: 0, def: 0, hp: 0, spd: 0, tech: 0 };
    const lvAdd = Math.max(0, (player.level || 1) - 1);
    const rel = relics || player.relics || {};
    const pas = passives || player.passives || [];

    const out = {
      maxHp: cls.base.maxHp + lvAdd * cls.levelUp.maxHp + up.hp * 20,
      atk: cls.base.atk + lvAdd * cls.levelUp.atk + up.atk * 3,
      def: cls.base.def + lvAdd * cls.levelUp.def + Math.round(up.def * 1.5),
      spd: cls.base.spd + lvAdd * cls.levelUp.spd + up.spd * 8,
      aspd: (cls.base.aspd + lvAdd * cls.levelUp.aspd) * (1 + up.tech * 0.07),
      magSize: player.classId === "gunner" ? (cls.base.magSize + lvAdd * cls.levelUp.magSize + up.tech) : 0,
      reloadTime: player.classId === "gunner"
        ? Math.max(0.55, cls.base.reloadTime - lvAdd * cls.levelUp.reloadReduce - up.tech * 0.05)
        : 0,
      critChance: player.classId === "warrior" ? 0.16 : (player.classId === "monk" ? 0.12 : 0.14),
      critDmgMult: 1.45,
      coreDmgMult: 1.0,
      wallDmgMult: 0.05,
      wallDropChance: 0.0,
      talismanDropAdd: 0.0,
      talismanSaveChance: 0.0,
      talismanSpdMult: 1.0,
      talismanRadiusMult: 1.0,
      pickupRadius: 95,
      dropLifetimeAdd: 0,
      slowResist: 0.0,
      poisonDurMult: 1.0,
      poisonDmgMult: 1.0,
      dmgTakenMult: 1.0,
      enemyProjSpdMult: 1.0,
      visionBonusMult: 1.0,
      lungeWindupAdd: 0.0,
      dashCdMult: 1.0
    };

    // 1) 숨겨진 채별 성불 비전 버프
    if (hiddenBuffStacks) {
      for (let i = 0; i < C.HIDDEN_BUFFS.length; i++) {
        const hb = C.HIDDEN_BUFFS[i];
        const stacks = hiddenBuffStacks[hb.id] || 0;
        if (stacks > 0 && typeof hb.apply === "function") hb.apply(out, stacks);
      }
    }

    // 2) 유물 6종 반영 (최대 2단계)
    const rMirror = getRelicRank(rel, "bronze_mirror");
    if (rMirror > 0) {
      out.visionBonusMult += 0.45 * rMirror;
      out.lungeWindupAdd += 0.12 * rMirror;
      out.enemyProjSpdMult *= Math.pow(0.88, rMirror);
    }
    const rPouch = getRelicRank(rel, "antidote_pouch");
    if (rPouch > 0) {
      out.poisonDurMult *= Math.pow(0.5, rPouch);
      out.poisonDmgMult *= Math.pow(0.6, rPouch);
      out.dmgTakenMult *= Math.pow(0.90, rPouch);
    }
    const rBell = getRelicRank(rel, "golden_bell");
    if (rBell > 0) out.talismanDropAdd += 0.06 * rBell;

    const rClaw = getRelicRank(rel, "tiger_claw");
    if (rClaw > 0) out.critDmgMult += 0.30 * rClaw;

    const rSandals = getRelicRank(rel, "hemp_sandals");
    if (rSandals > 0) {
      out.spd *= (1 + 0.10 * rSandals);
      out.slowResist = Math.min(0.85, out.slowResist + 0.50 * rSandals);
    }

    // 2.5) v2.2 직업 전용 방패 (호신 등패 / 호신 철패) 방어력 반영
    const shLv = (player.equip && typeof player.equip.shieldLevel === "number") ? player.equip.shieldLevel : -1;
    if (shLv >= 0) {
      const eqCls = C.EQUIPMENT && C.EQUIPMENT[player.classId];
      const shCfg = eqCls && eqCls.shield;
      if (shCfg) {
        out.def += (shCfg.baseDef || 3) + shLv * 2;
      }
    }

    // 3) 공용 패시브 6종 반영
    if (hasPassive(pas, "talisman_master")) {
      out.talismanSpdMult *= 1.30;
      out.talismanSaveChance = 0.25;
    }
    if (hasPassive(pas, "soul_magnet")) {
      out.pickupRadius = 175;
      out.dropLifetimeAdd += 4.0;
    }
    if (hasPassive(pas, "core_pierce")) {
      out.coreDmgMult *= 1.16;
      out.wallDmgMult = Math.max(0.01, out.wallDmgMult - 0.02);
    }
    if (hasPassive(pas, "wall_craft")) {
      out.wallDmgMult = Math.max(out.wallDmgMult, 0.10);
      out.wallDropChance = 0.05;
    }

    // 4) v2.4 시너지 공명 반영
    if (hasSynergy(rel, pas, "phantom_step")) {
      out.dashCdMult *= 0.75;
    }

    // 5) v2.8.9 4대 히든 서약 즉시 각성 버프 반영
    const av = (player && player.awakenedVows) ? player.awakenedVows : null;
    if (av) {
      if (av.no_hit) {
        out.critChance += 0.15;
        out.aspd *= 1.15;
      }
      if (av.no_spend) {
        out.atk *= 1.15;
      }
      if (av.no_talisman) {
        out.talismanSpdMult *= 1.25;
        out.talismanRadiusMult *= 1.25;
      }
    }

    emit("onStatsComputed", { player: player, stats: out });
    return out;
  }

  // v1.2.0 역할별 3슬롯 보상 생성기 (1: 화력·공격 / 2: 기동·유틸 / 3: 유물·특수 · 상충 패시브 자동 배제)
  function generateRewardChoices(state, excludeIds) {
    const C = BES.CONFIG;
    const rel = state.relics || {};
    const pas = state.passives || [];
    const ex = Array.isArray(excludeIds) ? excludeIds : [];
    const relicCount = Object.keys(rel).filter(function (k) { return rel[k] > 0; }).length;
    const allCand = [];

    for (let i = 0; i < C.RELICS.length; i++) {
      const r = C.RELICS[i];
      const rank = rel[r.id] || 0;
      if (rank >= r.maxRank) continue;
      if (rank === 0 && relicCount >= C.MAX_RELIC_SLOTS) continue;
      allCand.push({
        kind: "relic",
        id: r.id,
        slotRole: r.slotRole || "special",
        name: r.name,
        icon: r.icon,
        color: r.color,
        rankPrev: rank,
        rankNext: rank + 1,
        badge: rank > 0 ? ("유물 승급 " + rank + "단 → " + (rank + 1) + "단") : "신규 유물",
        shortDesc: r.shortDesc,
        upgradeDesc: rank > 0 ? (r.upgradeDesc || "") : "",
        desc: r.desc
      });
    }

    if (pas.length < C.MAX_PASSIVE_SLOTS) {
      for (let i = 0; i < C.PASSIVES.length; i++) {
        const p = C.PASSIVES[i];
        if (p.classOnly && p.classOnly !== state.classId) continue;
        if (state.classId === "monk" && (p.id === "core_pierce" || p.id === "wall_craft")) continue;
        if (pas.indexOf(p.id) !== -1) continue;
        if (Array.isArray(p.conflicts) && p.conflicts.some(function (cid) { return pas.indexOf(cid) !== -1; })) continue;
        const pBadge = p.classOnly
          ? ((p.classOnly === "warrior" ? "⚔ 무사 각성" : (p.classOnly === "monk" ? "📿 파계승 각성" : "🔫 포수 각성")) + " (" + (pas.length + 1) + "/" + C.MAX_PASSIVE_SLOTS + ")")
          : ("공용 패시브 (" + (pas.length + 1) + "/" + C.MAX_PASSIVE_SLOTS + ")");
        allCand.push({
          kind: "passive",
          id: p.id,
          slotRole: p.slotRole || "offense",
          name: p.name,
          icon: p.icon,
          color: p.color,
          rankPrev: 0,
          rankNext: 1,
          badge: pBadge,
          shortDesc: p.shortDesc,
          upgradeDesc: "",
          desc: p.desc
        });
      }
    }

    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(((BES.RNG && BES.RNG.isDaily()) ? BES.RNG.next() : Math.random()) * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    }

    const usedIds = {};
    function pickFromRole(roleName, preferId, slotLabel) {
      if (preferId) {
        const pIdx = allCand.findIndex(function (x) { return x.id === preferId && !usedIds[x.id]; });
        if (pIdx !== -1) {
          usedIds[allCand[pIdx].id] = true;
          return Object.assign({}, allCand[pIdx], { slotLabel: slotLabel });
        }
      }
      const fresh = shuffle(allCand.filter(function (x) {
        return x.slotRole === roleName && !usedIds[x.id] && ex.indexOf(x.id) === -1;
      }));
      if (fresh.length > 0) {
        usedIds[fresh[0].id] = true;
        return Object.assign({}, fresh[0], { slotLabel: slotLabel });
      }
      const sameRole = shuffle(allCand.filter(function (x) { return x.slotRole === roleName && !usedIds[x.id]; }));
      if (sameRole.length > 0) {
        usedIds[sameRole[0].id] = true;
        return Object.assign({}, sameRole[0], { slotLabel: slotLabel });
      }
      const anyFresh = shuffle(allCand.filter(function (x) { return !usedIds[x.id] && ex.indexOf(x.id) === -1; }));
      if (anyFresh.length > 0) {
        usedIds[anyFresh[0].id] = true;
        return Object.assign({}, anyFresh[0], { slotLabel: slotLabel });
      }
      const anyLeft = shuffle(allCand.filter(function (x) { return !usedIds[x.id]; }));
      if (anyLeft.length > 0) {
        usedIds[anyLeft[0].id] = true;
        return Object.assign({}, anyLeft[0], { slotLabel: slotLabel });
      }
      return null;
    }

    const preferMap = ((rel.fengshui_map || 0) === 0 && state.clearedStages <= 1 && ex.indexOf("fengshui_map") === -1)
      ? "fengshui_map" : null;

    const fallbacks = [
      { kind: "bonus_tal", id: "bonus_tal", slotLabel: "화력·보급", name: "성불부적 다발", icon: "📜부적", color: "#ffe26a", badge: "즉시 보급", shortDesc: "성불부적 +4장 획득", upgradeDesc: "", desc: "즉시 성불부적 4장을 보충합니다." },
      { kind: "bonus_soul", id: "bonus_soul", slotLabel: "기동·보급", name: "영혼석 주머니", icon: "💎영석", color: "#67d6ff", badge: "즉시 보급", shortDesc: "영혼석 +4개 획득", upgradeDesc: "", desc: "즉시 영혼석 4개를 획득합니다." },
      { kind: "bonus_item", id: "bonus_item", slotLabel: "특수·보급", name: "호신부 지급", icon: "🛡호신부", color: "#59d99b", badge: "소모품", shortDesc: "소모품 [호신부] 장착", upgradeDesc: "", desc: "피격 1회 무효화 소모품 호신부를 장착합니다." }
    ];

    const s1 = pickFromRole("offense", null, "화력 · 공격") || fallbacks[0];
    const s2 = pickFromRole("utility", null, "기동 · 유틸") || fallbacks[1];
    const s3 = pickFromRole("special", preferMap, "유물 · 특수") || fallbacks[2];
    return [s1, s2, s3];
  }

  const HOF_KEY = "seongbul_v1_1_hof";
  const SETTINGS_KEY = "seongbul_v1_1_settings";
  const CODEX_KEY = "seongbul_v2_1_codex";
  const VOWS_KEY = "seongbul_v2_8_vows";

  function loadVowRecords() {
    const def = {};
    const list = (BES.CONFIG && BES.CONFIG.HIDDEN_VOWS) || [];
    for (let i = 0; i < list.length; i++) {
      def[list[i].id] = { bestStage: 0, awakenedCount: 0 };
    }
    try {
      const raw = localStorage.getItem(VOWS_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      if (!p || typeof p !== "object") return def;
      for (let i = 0; i < list.length; i++) {
        const id = list[i].id;
        const item = p[id];
        if (item && typeof item === "object") {
          def[id] = {
            bestStage: Math.max(0, Number(item.bestStage) || 0),
            awakenedCount: Math.max(0, Number(item.awakenedCount) || 0)
          };
        }
      }
      return def;
    } catch (_) { return def; }
  }
  function saveVowRecords(vr) {
    try { localStorage.setItem(VOWS_KEY, JSON.stringify(vr)); } catch (_) {}
  }
  function createRunVows() {
    const out = {};
    const list = (BES.CONFIG && BES.CONFIG.HIDDEN_VOWS) || [];
    for (let i = 0; i < list.length; i++) {
      out[list[i].id] = { intact: true, awakened: false, maxIntactStage: 0, brokenAtStage: 0 };
    }
    return out;
  }
  function commitVowStageRecord(vowId, stageNum, newlyAwakened) {
    const vr = loadVowRecords();
    const cur = vr[vowId] || { bestStage: 0, awakenedCount: 0 };
    const prevBest = cur.bestStage || 0;
    const isNewBest = stageNum > prevBest;
    if (isNewBest) cur.bestStage = stageNum;
    if (newlyAwakened) cur.awakenedCount = (cur.awakenedCount || 0) + 1;
    vr[vowId] = cur;
    saveVowRecords(vr);
    return { prevBest: prevBest, bestStage: cur.bestStage, isNewBest: isNewBest, awakenedCount: cur.awakenedCount };
  }

  function loadCodex() {
    const def = { hostages: {}, relics: {}, passives: {}, titles: {}, equips: {} };
    try {
      const raw = localStorage.getItem(CODEX_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      return {
        hostages: (p && p.hostages) || {},
        relics: (p && p.relics) || {},
        passives: (p && p.passives) || {},
        titles: (p && p.titles) || {},
        equips: (p && p.equips) || {}
      };
    } catch (_) { return def; }
  }
  function saveCodex(cx) {
    try { localStorage.setItem(CODEX_KEY, JSON.stringify(cx)); } catch (_) {}
  }
  function recordCodexHostage(typeId) {
    if (!typeId) return;
    const cx = loadCodex();
    cx.hostages[typeId] = (cx.hostages[typeId] || 0) + 1;
    saveCodex(cx);
  }
  function recordCodexRelic(id, rank) {
    if (!id) return;
    const cx = loadCodex();
    cx.relics[id] = Math.max(cx.relics[id] || 0, rank || 1);
    saveCodex(cx);
  }
  function recordCodexPassive(id) {
    if (!id) return;
    const cx = loadCodex();
    cx.passives[id] = true;
    saveCodex(cx);
  }
  function recordCodexTitles(titlesArr) {
    if (!Array.isArray(titlesArr) || titlesArr.length === 0) return;
    const cx = loadCodex();
    titlesArr.forEach(function (t) { if (t) cx.titles[t] = true; });
    saveCodex(cx);
  }
  function recordCodexEquip(equipId, enhanceLv) {
    if (!equipId) return;
    const lv = Math.max(0, Number(enhanceLv) || 0);
    const cx = loadCodex();
    const prev = (typeof cx.equips[equipId] === "number") ? cx.equips[equipId] : -1;
    if (lv > prev) {
      cx.equips[equipId] = lv;
      saveCodex(cx);
    }
  }

  const KEY_PRESETS = {
    arcade: {
      label: "아케이드 기본",
      binds: {
        dash: "Space", talisman: "KeyE", tacticalF: "KeyF",
        skillQ: "KeyQ", consumable: "KeyC", reload: "KeyR", swapWeapon: "KeyV",
        moveUp: "KeyW", moveDown: "KeyS", moveLeft: "KeyA", moveRight: "KeyD"
      }
    },
    pinky: {
      label: "새끼손가락 무빙형",
      binds: {
        dash: "Space", talisman: "KeyC", tacticalF: "Tab",
        skillQ: "KeyR", consumable: "KeyZ", reload: "ShiftLeft",
        moveUp: "KeyW", moveDown: "KeyS", moveLeft: "KeyA", moveRight: "KeyD"
      }
    },
    arrows: {
      label: "방향키·Z/X/C형",
      binds: {
        dash: "KeyC", talisman: "KeyX", tacticalF: "KeyV",
        skillQ: "KeyB", consumable: "KeyZ", reload: "ShiftLeft",
        moveUp: "ArrowUp", moveDown: "ArrowDown", moveLeft: "ArrowLeft", moveRight: "ArrowRight"
      }
    }
  };

  function defaultClassRec() {
    return { bestScore: 0, bestCleared: 0, bestReach: 0, runs: 0 };
  }

  function loadRecords() {
    const def = {
      bestScore: 0, bestCleared: 0, bestReach: 0, fastestStage1: null, totalRuns: 0,
      byClass: { warrior: defaultClassRec(), gunner: defaultClassRec(), monk: defaultClassRec() }
    };
    try {
      const raw = localStorage.getItem(RECORD_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      const bc = p.byClass || {};
      return {
        bestScore: Number(p.bestScore) || 0,
        bestCleared: Number(p.bestCleared) || 0,
        bestReach: Number(p.bestReach) || 0,
        fastestStage1: (typeof p.fastestStage1 === "number" && p.fastestStage1 > 0) ? p.fastestStage1 : null,
        totalRuns: Number(p.totalRuns) || 0,
        byClass: {
          warrior: Object.assign(defaultClassRec(), bc.warrior || {}),
          gunner: Object.assign(defaultClassRec(), bc.gunner || {}),
          monk: Object.assign(defaultClassRec(), bc.monk || {})
        }
      };
    } catch (_) { return def; }
  }

  function saveRunRecord(summary) {
    const rec = loadRecords();
    const isNewBest = (summary.score > rec.bestScore) || (summary.cleared > rec.bestCleared);
    rec.totalRuns += 1;
    if (summary.score > rec.bestScore) rec.bestScore = summary.score;
    if (summary.cleared > rec.bestCleared) rec.bestCleared = summary.cleared;
    if (summary.reach > rec.bestReach) rec.bestReach = summary.reach;
    if (summary.stage1Time && (rec.fastestStage1 === null || summary.stage1Time < rec.fastestStage1)) {
      rec.fastestStage1 = Number(summary.stage1Time.toFixed(1));
    }
    const cid = (summary.classId === "gunner" || summary.classId === "monk") ? summary.classId : "warrior";
    const cr = rec.byClass[cid] || defaultClassRec();
    cr.runs += 1;
    if (summary.score > cr.bestScore) cr.bestScore = summary.score;
    if (summary.cleared > cr.bestCleared) cr.bestCleared = summary.cleared;
    if (summary.reach > cr.bestReach) cr.bestReach = summary.reach;
    rec.byClass[cid] = cr;

    try { localStorage.setItem(RECORD_KEY, JSON.stringify(rec)); } catch (_) {}
    return { record: rec, isNewBest: isNewBest };
  }

  function loadHof() {
    try {
      const raw = localStorage.getItem(HOF_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.slice(0, 5) : [];
    } catch (_) { return []; }
  }

  function isHofEligible(score) {
    if (score <= 0) return false;
    if (BES.CONFIG && BES.CONFIG.HOF_API_URL) return true;
    const hof = loadHof();
    if (hof.length < 5) return true;
    return score > (hof[hof.length - 1].score || 0);
  }

  async function fetchOnlineHof() {
    const url = BES.CONFIG && BES.CONFIG.HOF_API_URL;
    if (!url) return { ok: false, records: loadHof(), offline: true };
    try {
      const resp = await fetch(url + "?t=" + Date.now(), { method: "GET", cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      if (data && data.ok && Array.isArray(data.records)) {
        try { localStorage.setItem("bes_online_hof_cache_v1", JSON.stringify(data.records.slice(0, 30))); } catch (_) {}
        return { ok: true, records: data.records.slice(0, 30), offline: false };
      }
      throw new Error("Invalid payload");
    } catch (err) {
      let cached = [];
      try { cached = JSON.parse(localStorage.getItem("bes_online_hof_cache_v1") || "[]"); } catch (_) {}
      return { ok: false, records: cached.length ? cached : loadHof(), offline: true, error: String(err) };
    }
  }

  async function submitOnlineHof(entry) {
    const url = BES.CONFIG && BES.CONFIG.HOF_API_URL;
    if (!url) return { ok: false, offline: true };
    try {
      const baseNm = String(entry.name || "무명 퇴마사").trim().replace(/^📱/, "").slice(0, entry.isMobile ? 9 : 10) || "무명 퇴마사";
      const payload = {
        date: new Date().toISOString().slice(0, 10),
        name: entry.isMobile ? ("📱" + baseNm) : baseNm,
        classId: (entry.classId === "gunner" || entry.classId === "monk") ? entry.classId : "warrior",
        score: Math.max(0, Math.round(Number(entry.score) || 0)),
        cleared: Math.max(0, Math.round(Number(entry.cleared) || 0)),
        reach: Math.max(1, Math.round(Number(entry.reach) || 1)),
        partySize: Math.max(1, Math.min(5, Math.round(Number(entry.partySize) || 1))),
        isDaily: !!entry.isDaily,
        isMobile: !!entry.isMobile
      };
      // text/plain 헤더 사용으로 Google Apps Script CORS preflight 회피
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      if (data && data.ok && Array.isArray(data.records)) {
        try { localStorage.setItem("bes_online_hof_cache_v1", JSON.stringify(data.records.slice(0, 30))); } catch (_) {}
        return { ok: true, records: data.records.slice(0, 30), offline: false };
      }
      return { ok: true, records: null, offline: false };
    } catch (err) {
      return { ok: false, offline: true, error: String(err) };
    }
  }

  function addHofEntry(entry) {
    const hof = loadHof();
    const cleanName = String(entry.name || "무명 퇴마사").trim().slice(0, 10) || "무명 퇴마사";
    hof.push({
      name: cleanName,
      classId: (entry.classId === "gunner" || entry.classId === "monk") ? entry.classId : "warrior",
      score: Number(entry.score) || 0,
      cleared: Number(entry.cleared) || 0,
      reach: Number(entry.reach) || 1,
      isDaily: !!entry.isDaily,
      isMobile: !!entry.isMobile,
      title: String(entry.title || "").trim().slice(0, 14),
      date: new Date().toISOString().slice(0, 10)
    });
    hof.sort(function (a, b) { return b.score - a.score; });
    const top5 = hof.slice(0, 5);
    try { localStorage.setItem(HOF_KEY, JSON.stringify(top5)); } catch (_) {}
    return top5;
  }

  function loadSettings() {
    const def = {
      muted: false,
      bgmEnabled: true,
      bgmVol: 0.80,
      sfxVol: 0.85,
      smartAim: true,
      hudMini: false,
      defaultClass: "warrior",
      defaultParty: 1,
      defaultBeasts: { suzaku: true, genbu: false, seiryu: false },
      lastPlayerName: "",
      lobbyNick: ""
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      const presetId = (p.keyPreset && KEY_PRESETS[p.keyPreset]) ? p.keyPreset : "arcade";
      const baseBinds = Object.assign({}, KEY_PRESETS[presetId].binds);
      return {
        muted: !!p.muted,
        bgmEnabled: p.bgmEnabled !== false,
        bgmVol: typeof p.bgmVol === "number" ? Math.max(0, Math.min(1, p.bgmVol)) : 0.80,
        sfxVol: typeof p.sfxVol === "number" ? Math.max(0, Math.min(1, p.sfxVol)) : 0.85,
        smartAim: p.smartAim !== false,
        hudMini: !!p.hudMini,
        defaultClass: (p.defaultClass === "gunner" || p.defaultClass === "monk") ? p.defaultClass : "warrior",
        defaultParty: Math.max(1, Math.min(5, Number(p.defaultParty) || 1)),
        defaultBeasts: Object.assign({ suzaku: true, genbu: false, seiryu: false }, p.defaultBeasts || {}),
        lastPlayerName: String(p.lastPlayerName || "").slice(0, 10),
        lobbyNick: String(p.lobbyNick || "").slice(0, 10),
        keyPreset: presetId,
        keybindings: Object.assign(baseBinds, p.keybindings || {})
      };
    } catch (_) { return def; }
  }

  function saveSettings(s) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (_) {}
  }

  function exportBackupJson() {
    const payload = {
      app: "seongbul",
      version: BES.CONFIG.VERSION,
      exportedAt: new Date().toISOString(),
      records: loadRecords(),
      hof: loadHof(),
      settings: loadSettings(),
      codex: loadCodex(),
      vows: loadVowRecords()
    };
    return JSON.stringify(payload, null, 2);
  }

  function importBackupJson(jsonStr) {
    const data = JSON.parse(jsonStr);
    if (!data || data.app !== "seongbul") throw new Error("올바른 성불시켜드립니다 백업 파일이 아닙니다.");
    if (data.records) localStorage.setItem(RECORD_KEY, JSON.stringify(data.records));
    if (Array.isArray(data.hof)) localStorage.setItem(HOF_KEY, JSON.stringify(data.hof.slice(0, 5)));
    if (data.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(data.settings));
    if (data.codex) localStorage.setItem(CODEX_KEY, JSON.stringify(data.codex));
    if (data.vows) localStorage.setItem(VOWS_KEY, JSON.stringify(data.vows));
    return { records: loadRecords(), hof: loadHof(), settings: loadSettings(), codex: loadCodex(), vows: loadVowRecords() };
  }

  // v1.2.0 출정 칭호 판별기 (명예의 전당 배지 연동)
  function evaluateRunTitles(state) {
    const st = state.stats || {};
    const titles = [];
    const vowDefs = (BES.CONFIG && BES.CONFIG.HIDDEN_VOWS) || [];
    if (state.vows) {
      for (let vi = 0; vi < vowDefs.length; vi++) {
        const vd = vowDefs[vi];
        if (state.vows[vd.id] && state.vows[vd.id].awakened) {
          titles.push(vd.titleName);
        }
      }
    }
    if (state.clearedStages >= 3 && (st.totalDeaths || 0) === 0) titles.push("불멸의 퇴마사");
    if (state.clearedStages >= 1 && (st.totalKarma || 0) === 0) titles.push("무오폭 성자");
    if ((st.totalParries || 0) >= 5) titles.push("검기 달인");
    if ((st.totalBackstabs || 0) >= 5) titles.push("급소 도사");
    if ((st.totalCloseDodges || 0) >= 8) titles.push("신출귀몰");
    if ((st.totalLuckyExorcised || 0) >= 1) titles.push("황금 복동이");
    if (state.player && (state.player.feverCount || 0) >= 2) titles.push("신명 강림");
    if (state.clearedStages >= 5) titles.push("전각 정화자");
    const primary = titles.length > 0 ? titles[0] : (state.clearedStages >= 1 ? "밤숲의 퇴마사" : "수습 퇴마사");
    return { primary: primary, all: titles };
  }

  return {
    on: on,
    off: off,
    emit: emit,
    getRelicRank: getRelicRank,
    hasPassive: hasPassive,
    getActiveSynergies: getActiveSynergies,
    hasSynergy: hasSynergy,
    computePlayerStats: computePlayerStats,
    generateRewardChoices: generateRewardChoices,
    evaluateRunTitles: evaluateRunTitles,
    loadRecords: loadRecords,
    saveRunRecord: saveRunRecord,
    loadHof: loadHof,
    isHofEligible: isHofEligible,
    addHofEntry: addHofEntry,
    fetchOnlineHof: fetchOnlineHof,
    submitOnlineHof: submitOnlineHof,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
    exportBackupJson: exportBackupJson,
    importBackupJson: importBackupJson,
    loadCodex: loadCodex,
    recordCodexHostage: recordCodexHostage,
    recordCodexRelic: recordCodexRelic,
    recordCodexPassive: recordCodexPassive,
    recordCodexTitles: recordCodexTitles,
    recordCodexEquip: recordCodexEquip,
    loadVowRecords: loadVowRecords,
    saveVowRecords: saveVowRecords,
    createRunVows: createRunVows,
    commitVowStageRecord: commitVowStageRecord,
    KEY_PRESETS: KEY_PRESETS
  };
})();
