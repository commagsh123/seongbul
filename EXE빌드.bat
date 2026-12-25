@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ========================================================
echo   성불시켜드립니다 v2.8.13 단독 .exe 자동 빌더
echo   (pywebview + PyInstaller + LAN 멀티 서버 내장)
echo ========================================================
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

echo [1/3] 필수 패키지 ^(pywebview, pyinstaller^) 확인 및 설치 중...
!PYCMD! -m pip install --upgrade pywebview pyinstaller
if errorlevel 1 (
  echo [오류] 패키지 설치에 실패했습니다. 인터넷 연결을 확인해 주세요.
  pause
  exit /b 1
)

echo.
echo [2/3] 단독 실행 파일 ^(성불시켜드립니다.exe^) 패키징 중...
!PYCMD! -m PyInstaller --noconfirm --clean --onefile --windowed --name "성불시켜드립니다" --hidden-import lan_server --add-data "index.html;." --add-data "manifest.webmanifest;." --add-data "sw.js;." --add-data "css;css" --add-data "js;js" --add-data "assets;assets" launcher.py
if errorlevel 1 (
  echo [오류] EXE 빌드에 실패했습니다. 위 오류 메시지를 확인해 주세요.
  pause
  exit /b 1
)

echo.
echo [3/3] 완성된 실행 파일을 현재 폴더로 복사합니다...
copy /Y "dist\성불시켜드립니다.exe" ".\성불시켜드립니다.exe" >nul
if exist "성불시켜드립니다.exe" (
  echo.
  echo ========================================================
  echo   빌드 성공! '성불시켜드립니다.exe' 가 생성되었습니다!
  echo   이제 성불시켜드립니다.exe 만 실행하면 1인 플레이는 물론,
  echo   멀티실행.bat 없이도 [LAN 멀티] 메뉴로 바로 방을 열 수 있습니다.
  echo   ^(build, dist, .spec 임시 폴더는 지워도 됩니다.^)
  echo ========================================================
) else (
  echo [경고] dist 폴더 안의 성불시켜드립니다.exe 를 확인해 주세요.
)
echo.
pause
