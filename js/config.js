/* =========================================================
   config.js — 성불시켜드립니다 v1.0 핵심 상수 · 이중 타이머 · 팩토리얼 업보 · 스킬/유물/패시브/소모품
   기준선: '보통' 난이도 (총 10분 · 채당 1분 · 부활 외 노힐 · 사망 시 1채/1단 복귀 & 성장 가속)
   ========================================================= */
window.BES = window.BES || {};

BES.CONFIG = {
  VERSION: "v2.8.10",
  HOF_API_URL: "https://script.google.com/macros/s/AKfycbwJPdiIrBcrIhonvC-tWl7lHRoRn_NgMvXBKR7CjnHwL2SZVmUdyXi5OAsVNI85TPGj/exec",
  ASSET_MANIFEST_URL: "assets/manifest.json",
  ASSET_MANIFEST: {
  "version": "2.4",
  "note": "성불시켜드립니다 v2.2 HD 64x64 캐릭터/인질/신수 + 신규 장비 4종 + 8각 석단 제단 + HD 화톳불",
  "images": {
    "equip_spear": "assets/sprites/equip_spear.png",
    "equip_shotgun": "assets/sprites/equip_shotgun.png",
    "equip_rattan_shield": "assets/sprites/equip_rattan_shield.png",
    "equip_iron_shield": "assets/sprites/equip_iron_shield.png",
    "equip_moktak": "assets/sprites/equip_moktak.png",
    "equip_kasaya_shield": "assets/sprites/equip_kasaya_shield.png",
    "altar_octagon": "assets/sprites/altar_octagon.png"
  },
  "sheets": {
    "beast_genbu": {
      "src": "assets/sprites/beast_genbu.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "beast_seiryu": {
      "src": "assets/sprites/beast_seiryu.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "beast_suzaku": {
      "src": "assets/sprites/beast_suzaku.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_lucky1_f": {
      "src": "assets/sprites/hostage_lucky1_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee1_f": {
      "src": "assets/sprites/hostage_melee1_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee2_b": {
      "src": "assets/sprites/hostage_melee2_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee2_f": {
      "src": "assets/sprites/hostage_melee2_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee3_b": {
      "src": "assets/sprites/hostage_melee3_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee3_f": {
      "src": "assets/sprites/hostage_melee3_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee4_b": {
      "src": "assets/sprites/hostage_melee4_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_melee4_f": {
      "src": "assets/sprites/hostage_melee4_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged1_f": {
      "src": "assets/sprites/hostage_ranged1_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged2_b": {
      "src": "assets/sprites/hostage_ranged2_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged2_f": {
      "src": "assets/sprites/hostage_ranged2_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged3_b": {
      "src": "assets/sprites/hostage_ranged3_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged3_f": {
      "src": "assets/sprites/hostage_ranged3_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged4_b": {
      "src": "assets/sprites/hostage_ranged4_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged4_f": {
      "src": "assets/sprites/hostage_ranged4_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged5_b": {
      "src": "assets/sprites/hostage_ranged5_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_ranged5_f": {
      "src": "assets/sprites/hostage_ranged5_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_shield1_b": {
      "src": "assets/sprites/hostage_shield1_b.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "hostage_shield1_f": {
      "src": "assets/sprites/hostage_shield1_f.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "player_gunner": {
      "src": "assets/sprites/player_gunner.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "player_warrior": {
      "src": "assets/sprites/player_warrior.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "player_monk": {
      "src": "assets/sprites/player_monk.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    },
    "brazier_hd": {
      "src": "assets/sprites/brazier_hd.png",
      "frameW": 64,
      "frameH": 64,
      "cols": 4,
      "frames": 4
    }
  },
  "audio": {}
},
  TITLE: "성불시켜드립니다",
  WIDTH: 1280,
  HEIGHT: 720,
  TIME_LIMIT: 300.0,       // 전체 런 제한시간: 5분 (스피드 아케이드)
  STAGE_TIME_LIMIT: 45.0,  // 각 채 정화 제한시간: 45초 (초과 시 즉시 사망!)
  URGENT_STAGE_SEC: 12.0,  // 막판 12초 역전 보정 구간
  MAX_DECALS: 70,
  MAX_PARTY_SLOTS: 5,
  MAX_RELIC_SLOTS: 4,
  MAX_PASSIVE_SLOTS: 3,

  // 부위별 기본 피해 비율 (사방 내벽·기둥 3~5% 무드랍, 중앙 악령핵 100% 부적 드랍)
  PART_DAMAGE_MULT: {
    wall: 0.05,
    pillar: 0.05,
    core: 1.0
  },

  // 출정 난이도 (보통 기본 · 3채 이상 정화 기록 시 어려움 해금!)
  DIFFICULTIES: {
    normal: {
      id: "normal",
      label: "보통",
      allowHealOutsideRespawn: false, // 부활 외 일체의 체력 회복 불가!
      talismanAutoTarget: false,
      warriorGuardInterval: 0,
      warriorGuardReduce: 0,
      gunnerAutoReload: false,        // R 키 수동 + 황금 구간 완벽 장전
      talismanDropChance: 0.28,       // 핵심 타격 시 성불부적 드랍 기본 확률
      dropLifetime: 12.0,
      stageTimeLimit: 45.0,
      scoreMult: 1.0,
      enemyHpMult: 1.0,
      enemyAtkMult: 1.0,
      enemySpdMult: 1.0,
      spawnIntervalMult: 1.0,
      eliteBonusChance: 0.015,
      coreHpMult: 1.0
    },
    hard: {
      id: "hard",
      label: "어려움",
      allowHealOutsideRespawn: false,
      talismanAutoTarget: false,
      warriorGuardInterval: 0,
      warriorGuardReduce: 0,
      gunnerAutoReload: false,
      talismanDropChance: 0.27,
      dropLifetime: 11.0,
      stageTimeLimit: 40.0,
      scoreMult: 1.5,
      enemyHpMult: 1.12,
      enemyAtkMult: 1.15,
      enemySpdMult: 1.06,
      spawnIntervalMult: 0.90,
      eliteBonusChance: 0.085,
      coreHpMult: 1.18
    }
  },

  // v2.8.9 4대 히든 서약 (즉시 각성 + 최고 연속 도달 채수 영구 업적)
  HIDDEN_VOWS: [
    {
      id: "no_hit",
      name: "무결점",
      shortName: "무결점",
      icon: "🛡",
      color: "#e6f4ff",
      auraColor: "#d9eeff",
      targetStage: 2,
      titleName: "무결점의 퇴마사",
      condText: "단 한 번도 피격 없이 2채 정화",
      rewardText: "치명타 +15% · 공속 +15% + 백금 오라"
    },
    {
      id: "no_ff",
      name: "자비의 길",
      shortName: "자비",
      icon: "🪷",
      color: "#7cf2c8",
      auraColor: "#7cf2c8",
      targetStage: 3,
      titleName: "자비의 수호자",
      condText: "인질을 단 한 번도 공격하지 않고 3채 정화",
      rewardText: "성불 시 영혼석 +1 · 정화 시간 +1.5초 + 옥빛 오라"
    },
    {
      id: "no_spend",
      name: "금욕의 수행",
      shortName: "금욕",
      icon: "💎",
      color: "#ffe26a",
      auraColor: "#ffe26a",
      targetStage: 3,
      titleName: "금욕의 구도자",
      condText: "영혼석을 단 한 번도 쓰지 않고 3채 정화",
      rewardText: "보유 영혼석 ×1.5배 이자 · 공격력 +15% + 황금 오라"
    },
    {
      id: "no_talisman",
      name: "맨손의 기개",
      shortName: "맨손",
      icon: "🔥",
      color: "#67d6ff",
      auraColor: "#67d6ff",
      targetStage: 2,
      titleName: "맨손의 퇴마객",
      condText: "성불부적을 단 한 번도 쓰지 않고 2채 정화",
      rewardText: "즉시 부적 +4장 · 부적 속도/범위 +25% + 청빛 오라"
    }
  ],

  CODEX_TITLES: [
    { name: "불멸의 퇴마사",   desc: "무사망으로 3채 이상 정화 완료" },
    { name: "무오폭 성자",     desc: "인질 소멸 업보 0회로 1채 이상 정화" },
    { name: "검기 달인",       desc: "한 판에서 마기탄 검기 반사 5회 이상" },
    { name: "급소 도사",       desc: "한 판에서 배후 급소 성불 5회 이상" },
    { name: "신출귀몰",        desc: "한 판에서 간발의 회피 8회 이상" },
    { name: "황금 복동이",     desc: "복주머니 동자 성불 달성" },
    { name: "신명 강림",       desc: "한 판에서 퇴마 피버 2회 이상 발동" },
    { name: "전각 정화자",     desc: "한 판에서 5채 이상 정화 달성" },
    { name: "무결점의 퇴마사", desc: "[서약] 단 한 번도 피격 없이 2채 정화 각성" },
    { name: "자비의 수호자",   desc: "[서약] 인질 무오폭으로 3채 정화 각성" },
    { name: "금욕의 구도자",   desc: "[서약] 영혼석 미사용으로 3채 정화 각성" },
    { name: "맨손의 퇴마객",   desc: "[서약] 부적 미사용으로 2채 정화 각성" }
  ],

  // 유저 인원수(1~5인)별 건물(전장) 넓이 · 기둥 수 · 인질 보정
  PARTY_ARENA_SPECS: {
    1: { worldW: 1520, worldH: 960,  pillarPairs: 2, poolMult: 1.00, capMult: 1.00, spawnAccel: 1.00, floors: 1, houseLabel: "단층 폐가" },
    2: { worldW: 1800, worldH: 1100, pillarPairs: 3, poolMult: 1.55, capMult: 1.42, spawnAccel: 1.14, floors: 2, houseLabel: "이층 서원" },
    3: { worldW: 2080, worldH: 1240, pillarPairs: 4, poolMult: 2.10, capMult: 1.85, spawnAccel: 1.28, floors: 2, houseLabel: "대형 사당" },
    4: { worldW: 2320, worldH: 1380, pillarPairs: 5, poolMult: 2.65, capMult: 2.28, spawnAccel: 1.42, floors: 3, houseLabel: "삼층 누각" },
    5: { worldW: 2560, worldH: 1520, pillarPairs: 6, poolMult: 3.20, capMult: 2.70, spawnAccel: 1.56, floors: 3, houseLabel: "구천 전각" }
  },

  // v1.0 밸런스 공식 (1분 제한시간 · 부활 과다 강화 억제 · 팩토리얼 업보)
  SCALING: {
    stage1BaseSpdRatio: 0.64,
    stageSpdStep: 0.065,
    entryLevelSpdStep: 0.025,
    normalSpdCapRatio: 0.97,
    fastSpdCapRatio: 1.05,

    entryLevelBuildingHpStep: 0.11,
    entryLevelHostageHpStep: 0.07,
    entryLevelHostageAtkStep: 0.06,

    // 사망당 경험치 성장 가속 (+40%, 최대 ×3.2 — 5분 빠른 루프 최적화)
    deathExpBoostStep: 0.40,
    deathExpBoostMax: 3.2,

    // 살아있는 인질 4명 이상부터 초과 1명당 악령핵 피해 감소(3명까지 여유 구간!)
    hostageShieldGraceCount: 3,
    hostageShieldPerUnit: 0.05,
    hostageShieldMax: 0.35,

    // 부적 성불 시 정화 제한시간 연장 보상 (최대 45초 상한)
    exorciseTimeBonusSec: 2.0,

    // 업보 패널티: 3 × k! (3→6→18→72→360) + 최소 건물 체력 비율 증가 + 즉시 2명 증원
    karmaBaseMult: 3,
    karmaMinHpPctStep: 0.15,
    karmaReinforceCount: 2,

    // 인질 전원 성불 시 핵심 피해 보너스
    isolatedCoreDmgBonus: 0.20,

    // 막판 12초 역전 보정 (핵심 치명타율 +12%, 부적 드랍률 +10%)
    urgentCritBonus: 0.12,
    urgentDropBonus: 0.10,

    // 근접 인질 돌진 배율 및 예고 시간 (더 기민하고 끈질긴 추적)
    meleeLungeMult: 1.60,
    meleeLungeWindup: 0.30,

    // 원거리/독항아리 차징 예고 시간
    rangedChargeTime: 0.28
  },

  // 업보 곱의 배수 계산기: 3 × k! (1→×3, 2→×6, 3→×18, 4→×72, 5→×360)
  getKarmaFactorial: function (killCount) {
    const k = Math.max(1, Math.min(6, Math.floor(killCount || 1)));
    let res = 1;
    for (let i = 2; i <= k; i++) res *= i;
    return res * this.SCALING.karmaBaseMult;
  },

  // 숨겨진 요소: 각 채별 누적 성불 달성 시 10분 종료까지 유지되는 5종 비전 버프
  HIDDEN_BUFFS: [
    {
      id: "swift_wind",
      slot: 0,
      name: "질풍의 비전",
      shortDesc: "이동속도 +10%",
      desc: "발걸음이 바람처럼 가벼워져 이동속도가 10% 증가합니다.",
      color: "#67d6ff",
      icon: "💨질풍",
      apply: function (stats, stacks) { stats.spd *= (1 + 0.10 * stacks); }
    },
    {
      id: "demon_breaker",
      slot: 1,
      name: "파마의 비전",
      shortDesc: "공격력 +15%",
      desc: "퇴마의 영력이 깃들어 공격력이 15% 증가합니다.",
      color: "#ff8559",
      icon: "⚔파마",
      apply: function (stats, stacks) { stats.atk *= (1 + 0.15 * stacks); }
    },
    {
      id: "rapid_strike",
      slot: 2,
      name: "쾌검·속사의 비전",
      shortDesc: "공격속도 +15%",
      desc: "손놀림이 날카로워져 공격속도가 15% 증가합니다.",
      color: "#ffe26a",
      icon: "⚡신속",
      apply: function (stats, stacks) { stats.aspd *= (1 + 0.15 * stacks); }
    },
    {
      id: "iron_body",
      slot: 3,
      name: "금강불괴의 비전",
      shortDesc: "방어 +4 · 최대체력 +30",
      desc: "몸을 감싸는 호신 결계로 방어력 +4, 최대체력 +30이 증가합니다.",
      color: "#59d99b",
      icon: "🛡호신",
      apply: function (stats, stacks) { stats.def += 4 * stacks; stats.maxHp += 30 * stacks; }
    },
    {
      id: "heaven_wrath",
      slot: 4,
      name: "천벌의 비전",
      shortDesc: "핵심 피해 +15% · 부적 +4%",
      desc: "악령핵에 가하는 피해가 15%, 성불부적 드랍 확률이 4% 증가합니다.",
      color: "#d48cff",
      icon: "✨천명",
      apply: function (stats, stacks) {
        stats.coreDmgMult *= (1 + 0.15 * stacks);
        stats.talismanDropAdd += 0.04 * stacks;
      }
    }
  ],

  getHiddenBuffThreshold: function (stageNum, partySize) {
    const n = Math.max(1, stageNum || 1);
    const pSize = Math.max(1, Math.min(this.MAX_PARTY_SLOTS, partySize || 1));
    const ar = this.PARTY_ARENA_SPECS[pSize] || this.PARTY_ARENA_SPECS[1];
    return Math.round((7 + 3 * n) * ar.poolMult);
  },

  getHiddenBuffForStage: function (stageNum) {
    const idx = (Math.max(1, stageNum || 1) - 1) % this.HIDDEN_BUFFS.length;
    return this.HIDDEN_BUFFS[idx];
  },

  // =========================================================
  // v1.0 유물 6종 (사망 후에도 10분 종료까지 유지 · 최대 4칸 · 중복 시 단계 강화)
  // =========================================================
  RELICS: [
    {
      id: "fengshui_map",
      category: "relic",
      slotRole: "special",
      name: "풍수 약도",
      icon: "🗺약도",
      color: "#ffe26a",
      maxRank: 2,
      shortDesc: "전장 약도 · 핵심 방향 · 범종/궤짝 표시",
      upgradeDesc: "1단 → 2단: 인질·복주머니·부적·영혼석 위치까지 전부 표기",
      desc: "숨겨져 있던 전장 약도(미니맵)와 화면 밖 핵심 방향 화살표를 개방합니다. 2단 강화 시 인질과 드랍 위치까지 모두 보입니다."
    },
    {
      id: "bronze_mirror",
      category: "relic",
      slotRole: "special",
      name: "청동 명경",
      icon: "🪞명경",
      color: "#79c8ff",
      maxRank: 2,
      shortDesc: "어둠 시야 +45% · 돌진/개안 예고 +0.12초 · 적 탄속 -12%",
      upgradeDesc: "1단 → 2단: 시야 +90% · 예고 +0.24초 · 적 탄속 -23%",
      desc: "어둠 시야를 넓히고 돌진·개안 예고 시간을 늘리며 원거리 마기탄 속도를 늦춥니다."
    },
    {
      id: "antidote_pouch",
      category: "relic",
      slotRole: "utility",
      name: "해독 향낭",
      icon: "🌿해독",
      color: "#7ae362",
      maxRank: 2,
      shortDesc: "모든 피격 -10% · 중독 시간 -50% · 독 피해 -40%",
      upgradeDesc: "1단 → 2단: 모든 피격 -19% · 중독 시간 -75% · 독 피해 -64%",
      desc: "중독 저항과 함께 모든 피격 피해를 10% 경감하여 어느 채에서나 생존력을 지켜줍니다."
    },
    {
      id: "golden_bell",
      category: "relic",
      slotRole: "offense",
      name: "황금 요령",
      icon: "🔔요령",
      color: "#f5c542",
      maxRank: 2,
      shortDesc: "부적 드랍률 +6% · 드랍 방울음 알림",
      upgradeDesc: "1단 → 2단: 부적 드랍률 +6% → +12%",
      desc: "악령핵 타격 시 성불부적 드랍 확률이 6% 오르며, 부적이 떨어질 때 맑은 방울 소리로 알려줍니다."
    },
    {
      id: "tiger_claw",
      category: "relic",
      slotRole: "offense",
      name: "호랑이 발톱",
      icon: "🐾발톱",
      color: "#ff7a52",
      maxRank: 2,
      shortDesc: "치명타 피해 배율 +30% (1.45 → 1.75배)",
      upgradeDesc: "1단 → 2단: 치명타 배율 1.75배 → 2.05배",
      desc: "치명타 위력이 크게 증가해 45초 안에 악령핵을 돌파하는 폭발력을 높입니다."
    },
    {
      id: "hemp_sandals",
      category: "relic",
      slotRole: "utility",
      name: "삼베 짚신",
      icon: "👟짚신",
      color: "#8ff0bd",
      maxRank: 2,
      shortDesc: "이속 +10% · 음기 감속 50% 저항",
      upgradeDesc: "1단 → 2단: 이속 +10% → +20% · 감속 저항 85%",
      desc: "이동속도가 10% 오르고 건물 음기로 인한 이동속도 저하를 절반으로 줄입니다."
    }
  ],

  // =========================================================
  // v1.2.0 공용 패시브 6종 (역할별 분류 · 상충 패시브 자동 배제)
  // =========================================================
  PASSIVES: [
    {
      id: "talisman_master",
      category: "passive",
      slotRole: "utility",
      name: "부적 도사",
      icon: "📜도사",
      color: "#ffe26a",
      shortDesc: "부적 속도+30% · 25% 미소모",
      desc: "성불부적 비행 속도와 적중 판정이 커지며, 던질 때 25% 확률로 부적이 소모되지 않습니다."
    },
    {
      id: "swift_step",
      category: "passive",
      slotRole: "utility",
      name: "축지 신법",
      icon: "💨축지",
      color: "#67d6ff",
      shortDesc: "인질 3명 인접 이속+18% · 회피 공속+",
      desc: "주변에 인질이 3명 이상 몰리면 이속이 18% 오르고, 간발의 회피 성공 시 2초간 공속이 20% 증가합니다."
    },
    {
      id: "soul_magnet",
      category: "passive",
      slotRole: "utility",
      name: "영혼 자석",
      icon: "🧲자석",
      color: "#82e3ff",
      shortDesc: "드랍 흡수 반경 2배 · 유지 +4초",
      desc: "바닥에 떨어진 성불부적과 영혼석을 멀리서 끌어당기며 소멸 시간이 4초 늘어납니다."
    },
    {
      id: "last_stand",
      category: "passive",
      slotRole: "offense",
      name: "결사 항전",
      icon: "🔥항전",
      color: "#ff5c6c",
      shortDesc: "체력 40% 이하 공+20% · 치명+10%",
      desc: "회복이 없는 절박한 상황에서 체력이 40% 이하일 때 공격력 +20%, 치명타율 +10%가 발동합니다."
    },
    {
      id: "core_pierce",
      category: "passive",
      slotRole: "offense",
      conflicts: ["wall_craft"],
      name: "핵심 간파",
      icon: "🎯간파",
      color: "#ff9d47",
      shortDesc: "악령핵 피해 +16% · 벽/기둥 -2%p",
      desc: "외벽·기둥 피해를 줄이는 대신 중앙 악령핵에 가하는 피해를 16% 증폭합니다. (장인 정신과 양립 불가)"
    },
    {
      id: "wall_craft",
      category: "passive",
      slotRole: "offense",
      conflicts: ["core_pierce"],
      name: "장인 정신",
      icon: "🔨장인",
      color: "#c7a3ff",
      shortDesc: "벽/기둥 10% 피해 · 5% 부적 드랍",
      desc: "외벽과 기둥 타격 피해가 5%에서 10%로 늘어나며, 5% 확률로 성불부적이 떨어집니다. (핵심 간파와 양립 불가)"
    },
    {
      id: "iaido_wave",
      category: "passive",
      classOnly: "warrior",
      slotRole: "offense",
      name: "발도 검기",
      icon: "⚔검기",
      color: "#7cf2c8",
      shortDesc: "[무사] 대시 첫 베기 시 인질 관통 검기 발사",
      desc: "대시 후 첫 베기(질풍 베기)에 맞춰 전방으로 인질을 해치지 않고 관통하는 옥빛 검기(115% 치명)를 날립니다."
    },
    {
      id: "chain_parry",
      category: "passive",
      classOnly: "warrior",
      slotRole: "utility",
      name: "연속 쳐내기",
      icon: "🔄연속",
      color: "#ffe26a",
      shortDesc: "[무사] [F] 적중당 쿨 -1.5초 · 기절 +0.5초",
      desc: "칼등 쳐내기 적중 인질 1명마다 쿨타임이 1.5초(최대 6초) 단축되고 기절 시간이 0.5초 늘어납니다."
    },
    {
      id: "ricochet_silver",
      category: "passive",
      classOnly: "gunner",
      slotRole: "offense",
      name: "도탄 은탄",
      icon: "🔫도탄",
      color: "#8ae8ff",
      shortDesc: "[포수] 퇴마 은탄 벽·기둥 1회 도탄 → 핵심 유도",
      desc: "완벽 장전 퇴마 은탄이 기둥이나 내벽에 닿으면 1회 튕겨 중앙 악령핵으로 유도되며 피해가 25% 증가합니다."
    },
    {
      id: "rapid_focus",
      category: "passive",
      classOnly: "gunner",
      slotRole: "offense",
      name: "속사 집중",
      icon: "⚡속사",
      color: "#ffae42",
      shortDesc: "[포수] 집중 발동 0.28초 · 집중 연사 +25%",
      desc: "정지 집중 발동 시간이 0.40초에서 0.28초로 줄어들고, 집중 상태에서 연사 속도가 25% 빨라집니다."
    },
    {
      id: "roar_echo",
      category: "passive",
      classOnly: "monk",
      slotRole: "utility",
      name: "사자후 메아리",
      icon: "🦁메아리",
      color: "#ffae42",
      shortDesc: "[파계승] 사자후 쿨 -2.5초 · 공포 지속 +1.2초",
      desc: "사자후의 재사용 대기시간이 2.5초 줄어들고 인질 공포 도주 시간이 1.2초 연장됩니다."
    },
    {
      id: "mercy_aura",
      category: "passive",
      classOnly: "monk",
      slotRole: "offense",
      name: "자비의 염불",
      icon: "📿염불",
      color: "#ffe26a",
      shortDesc: "[파계승] [Q] 파티 회복량 +15%p · 염주/목탁 피해 +25%",
      desc: "자비의 대원력 파티 회복량이 15%p 증가하고, 염주와 목탁의 인질 성불 타격력이 25% 강화됩니다."
    }
  ],

  // =========================================================
  // v2.4 유물·패시브 시너지 공명 2종 (조건 충족 시 자동 해금)
  // =========================================================
  SYNERGIES: [
    {
      id: "back_to_wall",
      name: "배수의 진",
      icon: "🔥배수진",
      color: "#ff6b57",
      relicId: "tiger_claw",
      passiveId: "last_stand",
      shortDesc: "체력 40%↓ 치명타 시 8초마다 피격 1회 방어막",
      desc: "호랑이 발톱 + 결사 항전 공명: 체력 40% 이하에서 치명타 적중 시 8초마다 피격 1회를 무효화하는 결계 방어막을 자동 생성합니다."
    },
    {
      id: "phantom_step",
      name: "신출귀몰",
      icon: "👻신출",
      color: "#67e8ff",
      relicId: "hemp_sandals",
      passiveId: "swift_step",
      shortDesc: "대시 쿨 -25% · 간발의 회피 시 주변 인질 1초 경직",
      desc: "삼베 짚신 + 축지 신법 공명: 회피 쿨타임이 25% 단축되고, 간발의 회피 성공 시 주변 인질들이 1초간 경직됩니다."
    }
  ],

  // =========================================================
  // v1.0 1회성 전략 소모품 4종 (실내 봉인 목궤짝 획득 · C 키 사용 · 노힐 엄수)
  // =========================================================
  CONSUMABLES: {
    ward_charm: {
      id: "ward_charm", name: "호신부", icon: "🛡", color: "#59d99b",
      desc: "피격 1회를 완전 무효화하는 결계 방어막을 즉시 펼칩니다."
    },
    smoke_charm: {
      id: "smoke_charm", name: "연막부", icon: "💨", color: "#a6b5cc",
      desc: "3초간 은신하여 모든 인질의 추적을 끊고 수색 상태로 만듭니다."
    },
    bind_rope: {
      id: "bind_rope", name: "속박 주술줄", icon: "🪢", color: "#f26bc7",
      desc: "발밑에 5초간 주술 덫을 깔아 밟은 인질 최대 3명을 피해 없이 4.5초 묶습니다."
    },
    gale_fan: {
      id: "gale_fan", name: "광풍 부채", icon: "🪭", color: "#ffe26a",
      desc: "5초간 공격속도 +35% 및 포수 탄약 소모 없음 상태가 됩니다."
    }
  },
  CONSUMABLE_IDS: ["ward_charm", "smoke_charm", "bind_rope", "gale_fan"],

  // 건물 정문 입장 시 랜덤 부여되는 3가지 저주 컨셉 (악령 본체 직접 공격 없음)
  CONCEPTS: {
    shroud: {
      id: "shroud",
      name: "암흑의 장막",
      shortTag: "어둠 · 원거리 우세",
      desc: "짙은 음기가 실내를 뒤덮어 화톳불과 몸 주변만 보입니다. 원거리 인질 비중이 늘어납니다.",
      accent: "#79c8ff",
      palette: {
        floorWood: "#1e1f2b",
        floorWoodAlt: "#232534",
        floorStoneA: "#202533",
        floorStoneB: "#262c3d",
        floorStoneC: "#1a1e2a",
        carpet: "#3a1f2d",
        wallMain: "#2b2f40",
        wallTrim: "#573242",
        dancheong: "#6b283b",
        windowGlow: "#6ca6d9",
        fogColor: "rgba(9, 14, 24, 0.30)"
      },
      darknessAlpha: 0.70,
      visionRadius: 245,
      brazierRadius: 150,
      coreRadius: 185,
      moveSlow: 0.02,
      reloadSlow: 0.02,
      talismanDropBonus: 0.0,
      hostageSpdMult: 1.0,
      roleWeightMult: { melee: 0.85, ranged: 1.38, caster: 1.35, poison: 1.0 },
      pillarPoisonInterval: 0
    },
    miasma: {
      id: "miasma",
      name: "독기의 사당",
      shortTag: "독기 · 기둥 포자",
      desc: "벽과 기둥에 독 이끼가 피어오릅니다. 독항아리·주술 인질이 늘고 기둥 주변에 독기가 맺힙니다.",
      accent: "#7ae362",
      palette: {
        floorWood: "#1e2620",
        floorWoodAlt: "#232e25",
        floorStoneA: "#212925",
        floorStoneB: "#27332c",
        floorStoneC: "#19211d",
        carpet: "#382428",
        wallMain: "#2b352d",
        wallTrim: "#4a5c3d",
        dancheong: "#5e332e",
        windowGlow: "#79c971",
        fogColor: "rgba(14, 28, 18, 0.25)"
      },
      darknessAlpha: 0.14,
      visionRadius: 340,
      brazierRadius: 165,
      coreRadius: 185,
      moveSlow: 0.04,
      reloadSlow: 0.02,
      talismanDropBonus: 0.02,
      hostageSpdMult: 0.98,
      roleWeightMult: { melee: 0.9, ranged: 0.95, caster: 1.35, poison: 1.75 },
      pillarPoisonInterval: 8.2
    },
    frenzy: {
      id: "frenzy",
      name: "광란의 제단",
      shortTag: "혈맥 · 근접 압박 · 부적+",
      desc: "붉은 초롱불 아래 악령의 혈맥이 고동칩니다. 근접 인질이 거세지는 대신 부적 드랍률이 오릅니다.",
      accent: "#ff6b57",
      palette: {
        floorWood: "#291c1e",
        floorWoodAlt: "#302022",
        floorStoneA: "#2a2028",
        floorStoneB: "#33252f",
        floorStoneC: "#211820",
        carpet: "#541b24",
        wallMain: "#38252c",
        wallTrim: "#75252b",
        dancheong: "#9e242a",
        windowGlow: "#ff7259",
        fogColor: "rgba(32, 12, 16, 0.22)"
      },
      darknessAlpha: 0.12,
      visionRadius: 360,
      brazierRadius: 170,
      coreRadius: 195,
      moveSlow: 0.02,
      reloadSlow: 0.0,
      talismanDropBonus: 0.08,
      hostageSpdMult: 1.05,
      roleWeightMult: { melee: 1.45, ranged: 0.8, caster: 0.85, poison: 0.8 },
      pillarPoisonInterval: 0
    }
  },
  CONCEPT_IDS: ["shroud", "miasma", "frenzy"],

  // 무한 채(1 ~ ∞) 건축물 6종 순환 테마
  BUILDING_THEMES: [
    { name: "음산한 목조 폐가", decor: "shoji" },
    { name: "안개 낀 옛 서원",   decor: "bookshelf" },
    { name: "붉은 단청 사당",   decor: "shrine" },
    { name: "검은 기와 누각",   decor: "screen" },
    { name: "구천의 대악령전",  decor: "altar" },
    { name: "천년 묵은 폐종각", decor: "bell" }
  ],

  QUICK_PINGS: [
    { key: "1", icon: "📍", text: "여기 집합!", color: "#ffe26a" },
    { key: "2", icon: "🔔", text: "범종 친다!", color: "#7cf2c8" },
    { key: "3", icon: "📜", text: "부적 부족!", color: "#ffae42" },
    { key: "4", icon: "🆘", text: "도움!",     color: "#ff6b7a" }
  ],

  BOSS_GIMMICKS: ["seal_pillars", "moving_core", "mirror_room"],

  // v2.7.1 보스 정화 후 다음 3채 구역 분기 (2택 1)
  CHAPTER_MODS: [
    {
      id: "tal_rich",
      name: "부적의 기운",
      icon: "📜부적",
      color: "#ffe26a",
      shortDesc: "부적 드랍 +12% · 채당 시작 부적 +2장 (인질 이속 +6%)",
      desc: "다음 3채 동안 성불부적 드랍률이 크게 오르고 매 채 입장 시 부적 2장을 추가로 얻습니다. 대신 인질이 6% 빨라집니다."
    },
    {
      id: "soul_rush",
      name: "영혼의 맥",
      icon: "💎영석",
      color: "#67d6ff",
      shortDesc: "영혼석 드랍 +1개 · 경험치 +25% (건물 체력 +10%)",
      desc: "다음 3채 동안 성불 시 영혼석을 1개 더 얻고 경험치가 25% 증가합니다. 대신 건물 체력이 10% 높아집니다."
    },
    {
      id: "ally_grace",
      name: "수호령의 축복",
      icon: "🛡수호령",
      color: "#7cf2c8",
      shortDesc: "아군 수호령 전환율 2배(36%) · 지속 +4초",
      desc: "다음 3채 동안 인질 성불 시 아군 수호령으로 합류할 확률이 36%로 2배가 되며 15초간 어그로를 끌어줍니다."
    },
    {
      id: "blood_hunt",
      name: "파마의 사냥터",
      icon: "⚔사냥터",
      color: "#ff7a52",
      shortDesc: "공적 ×1.35 · 치명타율 +12% (강화 인질 출현 +8%)",
      desc: "다음 3채 동안 강화 인질이 더 자주 등장하지만 치명타율이 12% 오르고 획득 공적이 1.35배가 됩니다."
    }
  ],

  // 무한 채(제 N 채) 동적 생성기
  getStageSpec: function (stageNum, partySize, conceptId, entryLevel) {
    const n = Math.max(1, stageNum || 1);
    const pSize = Math.max(1, Math.min(this.MAX_PARTY_SLOTS, partySize || 1));
    const arenaSpec = this.PARTY_ARENA_SPECS[pSize] || this.PARTY_ARENA_SPECS[1];
    const concept = this.CONCEPTS[conceptId] || this.CONCEPTS.shroud;
    const themeObj = this.BUILDING_THEMES[(n - 1) % this.BUILDING_THEMES.length];
    const cycle = Math.floor((n - 1) / this.BUILDING_THEMES.length);
    const prefix = cycle > 0 ? ("심층 " + (cycle + 1) + " · ") : "";

    const effEntryLevel = Math.max(1, entryLevel || 1);
    const entryLvAdd = n >= 2 ? Math.max(0, effEntryLevel - 1) : 0;

    const prog = Math.min(1, (n - 1) / 5);
    const rawWeights = [
      { type: "melee1",  w: Math.round(62 - 36 * prog) },
      { type: "melee2",  w: Math.round(20 - 4 * prog) },
      { type: "melee3",  w: Math.round(n >= 2 ? (5 + 11 * prog) : 3) },
      { type: "melee4",  w: Math.round(n >= 2 ? (3 + 9 * prog) : 0) },
      { type: "ranged1", w: Math.round(13 - 2 * prog) },
      { type: "ranged2", w: Math.round(n >= 2 ? (4 + 7 * prog) : 2) },
      { type: "ranged3", w: Math.round(n >= 2 ? (3 + 7 * prog) : 0) },
      { type: "ranged4", w: Math.round(n >= 2 ? (2 + 6 * prog) : 0) },
      { type: "ranged5", w: Math.round(n >= 2 ? (2 + 6 * prog) : 0) },
      { type: "shield1", w: Math.round(n >= 2 ? (8 + 6 * prog) : 5) }
    ];

    const weights = rawWeights
      .filter(function (it) { return it.w > 0; })
      .map(function (it) {
        const def = BES.CONFIG.HOSTAGE_TYPES[it.type];
        const rMult = (concept.roleWeightMult && concept.roleWeightMult[def.role]) || 1.0;
        return { type: it.type, w: Math.max(1, Math.round(it.w * rMult)) };
      });

    // 45초 스피드 제한 · 계단식 난이도 커브 (1채 540 워밍업 → 채마다 점진 상승)
    const stageCoreBase = Math.round(540 * (1 + 0.36 * (n - 1)));
    const entryHpMult = 1 + entryLvAdd * this.SCALING.entryLevelBuildingHpStep;
    const coreHpBase = Math.round(stageCoreBase * entryHpMult);

    // 초반 등장(5명) 유지 · 동시 최대치는 1채 5명부터 채마다 +1명씩 점진 확장 (최대 12명)
    const totalPool = Math.round((14 + 4 * n) * arenaSpec.poolMult);
    const maxConcurrent = Math.round(Math.min(12, 4 + n) * arenaSpec.capMult);
    const spawnInterval = Math.max(1.20, (3.6 - 0.22 * (n - 1)) / arenaSpec.spawnAccel);
    const initialSpawn = Math.min(maxConcurrent, 5 + Math.min(3, Math.floor((n - 1) / 2)) + Math.floor((pSize - 1) / 2));

    // AI 지능 단계 (1채: 1단 기본 우회+LOS / 2채: 2단 양각 포위+동선 차단 / 3채+: 3단 예측 사격+협공)
    const aiTier = n >= 3 ? 3 : (n >= 2 ? 2 : 1);

    return {
      num: n,
      partySize: pSize,
      entryLevel: effEntryLevel,
      entryLvAdd: entryLvAdd,
      aiTier: aiTier,
      name: "제 " + n + " 채 · " + prefix + themeObj.name,
      shortName: "제 " + n + " 채",
      themeName: prefix + themeObj.name,
      decor: themeObj.decor,
      conceptId: concept.id,
      concept: concept,
      arenaSpec: arenaSpec,
      coreHpBase: coreHpBase,
      totalPool: totalPool,
      maxConcurrent: maxConcurrent,
      spawnInterval: spawnInterval,
      initialSpawn: initialSpawn,
      baseEliteChance: Math.min(0.20, 0.018 + (n - 1) * 0.022),
      moveSlow: Math.min(0.13, concept.moveSlow + (n - 1) * 0.014),
      reloadSlow: Math.min(0.11, concept.reloadSlow + (n - 1) * 0.011),
      weights: weights,
      clearScore: 1200 + (n - 1) * 850
    };
  },

  // 5대 기본 능력치 확정 성장 + 직업 고유 특성 + 신규 전술 액티브([F])
  CLASSES: {
    warrior: {
      id: "warrior",
      name: "무사",
      desc: "20대 여성 · 검은 한복·단발 · 한국의 도",
      skillQName: "대성불진",
      skillFName: "칼등 쳐내기",
      skillFCd: 10.0,
      traitName: "검심",
      traitDesc: "핵심 5회 타격마다 다음 1타 확정 치명타+범위 확장",
      base: {
        maxHp: 145, atk: 21, def: 6, spd: 184, aspd: 2.35,
        range: 76, arc: 1.50, magSize: 0, reloadTime: 0
      },
      levelUp: {
        maxHp: 14, atk: 6, def: 3, spd: 4, aspd: 0.09, magSize: 0, reloadReduce: 0
      }
    },
    gunner: {
      id: "gunner",
      name: "포수",
      desc: "40대 남성 · 검은 한복·긴머리 · 개조 권총",
      skillQName: "영혼 도발",
      skillFName: "짚인형 투척",
      skillFCd: 12.0,
      traitName: "퇴마 은탄",
      traitDesc: "완벽 장전 후 2발은 인질 무피해 관통(핵심 직격)",
      base: {
        maxHp: 128, atk: 17, def: 4, spd: 188, aspd: 3.1,
        range: 495, arc: 0, magSize: 8, reloadTime: 1.45
      },
      levelUp: {
        maxHp: 12, atk: 3, def: 1, spd: 9, aspd: 0.10, magSize: 2, reloadReduce: 0.09
      }
    },
    monk: {
      id: "monk",
      name: "파계승",
      multiOnly: true,
      cannotHitBuilding: true,
      desc: "찢어진 승복 · 염주/목탁 · 인질 성불 전담 & 파티 회복 (멀티 전용)",
      skillQName: "자비의 대원력",
      skillFName: "사자후",
      skillFCd: 9.0,
      traitName: "파계 성불",
      traitDesc: "핵 공격 불가 · 인질 타격 시 오폭 없이 체력 0에서 즉시 성불 (4타마다 강타)",
      base: {
        maxHp: 215, atk: 13, def: 11, spd: 158, aspd: 1.55,
        range: 52, arc: 1.10, magSize: 0, reloadTime: 0
      },
      levelUp: {
        maxHp: 26, atk: 2, def: 5, spd: 2, aspd: 0.04, magSize: 0, reloadReduce: 0
      }
    }
  },

  // 인질 9종 기준 사양
  HOSTAGE_TYPES: {
    melee1: {
      id: "melee1", name: "인질·맨몸", role: "melee", tier: 1,
      hp: 36, atk: 12, def: 1, spd: 192, aspd: 0.80, reach: 26,
      hasWeapon: false, hasArmor: false, hasJar: false,
      breakMode: null, score: 110, exp: 20, soulValue: 1, color: "#9fd4c7"
    },
    melee2: {
      id: "melee2", name: "인질·병장", role: "melee", tier: 2,
      hp: 40, atk: 15, def: 1, spd: 192, aspd: 0.82, reach: 32,
      hasWeapon: true, hasArmor: false, hasJar: false,
      breakMode: "to_melee1_keep_hp", score: 150, exp: 26, soulValue: 1, color: "#b7cf91"
    },
    melee3: {
      id: "melee3", name: "인질·갑사", role: "melee", tier: 3,
      hp: 44, atk: 18, def: 4, spd: 194, aspd: 1.08, reach: 34,
      hasWeapon: true, hasArmor: true, hasJar: false,
      breakMode: "to_melee1_keep_hp", score: 210, exp: 34, soulValue: 2, color: "#d4b572"
    },
    melee4: {
      id: "melee4", name: "인질·장수", role: "melee", tier: 4,
      hp: 72, atk: 22, def: 6, spd: 212, aspd: 1.24, reach: 36,
      hasWeapon: true, hasArmor: true, hasJar: false,
      breakMode: "to_melee1_keep_hp_spd", score: 300, exp: 46, soulValue: 2, color: "#e67b57"
    },
    ranged1: {
      id: "ranged1", name: "마기 인질", role: "ranged", tier: 1,
      hp: 30, atk: 15, def: 1, spd: 132, aspd: 0.66, reach: 340,
      hasWeapon: false, hasArmor: false, hasJar: false,
      breakMode: null, score: 140, exp: 24, soulValue: 1, color: "#b48ef2"
    },
    ranged2: {
      id: "ranged2", name: "갑옷 마기 인질", role: "ranged", tier: 2,
      hp: 52, atk: 16, def: 4, spd: 132, aspd: 0.68, reach: 350,
      hasWeapon: false, hasArmor: true, hasJar: false,
      breakMode: "to_ranged1_keep_hp", score: 190, exp: 30, soulValue: 1, color: "#92a4f0"
    },
    ranged3: {
      id: "ranged3", name: "강화 마기 인질", role: "ranged", tier: 3,
      hp: 54, atk: 20, def: 6, spd: 156, aspd: 0.94, reach: 380,
      hasWeapon: false, hasArmor: true, hasJar: false,
      breakMode: "to_ranged1_keep_hp", score: 260, exp: 40, soulValue: 2, color: "#6cd8f5"
    },
    ranged4: {
      id: "ranged4", name: "주술 인질", role: "caster", tier: 4,
      hp: 42, atk: 21, def: 4, spd: 140, aspd: 0.42, reach: 460,
      hasWeapon: false, hasArmor: true, hasJar: false,
      breakMode: "def_only_ranged1", score: 320, exp: 48, soulValue: 2, color: "#f26bc7"
    },
    ranged5: {
      id: "ranged5", name: "독항아리 인질", role: "poison", tier: 4,
      hp: 68, atk: 8, def: 5, spd: 164, aspd: 0.40, reach: 260,
      hasWeapon: false, hasArmor: true, hasJar: true,
      breakMode: "poison_curse_and_def", score: 350, exp: 54, soulValue: 3, color: "#7ae362"
    },
    shield1: {
      id: "shield1", name: "방패 인질", role: "shield", tier: 3,
      hp: 58, atk: 14, def: 4, spd: 164, aspd: 0.74, reach: 30,
      hasWeapon: false, hasArmor: true, hasJar: false, hasShield: true,
      breakMode: "to_melee1_keep_hp", score: 220, exp: 34, soulValue: 2, color: "#9eb8cf"
    },
    dog1: {
      id: "dog1", name: "저주받은 개", role: "melee", tier: 2,
      hp: 76, atk: 8, def: 0, spd: 205, aspd: 1.20, reach: 26,
      hasWeapon: false, hasArmor: false, hasJar: false,
      isAnimal: true, immunePhysical: true,
      breakMode: null, score: 160, exp: 24, soulValue: 2, color: "#c984ff",
      desc: "물리 무기 면역(부적·파계승 전용). 체력이 높고 끈질기며, 처음 노린 퇴마사를 끝까지 각인 추적합니다."
    },
    bird1: {
      id: "bird1", name: "저주받은 새", role: "melee", tier: 2,
      hp: 16, atk: 7, def: 0, spd: 245, aspd: 1.25, reach: 24,
      hasWeapon: false, hasArmor: false, hasJar: false,
      isAnimal: true, immunePhysical: true,
      breakMode: null, score: 170, exp: 26, soulValue: 2, color: "#8ae8ff",
      desc: "물리 무기 면역(부적·파계승 전용). 매우 빠르게 날아다니며 처음 노린 퇴마사를 끈질기게 각인 추적합니다."
    },
    lucky1: {
      id: "lucky1", name: "복주머니 동자", role: "lucky", tier: 2,
      hp: 26, atk: 0, def: 0, spd: 204, aspd: 0, reach: 0,
      hasWeapon: false, hasArmor: false, hasJar: false,
      breakMode: null, score: 450, exp: 60, soulValue: 3, color: "#ff726b"
    }
  },

  // 실내 고정 단상 신수 3종 (청룡은 10분 + 1분 시계 모두 정지!)
  BEASTS: {
    suzaku: { id: "suzaku", name: "주작", desc: "무작위 인질 1명 즉시 성불", anchor: "nw", interval: 5.8, chance: 0.45, color: "#ff6b4a" },
    genbu:  { id: "genbu",  name: "현무", desc: "4초 무적 수호진",          anchor: "sw", interval: 6.5, chance: 0.40, duration: 4.0, color: "#59d99b" },
    seiryu: { id: "seiryu", name: "청룡", desc: "5분·45초 시계 6초 정지",   anchor: "ne", interval: 7.0, chance: 0.42, duration: 6.0, color: "#56c2ff" }
  },

  // v2.2 직업별 전용 장비 (영혼상점 50석 무강화 구매 · 보스 전각 +0~+3 확률 드랍)
  EQUIPMENT: {
    shopCost: 25,
    enhanceCosts: [10, 18, 28, 40, 55],
    maxEnhance: 5,
    warrior: {
      weapon: {
        id: "spear",
        kind: "weapon",
        name: "퇴마 조선창",
        icon: "🗡",
        imgKey: "equip_spear",
        color: "#7cf2c8",
        shortDesc: "빠른 직선 찌르기(속도1.2·사거리1.5) · +5초월: 창끝 충격파",
        desc: "조선도보다 20% 빠른 공속과 126px 긴 사거리로 좁은 직선을 찔러 인질 오폭 없이 악령핵을 정밀 타격합니다. 강화당 공+15%·치명+4%."
      },
      shield: {
        id: "rattan_shield",
        kind: "shield",
        name: "호신 등패",
        icon: "🛡",
        imgKey: "equip_rattan_shield",
        color: "#59d99b",
        baseDef: 3,
        baseCd: 6.0,
        cdStep: 0.8,
        minCd: 2.0,
        shortDesc: "방어+3 · 6초 완전방어+밀침 · +5초월: 주변 1명 성불",
        desc: "영구 방어력이 오르며 6초마다 피격 1회를 완전 방어하고 주변 인질을 피해 없이 밀쳐냅니다. 강화당 방+2·쿨-0.8초."
      }
    },
    gunner: {
      weapon: {
        id: "shotgun",
        kind: "weapon",
        name: "곡사 도탄총",
        icon: "🔫",
        imgKey: "equip_shotgun",
        color: "#ffae42",
        shortDesc: "벽·기둥 1회 도탄 유도(+35%) · +5초월: 2회 연속 도탄",
        desc: "내벽이나 기둥에 탄환을 튕기면 악령핵 방향으로 꺾여 날아가며 피해 +35%! 인질·거울 방패를 우회해 뒤통수를 치는 화승총입니다. +5강 초월 시 2회 연속 도탄! 강화당 공+15%·치명+4%."
      },
      shield: {
        id: "iron_shield",
        kind: "shield",
        name: "호신 철패",
        icon: "🛡",
        imgKey: "equip_iron_shield",
        color: "#67d6ff",
        baseDef: 3,
        baseCd: 7.0,
        cdStep: 0.8,
        minCd: 3.0,
        shortDesc: "장전/집중 -40% · 마기탄 상쇄 · +5초월: 주변 1명 성불",
        desc: "장전 또는 정지 집중 중 피격 피해 -40%, 7초마다 날아오는 마기탄 1발을 자동 상쇄합니다. 강화당 방+2·쿨-0.8초."
      }
    },
    monk: {
      weapon: {
        id: "moktak",
        kind: "weapon",
        name: "퇴마 목탁",
        icon: "🔔",
        imgKey: "equip_moktak",
        color: "#f5b841",
        shortDesc: "광역 성불(폭1.7)+경직 · +5초월: 범위+30%·파티 이속+15%",
        desc: "염주(단일) 대신 손에 든 목탁을 울려 반경 92px 범위 내 모든 인질에게 동시 피해와 짧은 경직을 줍니다. 강화당 공+15%·치명+4%."
      },
      shield: {
        id: "kasaya_shield",
        kind: "shield",
        name: "금강 가사",
        icon: "🛡",
        imgKey: "equip_kasaya_shield",
        color: "#ff9d47",
        baseDef: 5,
        baseCd: 5.5,
        cdStep: 0.7,
        minCd: 2.0,
        shortDesc: "방어+5 · 5.5초마다 피격 1회 완전방어+주변 경직",
        desc: "영구 방어력이 크게 오르며 5.5초마다 피격 1회를 완전 방어하고 주변 인질을 1.2초 경직시킵니다. 강화당 방+2·쿨-0.7초."
      }
    }
  },

  // 보스 전각(3·6·9·12채...) 티어별 파밍 드랍 테이블
  getBossLootSpec: function (stageNum) {
    const tier = Math.max(1, Math.floor((stageNum || 3) / 3));
    const supplyCount = 10 + (tier - 1) * 3; // 3채 10개 -> 6채 13개 -> 9채 16개 -> 12채 19개
    const equipChance = Math.min(0.40, 0.15 + (tier - 1) * 0.07); // 15% -> 22% -> 29% -> 36% -> 40%
    let probs;
    if (tier === 1) probs = [0.00, 0.55, 0.28, 0.11, 0.04, 0.02];
    else if (tier === 2) probs = [0.00, 0.38, 0.32, 0.18, 0.08, 0.04];
    else if (tier === 3) probs = [0.00, 0.22, 0.30, 0.25, 0.15, 0.08];
    else {
      probs = [0.00, 0.12, 0.23, 0.28, 0.22, 0.15];
    }
    return { tier: tier, supplyCount: supplyCount, equipChance: equipChance, enhanceProbs: probs };
  },

  rollBossEnhanceLevel: function (stageNum) {
    const spec = this.getBossLootSpec(stageNum);
    const r = Math.random();
    let acc = 0;
    for (let lv = 0; lv < spec.enhanceProbs.length; lv++) {
      acc += spec.enhanceProbs[lv];
      if (r <= acc) return lv;
    }
    return 1;
  },

  // 사망 전용 팝업 영혼상점 5종 — B안 가격 유지(1→2→3→4→5), v1.0 부활 과다 강화 억제 조율
  SHOP_ITEMS: [
    { id: "atk", key: "1", name: "영력 강화", desc: "공격력 +3 영구 증가",    baseCost: 1, costStep: 1 },
    { id: "def", key: "2", name: "호신 강철", desc: "방어력 +1.5 영구 증가",  baseCost: 1, costStep: 1 },
    { id: "hp",  key: "3", name: "생명 연장", desc: "최대 체력 +20 영구 증가", baseCost: 1, costStep: 1 },
    { id: "spd", key: "4", name: "신법 가속", desc: "이동속도 +8 영구 증가",   baseCost: 1, costStep: 1 },
    { id: "tech",key: "5", name: "숙련 단련", desc: "공속 +7% (포수 탄창+1)",  baseCost: 1, costStep: 1 }
  ]
};


/* =========================================================
   v2.7.5 일일 시드 챌린지 PRNG (오늘의 퇴마 · Mulberry32)
   ========================================================= */
BES.RNG = (function () {
  let dailyActive = false;
  let dailyKey = "";
  let baseSeed = 1;
  let curSeed = 1;

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function nextRaw() {
    curSeed = (curSeed + 0x6D2B79F5) >>> 0;
    let t = Math.imul(curSeed ^ (curSeed >>> 15), 1 | curSeed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    getTodayKey: getTodayKey,
    isDaily: function () { return dailyActive; },
    getDailyKey: function () { return dailyKey || getTodayKey(); },
    initDaily: function (enable, customKey) {
      dailyActive = !!enable;
      dailyKey = customKey || getTodayKey();
      baseSeed = hashStr("SEONGBUL_DAILY_" + dailyKey);
      curSeed = baseSeed;
    },
    reseed: function (tag) {
      if (!dailyActive) return;
      curSeed = (baseSeed ^ hashStr(String(tag || "0"))) >>> 0;
      if (curSeed === 0) curSeed = 1;
    },
    next: function () {
      return dailyActive ? nextRaw() : Math.random();
    }
  };
})();
