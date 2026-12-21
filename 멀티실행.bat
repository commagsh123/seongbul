@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo   성불시켜드립니다 v2.6 LAN 멀티플레이어 실행기 (최대 5인)
echo ============================================================
echo.

set "PYCMD="
where python >nul 2>&1 && set "PYCMD=python"
if "!PYCMD!"=="" (
  where py >nul 2>&1 && set "PYCMD=py"
)
if "!PYCMD!"=="" (
  echo [오류] Python이 설치되어 있지 않습니다.
  echo python.org 에서 Python 3.10 이상을 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)

set "PORT=8765"
set "URL=http://127.0.0.1:!PORT!/index.html?v=2.6.0&multi=1"

echo [안내] 방장 PC 브라우저를 열고 LAN 서버를 시작합니다...
echo [안내] 스마트폰 접속 시 브라우저 앱의 '근처 기기(로컬 네트워크)' 권한을 허용해 주세요!
echo.

for %%B in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do (
  if exist "%%~B" (
    start "" "%%~B" --app="%URL%" --window-size=1300,765
    goto :START_SRV
  )
)
start "" "%URL%"

:START_SRV
!PYCMD! lan_server.py !PORT!
pause
