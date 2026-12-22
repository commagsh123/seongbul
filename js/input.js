/* =========================================================
   input.js — 성불시켜드립니다 v2.7.0 통합 입력 모듈
   PC 키보드/마우스 + 모바일 가상 패드 + PC/모바일 게임패드(트윈스틱·진동 햅틱)
   ========================================================= */
window.BES = window.BES || {};

BES.Input = (function () {
  const keys = {};
  const state = {
    moveX: 0,
    moveY: 0,
    aimAngle: -Math.PI / 2,
    hasAimAngle: false,
    mouseScreenX: 640,
    mouseScreenY: 360,
    usingMouse: false,
    attackHeld: false,
    attackAiming: false,
    attackAimAngle: -Math.PI / 2,
    attackAimPower: 0,
    dashPressed: false,
    talismanPressed: false,
    talismanAiming: false,
    talismanAimAngle: -Math.PI / 2,
    talismanAimPower: 0,
    talismanAngleOverride: null,
    skillQPressed: false,
    tacticalFPressed: false,
    consumablePressed: false,
    reloadPressed: false,
    swapWeaponPressed: false,
    touchMode: false,
    gamepadActive: false
  };

  let joyPointerId = null;
  let joyX = 0;
  let joyY = 0;
  let atkPointerId = null;
  let talPointerId = null;
  let touchAtkHeld = false;
  let mouseAtkHeld = false;
  let gpAtkHeld = false;
  let gpPrevBtns = {};
  let lastVibMs = 0;

  let refStageEl = null;
  let refTouchLayer = null;
  let refToggleBtn = null;
  let cbGamepadPause = null;
  let cbGamepadConfirm = null;
  let cbGamepadStatus = null;

  function isTouchDevice() {
    return ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  }

  function clientToStage(clientX, clientY, stageEl) {
    const rect = stageEl.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * BES.CONFIG.WIDTH;
    const y = ((clientY - rect.top) / rect.height) * BES.CONFIG.HEIGHT;
    return { x: x, y: y };
  }

  function setTouchMode(enabled, stageEl, touchLayer, toggleBtn) {
    state.touchMode = !!enabled;
    const sEl = stageEl || refStageEl;
    const tEl = touchLayer || refTouchLayer;
    const bEl = toggleBtn || refToggleBtn;
    if (!sEl || !tEl) return;
    if (enabled) {
      sEl.classList.add("touch-active");
      tEl.classList.remove("hidden");
      if (bEl) bEl.classList.add("active-toggle");
    } else {
      sEl.classList.remove("touch-active");
      tEl.classList.add("hidden");
      if (bEl) bEl.classList.remove("active-toggle");
      joyPointerId = null;
      atkPointerId = null;
      talPointerId = null;
      joyX = 0; joyY = 0;
      touchAtkHeld = false;
      state.attackAiming = false;
      state.attackAimPower = 0;
      state.talismanAiming = false;
      state.talismanAimPower = 0;
      state.talismanAngleOverride = null;
    }
  }

  function getActiveGamepad() {
    if (!navigator.getGamepads) return null;
    let list;
    try { list = navigator.getGamepads(); } catch (_) { return null; }
    if (!list) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].connected) return list[i];
    }
    return null;
  }

  function readStick(ax, ay, dz) {
    const x = ax || 0, y = ay || 0;
    const mag = Math.hypot(x, y);
    if (mag < dz) return { x: 0, y: 0, mag: 0 };
    const norm = Math.min(1, (mag - dz) / (1 - dz));
    return { x: (x / mag) * norm, y: (y / mag) * norm, mag: norm };
  }

  function gpBtnDown(gp, idx) {
    const b = gp && gp.buttons && gp.buttons[idx];
    if (!b) return false;
    return !!(b.pressed || b.value > 0.28);
  }

  function vibrate(durationMs, weak, strong) {
    if (!state.gamepadActive) return;
    const now = performance.now();
    if (now - lastVibMs < 65) return;
    const gp = getActiveGamepad();
    if (!gp) return;
    const act = gp.vibrationActuator || (gp.hapticActuators && gp.hapticActuators[0]);
    if (!act) return;
    lastVibMs = now;
    try {
      if (typeof act.playEffect === "function") {
        act.playEffect("dual-rumble", {
          startDelay: 0,
          duration: Math.max(30, Math.min(260, durationMs || 70)),
          weakMagnitude: Math.max(0, Math.min(1, weak || 0.3)),
          strongMagnitude: Math.max(0, Math.min(1, strong || 0.4))
        }).catch(function () {});
      } else if (typeof act.pulse === "function") {
        act.pulse(Math.max(0, Math.min(1, strong || 0.4)), Math.max(30, durationMs || 70));
      }
    } catch (_) {}
  }

  function init(opts) {
    const stageEl = opts.stageEl;
    const canvasEl = opts.canvasEl;
    const touchLayer = opts.touchLayer;
    const toggleBtn = opts.toggleBtn;
    const onKeySpecial = opts.onKeySpecial;

    refStageEl = stageEl;
    refTouchLayer = touchLayer;
    refToggleBtn = toggleBtn;
    cbGamepadPause = opts.onGamepadPause || null;
    cbGamepadConfirm = opts.onGamepadConfirm || null;
    cbGamepadStatus = opts.onGamepadStatus || null;

    setTouchMode(isTouchDevice(), stageEl, touchLayer, toggleBtn);

    window.addEventListener("gamepadconnected", function (e) {
      state.gamepadActive = true;
      if (state.touchMode) setTouchMode(false, stageEl, touchLayer, toggleBtn);
      if (cbGamepadStatus) cbGamepadStatus(true, (e.gamepad && e.gamepad.id) || "게임패드");
    });

    window.addEventListener("gamepaddisconnected", function () {
      if (!getActiveGamepad()) {
        state.gamepadActive = false;
        gpAtkHeld = false;
        gpPrevBtns = {};
        if (cbGamepadStatus) cbGamepadStatus(false, "");
      }
    });

    window.addEventListener("keydown", function (e) {
      const code = e.code;
      if (["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(code) !== -1) {
        e.preventDefault();
      }
      if (onKeySpecial && onKeySpecial(e)) return;

      if (!keys[code]) {
        const b = (window.__BES_BINDS) || {};
        if (code === (b.dash || "Space") || code === "ShiftRight") state.dashPressed = true;
        if (code === (b.talisman || "KeyE")) state.talismanPressed = true;
        if (code === (b.skillQ || "KeyQ")) state.skillQPressed = true;
        if (code === (b.tacticalF || "KeyF")) state.tacticalFPressed = true;
        if (code === (b.consumable || "KeyC")) state.consumablePressed = true;
        if (code === (b.reload || "KeyR")) state.reloadPressed = true;
        if (code === "Tab" || code === (b.swapWeapon || "KeyV")) state.swapWeaponPressed = true;
      }
      keys[code] = true;
    });

    window.addEventListener("keyup", function (e) {
      keys[e.code] = false;
    });

    window.addEventListener("blur", function () {
      for (const k in keys) keys[k] = false;
      mouseAtkHeld = false;
      touchAtkHeld = false;
      gpAtkHeld = false;
      joyX = 0; joyY = 0; joyPointerId = null; atkPointerId = null; talPointerId = null; state.attackAiming = false; state.attackAimPower = 0; state.talismanAiming = false; state.talismanAimPower = 0;
    });

    canvasEl.addEventListener("mousemove", function (e) {
      const pt = clientToStage(e.clientX, e.clientY, stageEl);
      state.mouseScreenX = pt.x;
      state.mouseScreenY = pt.y;
      state.usingMouse = true;
    });

    canvasEl.addEventListener("mousedown", function (e) {
      const pt = clientToStage(e.clientX, e.clientY, stageEl);
      state.mouseScreenX = pt.x;
      state.mouseScreenY = pt.y;
      state.usingMouse = true;
      if (e.button === 0) mouseAtkHeld = true;
      else if (e.button === 2) state.talismanPressed = true;
    });

    window.addEventListener("mouseup", function (e) {
      if (e.button === 0) mouseAtkHeld = false;
    });

    canvasEl.addEventListener("contextmenu", function (e) {
      e.preventDefault();
    });

    // v2.8.1 모바일 가상 조이스틱 (확대된 터치 영역 & 자연스러운 엄지 반응)
    const vjoyZone = document.getElementById("vjoy-zone");
    const vjoyBase = document.getElementById("vjoy-base");
    const vjoyKnob = document.getElementById("vjoy-knob");
    const maxRadius = 72;

    function updateJoy(clientX, clientY) {
      const rect = vjoyBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (clientX - cx) / (rect.width / 204);
      const dy = (clientY - cy) / (rect.height / 204);
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      vjoyKnob.style.transform = "translate(" + kx + "px, " + ky + "px)";
      if (clamped > 6) {
        const effMag = Math.min(1, clamped / (maxRadius * 0.52));
        joyX = Math.cos(ang) * effMag;
        joyY = Math.sin(ang) * effMag;
      } else {
        joyX = 0; joyY = 0;
      }
      if (clamped > 9) {
        state.usingMouse = false;
        if (!(state.attackAiming && state.attackAimPower >= 0.25)) {
          state.aimAngle = ang;
          state.hasAimAngle = true;
        }
      }
    }

    function resetJoy() {
      joyPointerId = null;
      joyX = 0; joyY = 0;
      vjoyKnob.style.transform = "translate(0px, 0px)";
    }

    vjoyZone.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (joyPointerId !== null) return;
      joyPointerId = e.pointerId;
      vjoyZone.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    vjoyZone.addEventListener("pointermove", function (e) {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    vjoyZone.addEventListener("pointerup", function (e) {
      if (e.pointerId === joyPointerId) resetJoy();
    });
    vjoyZone.addEventListener("pointercancel", function (e) {
      if (e.pointerId === joyPointerId) resetJoy();
    });

    const vbtns = document.querySelectorAll("#vpad-actions .vbtn");
    vbtns.forEach(function (btn) {
      const act = btn.getAttribute("data-action");
      if (act === "talisman") {
        // v2.8.1 브롤스타즈식 부적 드래그 조준 (당겨서 조준 후 떼면 투척 · 짧게 톡 탭하면 즉시 투척!)
        let talStartX = 0, talStartY = 0, talScale = 1;
        function resetTalDrag() {
          talPointerId = null;
          state.talismanAiming = false;
          state.talismanAimPower = 0;
          btn.classList.remove("pressed", "aiming");
          btn.style.removeProperty("--tal-dx");
          btn.style.removeProperty("--tal-dy");
        }
        btn.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          if (talPointerId !== null) return;
          talPointerId = e.pointerId;
          try { btn.setPointerCapture(e.pointerId); } catch (_) {}
          const rect = btn.getBoundingClientRect();
          talStartX = e.clientX;
          talStartY = e.clientY;
          talScale = rect.width / 104;
          state.talismanAiming = true;
          state.talismanAimAngle = state.aimAngle;
          state.talismanAimPower = 0;
          state.usingMouse = false;
          btn.classList.add("pressed");
        });
        btn.addEventListener("pointermove", function (e) {
          if (e.pointerId !== talPointerId) return;
          e.preventDefault();
          const dx = (e.clientX - talStartX) / Math.max(0.25, talScale);
          const dy = (e.clientY - talStartY) / Math.max(0.25, talScale);
          const d = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          if (d >= 22) {
            const clampD = Math.min(40, d);
            btn.style.setProperty("--tal-dx", (Math.cos(ang) * clampD).toFixed(1) + "px");
            btn.style.setProperty("--tal-dy", (Math.sin(ang) * clampD).toFixed(1) + "px");
            state.talismanAimPower = Math.min(1, d / 44);
            state.talismanAimAngle = ang;
            state.usingMouse = false;
            btn.classList.add("aiming");
          } else {
            btn.style.removeProperty("--tal-dx");
            btn.style.removeProperty("--tal-dy");
            state.talismanAimPower = 0;
            btn.classList.remove("aiming");
          }
        });
        btn.addEventListener("pointerup", function (e) {
          if (e.pointerId !== talPointerId) return;
          e.preventDefault();
          if (state.talismanAimPower >= 0.25) {
            state.talismanAngleOverride = state.talismanAimAngle;
            state.aimAngle = state.talismanAimAngle;
            state.hasAimAngle = true;
          } else {
            state.talismanAngleOverride = null;
          }
          state.talismanPressed = true;
          resetTalDrag();
        });
        btn.addEventListener("pointercancel", function (e) {
          if (e.pointerId === talPointerId) resetTalDrag();
        });
        return;
      }

      if (act === "attack") {
        // v2.8.2 모바일 공격 버튼 드래그 조준 (트윈스틱 후퇴 사격/카이팅 지원 · 누른 채 당겨서 조준!)
        let atkStartX = 0, atkStartY = 0, atkScale = 1;
        function resetAtkDrag() {
          atkPointerId = null;
          touchAtkHeld = false;
          state.attackAiming = false;
          state.attackAimPower = 0;
          btn.classList.remove("pressed", "aiming");
          btn.style.removeProperty("--atk-dx");
          btn.style.removeProperty("--atk-dy");
        }
        btn.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          if (atkPointerId !== null) return;
          atkPointerId = e.pointerId;
          try { btn.setPointerCapture(e.pointerId); } catch (_) {}
          const rect = btn.getBoundingClientRect();
          atkStartX = e.clientX;
          atkStartY = e.clientY;
          atkScale = rect.width / 128;
          touchAtkHeld = true;
          state.attackAiming = true;
          state.attackAimAngle = state.aimAngle;
          state.attackAimPower = 0;
          state.usingMouse = false;
          btn.classList.add("pressed");
        });
        btn.addEventListener("pointermove", function (e) {
          if (e.pointerId !== atkPointerId) return;
          e.preventDefault();
          const dx = (e.clientX - atkStartX) / Math.max(0.25, atkScale);
          const dy = (e.clientY - atkStartY) / Math.max(0.25, atkScale);
          const d = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          if (d >= 22) {
            const clampD = Math.min(42, d);
            btn.style.setProperty("--atk-dx", (Math.cos(ang) * clampD).toFixed(1) + "px");
            btn.style.setProperty("--atk-dy", (Math.sin(ang) * clampD).toFixed(1) + "px");
            state.attackAimPower = Math.min(1, d / 44);
            state.attackAimAngle = ang;
            state.aimAngle = ang;
            state.hasAimAngle = true;
            state.usingMouse = false;
            btn.classList.add("aiming");
          } else {
            btn.style.removeProperty("--atk-dx");
            btn.style.removeProperty("--atk-dy");
            state.attackAimPower = 0;
            btn.classList.remove("aiming");
          }
        });
        const releaseAtk = function (e) {
          if (atkPointerId !== null && e && e.pointerId !== undefined && e.pointerId !== atkPointerId) return;
          resetAtkDrag();
        };
        btn.addEventListener("pointerup", releaseAtk);
        btn.addEventListener("pointercancel", releaseAtk);
        return;
      }

      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        btn.classList.add("pressed");
        if (act === "dash") state.dashPressed = true;
        else if (act === "skillQ") state.skillQPressed = true;
        else if (act === "tacticalF") state.tacticalFPressed = true;
        else if (act === "consumable") state.consumablePressed = true;
        else if (act === "reload") state.reloadPressed = true;
        else if (act === "swapWeapon") state.swapWeaponPressed = true;
      });
      const release = function () {
        btn.classList.remove("pressed");
      };
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("pointerleave", release);
    });
  }

  function pollMenuGamepad(mode) {
    const gp = getActiveGamepad();
    if (!gp) return;
    function edge(idx) { return gpBtnDown(gp, idx) && !gpPrevBtns[idx]; }
    if (mode === "paused") {
      if (edge(9) || edge(1)) {
        if (cbGamepadPause) cbGamepadPause();
      }
    } else if (mode === "shop" || mode === "briefing") {
      if (edge(9)) {
        if (cbGamepadConfirm) cbGamepadConfirm();
      }
    }
    for (let i = 0; i <= 16; i++) gpPrevBtns[i] = gpBtnDown(gp, i);
  }

  function poll(player, isIndoor) {
    let kx = 0;
    let ky = 0;
    const b = (window.__BES_BINDS) || {};
    if (keys[b.moveUp || "KeyW"] || keys.ArrowUp) ky -= 1;
    if (keys[b.moveDown || "KeyS"] || keys.ArrowDown) ky += 1;
    if (keys[b.moveLeft || "KeyA"] || keys.ArrowLeft) kx -= 1;
    if (keys[b.moveRight || "KeyD"] || keys.ArrowRight) kx += 1;

    if (Math.hypot(joyX, joyY) > 0.05) {
      state.moveX = joyX;
      state.moveY = joyY;
    } else {
      state.moveX = kx;
      state.moveY = ky;
    }

    // PC & 모바일 게임패드(트윈스틱) 폴링
    const gp = getActiveGamepad();
    gpAtkHeld = false;
    let gpRightAimed = false;
    if (gp) {
      const ls = readStick(gp.axes[0], gp.axes[1], 0.18);
      const rs = readStick(gp.axes[2], gp.axes[3], 0.22);
      function edge(idx) { return gpBtnDown(gp, idx) && !gpPrevBtns[idx]; }

      let anyGpInput = (ls.mag > 0.1 || rs.mag > 0.1);
      for (let i = 0; i <= 16; i++) {
        if (gpBtnDown(gp, i)) { anyGpInput = true; break; }
      }
      if (anyGpInput) {
        state.gamepadActive = true;
        state.usingMouse = false;
        if (state.touchMode) setTouchMode(false, refStageEl, refTouchLayer, refToggleBtn);
      }

      if (ls.mag > 0.05) {
        state.moveX = ls.x;
        state.moveY = ls.y;
      }
      if (rs.mag > 0.15) {
        state.aimAngle = Math.atan2(rs.y, rs.x);
        state.hasAimAngle = true;
        gpRightAimed = true;
      }

      gpAtkHeld = gpBtnDown(gp, 7); // RT / R2
      if (edge(6)) state.talismanPressed = true; // LT / L2
      if (edge(4) || edge(0)) state.dashPressed = true; // LB / A
      if (edge(5) || edge(2)) state.tacticalFPressed = true; // RB / X
      if (edge(3)) state.skillQPressed = true; // Y
      if (edge(1)) state.reloadPressed = true; // B
      if (edge(12) || edge(13)) state.consumablePressed = true; // D-Pad Up/Down
      if (edge(14) || edge(15)) state.swapWeaponPressed = true; // D-Pad Left/Right
      if (edge(9) && cbGamepadPause) cbGamepadPause(); // Start / Menu

      for (let i = 0; i <= 16; i++) gpPrevBtns[i] = gpBtnDown(gp, i);
    }

    if (!gpRightAimed) {
      if (state.attackAiming && state.attackAimPower >= 0.25) {
        state.aimAngle = state.attackAimAngle;
        state.hasAimAngle = true;
      } else if (state.usingMouse && player) {
        const worldPt = isIndoor
          ? BES.Camera.screenToWorld(state.mouseScreenX, state.mouseScreenY)
          : { x: state.mouseScreenX, y: state.mouseScreenY };
        state.aimAngle = Math.atan2(worldPt.y - player.y, worldPt.x - player.x);
        state.hasAimAngle = true;
      } else if (Math.hypot(state.moveX, state.moveY) > 0.15) {
        state.aimAngle = Math.atan2(state.moveY, state.moveX);
        state.hasAimAngle = true;
      }
    }

    state.attackHeld = mouseAtkHeld || touchAtkHeld || gpAtkHeld;
    return state;
  }

  return {
    init: init,
    poll: poll,
    pollMenuGamepad: pollMenuGamepad,
    vibrate: vibrate,
    setTouchMode: setTouchMode,
    isTouchDevice: isTouchDevice,
    getState: function () { return state; }
  };
})();
