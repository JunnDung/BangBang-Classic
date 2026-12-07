@echo off
setlocal

set "ROOT=%~dp0"
set "DEFAULT_ADDR=127.0.0.1:8081"

echo ===============================================================
echo   BangBang Classic - Join Friend / LAN / WAN Server Launcher
echo ===============================================================
echo.
echo Nhap dia chi may chu (VD: 192.168.1.50:8081, 26.x.x.x:8081 hoac https://tenmien.com).
echo Nhan Enter de ket noi mac dinh: %DEFAULT_ADDR%
echo.

if not exist "%ROOT%client_godot\project.godot" goto :no_project

set "ADDR=%~1"
if "%ADDR%"=="" set /p "ADDR=Dia chi server [%DEFAULT_ADDR%]: "
if defined ADDR set "ADDR=%ADDR:"=%"
if defined ADDR set "ADDR=%ADDR: =%"
if "%ADDR%"=="" set "ADDR=%DEFAULT_ADDR%"

set "SCHEME=http"
if /i "%ADDR:~0,8%"=="https://" goto :scheme_https
if /i "%ADDR:~0,7%"=="http://" goto :scheme_http
goto :strip_path

:scheme_https
set "SCHEME=https"
set "ADDR=%ADDR:~8%"
goto :strip_path

:scheme_http
set "SCHEME=http"
set "ADDR=%ADDR:~7%"
goto :strip_path

:strip_path
if "%ADDR%"=="" goto :fallback_default
for /f "tokens=1 delims=/" %%A in ("%ADDR%") do set "ADDR=%%A"
if "%ADDR%"=="" goto :fallback_default
if "%ADDR:~-1%"==":" goto :fix_trailing_colon
goto :check_port

:fallback_default
set "SCHEME=http"
set "ADDR=%DEFAULT_ADDR%"
goto :origin_ready

:fix_trailing_colon
if /i "%SCHEME%"=="https" set "ADDR=%ADDR:~0,-1%"
if /i "%SCHEME%"=="http" set "ADDR=%ADDR%8081"
if "%ADDR%"=="" goto :fallback_default

:check_port
if /i "%SCHEME%"=="https" goto :origin_ready
if "%ADDR:~0,1%"=="[" goto :check_ipv6_port
echo(%ADDR%| findstr ":" >nul
if errorlevel 1 set "ADDR=%ADDR%:8081"
goto :origin_ready

:check_ipv6_port
echo(%ADDR%| findstr "]:" >nul
if errorlevel 1 set "ADDR=%ADDR%:8081"
goto :origin_ready

:origin_ready
set "ORIGIN=%SCHEME%://%ADDR%"

echo.
echo [1/3] Dang kiem tra ket noi toi %ORIGIN%/health ...
call :check_health "%ORIGIN%"
if not errorlevel 1 goto :health_ok

echo [!] CANH BAO: Khong ket noi duoc toi %ORIGIN%/health
echo     - Kiem tra may chu da chay start_server.bat chua
echo     - Kiem tra cung mang LAN / Radmin VPN / ZeroTier / Tailscale
echo     - Kiem tra Windows Firewall may chu da mo cong TCP chua
echo.
set "CONT=Y"
set /p "CONT=Van tiep tuc cap nhat cau hinh va mo game? (Y/N) [Y]: "
if defined CONT set "CONT=%CONT: =%"
if not defined CONT set "CONT=Y"
if /i "%CONT:~0,1%"=="N" exit /b 1
goto :write_cfg

:health_ok
echo [OK] May chu da san sang tai %ORIGIN%

:write_cfg
echo [2/3] Dang cap nhat client_godot\override.cfg ...
> "%ROOT%client_godot\override.cfg" echo [bangbang]
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo.
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo android_origin="%ORIGIN%"
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo android_asset_root="%ORIGIN%/godot/a/"
if errorlevel 1 goto :bad_cfg
>> "%ROOT%client_godot\override.cfg" echo android_page="%ORIGIN%/godot/app/lc/"
if errorlevel 1 goto :bad_cfg

echo [3/3] Dang mo game BangBang...
call :find_godot
if not defined GODOT_FOUND goto :no_godot

echo [3/3] Dang khoi chay Godot: "%GODOT_FOUND%"
start "" "%GODOT_FOUND%" --path "%ROOT%client_godot"
if errorlevel 1 goto :bad_godot_start
exit /b 0

:check_health
where curl.exe >nul 2>&1
if errorlevel 1 goto :check_health_ps
curl.exe -fsS --noproxy "*" --connect-timeout 2 --max-time 3 "%~1/health" >nul 2>&1
exit /b %errorlevel%

:check_health_ps
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 '%~1/health'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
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

:no_godot
echo [!] Khong tim thay Godot tu dong. Dat bien moi truong GODOT_EXE hoac mo thu muc client_godot bang Godot 4.7.2!
pause
exit /b 1

:bad_godot_start
echo [!] Khong the mo Godot tai "%GODOT_FOUND%".
pause
exit /b 1
