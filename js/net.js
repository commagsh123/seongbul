/* =========================================================
   net.js — 성불시켜드립니다 v2.7.0 통합 멀티플레이어 네트워크 모듈
   - 모드 1: 인터넷 P2P (PeerJS / WebRTC) — PC·모바일 누구나 방장(4자리 방 코드) 가능
   - 모드 2: 같은 Wi-Fi LAN (WebSocket) — 기존 lan_server.py / 단독 EXE 서버 호환
   ========================================================= */
window.BES = window.BES || {};

BES.Net = (function () {
  const MAX_PLAYERS = 5;
  const VALID_CLASSES = ["warrior", "gunner", "monk"];
  const P2P_PREFIX = "seongbul-v27-";
  const ICE_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" }
    ]
  };

  let transport = "none"; // none | ws | p2p
  let ws = null;
  let peer = null;
  let hostConn = null;
  let p2pRoom = null;
  let p2pJoinTimer = null;
  let roomCode = "";

  let connected = false;
  let active = false;
  let currentUrl = "";
  let pid = null;
  let isHost = false;
  let lobby = null;
  let handlers = {};
  let remoteInputs = {};
  let lastInputSent = 0;
  let lastSnapSent = 0;
  let pingMs = null;
  let pingTimer = null;

  function stopPingLoop() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    pingMs = null;
  }

  function startPingLoop() {
    stopPingLoop();
    pingTimer = setInterval(function () {
      if (!connected) return;
      if (transport === "ws") {
        sendRaw({ type: "net_ping", ts: Date.now() });
      } else if (transport === "p2p" && !isHost) {
        sendRaw({ type: "net_ping", ts: Date.now() });
      } else if (transport === "p2p" && isHost && p2pRoom) {
        p2pBroadcast({ type: "net_ping_host", ts: Date.now() }, 1);
      }
    }, 2000);
  }

  function getClientKey() {
    const k = "seongbul_lan_client_key";
    try {
      let v = sessionStorage.getItem(k);
      if (!v) {
        v = "ck_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
        sessionStorage.setItem(k, v);
      }
      return v;
    } catch (_) {
      return "ck_" + Math.random().toString(36).slice(2, 10);
    }
  }
  const clientKey = getClientKey();

  function cleanNick(name, fallbackPid) {
    const s = String(name || "").trim().slice(0, 10);
    return s || ("퇴마사" + (fallbackPid || 1));
  }

  function validClass(cls) {
    return VALID_CLASSES.indexOf(cls) !== -1 ? cls : "warrior";
  }

  function makeDefaultInput() {
    return {
      moveX: 0, moveY: 0, aimAngle: -Math.PI / 2, hasAimAngle: false,
      attackHeld: false,
      isMobileMode: false, attackAiming: false, attackAimPower: 0,
      dashPressed: false, talismanPressed: false, skillQPressed: false,
      tacticalFPressed: false, consumablePressed: false,
      reloadPressed: false, swapWeaponPressed: false
    };
  }

  function mergeRemoteInput(rpid, msg) {
    if (!rpid) return;
    const cur = remoteInputs[rpid] || makeDefaultInput();
    cur.moveX = msg.mx || 0;
    cur.moveY = msg.my || 0;
    cur.aimAngle = typeof msg.aa === "number" ? msg.aa : cur.aimAngle;
    cur.hasAimAngle = !!msg.ha;
    cur.attackHeld = !!msg.ak;
    cur.isMobileMode = !!msg.mm;
    cur.attackAiming = !!msg.md;
    cur.attackAimPower = msg.md ? 1 : 0;
    if (msg.da) cur.dashPressed = true;
    if (msg.ta) cur.talismanPressed = true;
    if (msg.sq) cur.skillQPressed = true;
    if (msg.tf) cur.tacticalFPressed = true;
    if (msg.co) cur.consumablePressed = true;
    if (msg.rl) cur.reloadPressed = true;
    if (msg.sw) cur.swapWeaponPressed = true;
    remoteInputs[rpid] = cur;
  }

  function getDefaultWsUrl() {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      return proto + "//" + window.location.host + "/ws";
    }
    return "ws://127.0.0.1:8765/ws";
  }

  function setHandlers(h) {
    handlers = h || {};
  }

  function sendRaw(obj) {
    if (transport === "ws") {
      if (!ws || ws.readyState !== 1) return false;
      try { ws.send(JSON.stringify(obj)); return true; } catch (_) { return false; }
    }
    if (transport === "p2p" && !isHost) {
      if (!hostConn || !hostConn.open) return false;
      try { hostConn.send(obj); return true; } catch (_) { return false; }
    }
    return false;
  }

  // 공통 수신 메시지 처리 (WS 클라이언트/방장 & P2P 참가자 공용)
  function handleIncomingMsg(raw) {
    let msg = raw;
    if (typeof raw === "string") {
      try { msg = JSON.parse(raw); } catch (_) { return; }
    }
    if (!msg || typeof msg !== "object") return;
    const t = msg.type;
    if (t === "welcome") {
      pid = msg.pid;
      isHost = !!msg.isHost;
      if (handlers.onWelcome) handlers.onWelcome(pid, isHost);
    } else if (t === "lobby") {
      lobby = msg;
      if (pid !== null && msg.hostId !== undefined) {
        isHost = (pid === msg.hostId);
      }
      if (handlers.onLobby) handlers.onLobby(msg);
    } else if (t === "game_started") {
      if (msg.lobby) lobby = msg.lobby;
      remoteInputs = {};
      if (handlers.onGameStarted) handlers.onGameStarted(msg.lobby || lobby);
    } else if (t === "game_ended") {
      remoteInputs = {};
      if (handlers.onGameEnded) handlers.onGameEnded();
    } else if (t === "input" && isHost) {
      mergeRemoteInput(msg.pid, msg);
    } else if (t === "client_action" && isHost) {
      if (handlers.onClientAction) handlers.onClientAction(msg.pid, msg.action, msg.payload || {});
    } else if (t === "snap" && !isHost) {
      if (handlers.onSnapshot) handlers.onSnapshot(msg.data);
    } else if (t === "host_event" && !isHost) {
      if (handlers.onHostEvent) handlers.onHostEvent(msg.event, msg.payload || {});
    } else if (t === "peer_left" && isHost) {
      delete remoteInputs[msg.pid];
      if (handlers.onPeerLeft) handlers.onPeerLeft(msg.pid);
    } else if (t === "host_left") {
      if (handlers.onHostLeft) handlers.onHostLeft(msg.newHostId);
    } else if (t === "net_pong") {
      if (typeof msg.ts === "number") pingMs = Math.max(1, Math.min(999, Date.now() - msg.ts));
    } else if (t === "net_ping_host" && transport === "p2p" && !isHost) {
      sendRaw({ type: "net_pong_host", ts: msg.ts });
    } else if (t === "error") {
      if (handlers.onError) handlers.onError(msg.msg || "서버 오류");
    }
  }

  // ---------------------------------------------------------
  // 모드 1: LAN WebSocket 연결 (기존 기능 100% 유지)
  // ---------------------------------------------------------
  function connect(customUrl) {
    const url = (customUrl && customUrl.trim()) ? customUrl.trim() : getDefaultWsUrl();
    if (transport === "ws" && ws && (ws.readyState === 0 || ws.readyState === 1) && currentUrl === url) {
      if (ws.readyState === 1 && handlers.onAlreadyConnected) handlers.onAlreadyConnected(url);
      return "already";
    }
    disconnect();
    transport = "ws";
    currentUrl = url;
    try {
      ws = new WebSocket(url);
    } catch (err) {
      transport = "none";
      if (handlers.onError) handlers.onError("LAN 서버에 연결할 수 없습니다: " + url);
      return "error";
    }

    const mySocket = ws;
    mySocket.onopen = function () {
      if (ws !== mySocket) return;
      connected = true;
      active = true;
      remoteInputs = {};
      startPingLoop();
      if (handlers.onOpen) handlers.onOpen(url);
    };
    mySocket.onmessage = function (ev) {
      if (ws !== mySocket) return;
      handleIncomingMsg(ev.data);
    };
    mySocket.onerror = function () {
      if (ws !== mySocket) return;
      if (handlers.onError) handlers.onError("LAN 서버 연결 실패 — 방장 PC '성불시켜드립니다.exe' 또는 '멀티실행.bat'과 같은 Wi-Fi 여부를 확인하세요.");
    };
    mySocket.onclose = function () {
      if (ws !== mySocket) return;
      const wasConn = connected;
      connected = false;
      active = false;
      transport = "none";
      ws = null;
      if (wasConn && handlers.onClose) handlers.onClose();
    };
    return "connecting";
  }

  // ---------------------------------------------------------
  // 모드 2: 인터넷 P2P (PeerJS / WebRTC — PC·모바일 공용 방장)
  // ---------------------------------------------------------
  function buildP2PLobbyPayload() {
    if (!p2pRoom) return null;
    const plist = [];
    const keys = Object.keys(p2pRoom.clients);
    for (let i = 0; i < keys.length; i++) {
      const c = p2pRoom.clients[keys[i]];
      plist.push({
        id: c.id,
        name: c.name,
        classId: c.classId,
        ready: !!c.ready,
        isHost: c.id === 1
      });
    }
    plist.sort(function (a, b) { return a.id - b.id; });
    return {
      type: "lobby",
      mode: "p2p",
      roomCode: roomCode,
      hostId: 1,
      inGame: !!p2pRoom.inGame,
      diffId: p2pRoom.diffId,
      beasts: p2pRoom.beasts,
      maxPlayers: MAX_PLAYERS,
      players: plist
    };
  }

  function p2pSendTo(targetPid, obj) {
    if (!p2pRoom) return;
    const cl = p2pRoom.clients[targetPid];
    if (!cl || !cl.conn || !cl.conn.open) return;
    try { cl.conn.send(obj); } catch (_) {}
  }

  function p2pBroadcast(obj, excludePid) {
    if (!p2pRoom) return;
    const keys = Object.keys(p2pRoom.clients);
    for (let i = 0; i < keys.length; i++) {
      const cid = Number(keys[i]);
      if (cid === excludePid || cid === 1) continue;
      const cl = p2pRoom.clients[cid];
      if (cl && cl.conn && cl.conn.open) {
        try { cl.conn.send(obj); } catch (_) {}
      }
    }
  }

  function p2pBroadcastLobby() {
    const payload = buildP2PLobbyPayload();
    if (!payload) return;
    lobby = payload;
    p2pBroadcast(payload, 1);
    if (handlers.onLobby) handlers.onLobby(payload);
  }

  function p2pRemoveClient(cpid) {
    if (!p2pRoom || !p2pRoom.clients[cpid]) return;
    const cl = p2pRoom.clients[cpid];
    delete p2pRoom.clients[cpid];
    delete remoteInputs[cpid];
    if (cl.conn) {
      try { cl.conn.close(); } catch (_) {}
    }
    if (handlers.onPeerLeft) handlers.onPeerLeft(cpid);
    p2pBroadcastLobby();
  }

  function genRoomCode() {
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function parseRoomCode(raw) {
    const s = String(raw || "").trim();
    const mUrl = s.match(/[?&]room=([0-9A-Za-z_-]{4,8})/i);
    if (mUrl) return mUrl[1].toUpperCase();
    const digits = s.replace(/[^0-9A-Za-z]/g, "").slice(0, 8).toUpperCase();
    return digits;
  }

  function createP2PRoom(hostName, classId, attempt) {
    if (typeof window.Peer !== "function") {
      if (handlers.onError) handlers.onError("인터넷 P2P 모듈(PeerJS)을 불러오지 못했습니다. 인터넷 연결을 확인하거나 LAN 모드를 이용해 주세요.");
      return "error";
    }
    const tries = attempt || 0;
    disconnect();
    transport = "p2p";
    roomCode = genRoomCode();
    const peerId = P2P_PREFIX + roomCode;

    let myPeer;
    try {
      myPeer = new window.Peer(peerId, { debug: 0, config: ICE_CONFIG });
    } catch (err) {
      transport = "none";
      if (handlers.onError) handlers.onError("P2P 방 생성 실패: " + String(err));
      return "error";
    }
    peer = myPeer;

    myPeer.on("open", function () {
      if (peer !== myPeer) return;
      connected = true;
      active = true;
      isHost = true;
      pid = 1;
      remoteInputs = {};
      p2pRoom = {
        nextPid: 2,
        inGame: false,
        diffId: "normal",
        beasts: { suzaku: true, genbu: false, seiryu: false },
        clients: {
          1: {
            id: 1,
            name: cleanNick(hostName, 1),
            classId: validClass(classId),
            ready: true,
            isHost: true,
            conn: null,
            clientKey: clientKey
          }
        }
      };
      startPingLoop();
      if (handlers.onOpen) handlers.onOpen("p2p:" + roomCode);
      if (handlers.onWelcome) handlers.onWelcome(1, true);
      p2pBroadcastLobby();
    });

    myPeer.on("connection", function (conn) {
      if (peer !== myPeer || !p2pRoom) {
        try { conn.close(); } catch (_) {}
        return;
      }
      let cpid = null;
      conn.on("open", function () {
        if (peer !== myPeer || !p2pRoom) {
          try { conn.close(); } catch (_) {}
          return;
        }
        if (Object.keys(p2pRoom.clients).length >= MAX_PLAYERS) {
          try { conn.send({ type: "error", msg: "방이 가득 찼습니다 (최대 5인)." }); } catch (_) {}
          setTimeout(function () { try { conn.close(); } catch (_) {} }, 180);
          return;
        }
        if (p2pRoom.inGame) {
          try { conn.send({ type: "error", msg: "이미 전투가 진행 중입니다. 다음 판을 기다려 주세요." }); } catch (_) {}
          setTimeout(function () { try { conn.close(); } catch (_) {} }, 180);
          return;
        }
        cpid = p2pRoom.nextPid++;
        p2pRoom.clients[cpid] = {
          id: cpid,
          name: "퇴마사" + cpid,
          classId: "warrior",
          ready: false,
          isHost: false,
          conn: conn,
          clientKey: ""
        };
        try { conn.send({ type: "welcome", pid: cpid, isHost: false }); } catch (_) {}
        p2pBroadcastLobby();
      });

      conn.on("data", function (raw) {
        if (peer !== myPeer || !p2pRoom || cpid === null) return;
        let msg = raw;
        if (typeof raw === "string") {
          try { msg = JSON.parse(raw); } catch (_) { return; }
        }
        if (!msg || typeof msg !== "object") return;
        const c = p2pRoom.clients[cpid];
        if (!c) return;
        const mtype = msg.type;
        if (mtype === "join_info") {
          const ckey = String(msg.clientKey || "").trim().slice(0, 40);
          if (ckey) {
            c.clientKey = ckey;
            // 중복 clientKey 정리
            const ids = Object.keys(p2pRoom.clients);
            for (let i = 0; i < ids.length; i++) {
              const oid = Number(ids[i]);
              if (oid !== cpid && oid !== 1 && p2pRoom.clients[oid].clientKey === ckey) {
                p2pRemoveClient(oid);
              }
            }
          }
          c.name = cleanNick(msg.name, cpid);
          c.classId = validClass(msg.classId);
          if (typeof msg.ready === "boolean") c.ready = msg.ready;
          p2pBroadcastLobby();
        } else if (mtype === "input") {
          mergeRemoteInput(cpid, msg);
        } else if (mtype === "net_ping") {
          p2pSendTo(cpid, { type: "net_pong", ts: msg.ts });
        } else if (mtype === "net_pong_host") {
          if (typeof msg.ts === "number") pingMs = Math.max(1, Math.min(999, Date.now() - msg.ts));
        } else if (mtype === "client_action") {
          if (handlers.onClientAction) handlers.onClientAction(cpid, msg.action, msg.payload || {});
        }
      });

      conn.on("close", function () {
        if (cpid !== null) p2pRemoveClient(cpid);
      });
      conn.on("error", function () {
        if (cpid !== null) p2pRemoveClient(cpid);
      });
    });

    myPeer.on("error", function (err) {
      if (peer !== myPeer) return;
      if (err && err.type === "unavailable-id" && !connected && tries < 3) {
        createP2PRoom(hostName, classId, tries + 1);
        return;
      }
      const msg = (err && err.type === "network")
        ? "인터넷 연결이 끊어져 P2P 방을 유지할 수 없습니다."
        : ("P2P 연결 오류: " + (err && err.type ? err.type : String(err)));
      if (handlers.onError) handlers.onError(msg);
    });

    myPeer.on("disconnected", function () {
      if (peer !== myPeer) return;
      // 시그널링 서버가 일시 끊겨도 기존 WebRTC 연결은 유지되며 자동 재연결 시도
      try { if (!myPeer.destroyed) myPeer.reconnect(); } catch (_) {}
    });

    return "connecting";
  }

  function joinP2PRoom(rawCode) {
    if (typeof window.Peer !== "function") {
      if (handlers.onError) handlers.onError("인터넷 P2P 모듈(PeerJS)을 불러오지 못했습니다. 인터넷 연결을 확인하거나 LAN 모드를 이용해 주세요.");
      return "error";
    }
    const code = parseRoomCode(rawCode);
    if (!code || code.length < 4) {
      if (handlers.onError) handlers.onError("4자리 방 코드를 입력해 주세요. (예: 4829)");
      return "error";
    }
    disconnect();
    transport = "p2p";
    roomCode = code;
    isHost = false;

    let myPeer;
    try {
      myPeer = new window.Peer(undefined, { debug: 0, config: ICE_CONFIG });
    } catch (err) {
      transport = "none";
      if (handlers.onError) handlers.onError("P2P 접속 초기화 실패: " + String(err));
      return "error";
    }
    peer = myPeer;

    p2pJoinTimer = setTimeout(function () {
      if (peer === myPeer && !connected) {
        disconnect();
        if (handlers.onError) handlers.onError("방 [" + code + "] 연결 시간 초과 — 방 코드가 맞는지, 방장이 대기실에 있는지 확인하세요.");
      }
    }, 10000);

    myPeer.on("open", function () {
      if (peer !== myPeer) return;
      const conn = myPeer.connect(P2P_PREFIX + code, { reliable: true, serialization: "json" });
      hostConn = conn;
      conn.on("open", function () {
        if (hostConn !== conn) return;
        if (p2pJoinTimer) { clearTimeout(p2pJoinTimer); p2pJoinTimer = null; }
        connected = true;
        active = true;
        isHost = false;
        remoteInputs = {};
        startPingLoop();
        if (handlers.onOpen) handlers.onOpen("p2p:" + code);
      });
      conn.on("data", function (raw) {
        if (hostConn !== conn) return;
        handleIncomingMsg(raw);
      });
      conn.on("close", function () {
        if (hostConn !== conn) return;
        const wasConn = connected;
        connected = false;
        active = false;
        hostConn = null;
        if (wasConn) {
          if (handlers.onHostLeft) handlers.onHostLeft();
          if (handlers.onClose) handlers.onClose();
        }
      });
      conn.on("error", function () {
        if (hostConn !== conn) return;
        if (handlers.onError) handlers.onError("방장과의 P2P 연결이 불안정합니다.");
      });
    });

    myPeer.on("error", function (err) {
      if (peer !== myPeer) return;
      if (p2pJoinTimer) { clearTimeout(p2pJoinTimer); p2pJoinTimer = null; }
      if (err && err.type === "peer-unavailable") {
        disconnect();
        if (handlers.onError) handlers.onError("방 코드 [" + code + "]를 찾을 수 없습니다. 방장이 먼저 방을 만들었는지 확인하세요.");
        return;
      }
      if (handlers.onError) handlers.onError("P2P 참가 오류: " + (err && err.type ? err.type : String(err)));
    });

    return "connecting";
  }

  function disconnect() {
    stopPingLoop();
    if (p2pJoinTimer) { clearTimeout(p2pJoinTimer); p2pJoinTimer = null; }
    if (ws) {
      const old = ws;
      ws = null;
      try { old.onclose = null; old.onerror = null; old.onmessage = null; old.close(); } catch (_) {}
    }
    if (hostConn) {
      const hc = hostConn;
      hostConn = null;
      try { hc.close(); } catch (_) {}
    }
    if (p2pRoom && p2pRoom.clients) {
      const keys = Object.keys(p2pRoom.clients);
      for (let i = 0; i < keys.length; i++) {
        const cl = p2pRoom.clients[keys[i]];
        if (cl && cl.conn) { try { cl.conn.close(); } catch (_) {} }
      }
    }
    if (peer) {
      const oldP = peer;
      peer = null;
      try { oldP.destroy(); } catch (_) {}
    }
    p2pRoom = null;
    transport = "none";
    roomCode = "";
    connected = false;
    active = false;
    currentUrl = "";
    pid = null;
    isHost = false;
    lobby = null;
    remoteInputs = {};
  }

  function sendJoinInfo(name, classId, ready) {
    if (transport === "p2p" && isHost && p2pRoom && p2pRoom.clients[1]) {
      p2pRoom.clients[1].name = cleanNick(name, 1);
      p2pRoom.clients[1].classId = validClass(classId);
      p2pRoom.clients[1].ready = true;
      p2pBroadcastLobby();
      return true;
    }
    const obj = { type: "join_info", name: name, classId: classId, clientKey: clientKey };
    if (typeof ready === "boolean") obj.ready = ready;
    return sendRaw(obj);
  }

  function sendHostConfig(diffId, beasts) {
    if (!isHost) return false;
    if (transport === "p2p" && p2pRoom) {
      if (diffId === "normal" || diffId === "hard") p2pRoom.diffId = diffId;
      if (beasts && typeof beasts === "object") {
        p2pRoom.beasts = {
          suzaku: !!beasts.suzaku,
          genbu: !!beasts.genbu,
          seiryu: !!beasts.seiryu
        };
      }
      p2pBroadcastLobby();
      return true;
    }
    return sendRaw({ type: "host_config", diffId: diffId, beasts: beasts });
  }

  function sendStartGame() {
    if (!isHost) return false;
    if (transport === "p2p" && p2pRoom) {
      p2pRoom.inGame = true;
      const payload = buildP2PLobbyPayload();
      lobby = payload;
      remoteInputs = {};
      p2pBroadcast({ type: "game_started", lobby: payload }, 1);
      if (handlers.onGameStarted) handlers.onGameStarted(payload);
      return true;
    }
    return sendRaw({ type: "start_game" });
  }

  function sendEndGame() {
    if (!isHost) return false;
    if (transport === "p2p" && p2pRoom) {
      p2pRoom.inGame = false;
      const keys = Object.keys(p2pRoom.clients);
      for (let i = 0; i < keys.length; i++) {
        const cid = Number(keys[i]);
        p2pRoom.clients[cid].ready = (cid === 1);
      }
      p2pBroadcast({ type: "game_ended" }, 1);
      p2pBroadcastLobby();
      return true;
    }
    return sendRaw({ type: "end_game" });
  }

  function sendInput(inp, nowMs) {
    if (!connected || isHost || !inp) return;
    const hasPulse = !!(
      inp.dashPressed || inp.talismanPressed || inp.skillQPressed ||
      inp.tacticalFPressed || inp.consumablePressed || inp.reloadPressed || inp.swapWeaponPressed
    );
    if (!hasPulse && (nowMs - lastInputSent < 20)) return;
    lastInputSent = nowMs;
    sendRaw({
      type: "input",
      mx: Math.round((inp.moveX || 0) * 100) / 100,
      my: Math.round((inp.moveY || 0) * 100) / 100,
      aa: Math.round((inp.aimAngle || 0) * 1000) / 1000,
      ha: inp.hasAimAngle ? 1 : 0,
      ak: inp.attackHeld ? 1 : 0,
      mm: inp.isMobileMode ? 1 : 0,
      md: (inp.attackAiming && (inp.attackAimPower || 0) >= 0.25) ? 1 : 0,
      da: inp.dashPressed ? 1 : 0,
      ta: inp.talismanPressed ? 1 : 0,
      sq: inp.skillQPressed ? 1 : 0,
      tf: inp.tacticalFPressed ? 1 : 0,
      co: inp.consumablePressed ? 1 : 0,
      rl: inp.reloadPressed ? 1 : 0,
      sw: inp.swapWeaponPressed ? 1 : 0
    });
    inp.dashPressed = false;
    inp.talismanPressed = false;
    inp.skillQPressed = false;
    inp.tacticalFPressed = false;
    inp.consumablePressed = false;
    inp.reloadPressed = false;
    inp.swapWeaponPressed = false;
  }

  function sendClientAction(action, payload) {
    if (!connected || isHost) return false;
    return sendRaw({ type: "client_action", action: action, payload: payload || {} });
  }

  function sendSnapshot(data, nowMs, force) {
    if (!connected || !isHost) return;
    if (!force && (nowMs - lastSnapSent < 25)) return;
    lastSnapSent = nowMs;
    if (transport === "p2p") {
      p2pBroadcast({ type: "snap", data: data }, 1);
    } else {
      sendRaw({ type: "snap", data: data });
    }
  }

  function sendHostEvent(eventName, payload, targetPid) {
    if (!connected || !isHost) return;
    const obj = { type: "host_event", event: eventName, payload: payload || {} };
    if (transport === "p2p") {
      if (targetPid) p2pSendTo(targetPid, obj);
      else p2pBroadcast(obj, 1);
    } else {
      if (targetPid) obj.targetPid = targetPid;
      sendRaw(obj);
    }
  }

  function getRemoteInput(rpid) {
    if (!remoteInputs[rpid]) remoteInputs[rpid] = makeDefaultInput();
    return remoteInputs[rpid];
  }

  return {
    connect: connect,
    createP2PRoom: createP2PRoom,
    joinP2PRoom: joinP2PRoom,
    disconnect: disconnect,
    setHandlers: setHandlers,
    getDefaultWsUrl: getDefaultWsUrl,
    getTransport: function () { return transport; },
    getRoomCode: function () { return roomCode; },
    getPingMs: function () { return pingMs; },
    isActive: function () { return active && connected; },
    isHost: function () { return isHost; },
    getPid: function () { return pid; },
    getLobby: function () { return lobby; },
    sendJoinInfo: sendJoinInfo,
    sendHostConfig: sendHostConfig,
    sendStartGame: sendStartGame,
    sendEndGame: sendEndGame,
    sendInput: sendInput,
    sendClientAction: sendClientAction,
    sendSnapshot: sendSnapshot,
    sendHostEvent: sendHostEvent,
    getRemoteInput: getRemoteInput
  };
})();
