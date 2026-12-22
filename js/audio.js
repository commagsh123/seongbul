/* =========================================================
   audio.js — 외부 파일 없는 16비트 동양 5음계 Web Audio 효과음 엔진
   ========================================================= */
window.BES = window.BES || {};

BES.Audio = (function () {
  let ctx = null;
  let bgmBus = null;
  let sfxBus = null;
  let sfxComp = null;
  let activeSfxVoices = 0;
  const sfxCooldownMap = {};

  function allowSfx(key, minMs) {
    const now = performance.now();
    const prev = sfxCooldownMap[key] || 0;
    if (now - prev < (minMs || 45)) return false;
    sfxCooldownMap[key] = now;
    return true;
  }
  let reverbNode = null;
  let reverbGain = null;
  let muted = false;
  let bgmEnabled = true;
  let bgmVol = 0.80;
  let sfxVol = 0.85;
  let activeChannel = "sfx";
  let bgmMode = "off"; // off | outdoor | indoor | urgent
  let bgmTimer = null;
  let bgmStep = 0;
  let lastBeatTime = 0;
  let lastBeatKind = "ku";
  let lastBeatInterval = 275;

  // v2.7.1 시작화면 전용 고유 메인 테마 (밤숲의 전각 · 느리고 웅장한 동양 5음계 D-F-G-A-C)
  const BGM_TITLE_A  = [293.66, 0, 349.23, 392.00, 440.00, 0, 392.00, 349.23, 293.66, 0, 261.63, 293.66, 349.23, 0, 220.00, 0];
  const BGM_TITLE_B  = [440.00, 0, 523.25, 587.33, 523.25, 440.00, 392.00, 0, 349.23, 392.00, 440.00, 349.23, 293.66, 0, 0, 0];

  // v1.2.5 4마디 A-A-B-C 전개 (거문고 저음 → 고음 대금/해금 전개 → 꽹과리·징 브레이크!)
  const BGM_DARK_OUT = [220.00, 0, 233.08, 0, 220.00, 0, 207.65, 0, 220.00, 0, 261.63, 0, 233.08, 0, 164.81, 0];
  const BGM_BAR_A    = [220.00, 0, 233.08, 261.63, 220.00, 207.65, 233.08, 174.61, 220.00, 0, 293.66, 261.63, 233.08, 207.65, 164.81, 146.83];
  const BGM_BAR_B    = [440.00, 466.16, 523.25, 0, 587.33, 523.25, 466.16, 440.00, 392.00, 440.00, 523.25, 587.33, 523.25, 466.16, 440.00, 329.63];
  const BGM_BAR_C    = [293.66, 329.63, 392.00, 440.00, 523.25, 466.16, 440.00, 392.00, 587.33, 523.25, 466.16, 440.00, 349.23, 329.63, 293.66, 220.00];

  function stopBgmTimer() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  function hitKu(vol, pitch) {
    tone(pitch || 84, 0.12, "sine", vol || 0.12, 46);
    noise(0.03, (vol || 0.12) * 0.22);
  }

  function hitKwang(vol) {
    tone(118, 0.28, "sine", vol || 0.19, 32);
    tone(68, 0.34, "triangle", (vol || 0.19) * 0.55, 28);
    noise(0.14, (vol || 0.19) * 0.48);
  }

  function hitKkwanggwari(vol, delay) {
    const v = vol || 0.065;
    tone(1320, 0.08, "square", v * 0.55, 1180, delay || 0);
    tone(1865, 0.11, "triangle", v * 0.70, 1720, delay || 0);
    noise(0.06, v * 0.85, delay || 0);
  }

  function hitJing(vol) {
    const v = vol || 0.11;
    tone(220, 0.95, "sine", v, 212);
    tone(330, 0.75, "triangle", v * 0.55, 318, 0.02);
    tone(660, 0.48, "sine", v * 0.30, 640, 0.03);
    noise(0.10, v * 0.55);
  }

  function playDemonScream(intensity) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const dur = intensity === "death" ? 0.88 : (intensity === "enrage" ? 0.52 : 0.62);
    const osc = c.createOscillator();
    const osc2 = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();

    osc.type = "sawtooth";
    osc2.type = "square";
    const startF = intensity === "enrage" ? 680 : 540;
    const endF = intensity === "death" ? 135 : 210;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.18, now + dur * 0.18);
    osc.frequency.exponentialRampToValueAtTime(endF, now + dur);

    osc2.frequency.setValueAtTime(startF * 0.505, now);
    osc2.frequency.exponentialRampToValueAtTime(endF * 0.49, now + dur);

    filter.type = "bandpass";
    filter.Q.setValueAtTime(4.2, now);
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(720, now + dur * 0.55);
    filter.frequency.exponentialRampToValueAtTime(420, now + dur);

    const vol = intensity === "death" ? 0.16 : 0.12;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    if (muted || sfxVol <= 0.001) return;
    gain.connect(sfxBus || c.destination);
    osc.start(now); osc2.start(now);
    osc.stop(now + dur + 0.02); osc2.stop(now + dur + 0.02);
    noise(dur * 0.55, vol * 0.45, 0.02);
  }

  function tickBgm() {
    if (!bgmEnabled || bgmVol <= 0.001 || bgmMode === "off") return;
    const c = ensureCtx();
    if (!c) return;
    if (c.state === "suspended") { c.resume().catch(function () {}); }
    activeChannel = "bgm";
    try {
      tickBgmInner();
    } finally {
      activeChannel = "sfx";
    }
  }

  function tickBgmInner() {
    const bar = Math.floor(bgmStep / 16) % 4;
    const idx = bgmStep % 16;
    const sub = idx % 4;

    if (bgmMode === "title") {
      // 시작화면 고유 메인 테마: 웅장한 범종 여운 + 거문고 저음 + 맑은 대금/가야금 선율
      lastBeatTime = performance.now();
      lastBeatKind = (idx === 0) ? "kwang" : "ku";
      if (idx === 0) {
        tone(146.83, 1.85, "sine", 0.085, 144, 0, 0.95);
        tone(293.66, 1.30, "triangle", 0.032, 290, 0.02, 0.85);
      }
      if (sub === 0) {
        const bass = (bar % 2 === 0) ? 73.42 : 110.0;
        tone(bass, 0.42, "triangle", 0.068, bass * 0.98, 0, 0.45);
      } else if (sub === 2) {
        tone(87.31, 0.24, "sine", 0.055, 58, 0, 0.35);
      }
      const melT = (bar % 2 === 0) ? BGM_TITLE_A[idx] : BGM_TITLE_B[idx];
      if (melT > 0) {
        tone(melT, 0.48, "triangle", 0.052, melT * 1.003, 0, 0.72);
        tone(melT * 2, 0.28, "sine", 0.018, melT * 2, 0.02, 0.65);
      }
      bgmStep++;
      return;
    }

    lastBeatTime = performance.now();
    lastBeatKind = (sub === 3) ? "kwang" : "ku";
    if (sub === 0) hitKu(bgmMode === "outdoor" ? 0.095 : 0.125, 86);
    else if (sub === 1) hitKu(bgmMode === "outdoor" ? 0.115 : 0.145, 80);
    else if (sub === 2) hitKu(bgmMode === "outdoor" ? 0.135 : 0.168, 74);
    else hitKwang(bgmMode === "outdoor" ? 0.165 : (bgmMode === "fever" || bgmMode === "urgent" ? 0.24 : 0.21));

    let mel = 0;
    if (bgmMode === "outdoor") {
      mel = BGM_DARK_OUT[idx];
      if (mel > 0) tone(mel, 0.24, "sawtooth", 0.032, mel * 0.97);
    } else if (bar === 0 || bar === 1) {
      mel = BGM_BAR_A[idx];
      if (mel > 0) tone(mel, 0.24, "sawtooth", 0.042, mel * 0.97);
    } else if (bar === 2) {
      mel = BGM_BAR_B[idx];
      if (mel > 0) tone(mel, 0.20, "triangle", 0.048, mel * 1.01);
      if (sub === 2) hitKu(0.10, 108);
    } else {
      mel = BGM_BAR_C[idx];
      if (mel > 0) tone(mel, 0.19, "sawtooth", 0.046, mel * 0.98);
      if (idx === 14) {
        hitKkwanggwari(0.072, 0);
        hitKkwanggwari(0.078, 0.09);
      } else if (idx === 15) {
        hitKkwanggwari(0.085, 0);
        hitJing(0.115);
      }
    }

    if (bgmMode === "boss" && (sub === 1 || sub === 3)) {
      tone(155.56, 0.14, "triangle", 0.055, 76);
      tone(1480.0, 0.14, "sine", 0.022, 1400);
    }
    if (bgmMode === "fever") {
      tone(293.66 * (sub === 3 ? 2.0 : 1.5), 0.13, "triangle", 0.058);
      if (sub === 2) hitKu(0.16, 98);
    }
    if (bgmMode === "urgent") {
      hitKu(0.15, 92);
      tone(1760.0, 0.10, "sine", 0.025, 1520);
    }
    bgmStep++;
  }

  function startBgmTimer() {
    stopBgmTimer();
    const intervalMs =
      (bgmMode === "title") ? 410 :
      ((bgmMode === "fever" || bgmMode === "urgent") ? 185 :
      (bgmMode === "boss" ? 235 :
      (bgmMode === "indoor" ? 275 : 330)));
    lastBeatInterval = intervalMs;
    tickBgm();
    bgmTimer = setInterval(tickBgm, intervalMs);
  }

  function initReverb(c) {
    if (reverbNode || !c || typeof c.createConvolver !== "function") return;
    try {
      const sr = c.sampleRate;
      const len = Math.floor(sr * 1.15);
      const ir = c.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.pow(1 - t, 2.75);
          const raw = (Math.random() * 2 - 1) * env;
          lp = lp * 0.72 + raw * 0.28; // 따뜻한 한옥 목재 전각 잔향 필터
          d[i] = lp;
        }
      }
      reverbNode = c.createConvolver();
      reverbNode.buffer = ir;
      reverbGain = c.createGain();
      reverbGain.gain.value = 0.26;
      reverbNode.connect(reverbGain);
      reverbGain.connect(c.destination);
    } catch (_) {
      reverbNode = null;
      reverbGain = null;
    }
  }

  function syncBusGains() {
    if (bgmBus) bgmBus.gain.value = bgmEnabled ? bgmVol : 0;
    if (sfxBus) sfxBus.gain.value = muted ? 0 : sfxVol;
  }

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        ctx = new AC();
        bgmBus = ctx.createGain();
        sfxBus = ctx.createGain();
        bgmBus.connect(ctx.destination);
        if (typeof ctx.createDynamicsCompressor === "function") {
          sfxComp = ctx.createDynamicsCompressor();
          sfxComp.threshold.value = -14;
          sfxComp.knee.value = 18;
          sfxComp.ratio.value = 6;
          sfxComp.attack.value = 0.005;
          sfxComp.release.value = 0.12;
          sfxBus.connect(sfxComp);
          sfxComp.connect(ctx.destination);
        } else {
          sfxBus.connect(ctx.destination);
        }
        syncBusGains();
        initReverb(ctx);
      }
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay, revAmt) {
    const isBgm = (activeChannel === "bgm");
    if (isBgm ? (!bgmEnabled || bgmVol <= 0.001) : (muted || sfxVol <= 0.001)) return;
    const c = ensureCtx();
    if (!c) return;
    if (!isBgm && activeSfxVoices >= 24) return;
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    const bus = isBgm ? (bgmBus || c.destination) : (sfxBus || c.destination);
    gain.connect(bus);
    if (reverbNode && revAmt && revAmt > 0) {
      const sg = c.createGain();
      sg.gain.value = revAmt * (isBgm ? bgmVol : sfxVol);
      gain.connect(sg);
      sg.connect(reverbNode);
    }
    if (!isBgm) {
      activeSfxVoices++;
      osc.onended = function () { activeSfxVoices = Math.max(0, activeSfxVoices - 1); };
    }
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function noise(dur, vol, delay, revAmt) {
    const isBgm = (activeChannel === "bgm");
    if (isBgm ? (!bgmEnabled || bgmVol <= 0.001) : (muted || sfxVol <= 0.001)) return;
    const c = ensureCtx();
    if (!c) return;
    if (!isBgm && activeSfxVoices >= 24) return;
    const now = c.currentTime + (delay || 0);
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(gain);
    const bus = isBgm ? (bgmBus || c.destination) : (sfxBus || c.destination);
    gain.connect(bus);
    if (reverbNode && revAmt && revAmt > 0) {
      const sg = c.createGain();
      sg.gain.value = revAmt * (isBgm ? bgmVol : sfxVol);
      gain.connect(sg);
      sg.connect(reverbNode);
    }
    if (!isBgm) {
      activeSfxVoices++;
      src.onended = function () { activeSfxVoices = Math.max(0, activeSfxVoices - 1); };
    }
    src.start(now);
  }

  return {
    isMuted: function () { return muted; },
    toggleMute: function () {
      muted = !muted;
      syncBusGains();
      if (!muted) this.uiClick();
      return muted;
    },
    getBgmVolume: function () { return bgmVol; },
    setBgmVolume: function (v) {
      bgmVol = Math.max(0, Math.min(1, Number(v)));
      syncBusGains();
      return bgmVol;
    },
    getSfxVolume: function () { return sfxVol; },
    setSfxVolume: function (v) {
      sfxVol = Math.max(0, Math.min(1, Number(v)));
      syncBusGains();
      return sfxVol;
    },
    quickPing: function (idx) {
      const base = [659.25, 783.99, 587.33, 880.00][idx || 0] || 659.25;
      tone(base, 0.09, "triangle", 0.095, base * 1.18, 0, 0.45);
      tone(base * 1.5, 0.14, "sine", 0.075, base * 1.5, 0.06, 0.55);
    },
    playNetSfx: function (key, arg) {
      if (!key) return;
      if (typeof this[key] === "function") {
        try { this[key](arg); } catch (_) {}
      }
    },
    uiClick: function () { tone(523.25, 0.06, "triangle", 0.06, 659.25); },
    slash: function () {
      noise(0.08, 0.09, 0, 0.25);
      tone(320, 0.09, "sawtooth", 0.06, 120, 0, 0.25);
    },
    gunshot: function () {
      noise(0.11, 0.14, 0, 0.45);
      tone(190, 0.08, "square", 0.09, 55, 0, 0.35);
    },
    dryFire: function () {
      tone(920, 0.03, "square", 0.05, 420);
    },
    reloadStart: function () {
      tone(392, 0.05, "triangle", 0.06, 440);
      tone(523, 0.06, "triangle", 0.06, 587, 0.06);
    },
    reloadSuccess: function (perfect) {
      tone(587.33, 0.07, "triangle", 0.08);
      tone(783.99, 0.09, "triangle", 0.09, null, 0.06);
      if (perfect) {
        // 퇴마 은탄 공명음: 맑은 은종 고주파 배음
        tone(1046.5, 0.16, "square", 0.06, null, 0.10);
        tone(1567.98, 0.34, "sine", 0.08, 1555, 0.11);
        tone(2349.32, 0.42, "sine", 0.045, 2320, 0.13);
      }
    },
    dash: function () {
      noise(0.09, 0.07);
      tone(440, 0.12, "triangle", 0.07, 740);
    },
    talismanThrow: function () {
      tone(660, 0.09, "triangle", 0.07, 990);
    },
    exorcise: function (comboStep) {
      // 동양 5음계 연쇄 상승 (D-E-G-A-D, 1~5연 성불마다 피치 상승!)
      const scaleMult = [1.0, 1.122, 1.335, 1.498, 1.782];
      const m = scaleMult[Math.max(0, Math.min(4, (comboStep || 1) - 1))];
      tone(587.33 * m, 0.12, "triangle", 0.09);
      tone(783.99 * m, 0.14, "triangle", 0.09, null, 0.055);
      tone(1174.66 * m, 0.22, "sine", 0.085, null, 0.11);
      tone(1567.98 * m, 0.26, "sine", 0.045, null, 0.16);
    },
    coreHit: function (crit) {
      if (!allowSfx("coreHit", 42)) return;
      tone(crit ? 260 : 180, 0.09, "sawtooth", crit ? 0.11 : 0.07, 75);
      if (crit) {
        // 치명타 저음 펀치음 + 날카로운 공명
        tone(95, 0.14, "sine", 0.13, 38);
        tone(880, 0.08, "square", 0.06, 1175, 0.02);
      }
    },
    coreWeakHit: function (crit) {
      // 개안 약점 타격음: 묵직한 저주 파열음 + 치명타 펀치
      tone(135, 0.16, "sawtooth", 0.13, 48);
      tone(crit ? 105 : 85, 0.18, "sine", 0.14, 34);
      noise(0.09, 0.11);
      tone(987.77, 0.11, "triangle", 0.07, 1480, 0.02);
    },
    eyeOpen: function () {
      // 악령핵 개안: 소름 돋는 저음 스윕 + 날카로운 종소리
      tone(110, 0.36, "sawtooth", 0.10, 260);
      tone(68, 0.42, "sine", 0.12, 42);
      tone(1661.22, 0.32, "sine", 0.06, 1567.98, 0.06);
    },
    coreWince: function () {
      // 핵 움찔(범종/성불 반응): 짧고 억눌린 저주파 진동
      tone(92, 0.18, "triangle", 0.085, 48);
      tone(146.83, 0.12, "sawtooth", 0.04, 88, 0.02);
    },
    focusLock: function () {
      // 포수 정지 집중 사격 잠금 '찰칵'
      tone(1180, 0.035, "square", 0.055, 840);
      tone(1760, 0.045, "triangle", 0.05, 2093, 0.03);
    },
    poisonSizzle: function () {
      // 독장판 지글거리는 거품음 (아주 낮은 볼륨)
      noise(0.08, 0.035);
      tone(620, 0.06, "sine", 0.025, 380);
    },
    dustScuff: function () {
      // 급선회·대시 옷깃/흙먼지 스침음
      noise(0.05, 0.032);
      tone(180, 0.04, "triangle", 0.02, 95);
    },
    buildingPurifyImpact: function () {
      const d = 0.15;
      tone(110, 0.34, "sine", 0.22, 30, d);
      tone(64, 0.42, "triangle", 0.14, 26, d);
      noise(0.28, 0.14, d);
      setTimeout(function () { playDemonScream("death"); }, 150);
      [587.33, 783.99, 1174.66, 1567.98, 2349.32].forEach(function (f, i) {
        tone(f, 0.34, "sine", 0.085, null, d + 0.04 + i * 0.07);
      });
    },
    demonScream: function (intensity) { playDemonScream(intensity); },
    sealDeflect: function () {
      tone(1480, 0.09, "triangle", 0.10, 920);
      tone(2217, 0.14, "sine", 0.06, 1760, 0.02);
    },
    reloadCue: function () {
      tone(1980, 0.028, "triangle", 0.065, 2420);
      tone(2960, 0.022, "sine", 0.04, 2600, 0.01);
    },
    feverStinger: function () {
      hitKwang(0.20);
      [440, 523.25, 587.33, 783.99, 1046.5].forEach(function (f, i) {
        tone(f, 0.16, "sawtooth", 0.055, f * 1.02, i * 0.045);
      });
    },
    karmaStinger: function () {
      tone(110, 0.78, "sine", 0.17, 92);
      tone(155.56, 0.62, "triangle", 0.10, 138, 0.02);
      noise(0.14, 0.09);
    },
    wallHit: function () {
      if (!allowSfx("wallHit", 48)) return;
      tone(120, 0.06, "square", 0.05, 70);
    },
    spiritHurtWarn: function () {
      tone(220, 0.12, "sawtooth", 0.07, 145);
    },
    gearBreak: function () {
      noise(0.14, 0.11);
      tone(480, 0.11, "square", 0.08, 160);
    },
    playerHurt: function () {
      noise(0.12, 0.12);
      tone(160, 0.15, "sawtooth", 0.11, 65);
    },
    guardBlock: function () {
      tone(740, 0.08, "triangle", 0.09, 988);
      tone(1174, 0.12, "sine", 0.07, null, 0.05);
    },
    pickup: function () {
      if (!allowSfx("pickup", 40)) return;
      tone(659.25, 0.06, "triangle", 0.07);
      tone(880, 0.09, "triangle", 0.07, null, 0.05);
    },
    skillQ: function () {
      tone(392, 0.14, "sawtooth", 0.08, 784);
      tone(587, 0.20, "triangle", 0.09, 1174, 0.08);
    },
    beastProc: function (id) {
      if (id === "suzaku") {
        tone(523, 0.1, "sawtooth", 0.08, 1046);
        tone(784, 0.18, "triangle", 0.08, 1318, 0.07);
      } else if (id === "genbu") {
        tone(261.6, 0.16, "triangle", 0.09, 392);
        tone(523.2, 0.22, "sine", 0.08, null, 0.09);
      } else {
        tone(880, 0.14, "sine", 0.08, 587);
        tone(1174, 0.24, "triangle", 0.07, 880, 0.08);
      }
    },
    levelUp: function () {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone(f, 0.13, "triangle", 0.08, null, i * 0.065);
      });
    },
    stageClear: function () {
      [587.33, 659.25, 783.99, 880, 1174.66].forEach(function (f, i) {
        tone(f, 0.18, "triangle", 0.09, null, i * 0.08);
      });
    },
    stepWood: function () {
      tone(108, 0.035, "triangle", 0.025, 68);
      noise(0.022, 0.018);
    },
    stepStone: function () {
      tone(220, 0.025, "triangle", 0.02, 130);
      noise(0.018, 0.022);
    },
    drumBeat: function (urgent) {
      tone(urgent ? 92 : 78, 0.18, "sine", urgent ? 0.14 : 0.10, 42, 0, 0.70);
      noise(0.05, 0.045, 0, 0.45);
    },
    goldenBell: function () {
      tone(1318.5, 0.16, "sine", 0.07);
      tone(1975.5, 0.22, "sine", 0.05, null, 0.05);
    },
    tacticalF: function (isWarrior) {
      if (isWarrior) {
        noise(0.14, 0.12);
        tone(220, 0.14, "sawtooth", 0.09, 95);
        tone(440, 0.10, "triangle", 0.06, 260, 0.03);
      } else {
        tone(330, 0.08, "triangle", 0.08, 520);
        noise(0.06, 0.05, 0.04);
      }
    },
    consumableUse: function () {
      tone(587.33, 0.09, "triangle", 0.08, 880);
      tone(880, 0.15, "sine", 0.07, 1174.66, 0.05);
    },
    chestOpen: function () {
      noise(0.10, 0.08);
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone(f, 0.11, "triangle", 0.07, null, i * 0.05);
      });
    },
    wardBlock: function () {
      tone(659.25, 0.12, "sine", 0.10, 1318.5);
      tone(987.77, 0.18, "triangle", 0.08, null, 0.04);
    },
    closeDodge: function () {
      tone(880, 0.08, "triangle", 0.09, 1318.5);
      tone(1318.5, 0.14, "sine", 0.07, 1760, 0.04);
    },
    hiddenUnlock: function () {
      // 동양 범종 + 오음계 비전 해금 화음
      tone(293.66, 0.48, "sine", 0.12, 290);
      [587.33, 783.99, 880, 1174.66, 1567.98].forEach(function (f, i) {
        tone(f, 0.28, "triangle", 0.08, null, 0.04 + i * 0.065);
      });
    },
    buildingPurify: function () {
      noise(0.32, 0.12);
      tone(196, 0.40, "sawtooth", 0.08, 392);
      [587.33, 783.99, 1174.66, 1567.98].forEach(function (f, i) {
        tone(f, 0.30, "sine", 0.09, null, 0.08 + i * 0.08);
      });
    },
    doorOpen: function () {
      noise(0.24, 0.10);
      tone(110, 0.30, "sawtooth", 0.07, 74);
      tone(196, 0.22, "triangle", 0.06, 146.8, 0.06);
    },
    scrollReveal: function () {
      tone(440, 0.09, "triangle", 0.07, 587.33);
      tone(659.25, 0.13, "triangle", 0.07, 880, 0.07);
    },
    allExorcised: function () {
      [587.33, 783.99, 987.77, 1174.66, 1567.98].forEach(function (f, i) {
        tone(f, 0.22, "sine", 0.08, null, i * 0.07);
      });
    },
    phaseShift: function () {
      noise(0.18, 0.11);
      tone(146.83, 0.34, "sawtooth", 0.09, 82);
      tone(293.66, 0.26, "triangle", 0.07, 220, 0.05);
    },
    death: function () {
      tone(293.66, 0.18, "sawtooth", 0.09, 196);
      tone(196, 0.34, "sawtooth", 0.09, 98, 0.16);
    },
    bronzeBell: function () {
      tone(196.0, 1.15, "sine", 0.16, 192, 0, 0.95);
      tone(392.0, 0.90, "triangle", 0.09, 386, 0.02, 0.85);
      tone(587.33, 0.72, "sine", 0.06, 580, 0.03, 0.80);
      noise(0.06, 0.08, 0, 0.4);
    },
    eliteSealBreak: function () {
      // 강화 인질 부적 1타 봉인 파열음: 묵직한 저음 + 결계 유리 파열 + 전각 잔향
      tone(128, 0.18, "sine", 0.15, 42, 0, 0.65);
      noise(0.12, 0.11, 0, 0.55);
      tone(1318.5, 0.11, "triangle", 0.10, 880, 0.01, 0.75);
      tone(2093.0, 0.18, "sine", 0.08, 1567.98, 0.03, 0.85);
    },
    eliteExorcise: function () {
      // 강화 인질 부적 2타 최종 성불: 2옥타브 풍성한 5음계 화음 + 범종 여운
      tone(293.66, 0.65, "sine", 0.11, 290, 0, 0.90);
      [587.33, 783.99, 1174.66, 1567.98, 2349.32].forEach(function (f, i) {
        tone(f, 0.28, "triangle", 0.085, null, i * 0.045, 0.80);
      });
    },
    parryReflect: function () {
      tone(880, 0.11, "triangle", 0.11, 1760, 0, 0.65);
      tone(1318.5, 0.16, "sine", 0.09, 1975.5, 0.03, 0.75);
      noise(0.05, 0.07, 0, 0.35);
    },
    shieldBlock: function () {
      tone(320, 0.07, "square", 0.08, 190);
      tone(740, 0.06, "triangle", 0.05, 520);
    },
    backstabExorcise: function () {
      tone(783.99, 0.10, "triangle", 0.09);
      tone(1174.66, 0.14, "sine", 0.09, null, 0.04);
      tone(1567.98, 0.20, "sine", 0.08, null, 0.09);
    },
    luckySpawn: function () {
      tone(1046.5, 0.10, "sine", 0.08);
      tone(1318.5, 0.12, "sine", 0.08, null, 0.07);
      tone(1567.98, 0.16, "triangle", 0.07, null, 0.14);
    },
    bossCutin: function () {
      // 보스 전각 입장 웅장한 대북 + 징 울림
      tone(92, 0.42, "sine", 0.22, 34, 0, 0.85);
      tone(185, 0.85, "triangle", 0.13, 178, 0.04, 0.95);
      tone(370, 0.65, "sine", 0.08, 362, 0.06, 0.90);
      noise(0.18, 0.11, 0, 0.55);
    },
    bossHazardBlast: function () {
      tone(108, 0.28, "sawtooth", 0.15, 38, 0, 0.70);
      noise(0.16, 0.12, 0, 0.60);
    },
    swordWave: function () {
      noise(0.11, 0.09, 0, 0.40);
      tone(520, 0.14, "triangle", 0.09, 1040, 0, 0.55);
      tone(880, 0.12, "sine", 0.06, 1320, 0.02, 0.55);
    },
    silverRicochet: function () {
      tone(1568, 0.09, "triangle", 0.10, 2349, 0, 0.75);
      tone(2093, 0.14, "sine", 0.07, 1760, 0.02, 0.80);
    },
    equipDrop: function () {
      // v2.2 무기/방패 드랍 전용 영롱한 황금 종소리 + 동양 5음계 상승 아르페지오!
      tone(587.33, 0.55, "sine", 0.14, 584, 0, 0.95);
      tone(1174.66, 0.42, "triangle", 0.12, 1170, 0.05, 0.90);
      tone(1318.51, 0.42, "triangle", 0.11, 1315, 0.11, 0.90);
      tone(1567.98, 0.48, "sine", 0.13, 1564, 0.17, 0.95);
      tone(2349.32, 0.72, "sine", 0.11, 2340, 0.24, 1.00);
      tone(3135.96, 0.58, "sine", 0.06, 3120, 0.29, 0.95);
    },
    weaponSwap: function () {
      tone(440, 0.05, "triangle", 0.08, 660, 0, 0.30);
      tone(880, 0.07, "sine", 0.07, 1174, 0.04, 0.35);
      noise(0.04, 0.05, 0, 0.25);
    },
    spearThrust: function () {
      noise(0.09, 0.10, 0, 0.35);
      tone(620, 0.11, "triangle", 0.08, 240, 0, 0.35);
      tone(1240, 0.08, "sine", 0.05, 880, 0.01, 0.40);
    },
    shotgunBlast: function () {
      noise(0.18, 0.20, 0, 0.60);
      tone(125, 0.16, "sawtooth", 0.15, 36, 0, 0.50);
      tone(72, 0.22, "sine", 0.16, 28, 0, 0.55);
    },
    shieldGuard: function () {
      tone(523.25, 0.12, "triangle", 0.12, 1046.5, 0, 0.70);
      tone(1046.5, 0.22, "sine", 0.10, 1567.98, 0.03, 0.80);
      noise(0.06, 0.08, 0, 0.35);
    },
    incenseIgnite: function () {
      // v2.3 금단의 향로 점화: 묵직한 향불 점화음 + 신비로운 종소리 상승
      noise(0.22, 0.12, 0, 0.55);
      tone(146.83, 0.35, "sawtooth", 0.11, 293.66, 0, 0.75);
      tone(587.33, 0.38, "triangle", 0.10, 880, 0.05, 0.85);
      tone(1174.66, 0.45, "sine", 0.08, 1318.5, 0.12, 0.90);
    },
    swapStrikeWarrior: function () {
      // v2.4 무사 스위칭 발도 적중: 날카로운 금속 발도 참격음
      noise(0.09, 0.13, 0, 0.45);
      tone(1046.5, 0.14, "sawtooth", 0.10, 2093.0, 0, 0.65);
      tone(2349.32, 0.22, "sine", 0.09, 1760.0, 0.02, 0.80);
    },
    swapShotGunner: function () {
      // v2.4 포수 스위칭 확정 치명 사격: 강렬한 치명 파열음 + 저음 펀치
      noise(0.16, 0.19, 0, 0.60);
      tone(98, 0.20, "sine", 0.17, 32, 0, 0.55);
      tone(1318.5, 0.15, "triangle", 0.11, 2637.0, 0.02, 0.75);
    },
    synergyUnlock: function () {
      // v2.4 시너지 공명 해금 화음
      tone(293.66, 0.55, "sine", 0.12, 293.66, 0, 0.90);
      [587.33, 880, 1174.66, 1760].forEach(function (f, i) {
        tone(f, 0.32, "triangle", 0.09, f * 1.01, 0.04 + i * 0.06, 0.85);
      });
    },
    beadPunch: function () {
      // v2.6 파계승 염주 주먹 강타: 묵직한 타격 + 나무 구슬 부딪힘
      noise(0.07, 0.11, 0, 0.25);
      tone(150, 0.09, "triangle", 0.12, 62, 0, 0.25);
      tone(740, 0.04, "sine", 0.05, 520, 0.01, 0.30);
    },
    moktakHit: function () {
      // v2.6 파계승 퇴마 목탁: 맑고 깊은 속빈 나무 공명음 ('똑-!')
      tone(520, 0.13, "sine", 0.14, 495, 0, 0.75);
      tone(1040, 0.09, "triangle", 0.08, 980, 0.005, 0.70);
      tone(260, 0.16, "sine", 0.09, 220, 0, 0.65);
      noise(0.025, 0.06, 0, 0.25);
    },
    lionRoar: function () {
      // v2.6 파계승 [F] 사자후: 웅장한 저음 포효 + 금강 파동 잔향
      tone(120, 0.48, "sawtooth", 0.16, 52, 0, 0.95);
      tone(185, 0.42, "triangle", 0.12, 74, 0.02, 0.90);
      noise(0.32, 0.14, 0, 0.75);
      tone(587.33, 0.36, "sine", 0.07, 440, 0.05, 0.85);
    },
    partyHeal: function () {
      // v2.6 파계승 [Q] 자비의 대원력: 따뜻한 동양 5음계 치유 화음
      tone(293.66, 0.50, "sine", 0.10, 293.66, 0, 0.90);
      [440, 587.33, 659.25, 880, 1174.66].forEach(function (f, i) {
        tone(f, 0.34, "sine", 0.085, f * 1.005, i * 0.055, 0.85);
      });
    },
    getBeatPulse: function () {
      const now = performance.now();
      if (!muted && bgmEnabled && bgmMode !== "off" && lastBeatTime > 0) {
        const elapsed = now - lastBeatTime;
        const p = Math.max(0, 1 - elapsed / Math.max(120, lastBeatInterval * 0.92));
        return { pulse: p * p, isKwang: lastBeatKind === "kwang" };
      }
      const stepMs = 185;
      const step = Math.floor(now / stepMs);
      const frac = (now % stepMs) / stepMs;
      const p = Math.max(0, 1 - frac);
      return { pulse: p * p, isKwang: (step % 4) === 3 };
    },
    // v1.1 동양 계면조 5음계 Web Audio BGM (외부 파일 없음)
    isBgmEnabled: function () { return bgmEnabled; },
    setBgmEnabled: function (val) {
      bgmEnabled = !!val;
      syncBusGains();
      if (!bgmEnabled) stopBgmTimer();
      else if (bgmMode !== "off") startBgmTimer();
      return bgmEnabled;
    },
    toggleBgm: function () {
      return this.setBgmEnabled(!bgmEnabled);
    },
    playExternalSfx: function (key, vol) {
      const c = ensureCtx();
      if (!c || !BES.Assets || !BES.Assets.getAudioUrl(key)) return false;
      const buf = BES.Assets.getAudioBuffer(key);
      if (buf) {
        const src = c.createBufferSource();
        const gain = c.createGain();
        src.buffer = buf;
        gain.gain.value = (vol !== undefined) ? vol : 0.65;
        src.connect(gain);
        gain.connect(c.destination);
        src.start(0);
        return true;
      }
      BES.Assets.decodeAudio(key, c);
      return false;
    },
    dogBark: function () {
      // 저주받은 개 돌진 예고: 짧고 날카로운 짖는 소리
      tone(340, 0.08, "sawtooth", 0.095, 195, 0, 0.28);
      tone(520, 0.06, "triangle", 0.065, 290, 0.01, 0.25);
      noise(0.055, 0.055, 0, 0.20);
    },
    equipAcquireFanfare: function () {
      // 보스 장비 획득/강화 대형 알림 전용 팡파레
      tone(523.25, 0.12, "triangle", 0.11, 523.25, 0.00, 0.72);
      tone(659.25, 0.12, "triangle", 0.11, 659.25, 0.07, 0.75);
      tone(783.99, 0.15, "triangle", 0.12, 783.99, 0.14, 0.80);
      tone(1046.5, 0.34, "sine", 0.11, 1046.5, 0.22, 0.90);
      tone(1567.98, 0.28, "sine", 0.06, 1567.98, 0.24, 0.85);
    },
    coopExorcise: function () {
      // 멀티 협동 성불: 경쾌한 옥빛·황금 3화음
      tone(659.25, 0.11, "triangle", 0.095, 880.0, 0, 0.65);
      tone(987.77, 0.15, "sine", 0.085, 1318.5, 0.045, 0.72);
      tone(1567.98, 0.22, "sine", 0.070, 1560.0, 0.095, 0.80);
    },
    glassShatter: function () {
      // 거울 환영 파쇄: 경쾌한 유리 와장창 파열음
      tone(2489.0, 0.08, "triangle", 0.11, 1661.2, 0, 0.72);
      tone(3135.9, 0.11, "sine", 0.085, 2093.0, 0.025, 0.80);
      tone(1760.0, 0.14, "square", 0.055, 880.0, 0.05, 0.65);
      noise(0.16, 0.12, 0, 0.55);
    },
    mirrorDeflect: function () {
      // 요경(거울) 허상 튕김: 차가운 청동 반사음
      tone(1480, 0.09, "triangle", 0.095, 1975.5, 0, 0.72);
      tone(2217.46, 0.15, "sine", 0.065, 1661.22, 0.015, 0.80);
      noise(0.04, 0.045, 0, 0.35);
    },
    allySummon: function () {
      // 아군 수호령 합류: 맑은 옥빛 영혼 화음
      tone(523.25, 0.16, "triangle", 0.085, 659.25, 0, 0.80);
      tone(783.99, 0.24, "sine", 0.085, 1046.5, 0.06, 0.85);
      tone(1318.5, 0.34, "sine", 0.06, 1310, 0.12, 0.90);
    },
    ricochetBounce: function (stage) {
      if (!allowSfx("ricochet", 45)) return;
      const hi = (stage || 1) >= 2;
      tone(hi ? 1975.5 : 1480.0, 0.075, "triangle", 0.11, hi ? 2960.0 : 2217.5, 0, 0.72);
      tone(hi ? 2637.0 : 1760.0, 0.13, "sine", 0.075, hi ? 3135.9 : 2349.3, 0.018, 0.80);
      noise(0.025, 0.04, 0, 0.25);
    },
    mimicReveal: function () {
      if (!allowSfx("mimicReveal", 120)) return;
      tone(620, 0.07, "sawtooth", 0.09, 210, 0, 0.45);
      tone(980, 0.09, "square", 0.075, 440, 0.055, 0.55);
      tone(1568, 0.16, "triangle", 0.085, 1174, 0.11, 0.70);
      noise(0.07, 0.06, 0, 0.3);
    },
    crushPush: function () {
      if (!allowSfx("crushPush", 90)) return;
      tone(145, 0.16, "triangle", 0.14, 72, 0, 0.55);
      tone(440, 0.14, "sine", 0.085, 659.25, 0.03, 0.72);
      noise(0.09, 0.08, 0, 0.35);
    },
    candleOut: function () {
      if (!allowSfx("candleOut", 80)) return;
      noise(0.11, 0.085, 0, 0.40);
      tone(880, 0.12, "sine", 0.085, 1318.5, 0.03, 0.75);
    },
    giantMerge: function () {
      if (!allowSfx("giantMerge", 200)) return;
      tone(98, 0.36, "sawtooth", 0.11, 65.4, 0, 0.65);
      tone(233.08, 0.32, "triangle", 0.09, 196.0, 0.06, 0.75);
      tone(311.13, 0.38, "sine", 0.075, 293.66, 0.11, 0.85);
    },
    transcendBurst: function () {
      if (!allowSfx("transcendBurst", 75)) return;
      tone(587.33, 0.10, "triangle", 0.09, 1174.6, 0, 0.70);
      tone(880.0, 0.16, "sine", 0.08, 1760.0, 0.025, 0.80);
      noise(0.05, 0.055, 0, 0.35);
    },
    vowAwaken: function () {
      if (!allowSfx("vowAwaken", 120)) return;
      tone(523.25, 0.14, "triangle", 0.095, 523.25, 0.00, 0.75);
      tone(659.25, 0.14, "triangle", 0.095, 659.25, 0.07, 0.75);
      tone(783.99, 0.16, "triangle", 0.100, 783.99, 0.14, 0.80);
      tone(1046.5, 0.34, "sine",     0.110, 1046.5, 0.21, 0.85);
      tone(1318.5, 0.30, "sine",     0.070, 1318.5, 0.24, 0.85);
    },
    vowBreak: function () {
      if (!allowSfx("vowBreak", 120)) return;
      noise(0.07, 0.085, 0.00, 0.45);
      tone(740.0, 0.11, "triangle", 0.075, 415.0, 0.00, 0.65);
      tone(523.25, 0.16, "sawtooth", 0.055, 246.94, 0.04, 0.70);
      tone(311.13, 0.22, "sine", 0.060, 196.0, 0.09, 0.80);
    },
    unlock: function () {
      const c = ensureCtx();
      if (c && c.state === "suspended") {
        c.resume().then(function () {
          if (bgmEnabled && bgmMode !== "off" && !bgmTimer) startBgmTimer();
        }).catch(function () {});
      } else if (bgmEnabled && bgmMode !== "off" && !bgmTimer) {
        startBgmTimer();
      }
    },
    setBgmMode: function (mode) {
      if (bgmMode === mode) return;
      bgmMode = mode;
      bgmStep = 0;
      if (mode === "off" || !bgmEnabled) stopBgmTimer();
      else startBgmTimer();
    }
  };
})();
