# -*- coding: utf-8 -*-
"""
성불시켜드립니다 v2.8.10 — 단독 실행(.exe) Windows WebView2 런처 (LAN 멀티 서버 내장)
- 브라우저나 검은 콘솔 창 없이 독립 게임 창으로 실행됩니다.
- 내장 LAN HTTP + WebSocket 서버(기본 8765 포트)가 자동 구동되므로,
  별도의 멀티실행.bat 없이도 게임 내 [🌐 LAN 멀티 (2~5인)] 메뉴로 바로 방을 열 수 있습니다.
"""
import os
import sys
import lan_server


def get_base_dir():
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return sys._MEIPASS
    return os.path.dirname(os.path.abspath(__file__))


def get_storage_dir():
    appdata = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    path = os.path.join(appdata, "SeongbulGameData")
    os.makedirs(path, exist_ok=True)
    return path


def main():
    try:
        import webview
    except ImportError:
        print("[오류] pywebview가 설치되어 있지 않습니다. 'EXE빌드.bat'을 먼저 실행해 주세요.")
        sys.exit(1)

    base_dir = get_base_dir()
    actual_port, stop_server = lan_server.start_server_in_background(
        base_dir=base_dir,
        ports=(8765, 8766, 8767, 0),
    )

    url = f"http://127.0.0.1:{actual_port}/index.html?v=2.8.10"
    webview.create_window(
        title="성불시켜드립니다 v2.8.10",
        url=url,
        width=1300,
        height=765,
        min_size=(960, 560),
        resizable=True,
        background_color="#07080d",
    )

    try:
        webview.start(
            gui="edgechromium",
            private_mode=False,
            storage_path=get_storage_dir(),
        )
    except Exception:
        webview.start(private_mode=False, storage_path=get_storage_dir())
    finally:
        stop_server()


if __name__ == "__main__":
    main()
