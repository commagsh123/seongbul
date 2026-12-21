#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
성불시켜드립니다 v2.6 — Zero-Dependency LAN 멀티플레이어 서버
- Python 표준 라이브러리만 사용 (별도 pip install 불필요)
- 단일 포트(기본 8765)에서 HTTP 정적 파일 서빙 + RFC 6455 WebSocket 룸 릴레이 동시 처리
- 최대 5인 협동 (무사 · 포수 · 멀티 전용 파계승 지원)
- clientKey 기반 유령 연결 자동 정리
"""
import asyncio
import base64
import hashlib
import json
import mimetypes
import os
import socket
import struct
import sys
import urllib.parse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
MAX_PLAYERS = 5
VALID_CLASSES = ("warrior", "gunner", "monk")
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def ws_encode_text(text: str) -> bytes:
    payload = text.encode("utf-8")
    n = len(payload)
    header = bytearray([0x81])
    if n < 126:
        header.append(n)
    elif n < 65536:
        header.append(126)
        header.extend(struct.pack("!H", n))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", n))
    return bytes(header) + payload


async def ws_read_frame(reader: asyncio.StreamReader):
    try:
        h = await reader.readexactly(2)
    except Exception:
        return None, None
    b1, b2 = h[0], h[1]
    opcode = b1 & 0x0F
    masked = (b2 & 0x80) != 0
    length = b2 & 0x7F
    if length == 126:
        length = struct.unpack("!H", await reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack("!Q", await reader.readexactly(8))[0]
    mask_key = await reader.readexactly(4) if masked else None
    data = await reader.readexactly(length) if length > 0 else b""
    if masked and mask_key:
        data = bytes(data[i] ^ mask_key[i & 3] for i in range(len(data)))
    return opcode, data


class RoomState:
    def __init__(self):
        self.clients = {}  # pid -> {writer, name, classId, ready, clientKey}
        self.next_pid = 1
        self.host_pid = None
        self.in_game = False
        self.diff_id = "normal"
        self.beasts = {"suzaku": True, "genbu": False, "seiryu": False}

    def lobby_payload(self):
        plist = []
        for pid, c in self.clients.items():
            plist.append({
                "id": pid,
                "name": c["name"],
                "classId": c["classId"],
                "ready": c["ready"],
                "isHost": pid == self.host_pid
            })
        return {
            "type": "lobby",
            "hostId": self.host_pid,
            "inGame": self.in_game,
            "diffId": self.diff_id,
            "beasts": self.beasts,
            "maxPlayers": MAX_PLAYERS,
            "lanIp": get_lan_ip(),
            "port": PORT,
            "players": plist
        }

    async def send_to(self, pid, obj):
        c = self.clients.get(pid)
        if not c:
            return
        try:
            c["writer"].write(ws_encode_text(json.dumps(obj, ensure_ascii=False)))
            await c["writer"].drain()
        except Exception:
            await self.remove_client(pid)

    async def broadcast(self, obj, exclude_pid=None):
        raw = ws_encode_text(json.dumps(obj, ensure_ascii=False))
        dead = []
        for pid, c in list(self.clients.items()):
            if pid == exclude_pid:
                continue
            try:
                c["writer"].write(raw)
                await c["writer"].drain()
            except Exception:
                dead.append(pid)
        for pid in dead:
            await self.remove_client(pid)

    async def evict_duplicate_key(self, client_key, keep_pid):
        if not client_key:
            return
        dup_pids = [
            p for p, cl in list(self.clients.items())
            if p != keep_pid and cl.get("clientKey") == client_key
        ]
        for old_pid in dup_pids:
            old_was_host = (old_pid == self.host_pid)
            old_c = self.clients.pop(old_pid, None)
            if old_c:
                try:
                    old_c["writer"].close()
                except Exception:
                    pass
            if old_was_host:
                self.host_pid = keep_pid
                if keep_pid in self.clients:
                    self.clients[keep_pid]["ready"] = True
                await self.send_to(keep_pid, {"type": "welcome", "pid": keep_pid, "isHost": True})

    async def remove_client(self, pid):
        if pid not in self.clients:
            return
        was_host = (pid == self.host_pid)
        c = self.clients.pop(pid, None)
        if c:
            try:
                c["writer"].close()
            except Exception:
                pass
        if was_host:
            self.in_game = False
            if self.clients:
                self.host_pid = next(iter(self.clients.keys()))
                self.clients[self.host_pid]["ready"] = True
                await self.broadcast({"type": "host_left", "newHostId": self.host_pid})
            else:
                self.host_pid = None
        else:
            if self.host_pid:
                await self.send_to(self.host_pid, {"type": "peer_left", "pid": pid})
        if self.clients:
            await self.broadcast(self.lobby_payload())


ROOM = RoomState()


async def handle_ws(reader: asyncio.StreamReader, writer: asyncio.StreamWriter, ws_key: str):
    accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("utf-8")).digest()).decode("utf-8")
    resp = (
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
    )
    writer.write(resp.encode("utf-8"))
    await writer.drain()

    if len(ROOM.clients) >= MAX_PLAYERS:
        writer.write(ws_encode_text(json.dumps({"type": "error", "msg": "방이 가득 찼습니다 (최대 5인)."})))
        await writer.drain()
        writer.close()
        return

    if ROOM.in_game:
        writer.write(ws_encode_text(json.dumps({"type": "error", "msg": "이미 전투가 진행 중입니다. 다음 판을 기다려 주세요."})))
        await writer.drain()
        writer.close()
        return

    pid = ROOM.next_pid
    ROOM.next_pid += 1
    if ROOM.host_pid is None:
        ROOM.host_pid = pid

    ROOM.clients[pid] = {
        "writer": writer,
        "name": f"퇴마사{pid}",
        "classId": "warrior",
        "ready": pid == ROOM.host_pid,
        "clientKey": ""
    }
    await ROOM.send_to(pid, {"type": "welcome", "pid": pid, "isHost": pid == ROOM.host_pid})
    await ROOM.broadcast(ROOM.lobby_payload())

    try:
        while True:
            opcode, data = await ws_read_frame(reader)
            if opcode is None or opcode == 8:
                break
            if opcode == 9:  # ping -> pong
                writer.write(b"\x8a\x00")
                await writer.drain()
                continue
            if opcode != 1:
                continue
            try:
                msg = json.loads(data.decode("utf-8"))
            except Exception:
                continue

            mtype = msg.get("type")
            c = ROOM.clients.get(pid)
            if not c:
                break

            if mtype == "join_info":
                ckey = str(msg.get("clientKey") or "").strip()[:40]
                if ckey:
                    c["clientKey"] = ckey
                    await ROOM.evict_duplicate_key(ckey, pid)
                name = str(msg.get("name") or f"퇴마사{pid}").strip()[:10] or f"퇴마사{pid}"
                cls = msg.get("classId") if msg.get("classId") in VALID_CLASSES else "warrior"
                c["name"] = name
                c["classId"] = cls
                if "ready" in msg:
                    c["ready"] = True if pid == ROOM.host_pid else bool(msg["ready"])
                await ROOM.broadcast(ROOM.lobby_payload())

            elif mtype == "host_config" and pid == ROOM.host_pid:
                if msg.get("diffId") in ("normal", "hard"):
                    ROOM.diff_id = msg["diffId"]
                if isinstance(msg.get("beasts"), dict):
                    ROOM.beasts = {
                        "suzaku": bool(msg["beasts"].get("suzaku")),
                        "genbu": bool(msg["beasts"].get("genbu")),
                        "seiryu": bool(msg["beasts"].get("seiryu")),
                    }
                await ROOM.broadcast(ROOM.lobby_payload())

            elif mtype == "start_game" and pid == ROOM.host_pid:
                ROOM.in_game = True
                await ROOM.broadcast({
                    "type": "game_started",
                    "lobby": ROOM.lobby_payload()
                })

            elif mtype == "end_game" and pid == ROOM.host_pid:
                ROOM.in_game = False
                for p_id, cl in ROOM.clients.items():
                    cl["ready"] = (p_id == ROOM.host_pid)
                await ROOM.broadcast({"type": "game_ended"})
                await ROOM.broadcast(ROOM.lobby_payload())

            elif mtype == "snap" and pid == ROOM.host_pid:
                await ROOM.broadcast(msg, exclude_pid=pid)

            elif mtype == "net_ping":
                await ROOM.send_to(pid, {"type": "net_pong", "ts": msg.get("ts")})

            elif mtype in ("input", "client_action"):
                if ROOM.host_pid and pid != ROOM.host_pid:
                    msg["pid"] = pid
                    await ROOM.send_to(ROOM.host_pid, msg)

            elif mtype == "host_event" and pid == ROOM.host_pid:
                target = msg.get("targetPid")
                if target:
                    await ROOM.send_to(target, msg)
                else:
                    await ROOM.broadcast(msg, exclude_pid=pid)
    finally:
        await ROOM.remove_client(pid)


async def handle_http(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
    try:
        raw_head = await reader.readuntil(b"\r\n\r\n")
    except Exception:
        writer.close()
        return

    lines = raw_head.decode("utf-8", errors="ignore").split("\r\n")
    if not lines:
        writer.close()
        return
    parts = lines[0].split(" ")
    if len(parts) < 2:
        writer.close()
        return
    path = urllib.parse.urlparse(parts[1]).path
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip().lower()] = v.strip()

    if path == "/ws" and headers.get("upgrade", "").lower() == "websocket":
        ws_key = headers.get("sec-websocket-key", "")
        if ws_key:
            await handle_ws(reader, writer, ws_key)
            return

    if path == "/" or path == "":
        path = "/index.html"
    rel = path.lstrip("/")
    full_path = os.path.normpath(os.path.join(BASE_DIR, rel))
    if not full_path.startswith(BASE_DIR) or not os.path.isfile(full_path):
        body = b"404 Not Found"
        writer.write(b"HTTP/1.1 404 Not Found\r\nContent-Length: 13\r\nConnection: close\r\n\r\n" + body)
        await writer.drain()
        writer.close()
        return

    ctype, _ = mimetypes.guess_type(full_path)
    if not ctype:
        ctype = "application/octet-stream"
    if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
        ctype += "; charset=utf-8"

    with open(full_path, "rb") as f:
        body = f.read()
    resp = (
        f"HTTP/1.1 200 OK\r\n"
        f"Content-Type: {ctype}\r\n"
        f"Content-Length: {len(body)}\r\n"
        f"Cache-Control: no-cache\r\n"
        f"Connection: close\r\n\r\n"
    ).encode("utf-8") + body
    writer.write(resp)
    await writer.drain()
    writer.close()


async def main():
    lan_ip = get_lan_ip()
    server = await asyncio.start_server(handle_http, "0.0.0.0", PORT)
    print("=" * 60)
    print("  성불시켜드립니다 v2.6 LAN 멀티플레이어 서버 실행 중!")
    print(f"  - 방장(이 PC) 접속: http://127.0.0.1:{PORT}/?multi=1")
    print(f"  - 같은 Wi-Fi 팀원 접속: http://{lan_ip}:{PORT}/?multi=1")
    print("  - [모바일 접속 팁] 스마트폰 브라우저 앱의 '근처 기기' 권한을 허용하세요!")
    print("  - 종료하려면 이 창을 닫으세요.")
    print("=" * 60)
    async with server:
        await server.serve_forever()




def start_server_in_background(base_dir=None, ports=(8765, 8766, 8767, 0)):
    """launcher.py(단독 EXE)에서 백그라운드 스레드로 LAN HTTP+WebSocket 서버를 구동합니다."""
    global BASE_DIR, PORT
    import threading

    if base_dir:
        BASE_DIR = os.path.abspath(base_dir)

    ready_evt = threading.Event()
    result = {"port": None, "loop": None, "server": None, "error": None}

    def runner():
        global PORT
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        result["loop"] = loop

        async def boot():
            global PORT
            srv = None
            last_err = None
            for p in ports:
                try:
                    srv = await asyncio.start_server(handle_http, "0.0.0.0", p)
                    break
                except OSError as e:
                    last_err = e
                    continue
            if srv is None:
                raise last_err or OSError("사용 가능한 포트를 찾을 수 없습니다.")
            actual_port = srv.sockets[0].getsockname()[1]
            PORT = actual_port
            result["port"] = actual_port
            result["server"] = srv
            ready_evt.set()
            async with srv:
                await srv.serve_forever()

        try:
            loop.run_until_complete(boot())
        except asyncio.CancelledError:
            pass
        except Exception as e:
            if not ready_evt.is_set():
                result["error"] = e
                ready_evt.set()
        finally:
            try:
                loop.close()
            except Exception:
                pass

    th = threading.Thread(target=runner, daemon=True)
    th.start()
    ready_evt.wait(timeout=5.0)
    if result["error"]:
        raise result["error"]

    def stop():
        loop = result.get("loop")
        srv = result.get("server")
        if loop and not loop.is_closed():
            def _shutdown():
                if srv:
                    srv.close()
                for task in asyncio.all_tasks(loop):
                    task.cancel()
            try:
                loop.call_soon_threadsafe(_shutdown)
            except Exception:
                pass

    return result["port"], stop


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
