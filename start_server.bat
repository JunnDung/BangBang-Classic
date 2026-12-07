@echo off
chcp 65001 >nul 2>&1
setlocal

set "ROOT=%~dp0"
if not defined HOST set "HOST=0.0.0.0"
if not "%~1"=="" set "PORT=%~1"
if not defined PORT set "PORT=8081"
set "HOST=%HOST: =%"
set "PORT=%PORT: =%"

set "DASH_HOST=%HOST%"
if "%DASH_HOST%"=="0.0.0.0" set "DASH_HOST=127.0.0.1"
if "%DASH_HOST%"=="::" set "DASH_HOST=127.0.0.1"

where node >nul 2>&1
if errorlevel 1 goto :no_node

if not exist "%ROOT%server\mock_server.js" goto :no_server

echo ===============================================================
echo   BangBang Classic Multiplayer Dedicated Host Launcher
echo ===============================================================
echo.
if "%HOST%"=="0.0.0.0" goto :show_all_iface
echo [i] Server se lang nghe tai dia chi: %HOST%:%PORT%
goto :show_info

:show_all_iface
echo [i] Server se lang nghe tren tat ca card mang: %HOST%:%PORT%

:show_info
echo [i] Ban be cung mang LAN / Radmin VPN / ZeroTier / Tailscale
echo     co the ket noi bang file join_friend.bat voi dia chi IP ben duoi.
echo [i] Mo trang quan ly Dashboard: http://%DASH_HOST%:%PORT%/
echo [i] Neu ban be khong ket noi duoc, hay mo cong TCP %PORT% tren Windows Firewall:
echo     New-NetFirewallRule -DisplayName "BangBang Server %PORT%" -Direction Inbound -Protocol TCP -LocalPort %PORT% -Action Allow
echo.

cd /d "%ROOT%"
if errorlevel 1 goto :bad_cd

node server\mock_server.js --host "%HOST%" --port "%PORT%"
set "EXIT_CODE=%errorlevel%"
if not "%EXIT_CODE%"=="0" echo [!] Server dung voi ma loi %EXIT_CODE%.
pause
exit /b %EXIT_CODE%

:no_node
echo [!] Khong tim thay Node.js trong PATH. Hay cai dat Node.js 18+ truoc khi chay server.
pause
exit /b 1

:no_server
echo [!] Khong tim thay "%ROOT%server\mock_server.js".
pause
exit /b 1

:bad_cd
echo [!] Khong the chuyen thu muc toi "%ROOT%".
pause
exit /b 1
