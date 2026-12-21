@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================================
echo   성불시켜드립니다 v2.3 독립 게임 창 실행기
echo ==================================================
echo.

set "PYCMD="
where python >nul 2>&1 && set "PYCMD=python"
if "!PYCMD!"=="" (
  where py >nul 2>&1 && set "PYCMD=py"
)

set "PORT=8765"
if not "!PYCMD!"=="" (
  for /f "usebackq delims=" %%P in (`!PYCMD! -c "import socket; s=[(p,socket.socket()) for p in range(8765,8776)]; r=[p for p,sk in s if not (sk.connect_ex(('127.0.0.1',p))==0) and not sk.close()]; print(r[0] if r else 8765)" 2^>nul`) do set "PORT=%%P"
  set "URL=http://127.0.0.1:!PORT!/index.html?v=2.3.0"
  echo [안내] 로컬 게임 서버 시작 ^(포트 !PORT!^) ...
  echo [안내] 게임을 끝내면 이 검은 창을 닫아 주세요.
  call :LAUNCH_APP "!URL!"
  !PYCMD! -m http.server !PORT! --bind 127.0.0.1
  if errorlevel 1 (
    echo.
    echo [경고] 로컬 서버 실행 중 오류가 발생했습니다.
    pause
  )
  goto :eof
) else (
  echo [안내] Python이 없어 독립 게임 창으로 직접 실행합니다...
  set "FILEURL=file:///%~dp0index.html"
  set "FILEURL=!FILEURL:\=/!"
  call :LAUNCH_APP "!FILEURL!"
  goto :eof
)

:LAUNCH_APP
set "TARGET=%~1"
for %%B in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do (
  if exist %%~B (
    echo [안내] 주소창 없는 독립 게임 창으로 실행합니다!
    start "" %%~B --app="%TARGET%" --window-size=1300,765
    exit /b 0
  )
)
echo [안내] 기본 브라우저로 실행합니다...
start "" "%TARGET%"
exit /b 0
