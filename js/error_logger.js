/* =========================================================
   error_logger.js — 성불시켜드립니다 v1.0 실행 오류 자동 기록기
   오류 발생 시 메모리 & localStorage에 자동 저장하고 .txt로 즉시 내보내기 지원
   ========================================================= */
window.BES = window.BES || {};

BES.ErrorLogger = (function () {
  const STORAGE_KEY = "seongbul_v1_0_error_logs";
  const MAX_LOGS = 100;
  let logs = [];
  let stateProvider = null;
  let onLogCallback = null;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) logs = parsed.slice(-MAX_LOGS);
    }
  } catch (_) {}

  function nowStr() {
    const d = new Date();
    const pad = function (n) { return n < 10 ? "0" + n : "" + n; };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
      pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function safeSnapshot() {
    if (!stateProvider) return null;
    try { return stateProvider(); }
    catch (e) { return { snapshotError: String(e) }; }
  }

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(logs.slice(-MAX_LOGS))); }
    catch (_) {}
  }

  function record(category, message, detail) {
    const entry = {
      time: nowStr(),
      version: (window.BES && BES.CONFIG && BES.CONFIG.VERSION) ? BES.CONFIG.VERSION : "v1.0",
      category: category || "ERROR",
      message: String(message || "알 수 없는 오류"),
      detail: detail || "",
      viewport: window.innerWidth + "x" + window.innerHeight,
      state: safeSnapshot()
    };
    logs.push(entry);
    if (logs.length > MAX_LOGS) logs.shift();
    persist();
    if (typeof onLogCallback === "function") {
      try { onLogCallback(entry, logs.length); } catch (_) {}
    }
    return entry;
  }

  window.addEventListener("error", function (e) {
    const loc = (e.filename || "inline") + ":" + (e.lineno || 0) + ":" + (e.colno || 0);
    const stack = (e.error && e.error.stack) ? e.error.stack : loc;
    record("RUNTIME_ERROR", e.message || "스크립트 오류", stack);
  });

  window.addEventListener("unhandledrejection", function (e) {
    const reason = e.reason;
    const msg = reason && reason.message ? reason.message : String(reason);
    const stack = reason && reason.stack ? reason.stack : msg;
    record("PROMISE_REJECTION", msg, stack);
  });

  function formatReport() {
    const lines = [
      "============================================================",
      " 성불시켜드립니다 v1.0 — 실행 오류 및 상태 기록",
      " 생성 시각: " + nowStr(),
      " 브라우저: " + navigator.userAgent,
      " 화면 크기: " + window.innerWidth + "x" + window.innerHeight,
      " 누적 오류 수: " + logs.length,
      "============================================================",
      ""
    ];
    if (logs.length === 0) {
      lines.push("기록된 실행 오류가 없습니다. (정상 동작 중)");
      const snap = safeSnapshot();
      if (snap) {
        lines.push("");
        lines.push("[현재 게임 상태 요약]");
        lines.push(JSON.stringify(snap, null, 2));
      }
    } else {
      logs.forEach(function (item, idx) {
        lines.push("#" + (idx + 1) + " [" + item.time + "] [" + item.category + "] (" + item.version + ")");
        lines.push("내용: " + item.message);
        lines.push("화면: " + item.viewport);
        if (item.state) lines.push("상태: " + JSON.stringify(item.state));
        if (item.detail) lines.push("상세 추적:\n" + item.detail);
        lines.push("------------------------------------------------------------");
      });
    }
    return lines.join("\n");
  }

  function downloadLog() {
    const text = formatReport();
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = nowStr().replace(/[-: ]/g, "");
    a.href = url;
    a.download = "seongbul_v1_0_log_" + stamp + ".txt";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  function clearLogs() {
    logs = [];
    persist();
    if (typeof onLogCallback === "function") {
      try { onLogCallback(null, 0); } catch (_) {}
    }
  }

  return {
    record: record,
    getCount: function () { return logs.length; },
    getLogs: function () { return logs.slice(); },
    setStateProvider: function (fn) { stateProvider = fn; },
    setOnLog: function (fn) { onLogCallback = fn; },
    formatReport: formatReport,
    downloadLog: downloadLog,
    clearLogs: clearLogs
  };
})();
