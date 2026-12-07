@echo off
setlocal

set "ROOT=%~dp0"
if not defined HOST set "HOST=0.0.0.0"
if not "%~1"=="" set "PORT=%~1"
if not defined PORT set "PORT=8081"
set "HOST=%HOST: =%"
set "PORT=%PORT: =%"

set "CLIENT_HOST=%HOST%"
if "%CLIENT_HOST%"=="0.0.0.0" set "CLIENT_HOST=127.0.0.1"
if "%CLIENT_HOST%"=="::" set "CLIENT_HOST=127.0.0.1"

echo =====================================================
echo  BangBang Multiplayer Server + Godot Client Launcher
echo =====================================================

if not exist "%ROOT%client_godot\project.godot" goto :no_project

rem Ensure local client points to %CLIENT_HOST%:%PORT%
> "%ROOT%client_godot\override.cfg" echo [bangbang]
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo.
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo android_origin="http://%CLIENT_HOST%:%PORT%"
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo android_asset_root="http://%CLIENT_HOST%:%PORT%/godot/a/"
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo android_page="http://%CLIENT_HOST%:%PORT%/godot/app/lc/"
if errorlevel 1 goto :bad_cfg

rem Check if server is already listening on PORT
call :check_health "http://%CLIENT_HOST%:%PORT%"
if not errorlevel 1 goto :server_ready

where node >nul 2>&1
if errorlevel 1 goto :no_node

if not exist "%ROOT%server\mock_server.js" goto :no_server

echo [1/2] Dang khoi dong BangBang Multiplayer Server tai %HOST%:%PORT% ...
start "BangBang Multiplayer Server" /D "%ROOT%" cmd /k node server\mock_server.js --host "%HOST%" --port "%PORT%"
if errorlevel 1 goto :bad_server_start

set /a "WAIT_TRY=0"
:wait_health
set /a "WAIT_TRY+=1"
ping -n 2 127.0.0.1 >nul
call :check_health "http://%CLIENT_HOST%:%PORT%"
if not errorlevel 1 goto :server_ready
if %WAIT_TRY% LSS 10 goto :wait_health

echo [!] Server chua phan hoi /health sau 10 giay. Hay kiem tra cua so server.
goto :launch_godot

:server_ready
echo [1/2] BangBang Server da san sang tai http://%CLIENT_HOST%:%PORT%

:launch_godot
call :find_godot
if not defined GODOT_FOUND goto :no_godot

echo [2/2] Dang mo game BangBang bang Godot: "%GODOT_FOUND%"
start "" "%GODOT_FOUND%" --path "%ROOT%client_godot"
if errorlevel 1 goto :bad_godot_start
exit /b 0

:check_health
where curl.exe >nul 2>&1
if errorlevel 1 goto :check_health_ps
curl.exe -fsS --noproxy "*" --connect-timeout 1 --max-time 2 "%~1/health" >nul 2>&1
exit /b %errorlevel%

:check_health_ps
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%~1/health'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
exit /b %errorlevel%

:find_godot
set "GODOT_FOUND="
if defined GODOT_EXE call :try_godot "%GODOT_EXE%"
if defined GODOT_EXE if not defined GODOT_FOUND call :scan_godot_flat "%GODOT_EXE%"
if defined GODOT_FOUND exit /b 0
call :scan_godot_dir "%ROOT:~0,-1%"
call :scan_godot_dir "%USERPROFILE%\Downloads"
call :scan_godot_dir "%USERPROFILE%\Download"
for %%L in (C D E F G) do call :scan_godot_downloads "%%L"
for %%L in (C D E F G) do call :scan_godot_steam "%%L"
call :scan_godot_dir "%LOCALAPPDATA%\Programs\Godot"
if not defined GODOT_FOUND for /d %%D in ("%LOCALAPPDATA%\Programs\*Godot*") do call :scan_godot_flat "%%~fD"
call :scan_godot_dir "C:\Program Files\Godot"
if not defined GODOT_FOUND for /d %%D in ("C:\Program Files\*Godot*") do call :scan_godot_flat "%%~fD"
call :scan_godot_dir "C:\Program Files (x86)\Godot"
if not defined GODOT_FOUND for /d %%D in ("C:\Program Files (x86)\*Godot*") do call :scan_godot_flat "%%~fD"
if not defined GODOT_FOUND for /d %%D in ("%LOCALAPPDATA%\Temp\*Godot*") do call :scan_godot_flat "%%~fD"
if not defined GODOT_FOUND for /f "delims=" %%G in ('where godot 2^>nul') do call :try_godot "%%~fG"
if not defined GODOT_FOUND for /f "delims=" %%G in ('where godot4 2^>nul') do call :try_godot "%%~fG"
if not defined GODOT_FOUND for /f "delims=" %%G in ('where Godot_v4.7.2-stable_win64.exe 2^>nul') do call :try_godot "%%~fG"
exit /b 0

:scan_godot_downloads
if defined GODOT_FOUND exit /b 0
if not exist "%~1:\" exit /b 0
call :scan_godot_dir "%~1:\Download"
call :scan_godot_dir "%~1:\Downloads"
exit /b 0

:scan_godot_steam
if defined GODOT_FOUND exit /b 0
if not exist "%~1:\" exit /b 0
call :scan_godot_flat "%~1:\SteamLibrary\steamapps\common\Godot Engine"
call :scan_godot_flat "%~1:\Steam\steamapps\common\Godot Engine"
call :scan_godot_flat "%~1:\Program Files (x86)\Steam\steamapps\common\Godot Engine"
call :scan_godot_flat "%~1:\Program Files\Steam\steamapps\common\Godot Engine"
exit /b 0

:scan_godot_dir
if defined GODOT_FOUND exit /b 0
if "%~1"=="" exit /b 0
if not exist "%~1\" exit /b 0
call :scan_godot_flat "%~1"
if defined GODOT_FOUND exit /b 0
for /d %%D in ("%~1\*Godot*") do call :scan_godot_flat "%%~fD"
exit /b 0

:scan_godot_flat
if defined GODOT_FOUND exit /b 0
if "%~1"=="" exit /b 0
if not exist "%~1\" exit /b 0
call :try_godot "%~1\Godot_v4.7.2-stable_win64.exe"
call :try_godot "%~1\godot.windows.opt.tools.64.exe"
call :try_godot "%~1\godot.exe"
if defined GODOT_FOUND exit /b 0
for %%F in ("%~1\*Godot*.exe") do call :try_godot "%%~fF"
exit /b 0

:try_godot
if defined GODOT_FOUND exit /b 0
if "%~1"=="" exit /b 0
if not exist "%~1" exit /b 0
if exist "%~1\" exit /b 0
echo("%~nx1"| findstr /i "_console.exe" >nul
if not errorlevel 1 exit /b 0
set "GODOT_FOUND=%~1"
exit /b 0

:no_project
echo [!] Khong tim thay thu muc "%ROOT%client_godot\project.godot".
pause
exit /b 1

:bad_cfg
echo [!] Khong the ghi file "%ROOT%client_godot\override.cfg".
pause
exit /b 1

:no_node
echo [!] Khong tim thay Node.js trong PATH. Hay cai dat Node.js 18+ de khoi dong server.
pause
exit /b 1

:no_server
echo [!] Khong tim thay "%ROOT%server\mock_server.js".
pause
exit /b 1

:bad_server_start
echo [!] Khong the mo cua so BangBang Multiplayer Server.
pause
exit /b 1

:no_godot
echo [!] Khong tim thay file Godot exe. Dat bien moi truong GODOT_EXE hoac mo thu muc client_godot bang Godot 4.7.2 thu cong.
pause
exit /b 1

:bad_godot_start
echo [!] Khong the mo Godot tai "%GODOT_FOUND%".
pause
exit /b 1
