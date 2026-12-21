/* =========================================================
   ai.js — 성불시켜드립니다 v1.0 지능형 인질 전술 AI 모듈
   1) 40px 격자 흐름장(Flow Field) BFS 길찾기 — 기둥/중앙핵 완벽 우회
   2) 개체 간 분산(Separation) — 겹침·기차놀이 방지 & 양각 포위
   3) 선분-사각형 시야선(LOS) 검사 — 벽·기둥 뒤 헛사격 원천 차단
   4) 채별 지능 단계 해방: 1채 우회+LOS / 2채 양각 포위+동선 차단 / 3채+ 리드 샷 예측 사격
   ========================================================= */
window.BES = window.BES || {};

BES.AI = (function () {
  const CELL = 40;
  let grid = null;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function getPillarHitbox(pl) {
    return { x: pl.x + 2, y: pl.y + Math.round(pl.h * 0.42), w: pl.w - 4, h: Math.round(pl.h * 0.58) };
  }

  function rectOverlap(ax, ay, aw, ah, b) {
    return ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
  }

  // 건물 입장 시 1회 격자 빌드 (장애물 셀 마킹)
  function buildGrid(building) {
    const A = building.arena;
    const cols = Math.max(4, Math.ceil((A.right - A.left) / CELL));
    const rows = Math.max(4, Math.ceil((A.bottom - A.top) / CELL));
    const blocked = new Uint8Array(cols * rows);
    const distArr = new Int16Array(cols * rows);
    const flowX = new Float32Array(cols * rows);
    const flowY = new Float32Array(cols * rows);
    const queue = new Int32Array(cols * rows);

    const pad = 14;
    const coreRect = {
      x: building.core.x - pad, y: building.core.y - pad,
      w: building.core.w + pad * 2, h: building.core.h + pad * 2
    };
    const pRects = building.pillars.map(function (pl) {
      const hb = getPillarHitbox(pl);
      return { x: hb.x - pad, y: hb.y - pad, w: hb.w + pad * 2, h: hb.h + pad * 2 };
    });

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = A.left + c * CELL;
        const cy = A.top + r * CELL;
        let isBlk = rectOverlap(cx, cy, CELL, CELL, coreRect);
        if (!isBlk) {
          for (let k = 0; k < pRects.length; k++) {
            if (rectOverlap(cx, cy, CELL, CELL, pRects[k])) { isBlk = true; break; }
          }
        }
        blocked[r * cols + c] = isBlk ? 1 : 0;
      }
    }

    grid = {
      left: A.left, top: A.top,
      cols: cols, rows: rows,
      blocked: blocked,
      dist: distArr,
      flowX: flowX,
      flowY: flowY,
      queue: queue,
      timer: 0,
      lastGoalIdx: -1
    };
  }

  function worldToCell(wx, wy) {
    if (!grid) return { c: 0, r: 0 };
    const c = clamp(Math.floor((wx - grid.left) / CELL), 0, grid.cols - 1);
    const r = clamp(Math.floor((wy - grid.top) / CELL), 0, grid.rows - 1);
    return { c: c, r: r };
  }

  // BFS 흐름장 갱신 (0.14초 간격 · 목표 셀 기준 전장 전체 1회 계산)
  function updateFlowField(dt, targetX, targetY, force) {
    if (!grid) return;
    grid.timer -= dt;
    const tc = worldToCell(targetX, targetY);
    let goalIdx = tc.r * grid.cols + tc.c;

    // 목표 셀이 장애물 안이면 인접 개방 셀 탐색
    if (grid.blocked[goalIdx]) {
      let found = -1;
      for (let rad = 1; rad <= 3 && found === -1; rad++) {
        for (let dr = -rad; dr <= rad && found === -1; dr++) {
          for (let dc = -rad; dc <= rad && found === -1; dc++) {
            const nr = tc.r + dr, nc = tc.c + dc;
            if (nr >= 0 && nr < grid.rows && nc >= 0 && nc < grid.cols) {
              const ni = nr * grid.cols + nc;
              if (!grid.blocked[ni]) found = ni;
            }
          }
        }
      }
      if (found !== -1) goalIdx = found;
    }

    if (!force && grid.timer > 0 && goalIdx === grid.lastGoalIdx) return;
    grid.timer = 0.06;
    grid.lastGoalIdx = goalIdx;

    const cols = grid.cols;
    const rows = grid.rows;
    const dist = grid.dist;
    const blocked = grid.blocked;
    const q = grid.queue;
    const total = cols * rows;

    for (let i = 0; i < total; i++) dist[i] = 30000;
    dist[goalIdx] = 0;
    let head = 0, tail = 0;
    q[tail++] = goalIdx;

    const dirs = [
      [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10],
      [1, 1, 14], [-1, 1, 14], [1, -1, 14], [-1, -1, 14]
    ];

    while (head < tail) {
      const cur = q[head++];
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      const cd = dist[cur];
      for (let d = 0; d < 8; d++) {
        const nc = cc + dirs[d][0];
        const nr = cr + dirs[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const ni = nr * cols + nc;
        if (blocked[ni]) continue;
        // 대각선 이동 시 코너 끼임 방지
        if (d >= 4 && (blocked[cr * cols + nc] || blocked[nr * cols + cc])) continue;
        const nd = cd + dirs[d][2];
        if (nd < dist[ni]) {
          dist[ni] = nd;
          q[tail++] = ni;
        }
      }
    }

    // 각 셀에서 가장 거리가 짧은 이웃으로 향하는 정규화 흐름 벡터 계산
    const fx = grid.flowX;
    const fy = grid.flowY;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx] || dist[idx] >= 29000) {
          fx[idx] = 0; fy[idx] = 0;
          continue;
        }
        let bestD = dist[idx];
        let bx = 0, by = 0;
        for (let d = 0; d < 8; d++) {
          const nc = c + dirs[d][0];
          const nr = r + dirs[d][1];
          if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
          const ni = nr * cols + nc;
          if (dist[ni] < bestD) {
            if (d >= 4 && (blocked[r * cols + nc] || blocked[nr * cols + c])) continue;
            bestD = dist[ni];
            bx = dirs[d][0];
            by = dirs[d][1];
          }
        }
        const len = Math.hypot(bx, by) || 1;
        fx[idx] = bx / len;
        fy[idx] = by / len;
      }
    }
  }

  function sampleFlow(wx, wy, fallbackX, fallbackY) {
    if (!grid) {
      const dx = fallbackX - wx, dy = fallbackY - wy;
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    }
    const cell = worldToCell(wx, wy);
    const idx = cell.r * grid.cols + cell.c;
    const vx = grid.flowX[idx];
    const vy = grid.flowY[idx];
    if (Math.abs(vx) > 0.01 || Math.abs(vy) > 0.01) {
      return { x: vx, y: vy };
    }
    const dx = fallbackX - wx, dy = fallbackY - wy;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  }

  // 선분-사각형 교차 검사 (Liang-Barsky) → 시야선(LOS) 판별
  function segmentHitsRect(x1, y1, x2, y2, rect) {
    let t0 = 0, t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - rect.x, (rect.x + rect.w) - x1, y1 - rect.y, (rect.y + rect.h) - y1];
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-6) {
        if (q[i] < 0) return false;
      } else {
        const t = q[i] / p[i];
        if (p[i] < 0) {
          if (t > t1) return false;
          if (t > t0) t0 = t;
        } else {
          if (t < t0) return false;
          if (t < t1) t1 = t;
        }
      }
    }
    return t0 <= t1;
  }

  function hasLineOfSight(building, x1, y1, x2, y2) {
    if (!building) return true;
    if (segmentHitsRect(x1, y1, x2, y2, building.core)) return false;
    for (let i = 0; i < building.pillars.length; i++) {
      if (segmentHitsRect(x1, y1, x2, y2, getPillarHitbox(building.pillars[i]))) return false;
    }
    return true;
  }

  // 개체 간 부드러운 분산 벡터 (기차놀이/겹침 방지)
  function computeSeparation(h, hostages) {
    let sx = 0, sy = 0;
    const minDist = (h.r * 2) + 12;
    for (let i = 0; i < hostages.length; i++) {
      const o = hostages[i];
      if (o === h) continue;
      const dx = h.x - o.x;
      const dy = h.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const push = (minDist - d) / minDist;
        sx += (dx / d) * push;
        sy += (dy / d) * push;
      }
    }
    return { x: sx, y: sy };
  }

  // 원거리 예측 조준(리드 샷) 계산 — 3채 이상에서 발동
  function computeLeadAim(hx, hy, tx, ty, tvx, tvy, projSpd, leadFactor) {
    const distNow = Math.hypot(tx - hx, ty - hy);
    const tFlight = Math.min(0.75, distNow / Math.max(80, projSpd));
    const px = tx + tvx * tFlight * leadFactor;
    const py = ty + tvy * tFlight * leadFactor;
    const dx = px - hx;
    const dy = py - hy;
    const len = Math.hypot(dx, dy) || 1;
    return { dx: dx / len, dy: dy / len, tx: px, ty: py };
  }

  // 기둥/핵 모서리에서 비비지 않고 접선으로 미끄러지게 보정하는 전방 장애물 회피 조향
  function steerAroundObstacles(building, hx, hy, dirX, dirY, hr) {
    if (!building) return { x: dirX, y: dirY };
    const look = hr + 16;
    const fx = hx + dirX * look;
    const fy = hy + dirY * look;
    let sx = dirX, sy = dirY;

    function pushFromRect(rect) {
      const cx = clamp(fx, rect.x, rect.x + rect.w);
      const cy = clamp(fy, rect.y, rect.y + rect.h);
      const d = Math.hypot(fx - cx, fy - cy);
      if (d < hr + 6) {
        const rcx = rect.x + rect.w / 2;
        const rcy = rect.y + rect.h / 2;
        // 장애물 중심 기준 좌/우 접선 중 진행 방향과 일치하는 쪽으로 강하게 슬라이딩
        const nx = (hx - rcx);
        const ny = (hy - rcy);
        const nlen = Math.hypot(nx, ny) || 1;
        const unx = nx / nlen, uny = ny / nlen;
        const t1x = -uny, t1y = unx;
        const t2x = uny, t2y = -unx;
        const dot1 = t1x * dirX + t1y * dirY;
        const tx = dot1 >= 0 ? t1x : t2x;
        const ty = dot1 >= 0 ? t1y : t2y;
        sx += tx * 1.15 + unx * 0.45;
        sy += ty * 1.15 + uny * 0.45;
      }
    }

    pushFromRect(building.core);
    for (let i = 0; i < building.pillars.length; i++) {
      pushFromRect(getPillarHitbox(building.pillars[i]));
    }
    const len = Math.hypot(sx, sy) || 1;
    return { x: sx / len, y: sy / len };
  }

  return {
    buildGrid: buildGrid,
    updateFlowField: updateFlowField,
    sampleFlow: sampleFlow,
    hasLineOfSight: hasLineOfSight,
    computeSeparation: computeSeparation,
    computeLeadAim: computeLeadAim,
    steerAroundObstacles: steerAroundObstacles
  };
})();
