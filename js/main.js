/* =========================================================
   main.js — 성불시켜드립니다 v1.0 메인 루프
   10분+1분 이중 타이머 · 팩토리얼 업보 · 대시 입장 선공의 기세 · 지능형 AI · 3택 1 유물/패시브 · 소모품
   ========================================================= */
window.BES = window.BES || {};

(function () {
  const C = BES.CONFIG;

  const stageEl = document.getElementById("stage");
  const canvasEl = document.getElementById("game-canvas");
  const ctx = canvasEl.getContext("2d");
  const hudTop = document.getElementById("hud-top");
  const hudBottom = document.getElementById("hud-bottom");
  const touchLayer = document.getElementById("touch-layer");
  const screenTitle = document.getElementById("screen-title");
  const screenOpening = document.getElementById("screen-opening");
  const modalShop = document.getElementById("modal-shop");
  const modalBriefing = document.getElementById("modal-briefing");
  const modalPause = document.getElementById("modal-pause");
  const modalGameOver = document.getElementById("modal-gameover");
  const portraitGuard = document.getElementById("portrait-guard");
  const bannerToast = document.getElementById("banner-toast");
  const bossCutin = document.getElementById("boss-cutin");
  const conceptScroll = document.getElementById("concept-scroll");
  const hiddenScroll = document.getElementById("hidden-scroll");
  const portraitCanvas = document.getElementById("portrait-canvas");
  const portraitFrame = document.getElementById("portrait-frame");
  const portraitStateTag = document.getElementById("portrait-state-tag");

  let selectedClass = "warrior";
  let selectedDiff = "normal";
  let dailyChallengeOn = false;
  let mobileModeOn = !!(BES.Input && BES.Input.isTouchDevice && BES.Input.isTouchDevice());
  let selectedPartySize = 1;
  let selectedMutator = "none";
  let listeningAction = null;
  const selectedBeasts = { suzaku: true, genbu: false, seiryu: false };
  let guardDismissed = false;

  const state = {
    mode: "title",      // title | playing | shop | briefing | paused | gameover
    scene: "outdoor",   // outdoor | entering | indoor
    enterAnim: 0,
    enteredViaDash: false,
    purifyAnim: 0,
    bossLootTimer: 0,
    impactFrameTimer: 0,
    zoomPulse: 0,
    chromaTimer: 0,
    chromaStrength: 0,
    classId: "warrior",
    diffId: "normal",
    isMobileMode: false,
    partySize: 1,
    stageNum: 1,
    highestReach: 1,
    clearedStages: 0,
    fastestStage1: null,
    lastConceptId: null,
    lastBossGimmick: null,
    chapterMod: null,
    branchChoices: [],
    branchPickedIdx: 0,
    vows: null,
    vowRunNewBests: {},
    onVowChanged: null,
    coreGuideTimer: 0,
    fieldGuideTimer: 0,
    fieldGuideCoreDone: false,
    fieldGuideHostageDone: false,
    netSfxQueue: [],
    netSfxSeq: 0,
    multiMvpRows: null,
    timerActive: false,
    timeLeft: C.TIME_LIMIT,
    stageTimeLeft: C.STAGE_TIME_LIMIT,
    lastDrumSec: 11,
    stageStartTime: C.TIME_LIMIT,
    timeFreezeTimer: 0,
    hitstop: 0,
    shake: 0,
    combo: 0,
    streak: 0,
    nextEntityId: 1,

    // 10분 판 전체(사망 후에도!) 유지되는 영구 성장 · 유물 · 패시브 · 비전
    upgrades: { atk: 0, def: 0, hp: 0, spd: 0, tech: 0 },
    equip: { weaponOwned: false, weaponLevel: -1, activeWeapon: "default", shieldLevel: -1 },
    relics: {},               // { relicId: rank }
    passives: [],             // [ passiveId, ... ] (최대 3)
    stageExorciseTotals: {},
    unlockedStageBuffs: {},
    hiddenBuffStacks: {},

    // v1.2.0 설정 · 채 정화 보상 (리롤 1회) · 칭호 상태
    settings: BES.Systems.loadSettings(),
    rewardChoices: [],
    rewardPickedIdx: -1,
    rewardRerollUsed: false,
    runTitles: { primary: "수습 퇴마사", all: [] },
    hofRegistered: false,

    isMulti: false,
    multiWaitingShop: false,
    players: [],
    player: null,
    outdoor: null,
    building: null,
    decoy: null,
    bindTraps: [],
    debris: [],
    beasts: [],
    allies: [],
    hostages: [],
    projectiles: [],
    hazards: [],
    drops: [],
    decals: [],
    particles: [],
    afterimages: [],
    beams: [],
    veinPulses: [],
    rings: [],
    ascensions: [],
    summonPortals: [],
    critSparks: [],
    dmgIndicators: [],
    floatTexts: [],

    stats: {
      stageScore: 0, totalScore: 0,
      stageDmgDealt: 0, totalDmgDealt: 0,
      stageDmgTaken: 0, totalDmgTaken: 0,
      stageExorcised: 0, totalExorcised: 0,
      stageDeaths: 0, totalDeaths: 0,
      totalKarma: 0, totalCloseDodges: 0, totalParries: 0,
      totalBackstabs: 0, totalLuckyExorcised: 0, totalBellsRung: 0, bossKills: 0
    },
    onEnterBuilding: handleEnterBuilding,
    onPlayerDeath: handlePlayerDeath,
    onStageClear: handleStageClear,
    onBeastProc: handleBeastProc,
    onHiddenBuffUnlock: handleHiddenBuffUnlock,
    onEquipBanner: showEquipBanner,
    onToast: showToast
  };

  let toastTimer = 0;
  let bossCutinTimer = 0;
  let conceptScrollTimer = 0;
  let hiddenScrollTimer = 0;
  let equipBannerTimer = 0;
  let chipsExpanded = false;
  let currentHofTab = "online";
  let onlineHofCache = null;

  function showEquipBanner(info) {
    const el = document.getElementById("equip-banner");
    if (!el || !info) return;
    const isSh = info.kind === "shield";
    el.classList.toggle("shield-banner", isSh);
    const tagEl = document.getElementById("eb-tag");
    const titEl = document.getElementById("eb-title");
    const dscEl = document.getElementById("eb-desc");
    const lvStr = info.nextLv > 0 ? (" +" + info.nextLv) : "";
    if (tagEl) {
      if (info.isUpgrade) {
        const pStr = info.prevLv > 0 ? ("+" + info.prevLv) : "기본";
        tagEl.textContent = "⬆ 장비 강화 성공! (" + pStr + " → +" + info.nextLv + ")";
      } else {
        tagEl.textContent = isSh ? "✨ 방패 획득! 자동 장착 완료 ✨" : "✨ 전용 무기 획득! 자동 장착 완료 ✨";
      }
    }
    if (titEl) {
      titEl.textContent = (info.icon || (isSh ? "🛡" : "⚔")) + " " + info.name + lvStr;
      titEl.style.color = info.color || "#ffffff";
    }
    if (dscEl) dscEl.textContent = info.desc || "";
    el.classList.remove("hidden");
    equipBannerTimer = 2.6;
  }

  function getStageTimeLimit() {
    const d = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    return d.stageTimeLimit || C.STAGE_TIME_LIMIT;
  }

  function showBossCutin(b) {
    if (!bossCutin || !b || !b.bossGimmick) return;
    let title = "보스 전각";
    let desc = "강력한 저주가 서린 전각입니다.";
    if (b.bossGimmick === "seal_pillars") {
      title = "🔮 봉인 기둥의 사당";
      desc = "보라색 봉인 기둥을 먼저 파괴해 악령핵 결계를 깨뜨리고 십자 저주파를 피하라!";
    } else if (b.bossGimmick === "moving_core") {
      title = "🌀 유랑하는 악령핵";
      desc = "11초마다 전이하는 악령핵을 추적하고 보스 저주파 장판을 회피하라!";
    } else if (b.bossGimmick === "mirror_room") {
      title = "🪞 거울의 방";
      desc = "환영 핵을 간파하고 진짜 악령핵을 찾아 정화하라!";
    }
    const subTitleMap = {
      rotating_mirror: " + 🪞 회전 요경",
      seal_pillars: " + 🔮 보조 봉인 기둥",
      pillar_beams: " + ⚡ 기둥 저주 광선"
    };
    if (b.bossSubGimmick && subTitleMap[b.bossSubGimmick]) {
      title += subTitleMap[b.bossSubGimmick];
      desc += " (6채+ 복합 기믹 활성화!)";
    }
    document.getElementById("bc-sub").textContent = "제 " + b.stageNum + " 채 보스 전각 · " + (state.diffId === "hard" ? "어려움" : "보통");
    document.getElementById("bc-title").textContent = title;
    document.getElementById("bc-desc").textContent = desc;
    bossCutin.classList.remove("hidden");
    bossCutinTimer = 2.4;
    if (BES.Audio.bossCutin) BES.Audio.bossCutin();
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const rem = s - m * 60;
    const mm = m < 10 ? "0" + m : "" + m;
    const ss = rem < 10 ? "0" + rem.toFixed(1) : rem.toFixed(1);
    return mm + ":" + ss;
  }

  function showToast(msg) {
    bannerToast.textContent = msg;
    bannerToast.classList.remove("hidden");
    toastTimer = 2.6;
  }

  function showConceptScroll(stageSpec) {
    const con = stageSpec.concept;
    const lvTag = stageSpec.entryLvAdd > 0
      ? (" · 입장 " + stageSpec.entryLevel + "단 보정 · AI " + stageSpec.aiTier + "단")
      : (" · 1채 기준선 · AI 1단");
    document.getElementById("cs-stage").textContent = stageSpec.name + lvTag;
    document.getElementById("cs-title").textContent = "저주 속성: " + con.name;
    document.getElementById("cs-title").style.color = con.accent;
    document.getElementById("cs-desc").textContent = con.desc;
    conceptScroll.classList.remove("hidden");
    conceptScrollTimer = 3.2;
  }

  function handleHiddenBuffUnlock(buff, stageNum, stacks) {
    document.getElementById("hs-sub").textContent = "제 " + stageNum + " 채 숨겨진 성불 조건 달성 (5분 종료까지 유지)";
    document.getElementById("hs-title").textContent = buff.icon + " " + buff.name + (stacks > 1 ? (" (" + stacks + "중첩)") : "");
    document.getElementById("hs-title").style.color = buff.color;
    document.getElementById("hs-desc").textContent = buff.desc;
    hiddenScroll.classList.remove("hidden");
    hiddenScrollTimer = 3.6;
    renderLoadoutAndHiddenChips();
  }

  function renderLoadoutAndHiddenChips() {
    const bar = document.getElementById("hud-badges-bar");
    const wrap = document.getElementById("unified-badge-chips");
    if (!bar || !wrap) return;
    wrap.innerHTML = "";
    let cnt = 0;

    // 1) 핵심 상단 고정 칩: 수호 신수 · 시너지 공명 · 오늘의 퇴마 · 구역 분기
    ["suzaku", "genbu", "seiryu"].forEach(function (id) {
      if (!selectedBeasts[id]) return;
      const cfg = C.BEASTS[id];
      const el = document.createElement("span");
      el.className = "beast-chip " + id;
      el.id = "chip-" + id;
      el.title = "[신수] " + cfg.name + ": " + cfg.desc;
      el.textContent = cfg.name;
      wrap.appendChild(el);
      cnt++;
    });

    const activeSyns = BES.Systems.getActiveSynergies(state.relics, state.passives);
    for (let i = 0; i < activeSyns.length; i++) {
      const sy = activeSyns[i];
      const chip = document.createElement("span");
      chip.className = "synergy-chip";
      chip.style.borderColor = sy.color;
      chip.style.color = sy.color;
      chip.title = "[공명] " + sy.name + ": " + sy.desc;
      chip.textContent = "✦" + sy.name;
      wrap.appendChild(chip);
      cnt++;
    }

    // v2.8.9 4대 히든 서약 문양 (유지 중 은은하게 표시 · 각성 시 빛나는 배지 · 미각성 파기 시 제거)
    if (state.vows && C.HIDDEN_VOWS) {
      for (let vi = 0; vi < C.HIDDEN_VOWS.length; vi++) {
        const vd = C.HIDDEN_VOWS[vi];
        const rv = state.vows[vd.id];
        if (!rv || (!rv.intact && !rv.awakened)) continue;
        const chip = document.createElement("span");
        chip.className = "vow-chip" + (rv.awakened ? " awakened" : "");
        chip.style.borderColor = vd.color;
        chip.style.color = vd.color;
        if (rv.awakened) {
          const streakStr = rv.intact ? (" " + (rv.maxIntactStage || state.clearedStages) + "채↑") : "";
          chip.textContent = "★" + vd.icon + vd.shortName + streakStr;
          chip.title = "[서약 각성 완료] " + vd.name + ": " + vd.rewardText + (rv.intact ? " (연속 유지 중!)" : " (각성 효과 유지)");
        } else {
          chip.textContent = vd.icon + vd.shortName + " " + Math.min(state.clearedStages || 0, vd.targetStage) + "/" + vd.targetStage;
          chip.title = "[서약 유지 중] " + vd.name + " — " + vd.condText + " → " + vd.rewardText;
        }
        wrap.appendChild(chip);
        cnt++;
      }
    }

    if ((state.streak || 0) >= 2) {
      const stB = BES.Entities.getStreakBonus ? BES.Entities.getStreakBonus(state) : null;
      const sChip = document.createElement("span");
      sChip.className = "synergy-chip";
      sChip.style.borderColor = "#ff6b4a";
      sChip.style.color = "#ff9c7a";
      const pct = stB ? Math.round((stB.scoreMult - 1) * 100) : 0;
      sChip.title = "[노데스 연승 광기] " + state.streak + "연승: 공속·이속·공적 +" + pct + "% (인질도 가속)";
      sChip.textContent = "🔥" + state.streak + "연승 광기";
      wrap.appendChild(sChip);
      cnt++;
    }

    if (state.isMobileMode) {
      const mChip = document.createElement("span");
      mChip.className = "synergy-chip";
      mChip.style.borderColor = "#67d6ff";
      mChip.style.color = "#9be6ff";
      mChip.title = "[모바일 전용 모드] 부적 우선 자동 타겟팅 · 공격 사선 안전 오토 에임 · 자동 장전 · 자석 +25%";
      mChip.textContent = "📱모바일";
      wrap.appendChild(mChip);
      cnt++;
    }

    if (state.isDailyRun && BES.RNG) {
      const dChip = document.createElement("span");
      dChip.className = "synergy-chip";
      dChip.style.borderColor = "#ffe26a";
      dChip.style.color = "#ffe26a";
      dChip.title = "오늘의 퇴마 일일 고정 시드 (" + BES.RNG.getDailyKey() + ")";
      dChip.textContent = "📅" + BES.RNG.getDailyKey().slice(5);
      wrap.appendChild(dChip);
      cnt++;
    }

    if (state.chapterMod && state.chapterMod.remainStages > 0) {
      const cm = state.chapterMod;
      const chip = document.createElement("span");
      chip.className = "synergy-chip";
      chip.style.borderColor = cm.color;
      chip.style.color = cm.color;
      chip.title = "[구역 분기] " + cm.name + " (잔여 " + cm.remainStages + "채): " + cm.shortDesc;
      chip.textContent = cm.icon + "(" + cm.remainStages + ")";
      wrap.appendChild(chip);
      cnt++;
    }

    // 2) 유물 · 패시브 · 숨겨진 비전 (전부 한글+이모지, 6개 초과 시 깔끔 접기/펼치기)
    const minorChips = [];
    for (let i = 0; i < C.RELICS.length; i++) {
      const r = C.RELICS[i];
      const rk = state.relics[r.id] || 0;
      if (rk <= 0) continue;
      minorChips.push({
        cls: "hidden-chip",
        color: r.color,
        title: "[유물] " + r.name + " " + rk + "단: " + r.shortDesc,
        text: r.icon + (rk > 1 ? rk : "")
      });
    }
    for (let i = 0; i < state.passives.length; i++) {
      const pid = state.passives[i];
      const pdef = C.PASSIVES.find(function (x) { return x.id === pid; });
      if (!pdef) continue;
      minorChips.push({
        cls: "hidden-chip passive-chip",
        color: pdef.color,
        title: "[패시브] " + pdef.name + ": " + pdef.shortDesc,
        text: pdef.icon
      });
    }
    for (let i = 0; i < C.HIDDEN_BUFFS.length; i++) {
      const hb = C.HIDDEN_BUFFS[i];
      const st = state.hiddenBuffStacks[hb.id] || 0;
      if (st <= 0) continue;
      minorChips.push({
        cls: "hidden-chip",
        color: hb.color,
        title: "[비전] " + hb.name + ": " + hb.shortDesc,
        text: hb.icon + (st > 1 ? ("×" + st) : "")
      });
    }

    const limit = chipsExpanded ? minorChips.length : 6;
    for (let i = 0; i < Math.min(limit, minorChips.length); i++) {
      const mc = minorChips[i];
      const chip = document.createElement("span");
      chip.className = mc.cls;
      chip.style.borderColor = mc.color;
      chip.style.color = mc.color;
      chip.title = mc.title;
      chip.textContent = mc.text;
      wrap.appendChild(chip);
      cnt++;
    }
    if (minorChips.length > 6) {
      const tBtn = document.createElement("button");
      tBtn.type = "button";
      tBtn.className = "chips-toggle-btn";
      tBtn.title = "단축키 [I] 또는 클릭으로 유물·패시브 전체 펼치기/접기";
      tBtn.textContent = chipsExpanded ? "접기 [I]" : ("+" + (minorChips.length - 6) + " 더보기 [I]");
      tBtn.addEventListener("click", function () {
        chipsExpanded = !chipsExpanded;
        renderLoadoutAndHiddenChips();
      });
      wrap.appendChild(tBtn);
      cnt++;
    }

    if (cnt > 0) bar.classList.remove("hidden");
    else bar.classList.add("hidden");
  }

  function syncDifficultyUI() {
    const rec = BES.Systems.loadRecords();
    const hardBtn = document.getElementById("btn-diff-hard");
    if (hardBtn) {
      hardBtn.classList.add("locked");
      hardBtn.classList.remove("hard-unlocked");
      hardBtn.disabled = true;
      hardBtn.innerHTML = '<strong>🚧 어려움 (업데이트 예정)</strong><small>보통 모드 밸런스 검증 후 개방 예정</small>';
    }
    if (selectedDiff === "hard") selectedDiff = "normal";
    document.querySelectorAll(".diff-select-grid .diff-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-diff") === selectedDiff);
    });
  }

  let currentCodexTab = "hostages";
  function renderCodex(tab) {
    currentCodexTab = tab || currentCodexTab || "hostages";
    const cx = BES.Systems.loadCodex();
    const grid = document.getElementById("codex-grid");
    const progPill = document.getElementById("codex-progress-pill");
    if (!grid) return;

    const hKeys = Object.keys(C.HOSTAGE_TYPES);
    const eqList = [
      { cls: "무사 무기", def: C.EQUIPMENT.warrior.weapon },
      { cls: "무사 방패", def: C.EQUIPMENT.warrior.shield },
      { cls: "포수 무기", def: C.EQUIPMENT.gunner.weapon },
      { cls: "포수 방패", def: C.EQUIPMENT.gunner.shield },
      { cls: "파계승 무기", def: C.EQUIPMENT.monk.weapon },
      { cls: "파계승 방패", def: C.EQUIPMENT.monk.shield }
    ];
    const vowList = C.HIDDEN_VOWS || [];
    const vowRecs = BES.Systems.loadVowRecords ? BES.Systems.loadVowRecords() : {};
    const totalCount = hKeys.length + eqList.length + C.RELICS.length + C.PASSIVES.length + C.CODEX_TITLES.length + vowList.length;
    let foundCount = 0;
    hKeys.forEach(function (k) { if ((cx.hostages[k] || 0) > 0) foundCount++; });
    eqList.forEach(function (it) { if (typeof cx.equips[it.def.id] === "number" && cx.equips[it.def.id] >= 0) foundCount++; });
    C.RELICS.forEach(function (r) { if ((cx.relics[r.id] || 0) > 0) foundCount++; });
    C.PASSIVES.forEach(function (p) { if (cx.passives[p.id]) foundCount++; });
    C.CODEX_TITLES.forEach(function (t) { if (cx.titles[t.name]) foundCount++; });
    vowList.forEach(function (vd) { if (vowRecs[vd.id] && (vowRecs[vd.id].awakenedCount || 0) > 0) foundCount++; });
    if (progPill) {
      progPill.textContent = "수집률 " + Math.round((foundCount / Math.max(1, totalCount)) * 100) + "% (" + foundCount + "/" + totalCount + ")";
    }

    document.querySelectorAll(".codex-tab").forEach(function (tb) {
      tb.classList.toggle("active", tb.getAttribute("data-tab") === currentCodexTab);
    });
    grid.innerHTML = "";

    if (currentCodexTab === "hostages") {
      hKeys.forEach(function (k) {
        const def = C.HOSTAGE_TYPES[k];
        const cnt = cx.hostages[k] || 0;
        const card = document.createElement("div");
        card.className = "codex-card " + (cnt > 0 ? "unlocked" : "locked");
        card.innerHTML =
          '<div class="cx-head"><span class="muted">' + (def.tier ? (def.tier + "단계") : "특수") + '</span><span class="jade-text">' + (cnt > 0 ? ("성불 " + cnt + "회") : "미발견") + '</span></div>' +
          '<div class="cx-name" style="color:' + (cnt > 0 ? def.color : "#7e788a") + '">' + (cnt > 0 ? def.name : "???") + '</div>' +
          '<div class="cx-desc">' + (cnt > 0 ? ("체력 " + def.hp + " · 공 " + def.atk + " · 영혼석 " + def.soulValue + "개") : "전각에서 부적으로 성불시키면 도감에 등록됩니다.") + '</div>';
        grid.appendChild(card);
      });
    } else if (currentCodexTab === "equips") {
      eqList.forEach(function (it) {
        const bestLv = (cx.equips && typeof cx.equips[it.def.id] === "number") ? cx.equips[it.def.id] : -1;
        const unlocked = bestLv >= 0;
        const card = document.createElement("div");
        card.className = "codex-card " + (unlocked ? "unlocked" : "locked");
        card.innerHTML =
          '<div class="cx-head"><span class="gold-text">' + it.cls + '</span><span class="cyan-text">' + (unlocked ? ("최고 +" + bestLv + "강") : "미발견") + '</span></div>' +
          '<div class="codex-equip-row">' +
            '<img class="codex-equip-icon" src="assets/sprites/' + it.def.imgKey + '.png" alt="" />' +
            '<div><div class="cx-name" style="color:' + (unlocked ? it.def.color : "#7e788a") + '">' + (unlocked ? it.def.name : "???") + '</div>' +
            '<div class="cx-desc">' + (unlocked ? it.def.shortDesc : "영혼상점(25석) 구매 또는 보스 전각 드랍으로 등록됩니다.") + '</div></div>' +
          '</div>';
        grid.appendChild(card);
      });
    } else if (currentCodexTab === "gear") {
      C.RELICS.forEach(function (r) {
        const rk = cx.relics[r.id] || 0;
        const card = document.createElement("div");
        card.className = "codex-card " + (rk > 0 ? "unlocked" : "locked");
        card.innerHTML =
          '<div class="cx-head"><span class="gold-text">유물</span><span class="cyan-text">' + (rk > 0 ? ("최고 " + rk + "단") : "미발견") + '</span></div>' +
          '<div class="cx-name" style="color:' + (rk > 0 ? r.color : "#7e788a") + '">' + (rk > 0 ? (r.icon + " " + r.name) : "???") + '</div>' +
          '<div class="cx-desc">' + (rk > 0 ? r.shortDesc : "채 정화 전리품에서 획득하면 등록됩니다.") + '</div>';
        grid.appendChild(card);
      });
      C.PASSIVES.forEach(function (p) {
        const has = !!cx.passives[p.id];
        const tag = p.classOnly ? (p.classOnly === "warrior" ? "무사 각성" : (p.classOnly === "monk" ? "파계승 각성" : "포수 각성")) : "공용 패시브";
        const card = document.createElement("div");
        card.className = "codex-card " + (has ? "unlocked" : "locked");
        card.innerHTML =
          '<div class="cx-head"><span class="jade-text">' + tag + '</span><span class="cyan-text">' + (has ? "획득 완료" : "미발견") + '</span></div>' +
          '<div class="cx-name" style="color:' + (has ? p.color : "#7e788a") + '">' + (has ? (p.icon + " " + p.name) : "???") + '</div>' +
          '<div class="cx-desc">' + (has ? p.shortDesc : "채 정화 전리품에서 획득하면 등록됩니다.") + '</div>';
        grid.appendChild(card);
      });
    } else if (currentCodexTab === "vows") {
      vowList.forEach(function (vd) {
        const vr = vowRecs[vd.id] || { bestStage: 0, awakenedCount: 0 };
        const unlocked = (vr.awakenedCount || 0) > 0;
        const bestSt = vr.bestStage || 0;
        const card = document.createElement("div");
        card.className = "codex-card " + (unlocked ? "unlocked" : "locked");
        card.innerHTML =
          '<div class="cx-head"><span style="color:' + vd.color + '; font-weight:900;">' + vd.icon + ' 히든 서약</span>' +
          '<span class="jade-text">' + (unlocked ? ("★ 각성 " + vr.awakenedCount + "회") : ("목표 " + vd.targetStage + "채")) + '</span></div>' +
          '<div class="cx-name" style="color:' + (unlocked ? vd.color : "#c9c4d6") + '">' + vd.name + '</div>' +
          '<div class="cx-desc">조건: ' + vd.condText + '<br>각성 보상: ' + vd.rewardText + '</div>' +
          '<div class="vow-codex-best">🏆 최고 연속 도달: ' + (bestSt > 0 ? (bestSt + "채 유지") : "기록 없음") + '</div>';
        grid.appendChild(card);
      });
    } else {
      C.CODEX_TITLES.forEach(function (t) {
        const has = !!cx.titles[t.name];
        const card = document.createElement("div");
        card.className = "codex-card " + (has ? "unlocked" : "locked");
        card.innerHTML =
          '<div class="cx-head"><span class="gold-text">칭호</span><span class="jade-text">' + (has ? "🏅 달성" : "미달성") + '</span></div>' +
          '<div class="cx-name" style="color:' + (has ? "#ffe26a" : "#7e788a") + '">' + (has ? t.name : "???") + '</div>' +
          '<div class="cx-desc">' + t.desc + '</div>';
        grid.appendChild(card);
      });
    }
  }

  function openCodexModal() {
    BES.Audio.uiClick();
    renderCodex(currentCodexTab);
    document.getElementById("modal-codex").classList.remove("hidden");
  }

  function renderBestRecordsOnTitle() {
    syncDifficultyUI();
    const rec = BES.Systems.loadRecords();
    const el = document.getElementById("title-records-text");
    if (!el) return;
    if (rec.totalRuns <= 0) {
      el.textContent = "아직 출정 기록이 없습니다. 5분 안에 최대한 많은 채를 정화해 보세요!";
    } else {
      const fastStr = rec.fastestStage1 !== null ? (" · 1채 최단 " + formatTime(rec.fastestStage1)) : "";
      el.textContent =
        "최다 정화 " + rec.bestCleared + "채 (최고 제 " + rec.bestReach + " 채) · 최고 공적 " +
        rec.bestScore.toLocaleString() + fastStr;
    }
  }

  function updateViewportScale() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / C.WIDTH, vh / C.HEIGHT);
    stageEl.style.transform = "translate(-50%, -50%) scale(" + scale.toFixed(5) + ")";

    const isPortraitMobile = (vh > vw) && (vw < 900) && (("ontouchstart" in window) || navigator.maxTouchPoints > 0);
    if (isPortraitMobile && !guardDismissed) portraitGuard.classList.remove("hidden");
    else portraitGuard.classList.add("hidden");
  }

  function toggleFullscreen(tryLandscape) {
    const docEl = document.documentElement;
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) {
        docEl.requestFullscreen().then(function () {
          if (tryLandscape && screen.orientation && screen.orientation.lock) {
            screen.orientation.lock("landscape").catch(function () {});
          }
        }).catch(function () {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  function clearCombatArrays() {
    state.allies = [];
    state.hostages = [];
    state.projectiles = [];
    state.hazards = [];
    state.drops = [];
    state.decals = [];
    state.debris = [];
    state.bindTraps = [];
    state.decoy = null;
    state.particles = [];
    state.afterimages = [];
    state.beams = [];
    state.veinPulses = [];
    state.rings = [];
    state.ascensions = [];
    state.summonPortals = [];
    state.critSparks = [];
    state.dmgIndicators = [];
    state.floatTexts = [];
  }

  function setupBeastsForIndoor(building) {
    state.beasts = [];
    ["suzaku", "genbu", "seiryu"].forEach(function (id) {
      if (!selectedBeasts[id]) return;
      const cfg = C.BEASTS[id];
      const pos = building.beastPositions[cfg.anchor] || { x: building.arena.left + 120, y: building.arena.top + 100 };
      state.beasts.push({
        id: id, x: pos.x, y: pos.y,
        timer: cfg.interval * (0.6 + Math.random() * 0.4),
        bob: Math.random() * 6.28,
        procGlow: 0
      });
    });
    renderLoadoutAndHiddenChips();
  }

  function getAwakenedVowsMap() {
    const out = {};
    if (state.vows && C.HIDDEN_VOWS) {
      for (let i = 0; i < C.HIDDEN_VOWS.length; i++) {
        const id = C.HIDDEN_VOWS[i].id;
        if (state.vows[id] && state.vows[id].awakened) out[id] = true;
      }
    }
    return out;
  }

  function evaluateVowsOnStageClear(clearedStageNum) {
    if (!state.vows || !C.HIDDEN_VOWS || !state.player) return [];
    const newlyAwakenedList = [];
    const newBestList = [];
    let anyAwakened = false;

    for (let i = 0; i < C.HIDDEN_VOWS.length; i++) {
      const vd = C.HIDDEN_VOWS[i];
      const rv = state.vows[vd.id];
      if (!rv || !rv.intact) continue;

      rv.maxIntactStage = Math.max(rv.maxIntactStage || 0, clearedStageNum);
      const willAwaken = (!rv.awakened && clearedStageNum >= vd.targetStage);
      if (willAwaken) {
        rv.awakened = true;
        anyAwakened = true;
        if (!state.player.awakenedVows) state.player.awakenedVows = {};
        state.player.awakenedVows[vd.id] = true;

        let extraMsg = "";
        if (vd.id === "no_spend") {
          const curStones = state.player.soulStones || 0;
          const interest = Math.max(1, Math.floor(curStones * 0.5));
          state.player.soulStones = curStones + interest;
          extraMsg = " (이자 +" + interest + "석 지급!)";
        } else if (vd.id === "no_talisman") {
          state.player.talismans = (state.player.talismans || 0) + 4;
          extraMsg = " (부적 +4장 획득!)";
        }
        if (BES.Systems && BES.Systems.recordCodexTitles) {
          BES.Systems.recordCodexTitles([vd.titleName]);
        }
        newlyAwakenedList.push({ def: vd, extraMsg: extraMsg });
      }

      if (BES.Systems && BES.Systems.commitVowStageRecord) {
        const recRes = BES.Systems.commitVowStageRecord(vd.id, rv.maxIntactStage, willAwaken);
        if (recRes && recRes.isNewBest) {
          const prevRecorded = state.vowRunNewBests[vd.id];
          state.vowRunNewBests[vd.id] = {
            id: vd.id,
            name: vd.name,
            icon: vd.icon,
            prevBest: prevRecorded ? prevRecorded.prevBest : recRes.prevBest,
            newBest: rv.maxIntactStage
          };
          newBestList.push(state.vowRunNewBests[vd.id]);
        }
      }
    }

    if (anyAwakened) {
      BES.Entities.recalcPlayerStats(state.player, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
      if (BES.Audio && BES.Audio.vowAwaken) BES.Audio.vowAwaken();
      const names = newlyAwakenedList.map(function (it) { return it.def.icon + it.def.name; }).join(", ");
      showToast("✨ 히든 서약 각성! [" + names + "] — 보상 즉시 적용!");
    } else if (newBestList.length > 0) {
      const topNb = newBestList[0];
      showToast("🏆 서약 신기록! [" + topNb.icon + topNb.name + "] 연속 " + topNb.newBest + "채 돌파!");
    }

    renderLoadoutAndHiddenChips();
    return newlyAwakenedList;
  }

  function renderBriefingVowBanner(newlyAwakenedList) {
    const el = document.getElementById("br-vow-banner");
    if (!el) return;
    if (!newlyAwakenedList || newlyAwakenedList.length === 0) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    el.innerHTML = newlyAwakenedList.map(function (it) {
      return '<div>✨ <strong>히든 서약 각성 — ' + it.def.icon + ' ' + it.def.name + '</strong>: ' + it.def.rewardText + (it.extraMsg || "") + '</div>';
    }).join("");
    el.classList.remove("hidden");
  }

  function enterOutdoorStage(stageNum, keepProgress, bannerMsg, fastSpawn) {
    state.stageNum = stageNum;
    if (stageNum > state.highestReach) state.highestReach = stageNum;
    state.scene = "outdoor";
    state.enterAnim = 0;
    state.enteredViaDash = false;
    state.purifyAnim = 0;
    state.impactFrameTimer = 0;
    state.stageTimeLeft = getStageTimeLimit();
    state.lastDrumSec = 11;
    state.building = null;
    state.outdoor = BES.MapBuilder.createOutdoorMap(stageNum, state.partySize);
    clearCombatArrays();
    BES.Camera.reset(C.WIDTH, C.HEIGHT, C.WIDTH / 2, C.HEIGHT / 2);

    state.bossLootTimer = 0;
    const kpOut = keepProgress ? Object.assign({}, keepProgress, { awakenedVows: getAwakenedVowsMap() }) : { awakenedVows: getAwakenedVowsMap() };
    state.player = BES.Entities.createPlayer(
      state.classId,
      state.diffId,
      state.upgrades,
      keepProgress ? kpOut : null,
      state.hiddenBuffStacks,
      state.relics,
      state.passives,
      state.equip
    );
    state.player.awakenedVows = getAwakenedVowsMap();
    BES.Entities.recalcPlayerStats(state.player, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
    const sp = fastSpawn ? state.outdoor.fastSpawnPos : state.outdoor.spawnPos;
    state.player.x = sp.x;
    state.player.y = sp.y;
    state.player.aimAngle = -Math.PI / 2;

    const vReload = document.getElementById("vbtn-reload");
    if (state.classId === "gunner") vReload.classList.remove("hidden");
    else vReload.classList.add("hidden");

    const vTac = document.getElementById("vbtn-tac");
    if (vTac) vTac.innerHTML = (state.classId === "warrior" ? "칼등" : "짚인형") + "<br><small>F</small>";

    renderLoadoutAndHiddenChips();
    showToast(bannerMsg || ("제 " + stageNum + " 채 앞 노지 — 대시로 정문에 뛰어들면 선공의 기세 발동!"));
  }

  function enterIndoorDirect(stageNum, keepProgress, bannerMsg) {
    state.stageNum = stageNum;
    if (stageNum > state.highestReach) state.highestReach = stageNum;
    state.outdoor = BES.MapBuilder.createOutdoorMap(stageNum, state.partySize);
    state.bossLootTimer = 0;
    const kpIn = keepProgress ? Object.assign({}, keepProgress, { awakenedVows: getAwakenedVowsMap() }) : null;
    state.player = BES.Entities.createPlayer(
      state.classId, state.diffId, state.upgrades, kpIn,
      state.hiddenBuffStacks, state.relics, state.passives, state.equip
    );
    state.player.awakenedVows = getAwakenedVowsMap();
    BES.Entities.recalcPlayerStats(state.player, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
    const vReload = document.getElementById("vbtn-reload");
    if (state.classId === "gunner") vReload.classList.remove("hidden");
    else vReload.classList.add("hidden");
    const vTac = document.getElementById("vbtn-tac");
    if (vTac) vTac.innerHTML = (state.classId === "warrior" ? "칼등" : "짚인형") + "<br><small>F</small>";

    state.enteredViaDash = true; // 초고속 돌입 시 선공의 기세(3초 이속 +20%) 기본 부여!
    BES.Audio.doorOpen();
    finishEnterIndoor();
    if (bannerMsg) showToast(bannerMsg);
  }

  function handleEnterBuilding(viaDash) {
    if (state.scene !== "outdoor") return;
    state.scene = "entering";
    state.enterAnim = 0;
    state.enteredViaDash = !!viaDash;
    BES.Audio.doorOpen();
  }

  function pickRandomConceptId() {
    const ids = C.CONCEPT_IDS;
    if (BES.RNG && BES.RNG.isDaily()) BES.RNG.reseed("CONCEPT_" + (state.stageNum || 1));
    const rFn = (BES.RNG && BES.RNG.isDaily()) ? BES.RNG.next : Math.random;
    let picked = ids[Math.floor(rFn() * ids.length)];
    if (picked === state.lastConceptId && ids.length > 1) {
      picked = ids[Math.floor(rFn() * ids.length)];
    }
    state.lastConceptId = picked;
    return picked;
  }

  function finishEnterIndoor() {
    const conceptId = pickRandomConceptId();
    const diffCfg = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const stageSpec = C.getStageSpec(state.stageNum, state.partySize, conceptId, state.player.level);
    stageSpec.scoreMult = diffCfg.scoreMult || 1.0;

    state.building = BES.MapBuilder.createIndoorBuilding(stageSpec, diffCfg, {
      lastBossGimmick: state.lastBossGimmick,
      chapterMod: state.chapterMod
    });
    if (state.building.bossGimmick) state.lastBossGimmick = state.building.bossGimmick;
    BES.AI.buildGrid(state.building);
    state.scene = "indoor";
    state.purifyAnim = 0;
    clearCombatArrays();

    const p = state.player;
    if (state.stageNum === 1 && selectedMutator && selectedMutator !== "none") {
      if (selectedMutator === "charm2") p.talismans += 2;
      else if (selectedMutator === "soul3") p.soulStones += 3;
      else if (selectedMutator === "glass") { p.spd = Math.round(p.spd * 1.15); p.hp = Math.max(1, Math.round(p.hp * 0.8)); }
      selectedMutator = "none";
    }
    if (state.chapterMod && state.chapterMod.id === "tal_rich") {
      p.talismans += 2;
    }
    p.x = state.building.entrySpawnPos.x;
    p.y = state.building.entrySpawnPos.y;
    p.invulnTimer = 1.5;

    // v1.0 핵심 개선: 스테이지 입장 시 대시/공격/전술기 쿨타임 즉시 초기화!
    p.dashCd = 0;
    p.dashTimer = 0;
    p.attackCd = 0;
    p.tacticalCd = 0;

    // 대시로 입장했다면 '선공의 기세' (3초간 이속 +20%) 발동!
    if (state.enteredViaDash) {
      p.vanguardTimer = 3.0;
      BES.Entities.addFloatText(state, p.x, p.y - 42, "선공의 기세! 3초 이속 +20%", "#7cf2c8", true);
      state.rings.push({ x: p.x, y: p.y, r: 10, maxR: 72, color: "#7cf2c8", life: 0.36, maxLife: 0.36 });
    }
    state.enteredViaDash = false;

    BES.Camera.reset(state.building.worldW, state.building.worldH, p.x, p.y);
    BES.AI.updateFlowField(0, p.x, p.y, true);

    state.timerActive = true;
    state.stageTimeLeft = getStageTimeLimit();
    state.lastDrumSec = 11;
    state.stageStartTime = state.timeLeft;

    state.stats.stageScore = 0;
    state.stats.stageDmgDealt = 0;
    state.stats.stageDmgTaken = 0;
    state.stats.stageExorcised = 0;
    state.stats.stageDeaths = 0;

    setupBeastsForIndoor(state.building);

    for (let i = 0; i < stageSpec.initialSpawn; i++) {
      BES.Entities.spawnHostage(state, i === 0 ? "melee1" : null);
    }

    if (BES.Entities.initAnimalSlots) BES.Entities.initAnimalSlots(state);
    state.coreGuideTimer = 1.5;
    if (stageSpec.num === 1) {
      state.fieldGuideTimer = 10.0;
      state.fieldGuideCoreDone = false;
      state.fieldGuideHostageDone = false;
    } else {
      state.fieldGuideTimer = 0;
    }
    BES.Audio.scrollReveal();
    showConceptScroll(stageSpec);
    if (state.building && state.building.bossGimmick) showBossCutin(state.building);
    BES.Systems.emit("onStageEnter", { state: state, building: state.building, stageSpec: stageSpec });
  }

  function startNewRun() {
    BES.Audio.uiClick();
    if (BES.Net && BES.Net.isActive()) BES.Net.disconnect();
    state.isMulti = false;
    state.multiWaitingShop = false;
    state.players = [];
    state.classId = selectedClass;
    state.diffId = selectedDiff;
    state.isDailyRun = !!dailyChallengeOn;
    state.isMobileMode = !!mobileModeOn;
    if (BES.RNG) BES.RNG.initDaily(state.isDailyRun);
    state.partySize = selectedPartySize;
    state.stageNum = 1;
    state.highestReach = 1;
    state.clearedStages = 0;
    state.fastestStage1 = null;
    state.lastConceptId = null;
    state.lastBossGimmick = null;
    state.chapterMod = null;
    state.branchChoices = [];
    state.branchPickedIdx = 0;
    state.netSfxQueue = [];
    state.multiMvpRows = null;
    state.timerActive = false;
    state.timeLeft = C.TIME_LIMIT;
    state.stageTimeLeft = getStageTimeLimit();
    state.lastDrumSec = 11;
    state.timeFreezeTimer = 0;
    state.purifyAnim = 0;
    state.combo = 0;
    state.streak = 0;

    state.upgrades = { atk: 0, def: 0, hp: 0, spd: 0, tech: 0 };
    state.equip = { weaponOwned: false, weaponLevel: -1, activeWeapon: "default", shieldLevel: -1 };
    state.bossLootTimer = 0;
    state.relics = {};
    state.passives = [];
    state.stageExorciseTotals = {};
    state.unlockedStageBuffs = {};
    state.hiddenBuffStacks = {};
    state.vows = BES.Systems.createRunVows();
    state.vowRunNewBests = {};
    state.onVowChanged = function () { renderLoadoutAndHiddenChips(); };

    state.stats = {
      stageScore: 0, totalScore: 0,
      stageDmgDealt: 0, totalDmgDealt: 0,
      stageDmgTaken: 0, totalDmgTaken: 0,
      stageExorcised: 0, totalExorcised: 0,
      stageDeaths: 0, totalDeaths: 0,
      totalKarma: 0, totalCloseDodges: 0, totalParries: 0,
      totalBackstabs: 0, totalLuckyExorcised: 0, totalBellsRung: 0, bossKills: 0
    };

    screenTitle.classList.add("hidden");
    modalShop.classList.add("hidden");
    modalBriefing.classList.add("hidden");
    modalPause.classList.add("hidden");
    modalGameOver.classList.add("hidden");
    conceptScroll.classList.add("hidden");
    hiddenScroll.classList.add("hidden");
    hudTop.classList.remove("hidden");
    hudBottom.classList.remove("hidden");

    enterOutdoorStage(1, null, null, false);
    state.mode = "playing";
  }

  function returnToTitle(fromNetEvent) {
    BES.Audio.uiClick();
    if (BES.Net && BES.Net.isActive()) {
      if (!fromNetEvent && BES.Net.isHost()) BES.Net.sendEndGame();
      BES.Net.disconnect();
    }
    state.isMulti = false;
    state.multiWaitingShop = false;
    state.players = [];
    state.mode = "title";
    state.scene = "outdoor";
    state.timerActive = false;
    state.purifyAnim = 0;
    hudTop.classList.add("hidden");
    hudBottom.classList.add("hidden");
    modalShop.classList.add("hidden");
    modalBriefing.classList.add("hidden");
    modalPause.classList.add("hidden");
    modalGameOver.classList.add("hidden");
    if (modalLobby) modalLobby.classList.add("hidden");
    conceptScroll.classList.add("hidden");
    hiddenScroll.classList.add("hidden");
    screenTitle.classList.remove("hidden");
    state.outdoor = BES.MapBuilder.createOutdoorMap(1, selectedPartySize);
    state.building = null;
    state.player = null;
    clearCombatArrays();
    renderBestRecordsOnTitle();
  }

  // ---------------------------------------------------------
  // 사망 전용 팝업 영혼상점 (B안 가격 1→2→3→4→5 · 10분 시계 계속 흐름!)
  // ---------------------------------------------------------
  function renderShopModal(deathReason) {
    const p = state.player;
    const nextMult = BES.Entities.getDeathExpMult(state.stats.totalDeaths);
    if (deathReason) {
      document.getElementById("shop-title").textContent =
        deathReason === "제한 시간 초과" ? (Math.round(getStageTimeLimit()) + "초 정화 제한 초과 — 영혼상점") : "혼백이 흩어졌습니다 — 영혼상점";
    }
    document.getElementById("shop-souls").textContent = p.soulStones;
    document.getElementById("shop-timer").textContent = formatTime(state.timeLeft);
    document.getElementById("shop-growth-pill").textContent = "성장 ×" + nextMult.toFixed(2).replace(/0$/, "");

    const previewP = { classId: p.classId, level: 1, relics: state.relics, passives: state.passives, equip: state.equip };
    const st = BES.Systems.computePlayerStats(previewP, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
    document.getElementById("shop-stat-preview").textContent =
      "재출격(1단) 예상 능력치 — 체력 " + Math.round(st.maxHp) +
      " · 공격 " + Math.round(st.atk) +
      " · 방어 " + Math.round(st.def) +
      " · 공속 " + st.aspd.toFixed(2) +
      " · 이속 " + Math.round(st.spd) +
      (p.classId === "gunner" ? (" · 탄창 " + Math.round(st.magSize)) : "");

    const grid = document.getElementById("shop-grid");
    grid.innerHTML = "";
    C.SHOP_ITEMS.forEach(function (item) {
      const lv = state.upgrades[item.id] || 0;
      const cost = item.baseCost + lv * item.costStep;
      const btn = document.createElement("button");
      btn.className = "shop-item";
      btn.disabled = p.soulStones < cost;
      btn.innerHTML =
        '<div class="shop-key">[' + item.key + "] " + lv + "단</div>" +
        '<div class="shop-name">' + item.name + "</div>" +
        '<div class="shop-effect">' + item.desc + "</div>" +
        '<div class="shop-cost">영혼석 ' + cost + "개</div>";
      btn.addEventListener("click", function () { buyShopItem(item.id); });
      grid.appendChild(btn);
    });

    // v2.4 직업 전용 무기([6]) / 전용 방패([7]) — 50석 구매 후 +1(20석) / +2(35석) / +3(50석) 직접 강화!
    const respBtn = document.getElementById("btn-shop-respawn");
    if (respBtn) {
      if (state.isMulti && state.multiWaitingShop) {
        const aliveCnt = BES.Entities.getAlivePlayers(state).length;
        const bHpPct = state.building ? Math.round((state.building.hp / Math.max(1, state.building.maxHp)) * 100) : 0;
        respBtn.disabled = true;
        respBtn.textContent = "팀원 정화 대기 중... (생존 " + aliveCnt + "명 · 건물 " + bHpPct + "%)";
      } else if (state.isMulti && !BES.Net.isHost()) {
        respBtn.disabled = true;
        respBtn.textContent = "방장이 1채 재출격을 시작할 때까지 대기 중...";
      } else {
        respBtn.disabled = false;
        respBtn.textContent = "[엔터] 제 1 채 · 1단으로 즉시 재출격";
      }
    }
    const eqGrid = document.getElementById("shop-equip-grid");
    if (eqGrid && C.EQUIPMENT && C.EQUIPMENT[p.classId]) {
      eqGrid.innerHTML = "";
      const eqCls = C.EQUIPMENT[p.classId];
      const baseCost = C.EQUIPMENT.shopCost || 25;
      const enhCosts = C.EQUIPMENT.enhanceCosts || [10, 18, 28, 40, 55];
      const maxEnh = C.EQUIPMENT.maxEnhance || 5;
      [
        { slot: "weapon", key: "6", def: eqCls.weapon, owned: state.equip.weaponOwned, lv: Math.max(0, state.equip.weaponLevel) },
        { slot: "shield", key: "7", def: eqCls.shield, owned: state.equip.shieldLevel >= 0, lv: Math.max(0, state.equip.shieldLevel) }
      ].forEach(function (it) {
        const isMax = it.owned && it.lv >= maxEnh;
        const needCost = !it.owned ? baseCost : (isMax ? 0 : (enhCosts[it.lv] || 55));
        const card = document.createElement("button");
        card.className = "shop-equip-card" + (isMax ? " owned" : "");
        card.disabled = isMax || (p.soulStones < needCost);
        let statusTxt = "구매 " + needCost + "석";
        if (isMax) statusTxt = "★ 최대 강화 (+" + maxEnh + ")";
        else if (it.owned) statusTxt = "+" + (it.lv + 1) + "강 강화 (" + needCost + "석)";
        const nameWithLv = it.def.name + (it.owned ? (" +" + it.lv) : "");
        card.innerHTML =
          '<img class="shop-equip-icon" src="assets/sprites/' + it.def.imgKey + '.png" alt="" />' +
          '<div class="shop-equip-body">' +
            '<div class="shop-equip-top"><span class="gold-text">[' + it.key + '] ' + (it.slot === "weapon" ? "전용 무기" : "전용 방패") + '</span><span class="' + (isMax ? "jade-text" : "cyan-text") + '">' + statusTxt + '</span></div>' +
            '<div class="shop-equip-name" style="color:' + it.def.color + '">' + nameWithLv + '</div>' +
            '<div class="shop-equip-desc">' + it.def.shortDesc + '</div>' +
          '</div>';
        card.addEventListener("click", function () { buyShopEquip(it.slot); });
        eqGrid.appendChild(card);
      });
    }
  }

  function buyShopEquip(slot, fromRemote) {
    if ((!fromRemote && state.mode !== "shop" && !state.multiWaitingShop) || !state.player) return;
    if (!fromRemote && state.isMulti && !BES.Net.isHost()) {
      BES.Net.sendClientAction("shop_equip", { slot: slot });
      BES.Audio.pickup();
      return;
    }
    const p = state.player;
    const eqCls = C.EQUIPMENT && C.EQUIPMENT[p.classId];
    if (!eqCls) return;
    const baseCost = C.EQUIPMENT.shopCost || 25;
    const enhCosts = C.EQUIPMENT.enhanceCosts || [10, 18, 28, 40, 55];
    const maxEnh = C.EQUIPMENT.maxEnhance || 5;
    if (slot === "weapon") {
      if (!state.equip.weaponOwned) {
        if (p.soulStones < baseCost) { BES.Audio.dryFire(); return; }
        p.soulStones -= baseCost;
        BES.Entities.breakRunVow(state, "no_spend");
        state.equip.weaponOwned = true;
        state.equip.weaponLevel = 0;
        state.equip.activeWeapon = "special";
        if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.weapon.id, 0);
        if (BES.Audio.equipDrop) BES.Audio.equipDrop(); else BES.Audio.pickup();
        showToast("★ [" + eqCls.weapon.name + "] 구매 완료! 전투 중 [Tab/V]로 무기 교체 가능");
      } else {
        const curLv = Math.max(0, state.equip.weaponLevel);
        if (curLv >= maxEnh) { BES.Audio.dryFire(); return; }
        const need = enhCosts[curLv] || 55;
        if (p.soulStones < need) { BES.Audio.dryFire(); return; }
        p.soulStones -= need;
        BES.Entities.breakRunVow(state, "no_spend");
        state.equip.weaponLevel = curLv + 1;
        if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.weapon.id, state.equip.weaponLevel);
        if (BES.Audio.equipDrop) BES.Audio.equipDrop(); else BES.Audio.pickup();
        showToast("⚒ [" + eqCls.weapon.name + " +" + state.equip.weaponLevel + "] 강화 성공!");
      }
    } else if (slot === "shield") {
      if (state.equip.shieldLevel < 0) {
        if (p.soulStones < baseCost) { BES.Audio.dryFire(); return; }
        p.soulStones -= baseCost;
        BES.Entities.breakRunVow(state, "no_spend");
        state.equip.shieldLevel = 0;
        if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.shield.id, 0);
        BES.Entities.recalcPlayerStats(p, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
        if (BES.Audio.equipDrop) BES.Audio.equipDrop(); else BES.Audio.pickup();
        showToast("🛡 [" + eqCls.shield.name + "] 구매 및 장착 완료!");
      } else {
        const curLv = state.equip.shieldLevel;
        if (curLv >= maxEnh) { BES.Audio.dryFire(); return; }
        const need = enhCosts[curLv] || 55;
        if (p.soulStones < need) { BES.Audio.dryFire(); return; }
        p.soulStones -= need;
        BES.Entities.breakRunVow(state, "no_spend");
        state.equip.shieldLevel = curLv + 1;
        if (BES.Systems && BES.Systems.recordCodexEquip) BES.Systems.recordCodexEquip(eqCls.shield.id, state.equip.shieldLevel);
        BES.Entities.recalcPlayerStats(p, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
        if (BES.Audio.equipDrop) BES.Audio.equipDrop(); else BES.Audio.pickup();
        showToast("⚒ [" + eqCls.shield.name + " +" + state.equip.shieldLevel + "] 강화 성공!");
      }
    }
    renderLoadoutAndHiddenChips();
    renderShopModal();
  }

  function buyShopItemFor(p, itemId) {
    const item = C.SHOP_ITEMS.find(function (x) { return x.id === itemId; });
    if (!item || !p) return false;
    const ups = p.upgrades || state.upgrades;
    const lv = ups[item.id] || 0;
    const cost = item.baseCost + lv * item.costStep;
    if (p.soulStones < cost) return false;
    p.soulStones -= cost;
    if (p === state.player) BES.Entities.breakRunVow(state, "no_spend");
    ups[item.id] = lv + 1;
    BES.Entities.recalcPlayerStats(p, ups, state.hiddenBuffStacks, p.relics || state.relics, p.passives || state.passives);
    return true;
  }

  function buyShopItem(itemId) {
    if (state.mode !== "shop" && !state.multiWaitingShop) return;
    if (state.isMulti && !BES.Net.isHost()) {
      BES.Net.sendClientAction("shop_buy", { itemId: itemId });
      BES.Audio.pickup();
      return;
    }
    if (!buyShopItemFor(state.player, itemId)) { BES.Audio.dryFire(); return; }
    BES.Audio.pickup();
    renderShopModal();
  }

  function handlePlayerDeath(reason, victimP) {
    if (state.mode !== "playing") return;
    BES.Audio.death();
    state.stats.stageDeaths += 1;
    state.stats.totalDeaths += 1;
    state.combo = 0;
    state.streak = 0;

    if (!state.isMulti) {
      state.multiWaitingShop = false;
      state.mode = "shop";
      renderShopModal(reason || "체력 소진");
      modalShop.classList.remove("hidden");
      return;
    }

    // 멀티모드: 45초 초과(마기 폭발) 또는 전원 사망 시 전멸 -> 전원 상점 -> 1채 재시작
    if (reason === "제한 시간 초과") {
      for (let i = 0; i < state.players.length; i++) {
        state.players[i].dead = true;
        state.players[i].deaths = (state.players[i].deaths || 0) + 1;
      }
      state.multiWaitingShop = false;
      state.mode = "shop";
      renderShopModal(reason);
      modalShop.classList.remove("hidden");
      if (BES.Net.isHost()) BES.Net.sendHostEvent("wipe", { reason: reason });
      return;
    }

    const vp = victimP || state.player;
    if (vp) {
      vp.dead = true;
      vp.hp = 0;
      vp.deaths = (vp.deaths || 0) + 1;
    }
    const aliveList = BES.Entities.getAlivePlayers(state);
    if (aliveList.length === 0) {
      state.multiWaitingShop = false;
      state.mode = "shop";
      renderShopModal("파티 전멸");
      modalShop.classList.remove("hidden");
      if (BES.Net.isHost()) BES.Net.sendHostEvent("wipe", { reason: "파티 전멸" });
    } else {
      showToast("💀 " + (vp ? vp.nick : "팀원") + " 혼백 소멸 — 채 정화 시 다음 채 1단으로 부활!");
      if (vp === state.player) {
        state.multiWaitingShop = true;
        renderShopModal("팀원 정화 대기 중");
        modalShop.classList.remove("hidden");
      } else if (BES.Net.isHost() && vp && vp.pid) {
        BES.Net.sendHostEvent("open_shop_wait", { reason: "팀원 정화 대기 중" }, vp.pid);
      }
    }
  }

  function respawnFromShop() {
    if (state.mode !== "shop" || state.multiWaitingShop) return;
    if (state.isMulti && !BES.Net.isHost()) return;
    BES.Audio.uiClick();
    modalShop.classList.add("hidden");
    if (state.isMulti) {
      respawnMultiWipe();
      return;
    }

    const prev = state.player;
    const expMult = BES.Entities.getDeathExpMult(state.stats.totalDeaths);

    // v1.0 스피드업: 사망 재출격 시 노지 대기 없이 제 1 채 실내로 즉시 돌입!
    enterIndoorDirect(
      1,
      {
        level: 1,
        exp: 0,
        hp: null,
        ammo: null,
        consumable: prev.consumable,
        wardCharges: 0,
        talismans: Math.max(2, prev.talismans),
        soulStones: prev.soulStones
      },
      "제 1 채 즉시 재돌입! (성장 ×" + expMult.toFixed(2).replace(/0$/, "") + " · 선공의 기세 발동!)"
    );
    state.mode = "playing";
  }

  // ---------------------------------------------------------
  // 건물 정화 완료 결과표 + 조기 정화 보상 + 유물/패시브 3택 1
  // ---------------------------------------------------------
  function generateBranchChoices() {
    if (BES.RNG && BES.RNG.isDaily()) BES.RNG.reseed("BRANCH_" + (state.stageNum || 1));
    const rFn = (BES.RNG && BES.RNG.isDaily()) ? BES.RNG.next : Math.random;
    const pool = (C.CHAPTER_MODS || []).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rFn() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    return pool.slice(0, 2);
  }

  function renderBranchChoices() {
    const sec = document.getElementById("chapter-branch-section");
    const grid = document.getElementById("branch-grid");
    if (!sec || !grid) return;
    if (!state.branchChoices || state.branchChoices.length === 0) {
      sec.classList.add("hidden");
      return;
    }
    sec.classList.remove("hidden");
    grid.innerHTML = "";
    const keys = ["A", "B"];
    state.branchChoices.forEach(function (ch, idx) {
      const btn = document.createElement("button");
      btn.className = "branch-card" + (state.branchPickedIdx === idx ? " selected" : "");
      btn.style.borderColor = state.branchPickedIdx === idx ? "#ffe26a" : ch.color;
      btn.innerHTML =
        '<div class="rw-head"><span class="rw-key">[' + keys[idx] + '] 다음 3채 구역 효과</span><span class="rw-icon" style="color:' + ch.color + '">' + ch.icon + '</span></div>' +
        '<div class="rw-name" style="color:' + ch.color + '">' + ch.name + '</div>' +
        '<div class="rw-desc">' + ch.shortDesc + '</div>';
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        state.branchPickedIdx = idx;
        renderBranchChoices();
      });
      grid.appendChild(btn);
    });
  }

  function renderRewardChoices() {
    const grid = document.getElementById("reward-grid");
    if (!grid) return;
    grid.innerHTML = "";
    state.rewardChoices.forEach(function (ch, idx) {
      const btn = document.createElement("button");
      btn.className = "reward-card" + (state.rewardPickedIdx === idx ? " selected" : "");
      btn.style.borderColor = state.rewardPickedIdx === idx ? "#ffe26a" : ch.color;
      const slotHtml = ch.slotLabel ? ('<span class="rw-slot-pill">' + ch.slotLabel + '</span>') : "";
      const diffHtml = ch.upgradeDesc ? ('<div class="rw-upgrade-diff">' + ch.upgradeDesc + '</div>') : "";
      btn.innerHTML =
        slotHtml +
        '<div class="rw-head"><span class="rw-key">[' + (idx + 1) + "] " + ch.badge + '</span><span class="rw-icon" style="color:' + ch.color + '">' + ch.icon + "</span></div>" +
        '<div class="rw-name" style="color:' + ch.color + '">' + ch.name + "</div>" +
        '<div class="rw-desc">' + ch.shortDesc + "</div>" +
        diffHtml;
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        state.rewardPickedIdx = idx;
        renderRewardChoices();
      });
      grid.appendChild(btn);
    });

    const rrBtn = document.getElementById("btn-reward-reroll");
    if (rrBtn && state.player) {
      const canReroll = !state.rewardRerollUsed && state.player.soulStones >= 1;
      rrBtn.disabled = !canReroll;
      rrBtn.textContent = state.rewardRerollUsed
        ? "🎲 새로고침 사용됨"
        : ("🎲 새로고침 (-1석 · 보유 " + state.player.soulStones + ") [R]");
    }
  }

  function rerollRewards() {
    if (state.mode !== "briefing" || state.rewardRerollUsed || !state.player) return;
    if (state.player.soulStones < 1) { BES.Audio.dryFire(); return; }
    state.player.soulStones -= 1;
    BES.Entities.breakRunVow(state, "no_spend");
    state.rewardRerollUsed = true;
    const prevIds = state.rewardChoices.map(function (c) { return c.id; });
    state.rewardChoices = BES.Systems.generateRewardChoices(state, prevIds);
    state.rewardPickedIdx = 0;
    BES.Audio.pickup();
    renderRewardChoices();
    showToast("🎲 영혼석 1개를 사용해 전리품 3장을 새로 뽑았습니다!");
  }

  function applySelectedReward() {
    const idx = state.rewardPickedIdx >= 0 ? state.rewardPickedIdx : 0;
    const ch = state.rewardChoices[idx];
    if (!ch) return;
    const prevSyns = BES.Systems.getActiveSynergies(state.relics, state.passives).map(function (s) { return s.id; });
    if (ch.kind === "relic") {
      state.relics[ch.id] = (state.relics[ch.id] || 0) + 1;
      BES.Systems.recordCodexRelic(ch.id, state.relics[ch.id]);
    } else if (ch.kind === "passive") {
      if (state.passives.indexOf(ch.id) === -1 && state.passives.length < C.MAX_PASSIVE_SLOTS) {
        state.passives.push(ch.id);
      }
      BES.Systems.recordCodexPassive(ch.id);
    } else if (ch.kind === "bonus_tal") {
      state.player.talismans += 4;
    } else if (ch.kind === "bonus_soul") {
      state.player.soulStones += 4;
    } else if (ch.kind === "bonus_item") {
      state.player.consumable = "ward_charm";
    }
    BES.Entities.recalcPlayerStats(state.player, state.upgrades, state.hiddenBuffStacks, state.relics, state.passives);
    renderLoadoutAndHiddenChips();
    const nextSyns = BES.Systems.getActiveSynergies(state.relics, state.passives);
    for (let i = 0; i < nextSyns.length; i++) {
      if (prevSyns.indexOf(nextSyns[i].id) === -1) {
        if (BES.Audio.synergyUnlock) BES.Audio.synergyUnlock();
        showToast("✦ 시너지 공명 해금! [" + nextSyns[i].name + "] — " + nextSyns[i].shortDesc);
      }
    }
  }

  function handleStageClear() {
    BES.Audio.stageClear();
    const b = state.building;
    state.clearedStages += 1;
    if (b && b.bossGimmick) state.stats.bossKills = (state.stats.bossKills || 0) + 1;
    const newlyAwakenedVows = evaluateVowsOnStageClear(state.clearedStages);

    // 조기 정화 보상: 1분 제한 중 남은 초당 공적 +20, 경험치 +2!
    const remainSec = Math.max(0, Math.floor(state.stageTimeLeft));
    const speedScore = remainSec * 20;
    const speedExp = remainSec * 2;
    if (speedExp > 0) BES.Entities.gainExp(state, speedExp);

    state.stats.stageScore += b.stageSpec.clearScore + speedScore;
    state.stats.totalScore += b.stageSpec.clearScore + speedScore;
    const elapsed = Math.max(0, getStageTimeLimit() - state.stageTimeLeft);
    if (b.stageNum === 1 && (state.fastestStage1 === null || elapsed < state.fastestStage1)) {
      state.fastestStage1 = elapsed;
    }

    state.streak = (state.streak || 0) + 1;
    const stB = (BES.Entities && BES.Entities.getStreakBonus) ? BES.Entities.getStreakBonus(state) : { scoreMult: 1.0 };
    const mMult = (b && b.missionScoreMult) ? b.missionScoreMult : 1.0;
    const sMult = ((b && b.scoreMult) ? b.scoreMult : 1.0) * stB.scoreMult * mMult;
    if (sMult > 1.0) {
      const extra = Math.round(state.stats.stageScore * (sMult - 1.0));
      state.stats.stageScore += extra;
      state.stats.totalScore += extra;
    }
    if (state.chapterMod && state.chapterMod.remainStages > 0) {
      state.chapterMod.remainStages -= 1;
      if (state.chapterMod.remainStages <= 0) state.chapterMod = null;
    }
    state.rewardRerollUsed = false;
    if (BES.RNG && BES.RNG.isDaily()) BES.RNG.reseed("REWARD_" + (state.stageNum || 1)); state.rewardChoices = BES.Systems.generateRewardChoices(state);
    state.rewardPickedIdx = 0;
    if (b && b.bossGimmick && (!state.isMulti || BES.Net.isHost())) {
      state.branchChoices = generateBranchChoices();
      state.branchPickedIdx = 0;
    } else {
      state.branchChoices = [];
      state.branchPickedIdx = 0;
    }

    if (state.isMulti) {
      state.multiWaitingShop = false;
      modalShop.classList.add("hidden");
      if (BES.Net.isHost()) {
        BES.Net.sendHostEvent("stage_clear", {
          stageNum: b.stageNum,
          conceptName: (b.concept && b.concept.name) || "",
          clearedStages: state.clearedStages,
          stageScore: state.stats.stageScore,
          elapsed: elapsed,
          speedScore: speedScore,
          speedExp: speedExp,
          remainSec: remainSec,
          totalScore: state.stats.totalScore,
          stageDmgDealt: state.stats.stageDmgDealt,
          stageDmgTaken: state.stats.stageDmgTaken,
          stageExorcised: state.stats.stageExorcised,
          karmaCount: b.slainKarmaCount || 0
        });
      }
    }
    state.mode = "briefing";
    document.getElementById("briefing-title").textContent = "제 " + b.stageNum + " 채 정화 완료";
    document.getElementById("briefing-badge").textContent = b.concept.name + " · 누적 " + state.clearedStages + "채";
    document.getElementById("br-stage-score").textContent = state.stats.stageScore.toLocaleString();
    document.getElementById("br-clear-time").textContent = formatTime(elapsed) + " (+" + speedScore + ")";
    document.getElementById("br-total-score").textContent = state.stats.totalScore.toLocaleString();
    document.getElementById("br-dmg-dealt").textContent = state.stats.stageDmgDealt.toLocaleString();
    document.getElementById("br-dmg-taken").textContent = state.stats.stageDmgTaken.toLocaleString();
    document.getElementById("br-exorcised").textContent = state.stats.stageExorcised + "명";
    document.getElementById("br-deaths").textContent = "업보 " + (b.slainKarmaCount || 0) + "회";
    document.getElementById("br-hp-carry").textContent =
      "조기 정화 보너스(잔여 " + remainSec + "초): 공적 +" + speedScore + " · 경험치 +" + speedExp +
      "  |  남은 체력 " + Math.ceil(state.player.hp) + "/" + state.player.maxHp + " 그대로 계승 (다음 채 입장 " + state.player.level + "단 기준)";
    document.getElementById("btn-briefing-next").textContent = "선택 전리품 획득 & 제 " + (b.stageNum + 1) + " 채 즉시 돌입 [엔터]";
    renderBriefingVowBanner(newlyAwakenedVows);
    renderRewardChoices();
    renderBranchChoices();
    modalBriefing.classList.remove("hidden");
  }

  function advanceNextStage() {
    if (state.mode !== "briefing") return;
    if (state.isMulti && !BES.Net.isHost()) {
      if (state.clientRewardPicked) return;
      state.clientRewardPicked = true;
      BES.Audio.uiClick();
      const idx = state.rewardPickedIdx >= 0 ? state.rewardPickedIdx : 0;
      BES.Net.sendClientAction("reward_pick", { idx: idx, ch: state.rewardChoices[idx] || null });
      const btnNext = document.getElementById("btn-briefing-next");
      if (btnNext) {
        btnNext.textContent = "✓ 전리품 확정 완료 (방장 다음 채 이동 대기 중...)";
        btnNext.disabled = true;
      }
      showToast("전리품 선택 완료! 방장이 다음 채로 이동할 때까지 대기 중...");
      return;
    }
    BES.Audio.uiClick();
    applySelectedReward();
    if (state.branchChoices && state.branchChoices.length > 0) {
      const picked = state.branchChoices[state.branchPickedIdx >= 0 ? state.branchPickedIdx : 0];
      if (picked) {
        state.chapterMod = Object.assign({}, picked, { remainStages: 3 });
        showToast("🧭 다음 3채 구역 분기 확정: [" + picked.name + "]!");
      }
      state.branchChoices = [];
      renderLoadoutAndHiddenChips();
    }
    modalBriefing.classList.add("hidden");
    if (state.isMulti) {
      advanceMultiNextStage();
      return;
    }
    const prev = state.player;
    enterIndoorDirect(
      state.stageNum + 1,
      {
        level: prev.level,
        exp: prev.exp,
        hp: prev.hp, // 노힐: 이전 채 남은 체력 그대로 계승!
        ammo: prev.ammo,
        consumable: prev.consumable,
        wardCharges: prev.wardCharges,
        talismans: prev.talismans,
        soulStones: prev.soulStones
      },
      "제 " + (state.stageNum + 1) + " 채 즉시 돌입! (입장 " + prev.level + "단 · 선공의 기세 발동!)"
    );
    state.mode = "playing";
  }

  function buildMultiMvpRows() {
    if (!state.isMulti || !state.players || state.players.length === 0) return null;
    const rows = state.players.map(function (pl) {
      const ms = pl.mStats || { dmgDealt: 0, exorcised: 0, healed: 0, karma: 0, coop: 0 };
      const coopCnt = Math.round(ms.coop || 0);
      const contrib = Math.max(0, Math.round(ms.dmgDealt * 1 + ms.exorcised * 180 + ms.healed * 3 + coopCnt * 90 - ms.karma * 300));
      return {
        pid: pl.pid,
        nick: pl.nick || pl.name,
        classId: pl.classId,
        dmgDealt: Math.round(ms.dmgDealt || 0),
        exorcised: Math.round(ms.exorcised || 0),
        healed: Math.round(ms.healed || 0),
        karma: Math.round(ms.karma || 0),
        coop: coopCnt,
        contrib: contrib
      };
    });
    rows.sort(function (a, b) { return b.contrib - a.contrib; });
    return rows;
  }

  function renderMultiMvpTable(rows) {
    const box = document.getElementById("go-multi-mvp");
    if (!box) return;
    if (!rows || rows.length === 0) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }
    let maxDmg = 0, maxExo = 0, maxHeal = 0, maxCoop = 0;
    rows.forEach(function (r) {
      if (r.dmgDealt > maxDmg) maxDmg = r.dmgDealt;
      if (r.exorcised > maxExo) maxExo = r.exorcised;
      if (r.healed > maxHeal) maxHeal = r.healed;
      if ((r.coop || 0) > maxCoop) maxCoop = r.coop || 0;
    });
    const clsNameMap = { warrior: "무사", gunner: "포수", monk: "파계승" };
    let trs = "";
    rows.forEach(function (r, idx) {
      const badges = [];
      if (idx === 0 && r.contrib > 0) badges.push('<span class="mvp-badge-tag">👑 MVP</span>');
      if (r.dmgDealt > 0 && r.dmgDealt === maxDmg) badges.push('<span class="mvp-badge-tag">⚔ 딜왕</span>');
      if (r.exorcised > 0 && r.exorcised === maxExo) badges.push('<span class="mvp-badge-tag">📿 성불왕</span>');
      if (r.healed > 0 && r.healed === maxHeal) badges.push('<span class="mvp-badge-tag role-heal">💚 수호자</span>');
      if ((r.coop || 0) > 0 && r.coop === maxCoop) badges.push('<span class="mvp-badge-tag role-heal">🤝 협동왕</span>');
      const dmgCell = r.classId === "monk" ? '<span class="muted">- (인질전담)</span>' : r.dmgDealt.toLocaleString();
      const healCell = r.healed > 0 ? ('<span class="jade-text">' + r.healed.toLocaleString() + '</span>') : '<span class="muted">-</span>';
      trs +=
        '<tr class="' + (idx === 0 ? 'mvp-row-top' : '') + '">' +
        '<td><strong>' + r.nick + '</strong> <small class="muted">(' + (clsNameMap[r.classId] || r.classId) + ')</small>' + badges.join("") + '</td>' +
        '<td>' + dmgCell + '</td>' +
        '<td>' + r.exorcised + '명</td>' +
        '<td>' + healCell + '</td>' +
        '<td class="' + (r.karma > 0 ? 'crimson-text' : 'muted') + '">' + r.karma + '회</td>' +
        '<td class="gold-text"><strong>' + r.contrib.toLocaleString() + '</strong></td>' +
        '</tr>';
    });
    box.innerHTML =
      '<div class="mvp-title-row"><span>🏆 멀티 협동 기여도 &amp; MVP</span><span class="muted" style="font-weight:400;">피해×1 + 성불×180 + 회복×3 - 업보×300</span></div>' +
      '<table class="mvp-table"><thead><tr><th>팀원 (직업)</th><th>건물 피해</th><th>인질 성불</th><th>파티 회복</th><th>업보</th><th>기여도</th></tr></thead><tbody>' + trs + '</tbody></table>';
    box.classList.remove("hidden");
  }

  function showFinalGameOver() {
    state.mode = "gameover";
    modalShop.classList.add("hidden");
    modalBriefing.classList.add("hidden");
    modalPause.classList.add("hidden");
    conceptScroll.classList.add("hidden");
    hiddenScroll.classList.add("hidden");

    const prevRec = BES.Systems.loadRecords();
    const saved = BES.Systems.saveRunRecord({
      classId: state.classId,
      score: state.stats.totalScore,
      cleared: state.clearedStages,
      reach: state.highestReach,
      stage1Time: state.fastestStage1
    });
    const cmpEl = document.getElementById("go-record-compare");
    if (cmpEl) {
      const curSc = state.stats.totalScore || 0;
      const prevBest = prevRec.bestScore || 0;
      cmpEl.classList.remove("hidden", "is-new-best");
      if (prevRec.totalRuns === 0) {
        cmpEl.textContent = "🔥 첫 퇴마 기록 등록! 다음 판에 " + (curSc + 1).toLocaleString() + "점 돌파에 도전해 보세요!";
      } else if (curSc > prevBest) {
        cmpEl.classList.add("is-new-best");
        cmpEl.textContent = "🎉 개인 신기록 경신! 기존 최고 기록보다 +" + (curSc - prevBest).toLocaleString() + "점 상승!";
      } else if (curSc === prevBest && curSc > 0) {
        cmpEl.classList.add("is-new-best");
        cmpEl.textContent = "⚡ 개인 최고 기록과 동점! 단 1점만 더 올리면 신기록입니다!";
      } else {
        const gap = Math.max(1, prevBest - curSc);
        const clearNote = state.clearedStages > (prevRec.bestCleared || 0)
          ? (" (🎉 최다 정화 " + state.clearedStages + "채 신기록!)")
          : "";
        cmpEl.textContent = "🔥 내 최고 기록(" + prevBest.toLocaleString() + "점)까지 " + gap.toLocaleString() + "점 차이!" + clearNote + " 한 판 더?";
      }
    }
    state.runTitles = BES.Systems.evaluateRunTitles(state);
    if (state.runTitles && state.runTitles.all) BES.Systems.recordCodexTitles(state.runTitles.all);
    state.hofRegistered = false;

    const dailyPrefix = ((state.isDailyRun && BES.RNG) ? ("[📅 " + BES.RNG.getDailyKey() + "] ") : "") + (state.isMobileMode ? "[📱모바일] " : "");
    document.getElementById("go-title").textContent =
      dailyPrefix + (saved.isNewBest ? "★ 최고 기록 경신! 5분 퇴마 종료" : "5분 퇴마 작전 종료");
    const goVowEl = document.getElementById("go-vow-summary");
    if (goVowEl) {
      const vowList = C.HIDDEN_VOWS || [];
      const awkHtml = [];
      const nbHtml = [];
      for (let vi = 0; vi < vowList.length; vi++) {
        const vd = vowList[vi];
        const rv = state.vows && state.vows[vd.id];
        if (rv && rv.awakened) {
          awkHtml.push('<span class="vow-chip awakened" style="border-color:' + vd.color + '; color:' + vd.color + ';">★' + vd.icon + ' ' + vd.name + ' (' + (rv.maxIntactStage || vd.targetStage) + '채)</span>');
        }
        const nb = state.vowRunNewBests && state.vowRunNewBests[vd.id];
        if (nb) {
          nbHtml.push('<span class="vow-newbest-pill">🏆 신기록 갱신! ' + nb.icon + ' ' + nb.name + ' 최고 ' + nb.newBest + '채' + (nb.prevBest > 0 ? (' (기존 ' + nb.prevBest + '채)') : '') + '</span>');
        }
      }
      if (awkHtml.length > 0 || nbHtml.length > 0) {
        let html = "";
        if (nbHtml.length > 0) html += '<div class="vow-summary-row">' + nbHtml.join("") + '</div>';
        if (awkHtml.length > 0) html += '<div class="vow-summary-row"><span class="muted">이번 판 각성 서약:</span>' + awkHtml.join("") + '</div>';
        goVowEl.innerHTML = html;
        goVowEl.classList.remove("hidden");
      } else {
        goVowEl.innerHTML = "";
        goVowEl.classList.add("hidden");
      }
    }
    const mvpRows = state.isMulti ? (BES.Net.isHost() ? buildMultiMvpRows() : state.multiMvpRows) : null;
    renderMultiMvpTable(mvpRows);
    renderBuildSummary();
    renderClassRecordsInto("go-class-records");
    const entryBox = document.getElementById("go-arcade-entry");
    const nameInput = document.getElementById("arcade-name-input");
    if (entryBox && nameInput) {
      if (BES.Systems.isHofEligible(state.stats.totalScore)) {
        nameInput.value = state.settings.lastPlayerName || "";
        entryBox.classList.remove("hidden");
      } else {
        entryBox.classList.add("hidden");
      }
    }
    document.getElementById("go-subtitle").textContent =
      "제한 시간 동안 총 " + state.clearedStages + "채를 정화했습니다! (최고 도달: 제 " + state.highestReach + " 채)";
    document.getElementById("go-score").textContent = state.stats.totalScore.toLocaleString();
    document.getElementById("go-cleared").textContent = state.clearedStages + "채 정화";
    document.getElementById("go-stage").textContent = "제 " + state.highestReach + " 채";
    document.getElementById("go-dmg-dealt").textContent = state.stats.totalDmgDealt.toLocaleString();
    document.getElementById("go-dmg-taken").textContent = state.stats.totalDmgTaken.toLocaleString();
    document.getElementById("go-exorcised").textContent = state.stats.totalExorcised + "명";
    document.getElementById("go-deaths").textContent = state.stats.totalDeaths + "회";
    modalGameOver.classList.remove("hidden");
  }

  function handleBeastProc(id, msg) {
    showToast(msg);
    const chip = document.getElementById("chip-" + id);
    if (chip) {
      chip.classList.add("proc");
      setTimeout(function () { chip.classList.remove("proc"); }, 700);
    }
  }

  function updatePauseSummary() {
    const el = document.getElementById("pause-summary");
    if (!el || !state.player) return;
    const expMult = BES.Entities.getDeathExpMult(state.stats.totalDeaths);
    const upSum = (state.upgrades.atk || 0) + (state.upgrades.def || 0) + (state.upgrades.hp || 0) +
                  (state.upgrades.spd || 0) + (state.upgrades.tech || 0);
    const relNames = [];
    for (let i = 0; i < C.RELICS.length; i++) {
      const r = C.RELICS[i];
      if (state.relics[r.id] > 0) relNames.push(r.name + (state.relics[r.id] > 1 ? " " + state.relics[r.id] + "단" : ""));
    }
    const pasNames = state.passives.map(function (id) {
      const f = C.PASSIVES.find(function (x) { return x.id === id; });
      return f ? f.name : id;
    });
    const p = state.player;
    const b = state.building;
    const effSlow = b ? b.stageSpec.moveSlow * (1 - (p.slowResist || 0)) : 0;
    const effSpd = Math.round(p.spd * (1 - effSlow));
    el.innerHTML =
      "<div>현재 능력치: <strong>공 " + p.atk + " · 방 " + p.def + " · 이속 " + effSpd + " · 치명 " + Math.round((p.critChance || 0) * 100) + "%</strong></div>" +
      "<div>사망 성장 가속: <strong class='gold-text'>×" + expMult.toFixed(2).replace(/0$/, "") + "</strong> · 상점 강화: <strong>" + upSum + "회</strong></div>" +
      "<div>보유 유물: <strong class='gold-text'>" + (relNames.length ? relNames.join(", ") : "없음") + "</strong></div>" +
      "<div>공용 패시브: <strong class='jade-text'>" + (pasNames.length ? pasNames.join(", ") : "없음") + "</strong></div>" +
      (function () {
        const syns = BES.Systems.getActiveSynergies(state.relics, state.passives);
        return syns.length ? ("<div>시너지 공명: <strong class='gold-text'>" + syns.map(function (s) { return "✦" + s.name; }).join(", ") + "</strong></div>") : "";
      })();
  }

  function triggerQuickPing(idx) {
    const qp = (C.QUICK_PINGS || [])[idx];
    if (!qp || state.mode !== "playing" || state.scene !== "indoor" || !state.player) return;
    if (state.isMulti && !BES.Net.isHost()) {
      BES.Net.sendClientAction("quick_ping", { idx: idx });
      state.player.pingText = qp.icon + " " + qp.text;
      state.player.pingColor = qp.color;
      state.player.pingTimer = 2.6;
      if (BES.Audio.quickPing) BES.Audio.quickPing(idx);
      return;
    }
    state.player.pingText = qp.icon + " " + qp.text;
    state.player.pingColor = qp.color;
    state.player.pingTimer = 2.6;
    if (BES.Audio.quickPing) BES.Audio.quickPing(idx);
    if (BES.Entities.emitNetSfx) BES.Entities.emitNetSfx(state, "quickPing", idx);
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      updatePauseSummary();
      modalPause.classList.remove("hidden");
      BES.Audio.uiClick();
    } else if (state.mode === "paused") {
      state.mode = "playing";
      modalPause.classList.add("hidden");
      BES.Audio.uiClick();
    }
  }

  // ---------------------------------------------------------
  // HUD & 초상화 실시간 갱신
  // ---------------------------------------------------------
  function renderPartySlots(player, partySize) {
    const wrap = document.getElementById("party-slots");
    if (!wrap) return;
    if (state.isMulti && state.players && state.players.length > 0) {
      let html = "";
      for (let i = 0; i < state.players.length; i++) {
        const pl = state.players[i];
        const isMe = (pl === state.player);
        const pct = Math.max(0, Math.min(100, Math.round((pl.hp / Math.max(1, pl.maxHp)) * 100)));
        const stTxt = pl.dead ? '<span class="crimson-text">상점 대기</span>' : ('<span class="jade-text">' + pct + '%</span>');
        html +=
          '<div class="party-slot' + (isMe ? ' self-slot' : '') + '">' +
          '<span>' + (pl.nick || pl.name) + ' <small class="gold-text">' + pl.level + '단</small></span>' +
          stTxt + '</div>';
      }
      wrap.innerHTML = html;
      return;
    }
    if (partySize <= 1) { wrap.innerHTML = ""; return; }
    const pHpPct = Math.max(0, Math.min(100, Math.round((player.hp / Math.max(1, player.maxHp)) * 100)));
    let html =
      '<div class="party-slot self-slot">' +
      '<span>1번 ' + player.name + ' <small class="gold-text">' + player.level + '단</small></span>' +
      '<span class="jade-text">' + pHpPct + '%</span></div>';
    for (let i = 2; i <= partySize; i++) {
      html += '<div class="party-slot"><span class="muted">' + i + '번 인원 보정</span><span class="gold-text">건물×' + partySize + '</span></div>';
    }
    wrap.innerHTML = html;
  }

  function updateHud(time) {
    if (!state.player) return;
    const p = state.player;
    const b = state.building;
    const diffCfg = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const expMult = BES.Entities.getDeathExpMult(state.stats.totalDeaths);

    document.getElementById("hud-stage-label").textContent = "제 " + state.stageNum + " 채";
    document.getElementById("hud-diff-badge").textContent = diffCfg.label + " · " + state.partySize + "인";
    document.getElementById("hud-score").textContent = state.stats.totalScore.toLocaleString();
    document.getElementById("hud-exp-mult").textContent = "×" + expMult.toFixed(2).replace(/0$/, "");

    // 전체 10분 시계 + 채별 1분 시계 동시 갱신!
    const timerBox = document.getElementById("timer-box");
    timerBox.textContent = "전체 " + formatTime(state.timeLeft);
    timerBox.classList.toggle("frozen", state.timeFreezeTimer > 0 || state.scene !== "indoor");
    timerBox.classList.toggle("urgent", state.scene === "indoor" && state.timeLeft <= 45 && state.timeFreezeTimer <= 0);

    const stTimerBox = document.getElementById("stage-timer-box");
    stTimerBox.textContent = "정화 " + formatTime(state.stageTimeLeft);
    stTimerBox.classList.toggle("frozen", state.timeFreezeTimer > 0 || state.scene !== "indoor");
    stTimerBox.classList.toggle("urgent", state.scene === "indoor" && state.stageTimeLeft <= C.URGENT_STAGE_SEC && state.timeFreezeTimer <= 0);

    if (state.mode === "shop") document.getElementById("shop-timer").textContent = formatTime(state.timeLeft);

    const karmaBadge = document.getElementById("karma-badge");
    if (state.scene === "indoor" && b) {
      document.getElementById("boss-name").textContent = b.name;
      const debTag = document.getElementById("boss-debuff");
      debTag.textContent = b.concept.name + (b.entryLvAdd > 0 ? (" · " + b.entryLevel + "단") : "");
      debTag.style.borderColor = b.concept.accent;
      debTag.style.color = b.concept.accent;

      const gimBadge = document.getElementById("boss-gimmick-badge");
      if (gimBadge) {
        if (b.bossGimmick === "seal_pillars") {
          const left = b.pillars.filter(function (pl) { return pl.sealPillar && !pl.sealBroken; }).length;
          gimBadge.textContent = left > 0 ? ("🔮 봉인 기둥 " + left + "개") : "🔮 봉인 해제";
          gimBadge.classList.remove("hidden");
        } else if (b.bossGimmick === "moving_core") {
          gimBadge.textContent = "🌀 이동하는 핵";
          gimBadge.classList.remove("hidden");
        } else if (b.bossGimmick === "mirror_room") {
          gimBadge.textContent = "🪞 거울의 방";
          gimBadge.classList.remove("hidden");
        } else if (b.crushing && b.crushing.active) {
          gimBadge.textContent = "🧱 압사 전각";
          gimBadge.classList.remove("hidden");
        } else {
          gimBadge.classList.add("hidden");
        }
        if (b.bossGimmick && b.bossSubGimmick) {
          const sLbl = b.bossSubGimmick === "rotating_mirror" ? "+요경" : (b.bossSubGimmick === "seal_pillars" ? "+봉인" : "+광선");
          gimBadge.textContent += " " + sLbl;
        }
      }
      const mPill = document.getElementById("mission-hud-pill");
      if (mPill) {
        if (b.mission && b.mission.status === "active") {
          const tStr = Math.max(0, b.mission.timer || 0).toFixed(1) + "초";
          if (b.mission.kind === "candles") {
            mPill.textContent = "🕯 돌발 미션: 촛대 " + (b.mission.doneCount || 0) + "/3 · " + tStr;
          } else {
            mPill.textContent = "⭐ 돌발 미션: 황금 인질(부적×2) · " + tStr;
          }
          mPill.classList.remove("hidden");
        } else {
          mPill.classList.add("hidden");
        }
      }

      if (b.slainKarmaCount > 0) {
        const nextK = C.getKarmaFactorial(b.slainKarmaCount + 1);
        karmaBadge.textContent = "업보 " + b.slainKarmaCount + "회 · 다음 ×" + nextK;
        karmaBadge.classList.remove("hidden");
      } else {
        karmaBadge.classList.add("hidden");
      }

      const hpPct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
      document.getElementById("boss-hp-fill").style.width = hpPct.toFixed(1) + "%";
      const bossTrail = document.getElementById("boss-hp-trail");
      if (bossTrail) bossTrail.style.width = hpPct.toFixed(1) + "%";
      document.getElementById("boss-hp-text").textContent = "건물 체력 " + Math.ceil(b.hp) + " / " + b.maxHp;

      const shieldPct = Math.round(BES.Entities.getHostageShieldRatio(state) * 100);
      const shieldPill = document.getElementById("core-shield-pill");
      if (shieldPill) {
        if (b.isolated) {
          shieldPill.textContent = "★ 핵 고립 (+20%)";
          shieldPill.className = "sub-pill shield-clear";
        } else if (shieldPct > 0) {
          shieldPill.textContent = "핵 보호 -" + shieldPct + "%";
          shieldPill.className = "sub-pill shield-active";
        } else {
          shieldPill.textContent = "핵 피해 100%";
          shieldPill.className = "sub-pill shield-clear";
        }
      }
      const urgentTag = state.stageTimeLeft <= C.URGENT_STAGE_SEC ? "🔥역전 · " : "";
      document.getElementById("scaling-badge").textContent = urgentTag + "AI " + b.aiTier + "단";
      document.getElementById("hostage-count").textContent =
        state.hostages.length + "/" + b.maxConcurrent + " (잔여 " + b.remainingPool + ")";
    } else if (state.outdoor) {
      karmaBadge.classList.add("hidden");
      const mPillOut = document.getElementById("mission-hud-pill");
      if (mPillOut) mPillOut.classList.add("hidden");
      const gimOut = document.getElementById("boss-gimmick-badge");
      if (gimOut) gimOut.classList.add("hidden");
      document.getElementById("boss-name").textContent = "제 " + state.stageNum + " 채 · " + state.outdoor.themeName + " 앞 노지";
      const debTag = document.getElementById("boss-debuff");
      debTag.textContent = state.stageNum >= 2 ? ("입장 시 " + p.level + "단 비례 강화") : "1채 기준선 · 45초 정화";
      debTag.style.borderColor = "#c99d47";
      debTag.style.color = "#ffe291";
      document.getElementById("boss-hp-fill").style.width = "100%";
      document.getElementById("boss-hp-text").textContent = "대시로 정문에 돌입하면 쿨타임 초기화 + 3초 선공의 기세!";
      const sp = document.getElementById("core-shield-pill");
      if (sp) { sp.textContent = "대시 돌입 시 3초 가속"; sp.className = "sub-pill"; }
      document.getElementById("scaling-badge").textContent = state.outdoor.houseLabel + " (" + state.partySize + "인)";
      document.getElementById("hostage-count").textContent = "입장 대기";
    }

    renderPartySlots(p, state.partySize);
    const qpBar = document.getElementById("quick-ping-bar");
    if (qpBar) qpBar.classList.toggle("hidden", !(state.isMulti && state.scene === "indoor"));
    const pingPill = document.getElementById("hud-ping-pill");
    if (pingPill) {
      if (state.isMulti && BES.Net && BES.Net.isActive()) {
        const ms = BES.Net.getPingMs ? BES.Net.getPingMs() : null;
        if (typeof ms === "number") {
          const dot = ms <= 60 ? "🟢" : (ms <= 140 ? "🟡" : "🔴");
          pingPill.textContent = (BES.Net.isHost() ? "👑 " : "") + dot + " " + ms + "ms";
        } else {
          pingPill.textContent = BES.Net.isHost() ? "👑 방장" : "🟢 연결됨";
        }
        pingPill.classList.remove("hidden");
      } else {
        pingPill.classList.add("hidden");
      }
    }

    // 하단 상태창
    document.getElementById("player-title").textContent = p.level + "단 " + p.name;
    document.getElementById("player-hp-text").textContent = Math.ceil(p.hp) + "/" + p.maxHp + (p.wardCharges > 0 ? " 🛡" : "");
    const pHpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    const pHpFill = document.getElementById("player-hp-fill");
    pHpFill.style.width = pHpPct.toFixed(1) + "%";
    const pHpTrail = document.getElementById("player-hp-trail");
    if (pHpTrail) pHpTrail.style.width = pHpPct.toFixed(1) + "%";
    pHpFill.classList.toggle("danger", pHpPct <= 30);
    document.getElementById("player-exp-fill").style.width = Math.min(100, (p.exp / p.expNext) * 100).toFixed(1) + "%";

    document.getElementById("stat-tal").textContent = p.talismans;
    document.getElementById("stat-soul").textContent = p.soulStones;
    const bTal = document.getElementById("badge-tal");
    if (bTal) bTal.classList.toggle("empty", p.talismans <= 0);
    const bSoul = document.getElementById("badge-soul");
    if (bSoul) bSoul.classList.toggle("empty", p.soulStones <= 0);

    const dcLabel = document.getElementById("dock-class-label");
    const dcFill = document.getElementById("dock-class-fill");
    const dcVal = document.getElementById("dock-class-val");
    // v2.7.6 하단 독 1줄 핵심 능력치 갱신 (공격력 · 방어력 · 이동속도 · 치명타율)
    const stAtkEl = document.getElementById("dock-st-atk");
    const stDefEl = document.getElementById("dock-st-def");
    const stSpdEl = document.getElementById("dock-st-spd");
    const stCritEl = document.getElementById("dock-st-crit");
    if (stAtkEl) stAtkEl.textContent = Math.round(p.atk || 0);
    if (stDefEl) stDefEl.textContent = Math.round(p.def || 0);
    if (stSpdEl) stSpdEl.textContent = Math.round(p.spd || 0);
    if (stCritEl) stCritEl.textContent = Math.round((p.critChance || 0) * 100) + "%";

    // v2.7.6 전직업 공통 장비 2칸 (무기 + 방패 실시간 쿨타임) & 모바일 교체 버튼
    const eqBar = document.getElementById("hud-equip-bar");
    const eqWSlot = document.getElementById("eq-slot-weapon");
    const eqWName = document.getElementById("eq-w-name");
    const eqWSub = document.getElementById("eq-w-sub");
    const eqSSlot = document.getElementById("eq-slot-shield");
    const eqSName = document.getElementById("eq-s-name");
    const eqSSub = document.getElementById("eq-s-sub");
    const vSwapBtn = document.getElementById("vbtn-swap");
    const eqDef = C.EQUIPMENT && C.EQUIPMENT[p.classId];
    if (eqBar && eqDef) {
      const defWName = p.classId === "warrior" ? "⚔ 한국의 도" : (p.classId === "monk" ? "📿 염주" : "🔫 개조 권총");
      if (eqWSlot && eqWName && eqWSub) {
        if (p.equip && p.equip.weaponOwned) {
          const isSpec = p.equip.activeWeapon === "special";
          const wLv = p.equip.weaponLevel >= 5 ? " +5★초월" : (p.equip.weaponLevel > 0 ? (" +" + p.equip.weaponLevel) : "");
          eqWSlot.classList.remove("empty");
          eqWSlot.classList.add("clickable");
          eqWSlot.style.borderColor = eqDef.weapon.color;
          eqWName.textContent = isSpec ? (eqDef.weapon.icon + " " + eqDef.weapon.name + wLv) : defWName;
          eqWName.style.color = isSpec ? eqDef.weapon.color : "#f4edd6";
          eqWSub.textContent = "[Tab] 교체";
          if (vSwapBtn) vSwapBtn.classList.toggle("hidden", state.scene !== "indoor");
        } else {
          eqWSlot.classList.add("empty");
          eqWSlot.classList.remove("clickable");
          eqWSlot.style.borderColor = "";
          eqWName.textContent = defWName;
          eqWName.style.color = "";
          eqWSub.textContent = "기본";
          if (vSwapBtn) vSwapBtn.classList.add("hidden");
        }
        const wsTrack = document.getElementById("ws-bar-track");
        const wsFill = document.getElementById("ws-bar-fill");
        if (wsTrack && wsFill) {
          if (p.swapBonusTimer > 0) {
            wsTrack.classList.remove("hidden");
            wsFill.style.width = Math.min(100, (p.swapBonusTimer / 1.5) * 100).toFixed(1) + "%";
          } else {
            wsTrack.classList.add("hidden");
          }
        }
      }
      if (eqSSlot && eqSName && eqSSub) {
        const shTrack = document.getElementById("sh-bar-track");
        const shFill = document.getElementById("sh-bar-fill");
        if (p.equip && p.equip.shieldLevel >= 0) {
          const sLv = p.equip.shieldLevel;
          const shCfg = eqDef.shield;
          const maxCd = Math.max(shCfg.minCd || 2.0, (shCfg.baseCd || 6.0) - sLv * (shCfg.cdStep || 0.8));
          const curCd = Math.max(0, p.shieldGuardCd || 0);
          const ready = curCd <= 0.05;
          eqSSlot.classList.remove("empty");
          eqSSlot.classList.toggle("shield-ready", ready);
          eqSSlot.style.borderColor = ready ? shCfg.color : "rgba(180, 190, 210, 0.35)";
          eqSName.textContent = shCfg.icon + " " + shCfg.name + (sLv >= 5 ? " +5★초월" : (sLv > 0 ? (" +" + sLv) : ""));
          eqSName.style.color = shCfg.color;
          eqSSub.textContent = ready ? "준비!" : (curCd.toFixed(1) + "s");
          eqSSub.style.color = ready ? "#7cf2c8" : "#ffd27d";
          if (shTrack && shFill) {
            shTrack.classList.remove("hidden");
            const pct = ready ? 100 : Math.max(0, Math.min(100, (1 - curCd / maxCd) * 100));
            shFill.style.width = pct.toFixed(1) + "%";
          }
        } else {
          eqSSlot.classList.add("empty");
          eqSSlot.classList.remove("shield-ready");
          eqSSlot.style.borderColor = "";
          eqSName.textContent = "🛡 방패 없음";
          eqSName.style.color = "";
          eqSSub.textContent = "미보유";
          eqSSub.style.color = "";
          if (shTrack) shTrack.classList.add("hidden");
        }
      }
    }

    const effMag = BES.Entities.getEffectiveMagSize(p) || p.magSize || 8;
    const effRel = BES.Entities.getEffectiveReloadTime(p) || p.reloadTime || 1.2;
    if (dcLabel && dcFill && dcVal) {
      if (p.classId === "gunner") {
        dcLabel.textContent = p.silverBullets > 0 ? "은탄" : (BES.Entities.isUsingSpecialWeapon(p) ? "도탄" : "탄환");
        const pct = p.reloading
          ? Math.min(100, (p.reloadElapsed / Math.max(0.1, effRel)) * 100)
          : Math.min(100, (p.ammo / Math.max(1, effMag)) * 100);
        dcFill.style.width = pct.toFixed(1) + "%";
        dcFill.classList.toggle("silver", p.silverBullets > 0);
        dcVal.textContent = p.reloading ? "장전중" : (p.ammo + "/" + effMag + (p.galeTimer > 0 ? "∞" : ""));
      } else if (p.classId === "monk") {
        dcLabel.textContent = "법력";
        const pct = p.monkKarmaReady ? 100 : ((p.monkKarmaCount || 0) / 4) * 100;
        dcFill.style.width = pct.toFixed(1) + "%";
        dcFill.classList.remove("silver");
        dcVal.textContent = p.monkKarmaReady ? "★강타" : ((p.monkKarmaCount || 0) + "/4");
      } else {
        dcLabel.textContent = "검심";
        const pct = p.swordSoulReady ? 100 : (p.swordSoulCount / 5) * 100;
        dcFill.style.width = pct.toFixed(1) + "%";
        dcFill.classList.remove("silver");
        dcVal.textContent = p.swordSoulReady ? "★준비" : (p.swordSoulCount + "/5");
      }
    }

    let mood = "normal", tagText = "";
    if (p.hurtFlash > 0) { mood = "hurt"; tagText = "피격"; }
    else if (p.feverTimer > 0) { mood = "fever"; tagText = "피버"; }
    else if (p.genbuInvuln > 0) { mood = "invincible"; tagText = "무적"; }
    else if (p.poisonTimer > 0) { mood = "poisoned"; tagText = "중독"; }
    else if (pHpPct <= 30) { mood = "lowHp"; tagText = "위험"; }
    else if (p.classId === "gunner" && p.isFocused) { mood = "focused"; tagText = "집중"; }
    else if (p.hasteTimer > 0 || p.vanguardTimer > 0) { mood = "haste"; tagText = "기세"; }

    BES.Sprites.drawPortrait(portraitCanvas, p.classId, mood, time);
    portraitFrame.className = "portrait-frame" +
      (mood === "fever" ? " fever" : "") +
      (mood === "focused" ? " focused" : "") +
      (mood === "lowHp" ? " low-hp" : "") +
      (mood === "poisoned" ? " poisoned" : "") +
      (mood === "invincible" ? " invincible" : "");
    if (tagText) { portraitStateTag.textContent = tagText; portraitStateTag.classList.remove("hidden"); }
    else portraitStateTag.classList.add("hidden");

    // v1.2.4 캐릭터·커서 근접 시 상·하단 HUD 자동 반투명 처리 (시야 가림 원천 차단)
    const dashReadyPct = p.dashCd > 0
      ? Math.max(0, Math.min(100, (1 - p.dashCd / Math.max(0.1, p.dashMaxCd || 1.5)) * 100))
      : 100;
    if (state.mode === "playing" && state.scene === "indoor") {
      const pScr = BES.Camera.worldToScreen(p.x, p.y);
      const inp = BES.Input.getState();
      const useM = !!(inp && inp.usingMouse && !inp.touchMode);
      const fadeBot = (pScr.y > 575) || (useM && inp.mouseScreenY > 635);
      const fadeTop = (pScr.y < 130) || (useM && inp.mouseScreenY < 90);
      hudBottom.classList.toggle("hud-faded", fadeBot);
      hudTop.classList.toggle("hud-faded", fadeTop);
    } else {
      hudBottom.classList.remove("hud-faded");
      hudTop.classList.remove("hud-faded");
    }

    // 하단 6칸 스킬 & 소모품 바
    const dashEl = document.getElementById("slot-dash-state");
    dashEl.textContent = p.dashCd > 0 ? p.dashCd.toFixed(1) + "초" : "준비됨";
    dashEl.classList.toggle("ready", p.dashCd <= 0);
    document.getElementById("slot-dash").classList.toggle("ready-glow", p.dashCd <= 0);
    const slotDashBar = document.getElementById("slot-dash-bar");
    if (slotDashBar) slotDashBar.style.width = dashReadyPct.toFixed(1) + "%";

    document.getElementById("slot-talisman-state").textContent = "보유 " + p.talismans + "장";

    // 신규 전술기 [F]
    const fName = p.classId === "warrior" ? "[F] 칼등 쳐내기" : (p.classId === "monk" ? "[F] 사자후" : "[F] 짚인형");
    document.getElementById("slot-f-name").textContent = fName;
    const fState = document.getElementById("slot-f-state");
    fState.textContent = p.tacticalCd > 0 ? p.tacticalCd.toFixed(1) + "초" : "준비됨";
    fState.classList.toggle("ready", p.tacticalCd <= 0);
    document.getElementById("slot-f").classList.toggle("ready-glow", p.tacticalCd <= 0);

    // 비기 [Q]
    const qName = p.classId === "warrior" ? "[Q] 대성불진" : (p.classId === "monk" ? "[Q] 파티 회복" : "[Q] 영혼 도발");
    document.getElementById("slot-q-name").textContent = qName;
    const qState = document.getElementById("slot-q-state");
    if (p.soulStones >= 1) {
      const cost = Math.max(1, Math.floor(p.soulStones / 2));
      if (p.classId === "monk") {
        const hpct = Math.min(65, Math.round((0.12 + cost * 0.08 + (BES.Systems.hasPassive(state.passives, "mercy_aura") ? 0.15 : 0)) * 100));
        qState.textContent = "-" + cost + "석 · 전체 +" + hpct + "%";
      } else {
        qState.textContent = "-" + cost + "석 · 반경 " + BES.Entities.getSkillQRadius(p.soulStones);
      }
      document.getElementById("slot-q").classList.add("ready-glow");
    } else {
      qState.textContent = "영혼석 부족";
      document.getElementById("slot-q").classList.remove("ready-glow");
    }

    // 소모품 [C]
    const cSlot = document.getElementById("slot-c");
    const cName = document.getElementById("slot-c-name");
    const cState = document.getElementById("slot-c-state");
    if (p.consumable && C.CONSUMABLES[p.consumable]) {
      const cd = C.CONSUMABLES[p.consumable];
      cName.textContent = "[C] " + cd.name;
      cState.textContent = "사용 가능";
      cState.classList.add("ready");
      cSlot.classList.add("ready-glow");
    } else {
      cName.textContent = "[C] 소모품";
      cState.textContent = "비어 있음";
      cState.classList.remove("ready");
      cSlot.classList.remove("ready-glow");
    }

    // 직업 특성 / 장전 슬롯
    const exSlot = document.getElementById("slot-extra");
    const exName = document.getElementById("slot-extra-name");
    const exState = document.getElementById("slot-extra-state");
    if (p.classId === "gunner") {
      exName.textContent = p.silverBullets > 0 ? ("★ 퇴마 은탄 " + p.silverBullets + "발") : "[R] 수동 장전";
      if (p.reloading) { exState.textContent = "장전 중..."; exSlot.classList.remove("warn-glow"); }
      else if (p.ammo <= 0 && p.galeTimer <= 0) { exState.textContent = "탄약 없음! [R]"; exSlot.classList.add("warn-glow"); }
      else { exState.textContent = p.ammo + " / " + effMag + (p.galeTimer > 0 ? " ∞" : "") + (p.isFocused ? " · 집중" : ""); exSlot.classList.remove("warn-glow"); exSlot.classList.toggle("ready-glow", !!p.isFocused); }
    } else if (p.classId === "monk") {
      exName.textContent = "[특성] 파계 성불";
      exSlot.classList.toggle("ready-glow", !!p.monkKarmaReady);
      exSlot.classList.remove("warn-glow");
      exState.textContent = p.monkKarmaReady ? "★ 법력 강타!" : ("인질 성불 " + (p.monkKarmaCount || 0) + " / 4타");
    } else {
      exName.textContent = "[특성] 검심";
      exSlot.classList.toggle("ready-glow", p.swordSoulReady);
      exSlot.classList.remove("warn-glow");
      exState.textContent = p.swordSoulReady ? "★ 확정 치명타!" : ("핵심 " + p.swordSoulCount + " / 5타");
    }

    const vTal = document.getElementById("vbtn-tal");
    if (vTal) {
      const talHtml = "부적<br><small>" + p.talismans + "장</small>";
      const talIn = vTal.querySelector(".vbtn-tal-inner");
      if (talIn) {
        if (talIn.innerHTML !== talHtml) talIn.innerHTML = talHtml;
      } else {
        vTal.innerHTML = '<span class="vbtn-tal-inner">' + talHtml + '</span>';
      }
    }
    const vDash = document.getElementById("vbtn-dash");
    if (vDash) {
      vDash.innerHTML = "회피<br><small>" + (p.dashCd > 0 ? (p.dashCd.toFixed(1) + "초") : "준비") + "</small>";
      vDash.classList.toggle("on-cd", p.dashCd > 0);
    }
    const vReloadBtn = document.getElementById("vbtn-reload");
    if (vReloadBtn && p.classId === "gunner") {
      vReloadBtn.innerHTML = (p.reloading ? "장전중" : "장전") + "<br><small>" + p.ammo + "/" + effMag + "</small>";
    }
    const vItem = document.getElementById("vbtn-item");
    if (vItem) {
      if (p.consumable && C.CONSUMABLES[p.consumable]) {
        vItem.innerHTML = C.CONSUMABLES[p.consumable].icon + "<br><small>" + C.CONSUMABLES[p.consumable].name.slice(0, 3) + "</small>";
      } else {
        vItem.innerHTML = "소모<br><small>없음</small>";
      }
    }
  }

  function updatePartyPreview() {
    const el = document.getElementById("party-preview-text");
    if (!el) return;
    const spec1 = C.getStageSpec(1, selectedPartySize, "shroud", 1);
    const ar = spec1.arenaSpec;
    const hp1 = spec1.coreHpBase * selectedPartySize;
    el.textContent =
      ar.houseLabel + " (" + ar.worldW + "×" + ar.worldH + " · 기둥 " + (ar.pillarPairs * 2) + "개) · 1채 체력 " +
      hp1.toLocaleString() + " · 인질 " + spec1.totalPool + "명(동시 " + spec1.maxConcurrent + ")";
    if (state.mode === "title") state.outdoor = BES.MapBuilder.createOutdoorMap(1, selectedPartySize);
  }

  // ---------------------------------------------------------
  // v1.0 최초 오프닝 & 퇴마 지침서 (3장 두루마리)
  // ---------------------------------------------------------
  const OPENING_SEEN_KEY = "seongbul_v1_0_opening_seen";
  let openingSlideIdx = 0;
  let openingActive = false;

  function renderOpeningSlide() {
    const slides = screenOpening.querySelectorAll(".opening-slide");
    const dots = document.querySelectorAll("#opening-dots .op-dot");
    slides.forEach(function (el, idx) { el.classList.toggle("active", idx === openingSlideIdx); });
    dots.forEach(function (el, idx) { el.classList.toggle("active", idx === openingSlideIdx); });
    document.getElementById("opening-step-label").textContent = "제 " + (openingSlideIdx + 1) + " 장 / " + slides.length;
    document.getElementById("btn-opening-prev").disabled = (openingSlideIdx <= 0);
    document.getElementById("btn-opening-next").textContent =
      (openingSlideIdx >= slides.length - 1) ? "퇴마 출정 준비로 →" : "다음 장으로 →";
  }

  function showOpening(startIdx) {
    openingSlideIdx = startIdx || 0;
    openingActive = true;
    renderOpeningSlide();
    screenOpening.classList.remove("hidden");
  }

  function closeOpening() {
    openingActive = false;
    screenOpening.classList.add("hidden");
    try { localStorage.setItem(OPENING_SEEN_KEY, "1"); } catch (_) {}
  }

  function stepOpening(delta) {
    const total = 3;
    const next = openingSlideIdx + delta;
    if (next < 0) return;
    if (next >= total) {
      BES.Audio.uiClick();
      closeOpening();
      return;
    }
    BES.Audio.uiClick();
    openingSlideIdx = next;
    renderOpeningSlide();
  }

  function renderBuildSummary() {
    const el = document.getElementById("go-build-summary");
    if (!el) return;
    const relNames = [];
    for (let i = 0; i < C.RELICS.length; i++) {
      const r = C.RELICS[i];
      if (state.relics[r.id] > 0) relNames.push(r.name + (state.relics[r.id] > 1 ? " " + state.relics[r.id] + "단" : ""));
    }
    const pasNames = state.passives.map(function (id) {
      const f = C.PASSIVES.find(function (x) { return x.id === id; });
      return f ? f.name : id;
    });
    const upSum = (state.upgrades.atk || 0) + (state.upgrades.def || 0) + (state.upgrades.hp || 0) + (state.upgrades.spd || 0) + (state.upgrades.tech || 0);
    const rt = state.runTitles || { primary: "밤숲의 퇴마사", all: [] };
    const badges = (rt.all.length ? rt.all : [rt.primary]).map(function (t) {
      return '<span class="title-card">🏅 ' + t + '</span>';
    }).join("");
    const eqCls = C.EQUIPMENT && C.EQUIPMENT[state.classId];
    const eqListTxt = [];
    if (eqCls && state.equip) {
      if (state.equip.weaponOwned) eqListTxt.push(eqCls.weapon.name + " +" + Math.max(0, state.equip.weaponLevel));
      if (state.equip.shieldLevel >= 0) eqListTxt.push(eqCls.shield.name + " +" + state.equip.shieldLevel);
    }
    el.innerHTML =
      "<strong>이번 판 빌드 요약 (" + (state.classId === "gunner" ? "포수" : (state.classId === "monk" ? "파계승" : "무사")) + ")</strong> · 보스 처치 <strong class='crimson-text'>" + (state.stats.bossKills || 0) + "회</strong><br>" +
      "최고 장비: <span class='cyan-text'>" + (eqListTxt.length ? eqListTxt.join(", ") : "기본 장비") + "</span> · " +
      "영혼상점 강화: <strong>" + upSum + "회</strong><br>" +
      "유물: <span class='gold-text'>" + (relNames.length ? relNames.join(", ") : "없음") + "</span> · " +
      "패시브: <span class='jade-text'>" + (pasNames.length ? pasNames.join(", ") : "없음") + "</span>" +
      (function () {
        const syns = BES.Systems.getActiveSynergies(state.relics, state.passives);
        return syns.length ? ("<br>시너지 공명: <strong class='gold-text'>" + syns.map(function (s) { return "✦ " + s.name; }).join(", ") + "</strong>") : "";
      })() +
      '<div class="go-titles-line"><span class="muted">획득 칭호:</span>' + badges + '</div>';
  }

  function renderClassRecordsInto(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const rec = BES.Systems.loadRecords();
    const w = rec.byClass.warrior;
    const g = rec.byClass.gunner;
    el.innerHTML =
      '<div class="class-rec-card"><strong class="gold-text">⚔ 무사 최고</strong><span>' + w.bestCleared + '채 · ' + w.bestScore.toLocaleString() + '점</span></div>' +
      '<div class="class-rec-card"><strong class="cyan-text">🔫 포수 최고</strong><span>' + g.bestCleared + '채 · ' + g.bestScore.toLocaleString() + '점</span></div>';
  }

  function renderHofRows(rows, isOnline) {
    const list = document.getElementById("hof-list");
    if (!list) return;
    list.innerHTML = "";
    if (!rows || rows.length === 0) {
      list.innerHTML = '<div class="hof-row"><span class="hof-rank">-</span><span class="hof-name muted">' +
        (isOnline ? '아직 온라인에 등록된 기록이 없습니다. 첫 번째 기록의 주인공이 되어보세요!' : '아직 이 기기에 등록된 기록이 없습니다.') +
        '</span><span></span><span></span><span></span></div>';
      return;
    }
    rows.forEach(function (it, i) {
      const row = document.createElement("div");
      row.className = "hof-row" + (i === 0 ? " rank-1" : "");
      const clsCol = it.classId === "gunner" ? "cyan-text" : (it.classId === "monk" ? "amber-text" : "gold-text");
      const clsTxt = it.classId === "gunner" ? "포수" : (it.classId === "monk" ? "파계승" : "무사");
      const rawNm = String(it.name || "무명 퇴마사");
      const isMobRec = !!it.isMobile || rawNm.indexOf("📱") === 0 || rawNm.indexOf("[모바일]") !== -1;
      const dispNm = rawNm.replace(/^📱/, "").replace(/\s*\[모바일\]/g, "").trim() || "무명 퇴마사";
      const mobTag = isMobRec ? '<span class="title-card" style="border-color:#67d6ff;color:#67d6ff;">📱모바일</span>' : '';
      const extraTag = (it.isDaily ? '<span class="title-card" style="border-color:#ffe26a;color:#ffe26a;">📅오늘</span>' :
        (it.title ? ('<span class="title-card">' + it.title + '</span>') : (it.partySize > 1 ? ('<span class="title-card">' + it.partySize + '인</span>') : ''))) + mobTag;
      row.innerHTML =
        '<span class="hof-rank">' + (i + 1) + '위</span>' +
        '<span class="hof-name">' + dispNm + extraTag + '</span>' +
        '<span class="' + clsCol + '">' + clsTxt + '</span>' +
        '<span class="jade-text">' + (it.cleared || 0) + '채 정화</span>' +
        '<span class="gold-text">' + Number(it.score || 0).toLocaleString() + '</span>';
      list.appendChild(row);
    });
  }

  function refreshHofModal(forceFetch) {
    renderClassRecordsInto("hof-class-records");
    document.querySelectorAll(".hof-tab").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-htab") === currentHofTab);
    });
    const pill = document.getElementById("hof-sync-pill");
    if (currentHofTab === "local") {
      if (pill) pill.textContent = "💾 이 기기 저장";
      renderHofRows(BES.Systems.loadHof(), false);
      return;
    }
    if (onlineHofCache && !forceFetch) {
      if (pill) pill.textContent = "🌐 구글 시트 연동";
      renderHofRows(onlineHofCache, true);
    } else {
      const list = document.getElementById("hof-list");
      if (pill) pill.textContent = "⏳ 불러오는 중...";
      if (list) list.innerHTML = '<div class="hof-row"><span class="hof-rank">⏳</span><span class="hof-name muted">구글 시트 랭킹을 불러오고 있습니다...</span><span></span><span></span><span></span></div>';
    }
    if (BES.Systems.fetchOnlineHof) {
      BES.Systems.fetchOnlineHof().then(function (res) {
        if (currentHofTab !== "online") return;
        if (res && res.ok) {
          onlineHofCache = res.records || [];
          if (pill) pill.textContent = "🌐 구글 시트 실시간 (" + onlineHofCache.length + "명)";
          renderHofRows(onlineHofCache, true);
        } else {
          if (pill) pill.textContent = "💾 오프라인 캐시";
          renderHofRows((res && res.records) || BES.Systems.loadHof(), false);
        }
      });
    }
  }

  function openHofModal(tabName, forceFetch) {
    BES.Audio.uiClick();
    if (typeof tabName === "string" && (tabName === "online" || tabName === "local")) {
      currentHofTab = tabName;
    }
    const hofEl = document.getElementById("modal-hof");
    if (hofEl) hofEl.classList.remove("hidden");
    refreshHofModal(forceFetch !== false);
  }

  function syncSettingsUI() {
    const s = state.settings;
    const bBgm = document.getElementById("btn-set-bgm");
    const bSfx = document.getElementById("btn-set-sfx");
    const bSmart = document.getElementById("btn-set-smartaim");
    const bVpad = document.getElementById("btn-set-vpad");
    const bHudMini = document.getElementById("btn-set-hudmini");
    if (bHudMini) {
      bHudMini.textContent = s.hudMini ? "초미니" : "표준 독";
      bHudMini.classList.toggle("active-toggle", !!s.hudMini);
    }
    stageEl.classList.toggle("hud-mini", !!s.hudMini);
    const topBgm = document.getElementById("btn-bgm");
    const topSfx = document.getElementById("btn-sound");
    if (bBgm) { bBgm.textContent = s.bgmEnabled ? "켜짐" : "꺼짐"; bBgm.classList.toggle("active-toggle", s.bgmEnabled); }
    if (bSfx) { bSfx.textContent = !s.muted ? "켜짐" : "꺼짐"; bSfx.classList.toggle("active-toggle", !s.muted); }
    if (bSmart) { bSmart.textContent = s.smartAim ? "켜짐" : "꺼짐"; bSmart.classList.toggle("active-toggle", s.smartAim); }
    const tm = BES.Input.getState().touchMode;
    if (bVpad) { bVpad.textContent = tm ? "켜짐" : "꺼짐"; bVpad.classList.toggle("active-toggle", tm); }
    const slBgm = document.getElementById("slider-bgm-vol");
    const valBgm = document.getElementById("val-bgm-vol");
    const slSfx = document.getElementById("slider-sfx-vol");
    const valSfx = document.getElementById("val-sfx-vol");
    const bv = Math.round((typeof s.bgmVol === "number" ? s.bgmVol : 0.80) * 100);
    const sv = Math.round((typeof s.sfxVol === "number" ? s.sfxVol : 0.85) * 100);
    if (slBgm) slBgm.value = String(bv);
    if (valBgm) valBgm.textContent = bv + "%";
    if (slSfx) slSfx.value = String(sv);
    if (valSfx) valSfx.textContent = sv + "%";
    if (topBgm) topBgm.textContent = s.bgmEnabled ? "🎵" : "🔇";
    if (topSfx) topSfx.textContent = s.muted ? "🔇" : "🔊";
  }

  function openSettingsModal() {
    BES.Audio.uiClick();
    syncSettingsUI();
    document.getElementById("modal-settings").classList.remove("hidden");
  }

  const KEY_LABELS = {
    reload: "장전", dash: "회피", talisman: "부적", tacticalF: "전술기",
    skillQ: "비기", consumable: "소모품", moveUp: "이동↑", moveDown: "이동↓",
    moveLeft: "이동←", moveRight: "이동→"
  };
  function formatKeyCode(code) {
    if (!code) return "-";
    if (code.indexOf("Key") === 0) return code.slice(3);
    if (code === "ShiftLeft" || code === "ShiftRight") return "Shift";
    if (code === "Space") return "Space";
    if (code === "ArrowUp") return "↑";
    if (code === "ArrowDown") return "↓";
    if (code === "ArrowLeft") return "←";
    if (code === "ArrowRight") return "→";
    return code;
  }
  function renderKeymapGrid() {
    const grid = document.getElementById("keymap-grid");
    if (!grid) return;
    const binds = state.settings.keybindings || {};
    grid.innerHTML = "";
    Object.keys(KEY_LABELS).forEach(function (act) {
      const row = document.createElement("div");
      row.className = "keymap-item";
      const btn = document.createElement("button");
      btn.className = "keymap-bind-btn" + (listeningAction === act ? " listening" : "");
      btn.textContent = listeningAction === act ? "키 누르세요..." : formatKeyCode(binds[act]);
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        listeningAction = act;
        renderKeymapGrid();
      });
      row.innerHTML = "<span>" + KEY_LABELS[act] + "</span>";
      row.appendChild(btn);
      grid.appendChild(row);
    });
    document.querySelectorAll(".preset-btn").forEach(function (pb) {
      pb.classList.toggle("active", pb.getAttribute("data-preset") === (state.settings.keyPreset || "arcade"));
    });
  }
  function applyLoadedSettings() {
    const s = state.settings;
    window.__BES_BINDS = s.keybindings || {};
    if (BES.Audio.setBgmVolume) BES.Audio.setBgmVolume(typeof s.bgmVol === "number" ? s.bgmVol : 0.80);
    if (BES.Audio.setSfxVolume) BES.Audio.setSfxVolume(typeof s.sfxVol === "number" ? s.sfxVol : 0.85);
    if (BES.Audio.isMuted() !== s.muted) BES.Audio.toggleMute();
    BES.Audio.setBgmEnabled(s.bgmEnabled);
    selectedClass = s.defaultClass || "warrior";
    selectedPartySize = s.defaultParty || 1;
    Object.assign(selectedBeasts, s.defaultBeasts || {});
    document.querySelectorAll(".select-card").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-class") === selectedClass); });
    document.querySelectorAll(".party-btn").forEach(function (b) { b.classList.toggle("active", parseInt(b.getAttribute("data-party"), 10) === selectedPartySize); });
    document.querySelectorAll(".beast-toggle").forEach(function (b) { b.classList.toggle("active", !!selectedBeasts[b.getAttribute("data-beast")]); });
    updatePartyPreview();
    syncSettingsUI();
    renderKeymapGrid();
  }

  function bindUI() {
    document.querySelectorAll(".select-card").forEach(function (btn) {
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        document.querySelectorAll(".select-card").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        selectedClass = btn.getAttribute("data-class");
      });
    });

    document.querySelectorAll(".party-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        document.querySelectorAll(".party-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        selectedPartySize = parseInt(btn.getAttribute("data-party"), 10) || 1;
        updatePartyPreview();
      });
    });
    updatePartyPreview();

    document.querySelectorAll(".beast-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        const id = btn.getAttribute("data-beast");
        selectedBeasts[id] = !selectedBeasts[id];
        btn.classList.toggle("active", selectedBeasts[id]);
      });
    });

    document.querySelectorAll(".mut-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        document.querySelectorAll(".mut-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        selectedMutator = btn.getAttribute("data-mut") || "none";
      });
    });
    document.querySelectorAll(".preset-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        BES.Audio.uiClick();
        const pid = btn.getAttribute("data-preset");
        const pr = BES.Systems.KEY_PRESETS[pid];
        if (!pr) return;
        state.settings.keyPreset = pid;
        state.settings.keybindings = Object.assign({}, pr.binds);
        window.__BES_BINDS = state.settings.keybindings;
        BES.Systems.saveSettings(state.settings);
        renderKeymapGrid();
        showToast("키 프리셋 [" + pr.label + "] 적용됨");
      });
    });
    window.addEventListener("keydown", function (e) {
      if (!listeningAction) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== "Escape") {
        state.settings.keybindings = state.settings.keybindings || {};
        state.settings.keybindings[listeningAction] = e.code;
        window.__BES_BINDS = state.settings.keybindings;
        BES.Systems.saveSettings(state.settings);
      }
      listeningAction = null;
      renderKeymapGrid();
    }, true);
    document.getElementById("btn-start-game").addEventListener("click", startNewRun);
    const modalGuide = document.getElementById("modal-guide");
    function openGuideModal(tabName) {
      if (!modalGuide) { showOpening(0); return; }
      const t = tabName || "combat";
      modalGuide.querySelectorAll(".guide-tab").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-gtab") === t);
      });
      modalGuide.querySelectorAll(".guide-pane").forEach(function (p) {
        p.classList.toggle("hidden", p.getAttribute("data-gpane") !== t);
      });
      modalGuide.classList.remove("hidden");
    }
    document.getElementById("btn-open-guide").addEventListener("click", function () {
      BES.Audio.uiClick();
      openGuideModal("combat");
    });
    if (modalGuide) {
      modalGuide.querySelectorAll(".guide-tab").forEach(function (b) {
        b.addEventListener("click", function () {
          BES.Audio.uiClick();
          openGuideModal(b.getAttribute("data-gtab"));
        });
      });
      const gClose = document.getElementById("btn-guide-close");
      if (gClose) gClose.addEventListener("click", function () { BES.Audio.uiClick(); modalGuide.classList.add("hidden"); });
      const gReplay = document.getElementById("btn-guide-story-replay");
      if (gReplay) gReplay.addEventListener("click", function () { BES.Audio.uiClick(); modalGuide.classList.add("hidden"); showOpening(0); });
    }
    document.getElementById("btn-opening-skip").addEventListener("click", function () {
      BES.Audio.uiClick();
      closeOpening();
    });
    document.getElementById("btn-opening-prev").addEventListener("click", function () { stepOpening(-1); });
    document.getElementById("btn-opening-next").addEventListener("click", function () { stepOpening(1); });
    document.querySelectorAll("#opening-dots .op-dot").forEach(function (dot) {
      dot.addEventListener("click", function () {
        BES.Audio.uiClick();
        openingSlideIdx = parseInt(dot.getAttribute("data-dot"), 10) || 0;
        renderOpeningSlide();
      });
    });
    document.getElementById("btn-title-fullscreen").addEventListener("click", function () { toggleFullscreen(true); });

    const btnSound = document.getElementById("btn-sound");
    function syncSoundLabel() { btnSound.textContent = BES.Audio.isMuted() ? "🔇" : "🔊"; }
    btnSound.addEventListener("click", function () { BES.Audio.toggleMute(); syncSoundLabel(); });

    const btnVpad = document.getElementById("btn-vpad-toggle");
    btnVpad.addEventListener("click", function () {
      BES.Audio.uiClick();
      BES.Input.setTouchMode(!BES.Input.getState().touchMode, stageEl, touchLayer, btnVpad);
    });

    document.getElementById("btn-fullscreen").addEventListener("click", function () { toggleFullscreen(true); });
    document.getElementById("btn-menu").addEventListener("click", togglePause);
    document.getElementById("btn-home").addEventListener("click", returnToTitle);

    const wsPillEl = document.getElementById("eq-slot-weapon");
    if (wsPillEl) wsPillEl.addEventListener("click", function () {
      if (state.mode === "playing" && state.scene === "indoor") BES.Entities.swapWeapon(state);
    });
    document.getElementById("btn-shop-respawn").addEventListener("click", respawnFromShop);
    document.getElementById("btn-shop-home").addEventListener("click", returnToTitle);

    document.getElementById("btn-briefing-next").addEventListener("click", advanceNextStage);
    document.getElementById("btn-briefing-home").addEventListener("click", returnToTitle);
    const btnReroll = document.getElementById("btn-reward-reroll");
    if (btnReroll) btnReroll.addEventListener("click", rerollRewards);

    document.getElementById("btn-resume").addEventListener("click", togglePause);
    document.getElementById("btn-pause-vpad").addEventListener("click", function () {
      BES.Audio.uiClick();
      BES.Input.setTouchMode(!BES.Input.getState().touchMode, stageEl, touchLayer, btnVpad);
    });
    document.getElementById("btn-pause-sound").addEventListener("click", function () { BES.Audio.toggleMute(); syncSoundLabel(); });
    document.getElementById("btn-pause-restart").addEventListener("click", startNewRun);
    document.getElementById("btn-pause-home").addEventListener("click", returnToTitle);

    const btnPauseLog = document.getElementById("btn-pause-log");
    if (btnPauseLog && BES.ErrorLogger) {
      btnPauseLog.addEventListener("click", function () {
        BES.Audio.uiClick();
        BES.ErrorLogger.downloadLog();
        showToast("오류·상태 기록 파일(.txt)을 저장했습니다.");
      });
    }
    const btnErrLog = document.getElementById("btn-error-log");
    if (btnErrLog && BES.ErrorLogger) {
      btnErrLog.addEventListener("click", function () { BES.Audio.uiClick(); BES.ErrorLogger.downloadLog(); });
    }

    document.getElementById("btn-go-retry").addEventListener("click", startNewRun);
    document.getElementById("btn-go-home").addEventListener("click", returnToTitle);
    document.getElementById("btn-go-hof").addEventListener("click", function () { openHofModal("online", true); });
    document.querySelectorAll(".diff-select-grid .diff-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.classList.contains("locked")) {
          BES.Audio.dryFire();
          showToast("🔒 보통 난이도에서 3채 이상 정화하면 어려움 난이도가 해금됩니다!");
          return;
        }
        BES.Audio.uiClick();
        selectedDiff = btn.getAttribute("data-diff") || "normal";
        syncDifficultyUI();
      });
    });
    document.getElementById("btn-open-codex").addEventListener("click", openCodexModal);
    document.getElementById("btn-codex-close").addEventListener("click", function () {
      BES.Audio.uiClick();
      document.getElementById("modal-codex").classList.add("hidden");
    });
    document.querySelectorAll(".codex-tab").forEach(function (tb) {
      tb.addEventListener("click", function () {
        BES.Audio.uiClick();
        renderCodex(tb.getAttribute("data-tab"));
      });
    });
    document.getElementById("btn-open-hof").addEventListener("click", function () { openHofModal("online", true); });
    document.getElementById("btn-hof-close").addEventListener("click", function () {
      BES.Audio.uiClick();
      document.getElementById("modal-hof").classList.add("hidden");
    });

    document.querySelectorAll(".hof-tab").forEach(function (b) {
      b.addEventListener("click", function () {
        BES.Audio.uiClick();
        currentHofTab = b.getAttribute("data-htab") || "online";
        refreshHofModal(false);
      });
    });
    const hofRefBtn = document.getElementById("btn-hof-refresh");
    if (hofRefBtn) hofRefBtn.addEventListener("click", function () {
      BES.Audio.uiClick();
      refreshHofModal(true);
    });
    document.getElementById("btn-save-hof").addEventListener("click", function () {
      if (state.hofRegistered) return;
      const btn = document.getElementById("btn-save-hof");
      const inp = document.getElementById("arcade-name-input");
      const name = (inp ? inp.value : "").trim() || "무명 퇴마사";
      const entry = {
        name: name,
        classId: state.classId,
        score: state.stats.totalScore,
        cleared: state.clearedStages,
        reach: state.highestReach,
        partySize: state.partySize || 1,
        isDaily: !!state.isDailyRun,
        isMobile: !!state.isMobileMode,
        title: (state.runTitles && state.runTitles.primary) ? state.runTitles.primary : ""
      };
      BES.Systems.addHofEntry(entry);
      state.settings.lastPlayerName = name;
      BES.Systems.saveSettings(state.settings);
      state.hofRegistered = true;
      if (btn) { btn.disabled = true; btn.textContent = "등록 중..."; }
      if (BES.Systems.submitOnlineHof) {
        BES.Systems.submitOnlineHof(entry).then(function (res) {
          if (btn) { btn.disabled = false; btn.textContent = "등록"; }
          document.getElementById("go-arcade-entry").classList.add("hidden");
          if (res && res.ok) {
            if (Array.isArray(res.records)) onlineHofCache = res.records;
            showToast("🌐 온라인 명예의 전당(구글 시트)에 [" + name + "] 기록이 등록되었습니다!");
          } else {
            showToast("💾 오프라인 상태 — 내 기기 기록실에 [" + name + "] 기록이 저장되었습니다.");
          }
          openHofModal("online", true);
        });
      } else {
        document.getElementById("go-arcade-entry").classList.add("hidden");
        showToast("🏆 명예의 전당에 [" + name + "] 기록이 등록되었습니다!");
        openHofModal("local", false);
      }
    });

    document.getElementById("btn-open-settings").addEventListener("click", openSettingsModal);
    document.getElementById("btn-pause-settings").addEventListener("click", openSettingsModal);
    document.getElementById("btn-settings-close").addEventListener("click", function () {
      BES.Audio.uiClick();
      document.getElementById("modal-settings").classList.add("hidden");
    });

    const toggleBgmAct = function () {
      state.settings.bgmEnabled = BES.Audio.toggleBgm();
      BES.Systems.saveSettings(state.settings);
      syncSettingsUI();
    };
    document.getElementById("btn-bgm").addEventListener("click", toggleBgmAct);
    document.getElementById("btn-pause-bgm").addEventListener("click", toggleBgmAct);
    document.getElementById("btn-set-bgm").addEventListener("click", toggleBgmAct);
    document.getElementById("btn-set-sfx").addEventListener("click", function () {
      state.settings.muted = BES.Audio.toggleMute();
      BES.Systems.saveSettings(state.settings);
      syncSettingsUI();
    });
    const slBgmEl = document.getElementById("slider-bgm-vol");
    if (slBgmEl) slBgmEl.addEventListener("input", function () {
      const v = Math.max(0, Math.min(1, Number(slBgmEl.value) / 100));
      state.settings.bgmVol = v;
      if (BES.Audio.setBgmVolume) BES.Audio.setBgmVolume(v);
      BES.Systems.saveSettings(state.settings);
      syncSettingsUI();
    });
    const slSfxEl = document.getElementById("slider-sfx-vol");
    if (slSfxEl) slSfxEl.addEventListener("input", function () {
      const v = Math.max(0, Math.min(1, Number(slSfxEl.value) / 100));
      state.settings.sfxVol = v;
      if (BES.Audio.setSfxVolume) BES.Audio.setSfxVolume(v);
      BES.Systems.saveSettings(state.settings);
      syncSettingsUI();
    });
    if (slSfxEl) slSfxEl.addEventListener("change", function () { BES.Audio.uiClick(); });
    document.querySelectorAll(".qping-btn").forEach(function (qb) {
      qb.addEventListener("click", function () {
        triggerQuickPing(parseInt(qb.getAttribute("data-ping"), 10) || 0);
      });
    });
    document.getElementById("btn-set-smartaim").addEventListener("click", function () {
      BES.Audio.uiClick();
      state.settings.smartAim = !state.settings.smartAim;
      BES.Systems.saveSettings(state.settings);
      syncSettingsUI();
    });
    document.getElementById("btn-set-vpad").addEventListener("click", function () {
      BES.Audio.uiClick();
      BES.Input.setTouchMode(!BES.Input.getState().touchMode, stageEl, touchLayer, btnVpad);
      syncSettingsUI();
    });
    document.getElementById("btn-set-hudmini").addEventListener("click", function () {
      BES.Audio.uiClick();
      state.settings.hudMini = !state.settings.hudMini;
      BES.Systems.saveSettings(state.settings);
      syncSettingsUI();
    });

    document.getElementById("btn-export-backup").addEventListener("click", function () {
      BES.Audio.uiClick();
      state.settings.defaultClass = selectedClass;
      state.settings.defaultParty = selectedPartySize;
      state.settings.defaultBeasts = Object.assign({}, selectedBeasts);
      BES.Systems.saveSettings(state.settings);
      const blob = new Blob([BES.Systems.exportBackupJson()], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "seongbul_backup_" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
      showToast("💾 기록 및 인터페이스 설정 백업(.json)을 저장했습니다.");
    });

    const fileInp = document.getElementById("input-import-json");
    document.getElementById("btn-import-backup").addEventListener("click", function () {
      BES.Audio.uiClick();
      if (fileInp) fileInp.click();
    });
    if (fileInp) {
      fileInp.addEventListener("change", function (ev) {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const res = BES.Systems.importBackupJson(String(reader.result || ""));
            state.settings = res.settings;
            applyLoadedSettings();
            renderBestRecordsOnTitle();
            showToast("📂 백업 데이터(기록·랭킹·설정)를 성공적으로 복원했습니다!");
          } catch (err) {
            showToast("⚠ 복원 실패: " + (err && err.message ? err.message : "잘못된 파일"));
          }
          fileInp.value = "";
        };
        reader.readAsText(file);
      });
    }

    document.getElementById("btn-guard-fs").addEventListener("click", function () {
      guardDismissed = true; portraitGuard.classList.add("hidden"); toggleFullscreen(true);
    });
    document.getElementById("btn-guard-dismiss").addEventListener("click", function () {
      guardDismissed = true; portraitGuard.classList.add("hidden");
    });

    BES.Input.init({
      stageEl: stageEl,
      canvasEl: canvasEl,
      touchLayer: touchLayer,
      toggleBtn: btnVpad,
      onGamepadPause: function () {
        if (state.mode === "playing" || state.mode === "paused") togglePause();
      },
      onGamepadConfirm: function () {
        if (state.mode === "shop") respawnFromShop();
        else if (state.mode === "briefing") advanceNextStage();
      },
      onGamepadStatus: function (isConn, name) {
        showToast(isConn ? ("🎮 게임패드 연결됨 — 트윈스틱 조작 활성!") : "🎮 게임패드 연결 해제됨");
        syncSettingsUI();
      },
      onKeySpecial: function (e) {
        if (document.activeElement && document.activeElement.tagName === "INPUT") {
          if (e.code === "Enter") {
            const aid = document.activeElement.id;
            if (aid === "lobby-room-code") {
              const jb = document.getElementById("btn-p2p-join");
              if (jb) jb.click();
            } else if (aid === "lobby-ws-url") {
              const cb = document.getElementById("btn-lobby-connect");
              if (cb) cb.click();
            } else if (aid === "arcade-name-input") {
              const sb = document.getElementById("btn-save-hof");
              if (sb) sb.click();
            }
          }
          return true;
        }
        if (openingActive) {
          if (e.code === "Escape") { BES.Audio.uiClick(); closeOpening(); return true; }
          if (e.code === "ArrowRight" || e.code === "Enter" || e.code === "Space") { stepOpening(1); return true; }
          if (e.code === "ArrowLeft") { stepOpening(-1); return true; }
          return true;
        }
        if (e.code === "Escape") {
          if (state.mode === "playing" || state.mode === "paused") { togglePause(); return true; }
        }
        if (state.mode === "playing" && (e.code === "KeyI")) {
          chipsExpanded = !chipsExpanded;
          renderLoadoutAndHiddenChips();
          return true;
        }
        if (state.mode === "playing" && state.scene === "indoor" && state.isMulti) {
          if (e.key >= "1" && e.key <= "4") {
            triggerQuickPing(parseInt(e.key, 10) - 1);
            return true;
          }
        }
        if (state.mode === "shop") {
          if (e.code === "Enter" || (e.code === "Space" && state.player && state.player.soulStones <= 0)) { respawnFromShop(); return true; }
          if (e.key >= "1" && e.key <= "5") {
            const idx = parseInt(e.key, 10) - 1;
            if (C.SHOP_ITEMS[idx]) buyShopItem(C.SHOP_ITEMS[idx].id);
            return true;
          }
          if (e.key === "6") { buyShopEquip("weapon"); return true; }
          if (e.key === "7") { buyShopEquip("shield"); return true; }
        }
        if (state.mode === "briefing") {
          if (e.key >= "1" && e.key <= "3") {
            const idx = parseInt(e.key, 10) - 1;
            if (state.rewardChoices[idx]) {
              BES.Audio.uiClick();
              state.rewardPickedIdx = idx;
              renderRewardChoices();
            }
            return true;
          }
          if (state.branchChoices && state.branchChoices.length >= 2) {
            if (e.code === "KeyA") { BES.Audio.uiClick(); state.branchPickedIdx = 0; renderBranchChoices(); return true; }
            if (e.code === "KeyB") { BES.Audio.uiClick(); state.branchPickedIdx = 1; renderBranchChoices(); return true; }
          }
          if (e.code === "KeyR") { rerollRewards(); return true; }
          if (e.code === "Enter") { advanceNextStage(); return true; }
        }
        return false;
      }
    });
  }


  // ---------------------------------------------------------
  // v2.7.0 통합 멀티플레이어 컨트롤러 (인터넷 P2P 폰·PC 방장 + 같은 Wi-Fi LAN)
  // ---------------------------------------------------------
  let lobbyClass = "warrior";
  let lobbyReady = false;
  let lobbyTab = "p2p"; // p2p | lan
  let currentShareText = "";
  const modalLobby = document.getElementById("modal-lobby");

  function setLobbyTab(mode) {
    lobbyTab = (mode === "lan") ? "lan" : "p2p";
    const tP2p = document.getElementById("tab-lobby-p2p");
    const tLan = document.getElementById("tab-lobby-lan");
    const pP2p = document.getElementById("lobby-p2p-panel");
    const pLan = document.getElementById("lobby-lan-panel");
    const lanTip = document.getElementById("lobby-lan-tip");
    const modeHint = document.getElementById("lobby-mode-hint");
    const subEl = document.getElementById("lobby-subtitle");

    if (tP2p) tP2p.classList.toggle("active", lobbyTab === "p2p");
    if (tLan) tLan.classList.toggle("active", lobbyTab === "lan");
    if (pP2p) pP2p.classList.toggle("hidden", lobbyTab !== "p2p");
    if (pLan) pLan.classList.toggle("hidden", lobbyTab !== "lan");
    if (lanTip) lanTip.classList.toggle("hidden", lobbyTab !== "lan");
    if (modeHint) {
      modeHint.textContent = lobbyTab === "p2p"
        ? "폰·PC 누구나 방장 가능 · LTE/5G 원격 합류 지원"
        : "방장 PC의 EXE/멀티실행.bat 서버와 같은 Wi-Fi에서 고속 연결";
    }
    if (subEl) {
      subEl.innerHTML = lobbyTab === "p2p"
        ? "스마트폰·PC 어디서든 방을 만들고 <strong>4자리 방 코드</strong>로 함께 출정하세요."
        : "방장 PC에서 <strong>성불시켜드립니다.exe</strong> 실행 후 같은 Wi-Fi 기기로 접속하세요.";
    }
  }

  function openLobbyModal(autoConnect, preferredTab, autoRoomCode) {
    if (modalLobby) modalLobby.classList.remove("hidden");
    const urlInp = document.getElementById("lobby-ws-url");
    if (urlInp && !urlInp.value) urlInp.value = BES.Net.getDefaultWsUrl();
    setLobbyTab(preferredTab || "p2p");

    if (autoRoomCode) {
      const rcInp = document.getElementById("lobby-room-code");
      if (rcInp) rcInp.value = autoRoomCode;
      BES.Net.joinP2PRoom(autoRoomCode);
      return;
    }
    if (autoConnect && lobbyTab === "lan") {
      BES.Net.connect(urlInp ? urlInp.value : "");
    }
  }

  function buildP2PShareInfo(code) {
    const isWeb = (window.location.protocol === "https:" || (window.location.protocol === "http:" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "localhost"));
    if (isWeb) {
      const link = window.location.origin + window.location.pathname + "?room=" + code;
      return { display: "방 코드 [" + code + "] · " + link, copy: link };
    }
    return { display: "방 코드 [" + code + "] (팀원 기기에서 코드 입력으로 합류!)", copy: code };
  }

  function renderLobbyUI(lb) {
    if (!lb) return;
    const isP2P = (lb.mode === "p2p" || BES.Net.getTransport() === "p2p");
    const pill = document.getElementById("lobby-status-pill");
    if (pill) {
      pill.textContent = (isP2P ? "P2P " : "LAN ") + (BES.Net.isHost() ? "방장 · " : "참가자 · ") + lb.players.length + " / " + lb.maxPlayers + "명";
    }
    const shareBanner = document.getElementById("lobby-share-banner");
    const shareUrl = document.getElementById("lobby-share-url");
    if (shareBanner && shareUrl) {
      if (isP2P && lb.roomCode) {
        const info = buildP2PShareInfo(lb.roomCode);
        shareUrl.textContent = info.display;
        currentShareText = info.copy;
        shareBanner.classList.remove("hidden");
      } else if (lb.lanIp) {
        const lanLink = "http://" + lb.lanIp + ":" + lb.port + "/?multi=1";
        shareUrl.textContent = lanLink;
        currentShareText = lanLink;
        shareBanner.classList.remove("hidden");
      }
    }
    const connBtn = document.getElementById("btn-lobby-connect");
    if (connBtn) connBtn.textContent = (BES.Net.isActive() && BES.Net.getTransport() === "ws") ? "정보 갱신" : "접속";
    const list = document.getElementById("lobby-players-list");
    if (list) {
      list.innerHTML = "";
      lb.players.forEach(function (pl) {
        const isMe = (pl.id === BES.Net.getPid());
        const clsColor = pl.classId === "gunner" ? "cyan-text" : (pl.classId === "monk" ? "amber-text" : "gold-text");
        const clsLabel = pl.classId === "gunner" ? "🔫 포수" : (pl.classId === "monk" ? "📿 파계승" : "⚔ 무사");
        const row = document.createElement("div");
        row.className = "lobby-player-row" + (isMe ? " is-me" : "") + (pl.ready ? " is-ready" : "");
        row.innerHTML =
          '<span><strong>' + (pl.isHost ? "👑 " : "") + pl.name + (isMe ? " (나)" : "") + '</strong></span>' +
          '<span class="' + clsColor + '">' + clsLabel + '</span>' +
          '<span class="' + (pl.ready ? "jade-text" : "muted") + '">' + (pl.ready ? "준비 완료" : "대기 중") + '</span>';
        list.appendChild(row);
      });
    }
    const startBtn = document.getElementById("btn-lobby-start");
    if (startBtn) {
      startBtn.disabled = !BES.Net.isHost() || lb.players.length < 1;
      startBtn.textContent = BES.Net.isHost()
        ? ("방장 출정 개시 (" + lb.players.length + "인 협동)")
        : "방장이 출정을 시작할 때까지 대기 중...";
    }
  }

  function startMultiRun(lb) {
    const plist = (lb && lb.players) ? lb.players : [];
    state.isMulti = true;
    state.multiWaitingShop = false;
    state.diffId = (lb && lb.diffId) || "normal";
    state.isDailyRun = !!dailyChallengeOn;
    state.isMobileMode = !!mobileModeOn;
    if (BES.RNG) BES.RNG.initDaily(state.isDailyRun);
    if (lb && lb.beasts) Object.assign(selectedBeasts, lb.beasts);
    state.partySize = Math.max(1, Math.min(5, plist.length));
    state.stageNum = 1;
    state.highestReach = 1;
    state.clearedStages = 0;
    state.fastestStage1 = null;
    state.lastConceptId = null;
    state.lastBossGimmick = null;
    state.chapterMod = null;
    state.branchChoices = [];
    state.branchPickedIdx = 0;
    state.netSfxQueue = [];
    state.multiMvpRows = null;
    state.timerActive = true;
    state.timeLeft = C.TIME_LIMIT;
    state.stageTimeLeft = getStageTimeLimit();
    state.lastDrumSec = 11;
    state.timeFreezeTimer = 0;
    state.purifyAnim = 0;
    state.bossLootTimer = 0;
    state.combo = 0;
    state.streak = 0;
    state.upgrades = { atk: 0, def: 0, hp: 0, spd: 0, tech: 0 };
    state.equip = { weaponOwned: false, weaponLevel: -1, activeWeapon: "default", shieldLevel: -1 };
    state.relics = {};
    state.passives = [];
    state.stageExorciseTotals = {};
    state.unlockedStageBuffs = {};
    state.hiddenBuffStacks = {};
    state.vows = BES.Systems.createRunVows();
    state.vowRunNewBests = {};
    state.onVowChanged = function () { renderLoadoutAndHiddenChips(); };
    state.stats = {
      stageScore: 0, totalScore: 0, stageDmgDealt: 0, totalDmgDealt: 0,
      stageDmgTaken: 0, totalDmgTaken: 0, stageExorcised: 0, totalExorcised: 0,
      stageDeaths: 0, totalDeaths: 0, totalKarma: 0, totalCloseDodges: 0,
      totalParries: 0, totalBackstabs: 0, totalLuckyExorcised: 0, totalBellsRung: 0, bossKills: 0
    };

    state.players = plist.map(function (info) {
      const ups = { atk: 0, def: 0, hp: 0, spd: 0, tech: 0 };
      const eq = { weaponOwned: false, weaponLevel: -1, activeWeapon: "default", shieldLevel: -1 };
      const pl = BES.Entities.createPlayer(info.classId || "warrior", state.diffId, ups, null, state.hiddenBuffStacks, {}, [], eq);
      pl.pid = info.id;
      pl.nick = info.name || pl.name;
      pl.dead = false;
      pl.deaths = 0;
      pl.upgrades = ups;
      return pl;
    });

    const myPid = BES.Net.getPid();
    state.player = state.players.find(function (x) { return x.pid === myPid; }) || state.players[0];
    state.classId = state.player.classId;
    state.upgrades = state.player.upgrades;
    state.equip = state.player.equip;
    state.relics = state.player.relics;
    state.passives = state.player.passives;

    if (modalLobby) modalLobby.classList.add("hidden");
    screenTitle.classList.add("hidden");
    modalShop.classList.add("hidden");
    modalBriefing.classList.add("hidden");
    modalPause.classList.add("hidden");
    modalGameOver.classList.add("hidden");
    hudTop.classList.remove("hidden");
    hudBottom.classList.remove("hidden");

    const vReload = document.getElementById("vbtn-reload");
    if (vReload) {
      if (state.classId === "gunner") vReload.classList.remove("hidden");
      else vReload.classList.add("hidden");
    }
    const vTac = document.getElementById("vbtn-tac");
    if (vTac) {
      vTac.innerHTML = (state.classId === "warrior" ? "칼등" : (state.classId === "monk" ? "사자후" : "짚인형")) + "<br><small>F</small>";
    }
    const vQ = document.getElementById("vbtn-q");
    if (vQ) {
      vQ.innerHTML = (state.classId === "monk" ? "회복" : "비기") + "<br><small>Q</small>";
    }

    if (BES.Net.isHost()) {
      enterMultiStageHost(1);
    } else {
      state.scene = "indoor";
    }
    state.mode = "playing";
  }

  function enterMultiStageHost(stageNum) {
    state.stageNum = stageNum;
    if (stageNum > state.highestReach) state.highestReach = stageNum;
    // 파티 평균 단수 계산
    let lvSum = 0;
    for (let i = 0; i < state.players.length; i++) lvSum += (state.players[i].level || 1);
    const avgLv = Math.max(1, Math.round(lvSum / Math.max(1, state.players.length)));

    const conceptId = pickRandomConceptId();
    const diffCfg = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
    const stageSpec = C.getStageSpec(stageNum, state.partySize, conceptId, avgLv);
    stageSpec.scoreMult = diffCfg.scoreMult || 1.0;

    state.building = BES.MapBuilder.createIndoorBuilding(stageSpec, diffCfg, {
      lastBossGimmick: state.lastBossGimmick,
      chapterMod: state.chapterMod
    });
    if (state.building.bossGimmick) state.lastBossGimmick = state.building.bossGimmick;
    BES.AI.buildGrid(state.building);
    state.scene = "indoor";
    state.purifyAnim = 0;
    state.bossLootTimer = 0;
    clearCombatArrays();

    const sp = state.building.entrySpawnPos;
    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      const offX = (i - (state.players.length - 1) / 2) * 38;
      if (state.chapterMod && state.chapterMod.id === "tal_rich") pl.talismans += 2;
      pl.x = sp.x + offX;
      pl.y = sp.y;
      pl.invulnTimer = 1.6;
      pl.dashCd = 0; pl.dashTimer = 0; pl.attackCd = 0; pl.tacticalCd = 0;
      pl.vanguardTimer = 3.0;
    }

    BES.Camera.reset(state.building.worldW, state.building.worldH, state.player.x, state.player.y);
    BES.AI.updateFlowField(0, state.player.x, state.player.y, true);
    state.timerActive = true;
    state.stageTimeLeft = getStageTimeLimit();
    state.lastDrumSec = 11;
    state.stats.stageScore = 0; state.stats.stageDmgDealt = 0; state.stats.stageDmgTaken = 0; state.stats.stageExorcised = 0;
    setupBeastsForIndoor(state.building);
    for (let i = 0; i < stageSpec.initialSpawn; i++) {
      BES.Entities.spawnHostage(state, i === 0 ? "melee1" : null);
    }
    if (BES.Entities.initAnimalSlots) BES.Entities.initAnimalSlots(state);
    state.coreGuideTimer = 1.5;
    if (stageSpec.num === 1) {
      state.fieldGuideTimer = 10.0;
      state.fieldGuideCoreDone = false;
      state.fieldGuideHostageDone = false;
    } else {
      state.fieldGuideTimer = 0;
    }
    BES.Audio.scrollReveal();
    showConceptScroll(stageSpec);
    if (state.building.bossGimmick) showBossCutin(state.building);
    BES.Net.sendHostEvent("stage_enter", { stageNum: stageNum, conceptId: conceptId, avgLv: avgLv });
  }

  function advanceMultiNextStage() {
    // 대기자(사망했던 플레이어)는 1단 · 체력 100% · 사망 성장 가속 적용 상태로 부활!
    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      if (pl.dead) {
        pl.dead = false;
        pl.level = 1;
        pl.exp = 0;
        pl.expNext = 58;
        BES.Entities.recalcPlayerStats(pl, pl.upgrades, state.hiddenBuffStacks, pl.relics, pl.passives);
        pl.hp = pl.maxHp;
        pl.talismans = Math.max(2, pl.talismans);
      }
    }
    enterMultiStageHost(state.stageNum + 1);
    state.mode = "playing";
  }

  function respawnMultiWipe() {
    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      pl.dead = false;
      pl.level = 1;
      pl.exp = 0;
      pl.expNext = 58;
      BES.Entities.recalcPlayerStats(pl, pl.upgrades, state.hiddenBuffStacks, pl.relics, pl.passives);
      pl.hp = pl.maxHp;
      pl.talismans = Math.max(2, pl.talismans);
    }
    enterMultiStageHost(1);
    state.mode = "playing";
  }

  function buildMultiSnapshot() {
    const b = state.building;
    const sealPillars = [];
    if (b && b.pillars) {
      for (let pi = 0; pi < b.pillars.length; pi++) {
        const pl = b.pillars[pi];
        if (pl.sealPillar || pl.hitFlash > 0) {
          sealPillars.push({
            idx: pi,
            seal: !!pl.sealPillar,
            hp: Math.ceil(pl.sealHp || 0),
            maxHp: pl.sealMaxHp || 1,
            broken: !!pl.sealBroken,
            hitFlash: Math.round((pl.hitFlash || 0) * 100) / 100
          });
        }
      }
    }
    return {
      mode: state.mode,
      scene: state.scene,
      stageNum: state.stageNum,
      timeLeft: Math.round(state.timeLeft * 10) / 10,
      stageTimeLeft: Math.round(state.stageTimeLeft * 10) / 10,
      timeFreezeTimer: Math.round(state.timeFreezeTimer * 10) / 10,
      bossLootTimer: Math.round((state.bossLootTimer || 0) * 10) / 10,
      purifyAnim: Math.round((state.purifyAnim || 0) * 100) / 100,
      stats: { totalScore: state.stats.totalScore, stageScore: state.stats.stageScore },
      b: b ? {
        hp: Math.round(b.hp), maxHp: b.maxHp, stageNum: b.stageNum,
        conceptId: b.concept.id,
        coreCx: Math.round(b.core.cx), coreCy: Math.round(b.core.cy),
        coreHitFlash: Math.round((b.core.hitFlash || 0) * 100) / 100,
        eyeHitTimer: Math.round((b.core.eyeHitTimer || 0) * 100) / 100,
        eyeWinceTimer: Math.round((b.core.eyeWinceTimer || 0) * 100) / 100,
        corePhase: b.corePhase || 1,
        isolated: !!b.isolated,
        eyeState: b.eyeState,
        eyeTimer: Math.round((b.eyeTimer || 0) * 10) / 10,
        remainingPool: b.remainingPool, maxConcurrent: b.maxConcurrent,
        slainKarmaCount: b.slainKarmaCount || 0,
        bossGimmick: b.bossGimmick || null,
        coreTelegraph: Math.round((b.coreTelegraph || 0) * 100) / 100,
        coreNextPos: b.coreNextPos ? { x: Math.round(b.coreNextPos.x), y: Math.round(b.coreNextPos.y) } : null,
        bossSubGimmick: b.bossSubGimmick || null,
        arena: { left: b.arena.left, right: b.arena.right, top: b.arena.top, bottom: b.arena.bottom },
        crushing: b.crushing ? { active: !!b.crushing.active, insetX: Math.round(b.crushing.insetX), insetY: Math.round(b.crushing.insetY), pushFlash: Math.round((b.crushing.pushFlash || 0) * 100) / 100 } : null,
        pillarBeams: (b.pillarBeams || []).map(function (bm) { return { x1: bm.x1, y1: bm.y1, x2: bm.x2, y2: bm.y2, phase: bm.phase }; }),
        mission: b.mission ? {
          kind: b.mission.kind, status: b.mission.status, timer: Math.round((b.mission.timer || 0) * 10) / 10,
          doneCount: b.mission.doneCount || 0, totalCount: b.mission.totalCount || 3,
          candles: b.mission.candles ? b.mission.candles.map(function (cd) { return { x: cd.x, y: cd.y, lit: !!cd.lit, r: cd.r || 18 }; }) : null
        } : null,
        mergeCluster: b.mergeCluster ? { x: Math.round(b.mergeCluster.x), y: Math.round(b.mergeCluster.y), timer: Math.round(b.mergeCluster.timer * 10) / 10, maxTimer: b.mergeCluster.maxTimer, pts: b.mergeCluster.pts } : null,
        mirrorShield: b.mirrorShield ? {
          side: b.mirrorShield.side,
          cx: Math.round(b.mirrorShield.cx), cy: Math.round(b.mirrorShield.cy),
          x: Math.round(b.mirrorShield.x), y: Math.round(b.mirrorShield.y),
          w: b.mirrorShield.w, h: b.mirrorShield.h,
          rotates: !!b.mirrorShield.rotates, rotWarn: !!b.mirrorShield.rotWarn,
          hitFlash: Math.round((b.mirrorShield.hitFlash || 0) * 100) / 100
        } : null,
        pillars: (b.pillars || []).map(function (pl) {
          return {
            x: Math.round(pl.x), y: Math.round(pl.y), w: pl.w, h: pl.h,
            seal: !!pl.sealPillar, hp: Math.ceil(pl.sealHp || 0), maxHp: pl.sealMaxHp || 1,
            broken: !!pl.sealBroken, hitFlash: Math.round((pl.hitFlash || 0) * 100) / 100
          };
        }),
        bell: b.bell ? {
          x: Math.round(b.bell.x), y: Math.round(b.bell.y), r: b.bell.r || 22,
          rung: !!b.bell.rung,
          ringAnim: Math.round((b.bell.ringAnim || 0) * 100) / 100,
          resonanceTimer: Math.round((b.bell.resonanceTimer || 0) * 10) / 10,
          resonanceUsed: !!b.bell.resonanceUsed
        } : null,
        incense: b.incense ? {
          x: Math.round(b.incense.x), y: Math.round(b.incense.y), r: b.incense.r || 20,
          used: !!b.incense.used,
          anim: Math.round((b.incense.anim || 0) * 100) / 100
        } : null,
        chests: (b.chests || []).map(function (ch) {
          return { x: Math.round(ch.x), y: Math.round(ch.y), r: ch.r || 18, opened: !!ch.opened, risky: !!ch.risky };
        }),
        sealPillars: sealPillars,
        mirrorClones: (b.mirrorClones || []).map(function (cl) {
          return { x: Math.round(cl.x), y: Math.round(cl.y), w: cl.w, h: cl.h, cx: Math.round(cl.cx), cy: Math.round(cl.cy), alive: !!cl.alive };
        })
      } : null,
      chapterMod: state.chapterMod ? { id: state.chapterMod.id, name: state.chapterMod.name, icon: state.chapterMod.icon, color: state.chapterMod.color, shortDesc: state.chapterMod.shortDesc, remainStages: state.chapterMod.remainStages } : null,
      allies: (state.allies || []).map(function (al) {
        return {
          id: al.id, typeId: al.typeId, x: Math.round(al.x), y: Math.round(al.y),
          hp: Math.ceil(al.hp), maxHp: al.maxHp,
          life: Math.round(al.life * 10) / 10, maxLife: al.maxLife,
          scale: al.scale || 1, hurtFlash: Math.round((al.hurtFlash || 0) * 100) / 100
        };
      }),
      beasts: (state.beasts || []).map(function (bs) {
        return { id: bs.id, x: Math.round(bs.x), y: Math.round(bs.y), procGlow: Math.round((bs.procGlow || 0) * 100) / 100 };
      }),
      decoy: state.decoy ? {
        x: Math.round(state.decoy.x), y: Math.round(state.decoy.y), r: state.decoy.r || 16,
        life: Math.round(state.decoy.life * 10) / 10, maxLife: state.decoy.maxLife || 4.2
      } : null,
      bindTraps: (state.bindTraps || []).map(function (tr) {
        return { x: Math.round(tr.x), y: Math.round(tr.y), r: tr.r || 58, life: Math.round(tr.life * 10) / 10, maxLife: tr.maxLife || 5.0 };
      }),
      players: state.players.map(function (pl) {
        return {
          pid: pl.pid, nick: pl.nick, classId: pl.classId, dead: !!pl.dead, deaths: pl.deaths || 0,
          x: Math.round(pl.x), y: Math.round(pl.y), facing: pl.facing, aimAngle: Math.round(pl.aimAngle * 100) / 100,
          walkTime: Math.round((pl.walkTime || 0) * 10) / 10,
          hp: Math.ceil(pl.hp), maxHp: pl.maxHp, level: pl.level, exp: pl.exp, expNext: pl.expNext,
          talismans: pl.talismans, soulStones: pl.soulStones, ammo: pl.ammo, magSize: pl.magSize,
          reloading: !!pl.reloading,
          reloadElapsed: Math.round((pl.reloadElapsed || 0) * 100) / 100,
          reloadTime: Math.round((pl.reloadTime || 1.2) * 100) / 100,
          isFocused: !!pl.isFocused,
          galeTimer: Math.round((pl.galeTimer || 0) * 10) / 10,
          dashCd: Math.round(pl.dashCd * 10) / 10, tacticalCd: Math.round(pl.tacticalCd * 10) / 10,
          consumable: pl.consumable, wardCharges: pl.wardCharges || 0,
          swingVisual: Math.round((pl.swingVisual || 0) * 100) / 100,
          swingDir: pl.swingDir || 1,
          swingWide: !!pl.swingWide,
          thrustVisual: Math.round((pl.thrustVisual || 0) * 100) / 100,
          thrustLen: pl.thrustLen || 118,
          thrustWide: !!pl.thrustWide,
          muzzleFlash: Math.round((pl.muzzleFlash || 0) * 100) / 100,
          gunRecoil: Math.round((pl.gunRecoil || 0) * 100) / 100,
          dashTimer: Math.round((pl.dashTimer || 0) * 100) / 100,
          hurtFlash: Math.round((pl.hurtFlash || 0) * 100) / 100,
          swordSoulCount: pl.swordSoulCount || 0,
          swordSoulReady: !!pl.swordSoulReady,
          beadPunchVisual: Math.round((pl.beadPunchVisual || 0) * 100) / 100,
          moktakVisual: Math.round((pl.moktakVisual || 0) * 100) / 100,
          monkKarmaCount: pl.monkKarmaCount || 0, monkKarmaReady: !!pl.monkKarmaReady,
          shieldGuardCd: Math.round((pl.shieldGuardCd || 0) * 10) / 10,
          pingText: pl.pingTimer > 0 ? (pl.pingText || "") : "",
          pingColor: pl.pingColor || "#ffe26a",
          pingTimer: Math.round((pl.pingTimer || 0) * 10) / 10,
          upgrades: pl.upgrades, equip: pl.equip
        };
      }),
      hostages: state.hostages.map(function (h) {
        return {
          id: h.id, typeId: h.typeId, role: h.role, elite: !!h.elite, broken: !!h.broken, scale: h.scale,
          x: Math.round(h.x), y: Math.round(h.y), hp: Math.ceil(h.hp), maxHp: h.maxHp,
          facingAngle: Math.round((h.facingAngle || 0) * 100) / 100,
          stunTimer: h.stunTimer > 0 ? 1 : 0, bindTimer: h.bindTimer > 0 ? 1 : 0,
          fearTimer: h.fearTimer > 0 ? 1 : 0,
          talismanHp: h.talismanHp, talismanMaxHp: h.talismanMaxHp, isAnimal: !!h.isAnimal, isMimic: !!h.isMimic, mimicRevealed: !!h.mimicRevealed, mimicGlitchClock: Math.round((h.mimicGlitchClock || 0) * 100) / 100, isMergedGiant: !!h.isMergedGiant, isMissionGolden: !!h.isMissionGolden, imprintedNick: h.imprintedNick || "", dogWarn: !!h.dogWarn, dogDash: !!h.dogDash,
          lungePhase: h.lungePhase || "none",
          lungeTimer: Math.round((h.lungeTimer || 0) * 100) / 100,
          lungeMaxWindup: h.lungeMaxWindup || 0.3,
          lungeTargetX: Math.round(h.lungeTargetX || h.x),
          lungeTargetY: Math.round(h.lungeTargetY || h.y),
          chargeTimer: Math.round((h.chargeTimer || 0) * 100) / 100,
          chargeMax: h.chargeMax || 0.28,
          chargeAimX: Math.round(h.chargeAimX || h.x),
          chargeAimY: Math.round(h.chargeAimY || h.y),
          enraged: !!h.enraged,
          tauntTimer: h.tauntTimer > 0 ? 1 : 0,
          confused: !!h.confused,
          fleeTimer: Math.round((h.fleeTimer || 0) * 10) / 10,
          hurtFlash: Math.round((h.hurtFlash || 0) * 100) / 100
        };
      }),
      projectiles: state.projectiles.map(function (pr) {
        return { owner: pr.owner, kind: pr.kind, x: Math.round(pr.x), y: Math.round(pr.y), vx: Math.round(pr.vx), vy: Math.round(pr.vy), r: pr.r, color: pr.color, silver: !!pr.silver };
      }),
      hazards: state.hazards.map(function (hz) {
        return { kind: hz.kind, x: Math.round(hz.x), y: Math.round(hz.y), r: hz.r || 0, halfW: hz.halfW || 0, delay: Math.round((hz.delay || 0) * 100) / 100, maxDelay: hz.maxDelay || 1, life: Math.round((hz.life || 0) * 10) / 10, maxLife: hz.maxLife || 1 };
      }),
      beams: (state.beams || []).slice(-10).map(function (bm) {
        return { x1: Math.round(bm.x1), y1: Math.round(bm.y1), x2: Math.round(bm.x2), y2: Math.round(bm.y2), color: bm.color, life: Math.round(bm.life * 100) / 100, maxLife: bm.maxLife || 0.35, width: bm.width || 3 };
      }),
      ascensions: (state.ascensions || []).slice(-10).map(function (as) {
        return { x: Math.round(as.x), y: Math.round(as.y), scale: as.scale || 1, color: as.color, life: Math.round(as.life * 100) / 100, maxLife: as.maxLife || 0.95 };
      }),
      rings: state.rings.slice(-12).map(function (rg) {
        return { x: Math.round(rg.x), y: Math.round(rg.y), r: Math.round(rg.r), maxR: Math.round(rg.maxR), color: rg.color, life: Math.round(rg.life * 100) / 100, maxLife: rg.maxLife };
      }),
      drops: state.drops.map(function (dr) {
        return {
          kind: dr.kind, x: Math.round(dr.x), y: Math.round(dr.y), value: dr.value,
          name: dr.name || "", enhanceLv: dr.enhanceLv || 0, imgKey: dr.imgKey || "", color: dr.color || "",
          life: Math.round((dr.life || 10) * 10) / 10, maxLife: dr.maxLife || 10
        };
      }),
      floatTexts: state.floatTexts.slice(-10).map(function (ft) {
        return { id: ft.id || 0, x: Math.round(ft.x), y: Math.round(ft.y), text: ft.text, color: ft.color, big: !!ft.big };
      }),
      sfxQueue: (state.netSfxQueue || []).slice(-10)
    };
  }

  function applyMultiSnapshot(sn) {
    if (!sn) return;
    // v2.8.11~13 안전장치: stage_enter / wipe 패킷 유실 시 스냅샷 기준으로 브리핑·상점 상태 자동 동기화
    const myPidSnap = BES.Net ? BES.Net.getPid() : 0;
    const mySnapP = (sn.players || []).find(function (x) { return x.pid === myPidSnap; });
    if (state.mode === "briefing" && sn.mode === "playing" && sn.b && sn.b.hp > 0 && sn.stageNum && sn.stageNum !== state.stageNum) {
      state.stageNum = sn.stageNum;
      state.multiWaitingShop = false;
      state.clientRewardPicked = false;
      const btnNext = document.getElementById("btn-briefing-next");
      if (btnNext) btnNext.disabled = false;
      modalBriefing.classList.add("hidden");
      modalShop.classList.add("hidden");
      state.mode = "playing";
      state.scene = "indoor";
      showToast("제 " + sn.stageNum + " 채 동시 돌입!");
    } else if ((state.mode === "shop" || state.multiWaitingShop) && sn.mode === "playing" && mySnapP && !mySnapP.dead) {
      if (sn.stageNum) state.stageNum = sn.stageNum;
      state.multiWaitingShop = false;
      modalShop.classList.add("hidden");
      modalBriefing.classList.add("hidden");
      state.mode = "playing";
      state.scene = "indoor";
      showToast("제 " + (sn.stageNum || state.stageNum) + " 채 동시 돌입!");
    } else if (sn.mode === "shop" && (state.mode !== "shop" || state.multiWaitingShop)) {
      state.multiWaitingShop = false;
      state.mode = "shop";
      renderShopModal("파티 전멸");
      modalShop.classList.remove("hidden");
    }
    state.timeLeft = sn.timeLeft;
    state.stageTimeLeft = sn.stageTimeLeft;
    state.timeFreezeTimer = sn.timeFreezeTimer || 0;
    state.bossLootTimer = sn.bossLootTimer || 0;
    state.purifyAnim = sn.purifyAnim || 0;
    if (sn.stats) {
      state.stats.totalScore = sn.stats.totalScore;
      state.stats.stageScore = sn.stats.stageScore;
    }
    let needCamReset = false;
    if (sn.b) {
      if (!state.building || state.building.stageNum !== sn.b.stageNum || state.building.concept.id !== sn.b.conceptId) {
        const diffCfg = C.DIFFICULTIES[state.diffId] || C.DIFFICULTIES.normal;
        const spec = C.getStageSpec(sn.b.stageNum, state.partySize, sn.b.conceptId, 1);
        state.building = BES.MapBuilder.createIndoorBuilding(spec, diffCfg);
        needCamReset = true;
      }
      const b = state.building;
      b.hp = sn.b.hp;
      b.maxHp = sn.b.maxHp;
      b.core.cx = sn.b.coreCx;
      b.core.cy = sn.b.coreCy;
      b.core.x = b.core.cx - b.core.w / 2;
      b.core.y = b.core.cy - b.core.h / 2;
      b.core.hitFlash = sn.b.coreHitFlash || 0;
      b.core.eyeHitTimer = sn.b.eyeHitTimer || 0;
      b.core.eyeWinceTimer = sn.b.eyeWinceTimer || 0;
      b.corePhase = sn.b.corePhase || 1;
      b.isolated = !!sn.b.isolated;
      b.eyeState = sn.b.eyeState;
      b.eyeTimer = sn.b.eyeTimer || 0;
      b.remainingPool = sn.b.remainingPool;
      b.slainKarmaCount = sn.b.slainKarmaCount;
      b.bossGimmick = sn.b.bossGimmick || null;
      b.coreTelegraph = sn.b.coreTelegraph || 0;
      b.coreNextPos = sn.b.coreNextPos || null;
      b.bossSubGimmick = sn.b.bossSubGimmick || null;
      if (sn.b.arena) { b.arena.left = sn.b.arena.left; b.arena.right = sn.b.arena.right; b.arena.top = sn.b.arena.top; b.arena.bottom = sn.b.arena.bottom; }
      b.crushing = sn.b.crushing || null;
      b.pillarBeams = sn.b.pillarBeams || [];
      b.mission = sn.b.mission || null;
      b.mergeCluster = sn.b.mergeCluster || null;
      b.mirrorShield = sn.b.mirrorShield || null;
      if (sn.b.pillars && sn.b.pillars.length > 0) {
        b.pillars = sn.b.pillars.map(function (pl, idx) {
          return {
            kind: "pillar", label: "내부 기둥 " + (idx + 1),
            x: pl.x, y: pl.y, w: pl.w, h: pl.h,
            sealPillar: !!pl.seal, sealHp: pl.hp, sealMaxHp: pl.maxHp, sealBroken: !!pl.broken,
            hitFlash: pl.hitFlash || 0, dmgTaken: 0, poisonCd: 5
          };
        });
      }

      // 랜덤 실내 오브젝트 좌표·상태를 방장 기준으로 완전 동기화
      b.bell = sn.b.bell ? {
        x: sn.b.bell.x, y: sn.b.bell.y, r: sn.b.bell.r || 22,
        rung: !!sn.b.bell.rung,
        ringAnim: sn.b.bell.ringAnim || 0,
        resonanceTimer: sn.b.bell.resonanceTimer || 0,
        resonanceUsed: !!sn.b.bell.resonanceUsed
      } : null;
      b.incense = sn.b.incense ? {
        x: sn.b.incense.x, y: sn.b.incense.y, r: sn.b.incense.r || 20,
        used: !!sn.b.incense.used,
        anim: sn.b.incense.anim || 0
      } : null;
      if (sn.b.chests) {
        b.chests = sn.b.chests.map(function (ch) {
          return { x: ch.x, y: ch.y, r: ch.r || 18, opened: !!ch.opened, openAnim: 0, risky: !!ch.risky };
        });
      }

      if (sn.b.mirrorClones) {
        b.mirrorClones = sn.b.mirrorClones.map(function (cl) {
          return { kind: "mirror_clone", x: cl.x, y: cl.y, w: cl.w, h: cl.h, cx: cl.cx, cy: cl.cy, alive: !!cl.alive, hitFlash: 0 };
        });
      }
    }
    const prevCmId = state.chapterMod ? (state.chapterMod.id + "_" + state.chapterMod.remainStages) : "";
    const nextCmId = sn.chapterMod ? (sn.chapterMod.id + "_" + sn.chapterMod.remainStages) : "";
    state.chapterMod = sn.chapterMod || null;
    if (prevCmId !== nextCmId) renderLoadoutAndHiddenChips();

    const prevAllyMap = {};
    for (let ai = 0; ai < state.allies.length; ai++) prevAllyMap[state.allies[ai].id] = state.allies[ai];
    state.allies = (sn.allies || []).map(function (al) {
      const old = prevAllyMap[al.id];
      al.r = 14; al.tx = al.x; al.ty = al.y;
      if (old && Math.hypot(al.x - old.x, al.y - old.y) < 160) {
        al.x = old.x; al.y = old.y;
        al.bobPhase = old.bobPhase || 0;
        al.animTime = old.animTime || 0;
      } else {
        al.bobPhase = elapsedTotal * 6;
        al.animTime = elapsedTotal * 7;
      }
      return al;
    });
    if (sn.beasts) {
      state.beasts = sn.beasts.map(function (bs, idx) {
        return { id: bs.id, x: bs.x, y: bs.y, bob: elapsedTotal * 3 + idx * 1.7, procGlow: bs.procGlow || 0 };
      });
    }
    state.decoy = sn.decoy ? {
      x: sn.decoy.x, y: sn.decoy.y, r: sn.decoy.r || 16,
      life: sn.decoy.life, maxLife: sn.decoy.maxLife || 4.2, bob: elapsedTotal * 7
    } : null;
    state.bindTraps = sn.bindTraps || [];

    if (sn.players) {
      const myPid = BES.Net.getPid();
      for (let i = 0; i < sn.players.length; i++) {
        const sp = sn.players[i];
        let local = state.players.find(function (x) { return x.pid === sp.pid; });
        let isNewLocal = false;
        if (!local) {
          local = BES.Entities.createPlayer(sp.classId, state.diffId, sp.upgrades, null, state.hiddenBuffStacks, {}, [], sp.equip);
          local.pid = sp.pid;
          state.players.push(local);
          isNewLocal = true;
        }
        const isMe = (sp.pid === myPid);
        local.nick = sp.nick; local.dead = sp.dead; local.deaths = sp.deaths;
        local.netTx = sp.x;
        local.netTy = sp.y;
        if (isNewLocal || needCamReset) {
          local.x = sp.x;
          local.y = sp.y;
        } else if (isMe) {
          const errD = Math.hypot(sp.x - local.x, sp.y - local.y);
          if (errD > 110) {
            local.x = sp.x; local.y = sp.y;
          } else if (errD > 12) {
            local.x += (sp.x - local.x) * 0.25;
            local.y += (sp.y - local.y) * 0.25;
          }
        }
        if (!isMe) {
          local.facing = sp.facing;
          local.aimAngle = sp.aimAngle;
          local.walkTime = sp.walkTime;
        }
        local.swingVisual = Math.max(local.swingVisual || 0, sp.swingVisual || 0);
        local.swingDir = sp.swingDir || 1;
        local.swingWide = !!sp.swingWide;
        local.thrustVisual = Math.max(local.thrustVisual || 0, sp.thrustVisual || 0);
        local.thrustLen = sp.thrustLen || 118;
        local.thrustWide = !!sp.thrustWide;
        local.muzzleFlash = Math.max(local.muzzleFlash || 0, sp.muzzleFlash || 0);
        local.gunRecoil = Math.max(local.gunRecoil || 0, sp.gunRecoil || 0);
        local.dashTimer = sp.dashTimer || 0;
        local.hurtFlash = Math.max(local.hurtFlash || 0, sp.hurtFlash || 0);
        local.swordSoulCount = sp.swordSoulCount || 0;
        local.swordSoulReady = !!sp.swordSoulReady;
        local.hp = sp.hp; local.maxHp = sp.maxHp; local.level = sp.level; local.exp = sp.exp; local.expNext = sp.expNext;
        local.talismans = sp.talismans; local.soulStones = sp.soulStones; local.ammo = sp.ammo; local.magSize = sp.magSize;
        local.reloading = !!sp.reloading;
        local.reloadElapsed = sp.reloadElapsed || 0;
        if (typeof sp.reloadTime === "number" && sp.reloadTime > 0) local.reloadTime = sp.reloadTime;
        local.isFocused = !!sp.isFocused;
        local.galeTimer = sp.galeTimer || 0;
        local.dashCd = sp.dashCd; local.tacticalCd = sp.tacticalCd; local.consumable = sp.consumable; local.wardCharges = sp.wardCharges;
        local.beadPunchVisual = Math.max(local.beadPunchVisual || 0, sp.beadPunchVisual || 0);
        local.moktakVisual = Math.max(local.moktakVisual || 0, sp.moktakVisual || 0);
        local.monkKarmaCount = sp.monkKarmaCount || 0; local.monkKarmaReady = !!sp.monkKarmaReady;
        local.shieldGuardCd = sp.shieldGuardCd || 0;
        if (sp.pingTimer > 0 && sp.pingText) {
          local.pingText = sp.pingText;
          local.pingColor = sp.pingColor || "#ffe26a";
          local.pingTimer = sp.pingTimer;
        } else if (!isMe) {
          local.pingTimer = 0;
        }
        const prevUpStr = JSON.stringify(local.upgrades || {});
        const prevEqStr = JSON.stringify(local.equip || {});
        if (sp.upgrades) local.upgrades = sp.upgrades;
        if (sp.equip) local.equip = sp.equip;
        const statsChanged = (JSON.stringify(local.upgrades || {}) !== prevUpStr) || (JSON.stringify(local.equip || {}) !== prevEqStr);
        if (statsChanged) {
          BES.Entities.recalcPlayerStats(local, local.upgrades, state.hiddenBuffStacks, local.relics || state.relics, local.passives || state.passives);
        }
        if (isMe) {
          state.player = local;
          state.upgrades = local.upgrades;
          state.equip = local.equip;
          if (statsChanged) BES.Entities.breakRunVow(state, "no_spend");
          if (state.mode === "shop" || state.multiWaitingShop) {
            renderShopModal();
          }
        }
      }
    }
    const prevHostMap = {};
    for (let hi = 0; hi < state.hostages.length; hi++) prevHostMap[state.hostages[hi].id] = state.hostages[hi];
    state.hostages = (sn.hostages || []).map(function (h) {
      const old = prevHostMap[h.id];
      h.r = h.elite ? 17 : 14;
      h.tx = h.x; h.ty = h.y;
      if (old && Math.hypot(h.x - old.x, h.y - old.y) < 180) {
        h.x = old.x; h.y = old.y;
        h.bobPhase = old.bobPhase || 0;
        h.animTime = old.animTime || 0;
      } else {
        h.bobPhase = elapsedTotal * 5;
        h.animTime = elapsedTotal * 7;
      }
      return h;
    });
    state.projectiles = (sn.projectiles || []).map(function (pr) { pr.life = 1; return pr; });
    state.hazards = sn.hazards || [];
    state.beams = sn.beams || [];
    state.ascensions = sn.ascensions || [];
    state.rings = sn.rings || [];
    state.drops = (sn.drops || []).map(function (dr) {
      dr.bob = elapsedTotal * 5;
      dr.life = typeof dr.life === "number" ? dr.life : 10;
      dr.maxLife = dr.maxLife || 10;
      return dr;
    });
    if (sn.floatTexts && sn.floatTexts.length > 0) {
      if (!state._seenFtIds) state._seenFtIds = {};
      for (let fi = 0; fi < sn.floatTexts.length; fi++) {
        const ft = sn.floatTexts[fi];
        if (ft.id && !state._seenFtIds[ft.id]) {
          state._seenFtIds[ft.id] = true;
          state.floatTexts.push({
            id: ft.id, x: ft.x, y: ft.y, vy: ft.big ? -48 : -34,
            text: ft.text, color: ft.color || "#fff", big: !!ft.big,
            life: ft.big ? 1.15 : 0.82, maxLife: ft.big ? 1.15 : 0.82
          });
        }
      }
    }
    if (sn.sfxQueue && sn.sfxQueue.length > 0) {
      if (!state._seenSfxIds) state._seenSfxIds = {};
      for (let si = 0; si < sn.sfxQueue.length; si++) {
        const sx = sn.sfxQueue[si];
        if (sx && sx.id && !state._seenSfxIds[sx.id]) {
          state._seenSfxIds[sx.id] = true;
          if (BES.Audio && BES.Audio.playNetSfx) BES.Audio.playNetSfx(sx.key, sx.arg);
        }
      }
    }
    if (needCamReset && state.building) {
      state.coreGuideTimer = 1.5;
      state.fieldGuideTimer = (state.building.stageNum === 1) ? 10.0 : 0;
      state.fieldGuideCoreDone = false; state.fieldGuideHostageDone = false;
      const fx = state.player ? state.player.x : state.building.entrySpawnPos.x;
      const fy = state.player ? state.player.y : state.building.entrySpawnPos.y;
      BES.Camera.reset(state.building.worldW, state.building.worldH, fx, fy);
    }
  }

  function initNetHandlers() {
    if (!BES.Net) return;
    BES.Net.setHandlers({
      onOpen: function (info) {
        const nick = (document.getElementById("lobby-nick") || {}).value || "퇴마사";
        BES.Net.sendJoinInfo(nick, lobbyClass, lobbyReady);
        const cb = document.getElementById("btn-lobby-connect");
        if (cb && BES.Net.getTransport() === "ws") cb.textContent = "정보 갱신";
        if (BES.Net.getTransport() === "p2p") {
          const code = BES.Net.getRoomCode();
          showToast(BES.Net.isHost() ? ("🌍 P2P 방 생성 완료! 방 코드: " + code) : ("🌍 P2P 방 [" + code + "] 합류 성공!"));
        } else {
          showToast("🏠 LAN 서버 연결 성공!");
        }
      },
      onAlreadyConnected: function () {
        const nick = (document.getElementById("lobby-nick") || {}).value || "퇴마사";
        BES.Net.sendJoinInfo(nick, lobbyClass, lobbyReady);
        showToast("이미 연결됨 — 닉네임·직업 정보를 갱신했습니다.");
      },
      onClose: function () {
        const cb = document.getElementById("btn-lobby-connect");
        if (cb) cb.textContent = "접속";
        const pill = document.getElementById("lobby-status-pill");
        if (pill) pill.textContent = "연결 대기";
      },
      onLobby: renderLobbyUI,
      onGameStarted: function (lb) { startMultiRun(lb); },
      onGameEnded: function () {
        if (state.mode === "gameover") return;
        returnToTitle(true);
      },
      onSnapshot: applyMultiSnapshot,
      onPeerLeft: function (rpid) {
        if (!state.isMulti || !state.players) return;
        const rp = state.players.find(function (x) { return x.pid === rpid; });
        if (rp) {
          rp.dead = true;
          rp.hp = 0;
          showToast("⚠ " + (rp.nick || "팀원") + " 연결이 끊어졌습니다.");
          if (state.mode === "playing" && BES.Entities.getAlivePlayers(state).length === 0) {
            handlePlayerDeath("파티 전멸");
          }
        }
      },
      onClientAction: function (rpid, action, payload) {
        const rp = state.players.find(function (x) { return x.pid === rpid; });
        if (!rp) return;
        if (action === "quick_ping") {
          const qp = (C.QUICK_PINGS || [])[payload.idx];
          if (qp) {
            rp.pingText = qp.icon + " " + qp.text;
            rp.pingColor = qp.color;
            rp.pingTimer = 2.6;
            if (BES.Audio.quickPing) BES.Audio.quickPing(payload.idx);
            if (BES.Entities.emitNetSfx) BES.Entities.emitNetSfx(state, "quickPing", payload.idx);
          }
        } else if (action === "shop_buy") {
          if (buyShopItemFor(rp, payload.itemId)) {
            BES.Net.sendSnapshot(buildMultiSnapshot(), performance.now(), true);
          }
        } else if (action === "shop_equip") {
          const savedP = state.player, savedEq = state.equip, savedUp = state.upgrades;
          state.player = rp; state.equip = rp.equip; state.upgrades = rp.upgrades;
          buyShopEquip(payload.slot, true);
          state.player = savedP; state.equip = savedEq; state.upgrades = savedUp;
          BES.Net.sendSnapshot(buildMultiSnapshot(), performance.now(), true);
        } else if (action === "reward_pick" && payload.ch) {
          const ch = payload.ch;
          if (ch.kind === "relic") rp.relics[ch.id] = (rp.relics[ch.id] || 0) + 1;
          else if (ch.kind === "passive" && rp.passives.indexOf(ch.id) === -1) rp.passives.push(ch.id);
          else if (ch.kind === "bonus_tal") rp.talismans += 4;
          else if (ch.kind === "bonus_soul") rp.soulStones += 4;
          BES.Entities.recalcPlayerStats(rp, rp.upgrades, state.hiddenBuffStacks, rp.relics, rp.passives);
        }
      },
      onHostEvent: function (ev, payload) {
        if (ev === "open_shop_wait") {
          state.multiWaitingShop = true;
          renderShopModal(payload.reason || "팀원 정화 대기 중");
          modalShop.classList.remove("hidden");
        } else if (ev === "wipe") {
          state.multiWaitingShop = false;
          state.mode = "shop";
          renderShopModal(payload.reason || "파티 전멸");
          modalShop.classList.remove("hidden");
        } else if (ev === "stage_clear") {
          state.multiWaitingShop = false;
          state.clientRewardPicked = false;
          modalShop.classList.add("hidden");
          state.clearedStages = payload.clearedStages || ((state.clearedStages || 0) + 1);
          const cliAwakened = evaluateVowsOnStageClear(state.clearedStages);
          renderBriefingVowBanner(cliAwakened);
          state.rewardRerollUsed = false;
          if (BES.RNG && BES.RNG.isDaily()) BES.RNG.reseed("REWARD_" + (state.stageNum || 1));
          state.rewardChoices = BES.Systems.generateRewardChoices(state);
          state.rewardPickedIdx = 0;
          state.mode = "briefing";
          const stNum = payload.stageNum || state.stageNum;
          const cName = payload.conceptName || ((state.building && state.building.concept && state.building.concept.name) || "악령 전각");
          document.getElementById("briefing-title").textContent = "제 " + stNum + " 채 정화 완료";
          document.getElementById("briefing-badge").textContent = cName + " · 누적 " + state.clearedStages + "채";
          document.getElementById("br-stage-score").textContent = (payload.stageScore || 0).toLocaleString();
          document.getElementById("br-clear-time").textContent = formatTime(payload.elapsed || 0) + " (+" + (payload.speedScore || 0) + ")";
          document.getElementById("br-total-score").textContent = (payload.totalScore || 0).toLocaleString();
          document.getElementById("br-dmg-dealt").textContent = (payload.stageDmgDealt || 0).toLocaleString();
          document.getElementById("br-dmg-taken").textContent = (payload.stageDmgTaken || 0).toLocaleString();
          document.getElementById("br-exorcised").textContent = (payload.stageExorcised || 0) + "명";
          document.getElementById("br-deaths").textContent = "업보 " + (payload.karmaCount || 0) + "회";
          const hpCur = state.player ? Math.ceil(state.player.hp) : 0;
          const hpMax = state.player ? state.player.maxHp : 100;
          const lvCur = state.player ? (state.player.level || 1) : 1;
          document.getElementById("br-hp-carry").textContent =
            "조기 정화 보너스(잔여 " + (payload.remainSec || 0) + "초): 공적 +" + (payload.speedScore || 0) + " · 경험치 +" + (payload.speedExp || 0) +
            "  |  남은 체력 " + hpCur + "/" + hpMax + " 그대로 계승 (" + lvCur + "단)";
          const btnNext = document.getElementById("btn-briefing-next");
          if (btnNext) {
            btnNext.disabled = false;
            btnNext.textContent = "선택 전리품 확정 (방장 이동 대기)";
          }
          renderRewardChoices();
          modalBriefing.classList.remove("hidden");
        } else if (ev === "stage_enter") {
          state.multiWaitingShop = false;
          state.clientRewardPicked = false;
          if (payload && payload.stageNum) state.stageNum = payload.stageNum;
          const btnNext = document.getElementById("btn-briefing-next");
          if (btnNext) btnNext.disabled = false;
          modalShop.classList.add("hidden");
          modalBriefing.classList.add("hidden");
          state.mode = "playing";
          state.scene = "indoor";
          showToast("제 " + (payload.stageNum || state.stageNum) + " 채 동시 돌입!");
        } else if (ev === "game_over") {
          state.clearedStages = payload.cleared || state.clearedStages;
          state.highestReach = payload.reach || state.highestReach;
          state.multiMvpRows = payload.mvpRows || null;
          if (typeof payload.totalScore === "number") state.stats.totalScore = payload.totalScore;
          if (typeof payload.totalDmgDealt === "number") state.stats.totalDmgDealt = payload.totalDmgDealt;
          if (typeof payload.totalDmgTaken === "number") state.stats.totalDmgTaken = payload.totalDmgTaken;
          if (typeof payload.totalExorcised === "number") state.stats.totalExorcised = payload.totalExorcised;
          if (typeof payload.totalDeaths === "number") state.stats.totalDeaths = payload.totalDeaths;
          showFinalGameOver();
        }
      },
      onHostLeft: function () {
        showToast("⚠ 방장이 나가 멀티 세션이 종료되었습니다.");
        returnToTitle(true);
      },
      onError: function (msg) { showToast("⚠ " + msg); }
    });

    const btnOpenLobby = document.getElementById("btn-open-lobby");
    if (btnOpenLobby) btnOpenLobby.addEventListener("click", function () {
      BES.Audio.uiClick();
      const isLocalExe = (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost");
      openLobbyModal(false, isLocalExe ? "p2p" : "p2p", null);
    });

    document.querySelectorAll(".lobby-mode-tab").forEach(function (tb) {
      tb.addEventListener("click", function () {
        BES.Audio.uiClick();
        const mode = tb.getAttribute("data-lmode") || "p2p";
        if (mode !== lobbyTab && BES.Net.isActive()) {
          BES.Net.disconnect();
          const sb = document.getElementById("lobby-share-banner");
          if (sb) sb.classList.add("hidden");
          const pl = document.getElementById("lobby-players-list");
          if (pl) pl.innerHTML = "";
        }
        setLobbyTab(mode);
      });
    });

    const btnP2pHost = document.getElementById("btn-p2p-host");
    if (btnP2pHost) btnP2pHost.addEventListener("click", function () {
      BES.Audio.uiClick();
      const nick = (document.getElementById("lobby-nick") || {}).value || "퇴마사";
      const pill = document.getElementById("lobby-status-pill");
      if (pill) pill.textContent = "방 생성 중...";
      BES.Net.createP2PRoom(nick, lobbyClass);
    });

    const btnP2pJoin = document.getElementById("btn-p2p-join");
    if (btnP2pJoin) btnP2pJoin.addEventListener("click", function () {
      BES.Audio.uiClick();
      const code = (document.getElementById("lobby-room-code") || {}).value || "";
      const pill = document.getElementById("lobby-status-pill");
      if (pill) pill.textContent = "방 참가 중...";
      BES.Net.joinP2PRoom(code);
    });

    const btnCopyShare = document.getElementById("btn-copy-share");
    if (btnCopyShare) btnCopyShare.addEventListener("click", function () {
      BES.Audio.uiClick();
      if (!currentShareText) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(currentShareText).then(function () {
          showToast("📋 초대 정보를 클립보드에 복사했습니다!");
        }).catch(function () {
          showToast("복사할 주소: " + currentShareText);
        });
      } else {
        showToast("공유 정보: " + currentShareText);
      }
    });

    const btnConn = document.getElementById("btn-lobby-connect");
    if (btnConn) btnConn.addEventListener("click", function () {
      BES.Audio.uiClick();
      const u = (document.getElementById("lobby-ws-url") || {}).value || "";
      BES.Net.connect(u);
    });
    const btnClose = document.getElementById("btn-lobby-close");
    if (btnClose) btnClose.addEventListener("click", function () {
      BES.Audio.uiClick();
      BES.Net.disconnect();
      const sb = document.getElementById("lobby-share-banner");
      if (sb) sb.classList.add("hidden");
      const pl = document.getElementById("lobby-players-list");
      if (pl) pl.innerHTML = "";
      if (modalLobby) modalLobby.classList.add("hidden");
    });
    const btnReady = document.getElementById("btn-lobby-ready");
    if (btnReady) btnReady.addEventListener("click", function () {
      BES.Audio.uiClick();
      lobbyReady = !lobbyReady;
      btnReady.textContent = lobbyReady ? "준비 취소" : "준비 완료";
      const nick = (document.getElementById("lobby-nick") || {}).value || "퇴마사";
      BES.Net.sendJoinInfo(nick, lobbyClass, lobbyReady);
    });
    const LOBBY_CLS_DESC = {
      warrior: "⚔ <strong>무사:</strong> 근접 딜러 · [F] 칼등 쳐내기 · [Q] 대성불진 · 추가무기: 퇴마 조선창",
      gunner:  "🔫 <strong>포수:</strong> 원거리 딜러 · [F] 짚인형 유인 · [Q] 영혼 도발 · 추가무기: 곡사 도탄총",
      monk:    "📿 <strong>파계승 (멀티전용):</strong> 탱커·힐러 · <strong>핵 공격 불가 · 인질 타격 성불</strong> · [F] 사자후(인질 분산) · [Q] 영석 비례 파티 전체 회복 · 무기: 염주 / 퇴마 목탁"
    };
    const nickInp = document.getElementById("lobby-nick");
    if (nickInp) {
      nickInp.addEventListener("input", function () {
        if (BES.Net.isActive()) BES.Net.sendJoinInfo(nickInp.value || "퇴마사", lobbyClass, lobbyReady);
      });
    }
    document.querySelectorAll(".lobby-cls-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        BES.Audio.uiClick();
        document.querySelectorAll(".lobby-cls-btn").forEach(function (x) { x.classList.remove("active"); });
        b.classList.add("active");
        lobbyClass = b.getAttribute("data-lclass") || "warrior";
        const descEl = document.getElementById("lobby-cls-desc");
        if (descEl && LOBBY_CLS_DESC[lobbyClass]) descEl.innerHTML = LOBBY_CLS_DESC[lobbyClass];
        const nick = (document.getElementById("lobby-nick") || {}).value || "퇴마사";
        BES.Net.sendJoinInfo(nick, lobbyClass, lobbyReady);
      });
    });
    const btnStart = document.getElementById("btn-lobby-start");
    if (btnStart) btnStart.addEventListener("click", function () {
      BES.Audio.uiClick();
      BES.Net.sendHostConfig(selectedDiff, selectedBeasts);
      BES.Net.sendStartGame();
    });

    // PWA 홈 화면 설치 버튼 자동 연동
    let deferredPwaPrompt = null;
    const btnPwa = document.getElementById("btn-pwa-install");
    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      deferredPwaPrompt = ev;
      if (btnPwa) btnPwa.classList.remove("hidden");
    });
    if (btnPwa) {
      btnPwa.addEventListener("click", function () {
        BES.Audio.uiClick();
        if (!deferredPwaPrompt) return;
        deferredPwaPrompt.prompt();
        deferredPwaPrompt.userChoice.then(function () {
          deferredPwaPrompt = null;
          btnPwa.classList.add("hidden");
        }).catch(function () {});
      });
    }
  }

  // 60 FPS 메인 루프 (10분 전체 시계 + 채별 1분 시계 + 막판 10초 북소리)
  // ---------------------------------------------------------

  let clientSfxAtkCd = 0;
  function stepClientPrediction(dt, inp) {
    if (clientSfxAtkCd > 0) clientSfxAtkCd -= dt;
    const p = state.player;
    const b = state.building;
    if (p && !p.dead && b && inp) {
      const mx = inp.moveX || 0, my = inp.moveY || 0;
      const mlen = Math.hypot(mx, my);
      const prevX = p.x, prevY = p.y;
      if (inp.dashPressed && p.dashCd <= 0 && (p.dashTimer || 0) <= 0) {
        let ddx = mx, ddy = my;
        if (Math.hypot(ddx, ddy) < 0.1) {
          ddx = Math.cos(p.aimAngle || 0);
          ddy = Math.sin(p.aimAngle || 0);
        } else {
          const dlen = Math.hypot(ddx, ddy);
          ddx /= dlen; ddy /= dlen;
        }
        p.dashDirX = ddx;
        p.dashDirY = ddy;
        p.dashTimer = 0.19;
        p.dashCd = p.dashMaxCd || 1.5;
        BES.Audio.dash();
      }
      if ((p.dashTimer || 0) > 0) {
        p.dashTimer = Math.max(0, p.dashTimer - dt);
        p.x += (p.dashDirX || 0) * (p.spd || 184) * 2.85 * dt;
        p.y += (p.dashDirY || 0) * (p.spd || 184) * 2.85 * dt;
        state.afterimages.push({ x: p.x, y: p.y, facing: p.facing, classId: p.classId, life: 0.2, maxLife: 0.2 });
      } else if (mlen > 0.05) {
        const effSpd = (p.spd || 184) * (1 - ((b.stageSpec && b.stageSpec.moveSlow) || 0));
        p.x += (mx / Math.max(1, mlen)) * effSpd * dt;
        p.y += (my / Math.max(1, mlen)) * effSpd * dt;
        p.walkTime = (p.walkTime || 0) + dt * 9;
      }
      const A = b.arena;
      p.x = Math.max(A.left + p.r, Math.min(A.right - p.r, p.x));
      p.y = Math.max(A.top + p.r, Math.min(A.bottom - p.r, p.y));
      function pushOutRect(rect) {
        const cx = Math.max(rect.x, Math.min(rect.x + rect.w, p.x));
        const cy = Math.max(rect.y, Math.min(rect.y + rect.h, p.y));
        const dx = p.x - cx, dy = p.y - cy, d2 = dx * dx + dy * dy;
        if (d2 < p.r * p.r) {
          const d = Math.sqrt(d2) || 0.001;
          p.x += (dx / d) * (p.r - d);
          p.y += (dy / d) * (p.r - d);
        }
      }
      if (b.core) pushOutRect(b.core);
      if (b.pillars) {
        for (let pi = 0; pi < b.pillars.length; pi++) {
          const pl = b.pillars[pi];
          pushOutRect({ x: pl.x + 2, y: pl.y + Math.round(pl.h * 0.42), w: pl.w - 4, h: Math.round(pl.h * 0.58) });
        }
      }
      p.vx = (p.x - prevX) / Math.max(0.001, dt);
      p.vy = (p.y - prevY) / Math.max(0.001, dt);
      if (p._autoAimLockTimer > 0) p._autoAimLockTimer = Math.max(0, p._autoAimLockTimer - dt);
      const predManualDrag = !!(inp.attackAiming && (inp.attackAimPower || 0) >= 0.25);
      const predSwinging = (p.swingVisual > 0 || p.thrustVisual > 0 || p.beadPunchVisual > 0 || p.moktakVisual > 0);
      let predAutoLocked = false;
      if (state.isMobileMode && !predManualDrag && (inp.attackHeld || predSwinging || p._autoAimLockTimer > 0) && BES.Entities && BES.Entities.computeMobileAutoAim) {
        const predTgt = BES.Entities.computeMobileAutoAim(state, p);
        if (predTgt) {
          p.aimAngle = predTgt.angle;
          p._autoAimAngle = predTgt.angle;
          if (inp.attackHeld) p._autoAimLockTimer = 0.24;
          p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
          predAutoLocked = true;
        } else if ((predSwinging || p._autoAimLockTimer > 0) && typeof p._autoAimAngle === "number") {
          p.aimAngle = p._autoAimAngle;
          p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
          predAutoLocked = true;
        }
      }
      if (!predAutoLocked && inp.hasAimAngle) {
        p.aimAngle = inp.aimAngle;
        p.facing = Math.cos(p.aimAngle) >= 0 ? 1 : -1;
      }
      // 즉각적인 로컬 타격감(모션/효과음) 선반영 (무기 종류·장전 상태 정확히 반영)
      if (inp.attackHeld && clientSfxAtkCd <= 0) {
        const useSp = !!(BES.Entities && BES.Entities.isUsingSpecialWeapon && BES.Entities.isUsingSpecialWeapon(p));
        if (p.classId === "warrior") {
          clientSfxAtkCd = 1 / Math.max(1.2, p.aspd || 2.0);
          if (useSp) { p.thrustVisual = 0.20; BES.Audio.slash(); }
          else { p.swingVisual = 0.19; p.swingDir = -(p.swingDir || 1); BES.Audio.slash(); }
        } else if (p.classId === "monk") {
          clientSfxAtkCd = 1 / Math.max(1.2, p.aspd || 2.0);
          if (useSp) { p.moktakVisual = 0.20; if (BES.Audio.moktakHit) BES.Audio.moktakHit(); }
          else { p.beadPunchVisual = 0.18; if (BES.Audio.beadPunch) BES.Audio.beadPunch(); }
        } else if (!p.reloading && (p.ammo > 0 || (p.galeTimer || 0) > 0)) {
          clientSfxAtkCd = 1 / Math.max(1.2, p.aspd || 2.0);
          p.muzzleFlash = useSp ? 0.13 : 0.08;
          p.gunRecoil = 0.12;
          BES.Audio.gunshot();
        }
      }
      if (inp.talismanPressed && p.talismans > 0) BES.Audio.talismanThrow();
      if (inp.tacticalFPressed && p.tacticalCd <= 0) BES.Audio.tacticalF(p.classId !== "gunner");
      if (inp.skillQPressed && p.soulStones > 0) BES.Audio.skillQ();
    }
    // 원격 팀원 60fps 부드러운 보간 & 모션 감쇠
    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      if (pl !== p && typeof pl.netTx === "number") {
        const ox = pl.x, oy = pl.y;
        pl.x += (pl.netTx - pl.x) * Math.min(1, dt * 16);
        pl.y += (pl.netTy - pl.y) * Math.min(1, dt * 16);
        pl.vx = (pl.x - ox) / Math.max(0.001, dt);
        pl.vy = (pl.y - oy) / Math.max(0.001, dt);
      }
      if (pl.swingVisual > 0) pl.swingVisual = Math.max(0, pl.swingVisual - dt);
      if (pl.thrustVisual > 0) pl.thrustVisual = Math.max(0, pl.thrustVisual - dt);
      if (pl.muzzleFlash > 0) pl.muzzleFlash = Math.max(0, pl.muzzleFlash - dt);
      if (pl.gunRecoil > 0) pl.gunRecoil = Math.max(0, pl.gunRecoil - dt);
      if (pl.hurtFlash > 0) pl.hurtFlash = Math.max(0, pl.hurtFlash - dt);
      if (pl.beadPunchVisual > 0) pl.beadPunchVisual = Math.max(0, pl.beadPunchVisual - dt);
      if (pl.moktakVisual > 0) pl.moktakVisual = Math.max(0, pl.moktakVisual - dt);
      if (pl.reloading) {
        const effRel = (BES.Entities && BES.Entities.getEffectiveReloadTime) ? BES.Entities.getEffectiveReloadTime(pl) : (pl.reloadTime || 1.2);
        pl.reloadElapsed = Math.min(effRel, (pl.reloadElapsed || 0) + dt);
      }
      if (pl.pingTimer > 0) pl.pingTimer = Math.max(0, pl.pingTimer - dt);
    }
    // 인질·투사체·플로팅 텍스트 60fps 보간
    for (let i = 0; i < state.hostages.length; i++) {
      const h = state.hostages[i];
      if (typeof h.tx === "number") {
        h.x += (h.tx - h.x) * Math.min(1, dt * 16);
        h.y += (h.ty - h.y) * Math.min(1, dt * 16);
      }
      h.bobPhase = (h.bobPhase || 0) + dt * 5;
      h.animTime = (h.animTime || 0) + dt * 7;
    }
    for (let i = 0; i < state.allies.length; i++) {
      const al = state.allies[i];
      if (typeof al.tx === "number") {
        al.x += (al.tx - al.x) * Math.min(1, dt * 16);
        al.y += (al.ty - al.y) * Math.min(1, dt * 16);
      }
      al.bobPhase = (al.bobPhase || 0) + dt * 6;
      al.animTime = (al.animTime || 0) + dt * 7;
    }
    for (let i = 0; i < state.projectiles.length; i++) {
      const pr = state.projectiles[i];
      pr.x += (pr.vx || 0) * dt;
      pr.y += (pr.vy || 0) * dt;
    }
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatTexts.splice(i, 1);
    }
    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }
    for (let i = state.beams.length - 1; i >= 0; i--) {
      state.beams[i].life -= dt;
      if (state.beams[i].life <= 0) state.beams.splice(i, 1);
    }
    for (let i = state.ascensions.length - 1; i >= 0; i--) {
      state.ascensions[i].y -= 60 * dt;
      state.ascensions[i].life -= dt;
      if (state.ascensions[i].life <= 0) state.ascensions.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const rg = state.rings[i];
      rg.life -= dt;
      if (rg.maxLife > 0) rg.r = rg.maxR * (1 - Math.max(0, rg.life) / rg.maxLife);
      if (rg.life <= 0) state.rings.splice(i, 1);
    }
    if (state.decoy) state.decoy.bob = (state.decoy.bob || 0) + dt * 7;
    for (let i = 0; i < state.beasts.length; i++) state.beasts[i].bob = (state.beasts[i].bob || 0) + dt * 3;
  }

  let lastTs = 0;
  let elapsedTotal = 0;

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    elapsedTotal += rawDt;

    if (toastTimer > 0) { toastTimer -= rawDt; if (toastTimer <= 0) bannerToast.classList.add("hidden"); }
    if (bossCutinTimer > 0) { bossCutinTimer -= rawDt; if (bossCutinTimer <= 0 && bossCutin) bossCutin.classList.add("hidden"); }
    if (conceptScrollTimer > 0) { conceptScrollTimer -= rawDt; if (conceptScrollTimer <= 0) conceptScroll.classList.add("hidden"); }
    if (hiddenScrollTimer > 0) { hiddenScrollTimer -= rawDt; if (hiddenScrollTimer <= 0) hiddenScroll.classList.add("hidden"); }
    if (equipBannerTimer > 0) {
      equipBannerTimer -= rawDt;
      if (equipBannerTimer <= 0) {
        const eb = document.getElementById("equip-banner");
        if (eb) eb.classList.add("hidden");
      }
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - rawDt * 26);
    if (state.zoomPulse > 0) state.zoomPulse = Math.max(0, state.zoomPulse - rawDt * 9.5);
    if (state.chromaTimer > 0) state.chromaTimer = Math.max(0, state.chromaTimer - rawDt);
    if (state.coreGuideTimer > 0) state.coreGuideTimer = Math.max(0, state.coreGuideTimer - rawDt);
    if (state.fieldGuideTimer > 0) {
      if (state.fieldGuideCoreDone && state.fieldGuideHostageDone) state.fieldGuideTimer = 0;
      else state.fieldGuideTimer = Math.max(0, state.fieldGuideTimer - rawDt);
    }

    // 10분 전체 시계 (실내 전투 및 사망 팝업 영혼상점 중 계속 진행) + 채별 1분 시계 (실내 전투 중 진행)
    // v2.8.13: 멀티플레이어 참가자(클라이언트)는 독자적 시간 초과/종료 판정 금지 (호스트 단일 권한)
    const isMultiClient = !!(state.isMulti && BES.Net && !BES.Net.isHost());
    if (!isMultiClient && state.timerActive && state.scene === "indoor" && state.purifyAnim <= 0 && !(state.bossLootTimer > 0) && (state.mode === "playing" || state.mode === "shop")) {
      if (state.timeFreezeTimer > 0) {
        state.timeFreezeTimer = Math.max(0, state.timeFreezeTimer - rawDt);
      } else {
        state.timeLeft -= rawDt;
        if (state.timeLeft <= 0) {
          state.timeLeft = 0;
          if (state.isMulti && BES.Net.isHost()) {
            BES.Net.sendHostEvent("game_over", {
              cleared: state.clearedStages,
              reach: state.highestReach,
              mvpRows: buildMultiMvpRows(),
              totalScore: state.stats.totalScore,
              totalDmgDealt: state.stats.totalDmgDealt,
              totalDmgTaken: state.stats.totalDmgTaken,
              totalExorcised: state.stats.totalExorcised,
              totalDeaths: state.stats.totalDeaths
            });
          }
          showFinalGameOver();
        } else if (state.mode === "playing") {
          state.stageTimeLeft -= rawDt;
          // 마지막 10초 전통 북소리 카운트다운!
          const ceilSec = Math.ceil(state.stageTimeLeft);
          if (ceilSec <= 10 && ceilSec >= 1 && ceilSec < state.lastDrumSec) {
            state.lastDrumSec = ceilSec;
            BES.Audio.drumBeat(ceilSec <= 5);
          }
          if (state.stageTimeLeft <= 0) {
            state.stageTimeLeft = 0;
            handlePlayerDeath("제한 시간 초과");
          }
        }
      }
    } else if (isMultiClient && state.mode === "playing" && state.scene === "indoor" && state.timeFreezeTimer <= 0) {
      const ceilSec = Math.ceil(state.stageTimeLeft);
      if (ceilSec <= 10 && ceilSec >= 1 && ceilSec < state.lastDrumSec) {
        state.lastDrumSec = ceilSec;
        BES.Audio.drumBeat(ceilSec <= 5);
      }
    }

    try {
      stageEl.classList.toggle("fever-active", !!(state.player && state.player.feverTimer > 0));
      if (state.mode === "playing") {
        if (state.scene === "indoor") {
          const isFever = !!(state.player && state.player.feverTimer > 0);
          const isUrgent = (state.stageTimeLeft <= C.URGENT_STAGE_SEC || state.timeLeft <= 45);
          const isBoss = !!(state.building && state.building.bossGimmick);
          BES.Audio.setBgmMode(isFever ? "fever" : (isUrgent ? "urgent" : (isBoss ? "boss" : "indoor")));
        } else {
          BES.Audio.setBgmMode("outdoor");
        }
        if (state.scene === "outdoor") {
          const inp = BES.Input.poll(state.player, false);
          BES.Entities.updateOutdoor(state, rawDt, inp);
        } else if (state.scene === "entering") {
          state.enterAnim += rawDt;
          if (state.enterAnim >= 0.62) finishEnterIndoor();
        } else if (state.scene === "indoor") {
          if (state.isMulti && !BES.Net.isHost()) {
            const inp = BES.Input.poll(state.player, true);
            inp.isMobileMode = !!state.isMobileMode;
            stepClientPrediction(rawDt, inp);
            if (state.player && !state.player.dead) BES.Net.sendInput(inp, ts);
          } else {
            if (state.hitstop > 0) state.hitstop -= rawDt;
            else {
              const inp = BES.Input.poll(state.player, true);
              BES.Entities.updateIndoor(state, rawDt, inp);
            }
            if (state.isMulti && BES.Net.isHost()) {
              BES.Net.sendSnapshot(buildMultiSnapshot(), ts, false);
            }
          }
          const camTgt = (state.player && state.player.dead && state.isMulti)
            ? (BES.Entities.getAlivePlayers(state)[0] || state.player)
            : state.player;
          if (camTgt) BES.Camera.follow(camTgt.x, camTgt.y, rawDt);
        }
        updateHud(elapsedTotal);
      } else if (state.mode === "shop") {
        BES.Input.pollMenuGamepad("shop");
        BES.Audio.setBgmMode("outdoor");
        if (state.isMulti && BES.Net.isHost()) {
          BES.Net.sendSnapshot(buildMultiSnapshot(), ts, false);
        }
        updateHud(elapsedTotal);
      } else {
        if (state.mode === "paused" || state.mode === "briefing") {
          BES.Input.pollMenuGamepad(state.mode);
        }
        BES.Audio.setBgmMode(state.mode === "title" ? "title" : "off");
      }

      BES.Render.drawAll(ctx, state, elapsedTotal);
    } catch (err) {
      if (BES.ErrorLogger) {
        BES.ErrorLogger.record("LOOP_EXCEPTION", err && err.message ? err.message : String(err), err && err.stack ? err.stack : "");
      }
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", updateViewportScale);
  window.addEventListener("orientationchange", function () { setTimeout(updateViewportScale, 120); });

  if (BES.ErrorLogger) {
    BES.ErrorLogger.setStateProvider(function () {
      return {
        mode: state.mode, scene: state.scene, stageNum: state.stageNum,
        clearedStages: state.clearedStages, totalDeaths: state.stats.totalDeaths,
        classId: state.classId, partySize: state.partySize,
        timeLeft: Number(state.timeLeft.toFixed(1)),
        stageTimeLeft: Number(state.stageTimeLeft.toFixed(1)),
        karma: state.building ? state.building.slainKarmaCount : 0,
        relics: state.relics, passives: state.passives,
        playerLv: state.player ? state.player.level : null,
        playerHp: state.player ? Math.ceil(state.player.hp) : null,
        buildingHp: state.building ? Math.round(state.building.hp) : null
      };
    });
    BES.ErrorLogger.setOnLog(function (_entry, count) {
      const btn = document.getElementById("btn-error-log");
      if (!btn) return;
      if (count > 0) { btn.classList.remove("hidden"); btn.textContent = "⚠ " + count; }
      else btn.classList.add("hidden");
    });
    if (BES.ErrorLogger.getCount() > 0) {
      const btn = document.getElementById("btn-error-log");
      if (btn) { btn.classList.remove("hidden"); btn.textContent = "⚠ " + BES.ErrorLogger.getCount(); }
    }
  }

  state.outdoor = BES.MapBuilder.createOutdoorMap(1, 1);
  BES.Sprites.renderPreviews();
  if (BES.Assets && typeof BES.Assets.preload === "function") {
    BES.Assets.preload(function (st) {
      if (st && st.loaded > 0) {
        BES.Sprites.clearCaches();
        BES.Sprites.renderPreviews();
      }
    });
  }
  bindUI();
  initNetHandlers();
  applyLoadedSettings();
  if (window.location.search) {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    if (roomParam) {
      const startRoomJoin = function () { openLobbyModal(false, "p2p", roomParam); };
      if (document.readyState === "complete") setTimeout(startRoomJoin, 150);
      else window.addEventListener("load", function () { setTimeout(startRoomJoin, 150); }, { once: true });
    } else if (params.get("multi") === "1") {
      setTimeout(function () { openLobbyModal(true, "lan", null); }, 250);
    }
  }
  const dailyBtn = document.getElementById("btn-daily-toggle");
  const dailyLbl = document.getElementById("daily-toggle-label");
  function syncDailyToggleUI() {
    if (!dailyBtn || !dailyLbl) return;
    const dk = (BES.RNG && BES.RNG.getTodayKey) ? BES.RNG.getTodayKey() : "";
    dailyBtn.classList.toggle("active", dailyChallengeOn);
    dailyLbl.textContent = "📅 오늘의 퇴마 (일일 경쟁전 · " + dk + "): " + (dailyChallengeOn ? "켜짐 ✓" : "꺼짐");
  }
  if (dailyBtn) {
    syncDailyToggleUI();
    dailyBtn.addEventListener("click", function () {
      BES.Audio.uiClick();
      dailyChallengeOn = !dailyChallengeOn;
      syncDailyToggleUI();
    });
  }
  const mobModeBtn = document.getElementById("btn-mobile-mode-toggle");
  const mobModeLbl = document.getElementById("mobile-mode-label");
  const lobbyMobBtn = document.getElementById("btn-lobby-mobile-mode");
  function syncMobileModeUI() {
    if (mobModeBtn && mobModeLbl) {
      mobModeBtn.classList.toggle("active", mobileModeOn);
      mobModeLbl.textContent = "📱 모바일 전용 모드 (스마트 조준 · 자동 장전): " + (mobileModeOn ? "켜짐 ✓" : "꺼짐");
    }
    if (lobbyMobBtn) {
      lobbyMobBtn.classList.toggle("active", mobileModeOn);
      lobbyMobBtn.style.borderColor = mobileModeOn ? "#59d99b" : "";
      lobbyMobBtn.style.color = mobileModeOn ? "#7cf2c8" : "";
      lobbyMobBtn.textContent = "📱 모바일 모드: " + (mobileModeOn ? "켜짐 ✓" : "꺼짐");
    }
  }
  syncMobileModeUI();
  if (mobModeBtn) {
    mobModeBtn.addEventListener("click", function () {
      BES.Audio.uiClick();
      mobileModeOn = !mobileModeOn;
      syncMobileModeUI();
    });
  }
  if (lobbyMobBtn) {
    lobbyMobBtn.addEventListener("click", function () {
      BES.Audio.uiClick();
      mobileModeOn = !mobileModeOn;
      syncMobileModeUI();
    });
  }
  const verBadgeEl = document.getElementById("title-version-badge");
  if (verBadgeEl && C.VERSION) verBadgeEl.textContent = C.VERSION;
  const lobbyNickEl = document.getElementById("lobby-nick");
  if (lobbyNickEl) {
    const savedNick = state.settings && state.settings.lobbyNick;
    lobbyNickEl.value = savedNick || ("퇴마사-" + String(Math.floor(100 + Math.random() * 900)));
    lobbyNickEl.addEventListener("change", function () {
      const v = (lobbyNickEl.value || "").trim().slice(0, 10);
      if (v) {
        state.settings.lobbyNick = v;
        BES.Systems.saveSettings(state.settings);
      }
    });
  }
  renderBestRecordsOnTitle();
  try {
    if (!localStorage.getItem(OPENING_SEEN_KEY)) showOpening(0);
  } catch (_) {
    showOpening(0);
  }
  // 브라우저 자동재생 제한 대응: 최초 클릭/터치/키 입력 시 타이틀 BGM 즉시 개시
  const unlockFirstAudio = function () {
    if (BES.Audio && BES.Audio.unlock) BES.Audio.unlock();
    if (state.mode === "title") BES.Audio.setBgmMode("title");
    window.removeEventListener("pointerdown", unlockFirstAudio);
    window.removeEventListener("keydown", unlockFirstAudio);
  };
  window.addEventListener("pointerdown", unlockFirstAudio, { passive: true });
  window.addEventListener("keydown", unlockFirstAudio);

  updateViewportScale();
  requestAnimationFrame(tick);
})();
