@echo off
REM Sends this PC's HQ (.env, data, workspaces) to your cloud server over Tailscale. Nothing here is deleted.
cd /d "%~dp0"
set "TS=%ProgramFiles%\Tailscale\tailscale.exe"
if not exist ".env" goto nofiles
if not exist "data\hq.db" goto nofiles
if not exist "%TS%" goto nots
netstat -ano | findstr /R /C:":4317 .*LISTENING" >nul && goto running
set "WS="
if exist "workspaces" set "WS=workspaces"
echo Packing your HQ...
tar -czf hq-move.tgz .env data %WS% || goto failed
echo Sending it to the server...
"%TS%" file cp hq-move.tgz loopwright-hq: || goto failed
del hq-move.tgz
echo This HQ now runs in the cloud. Delete this file only if you want to run it on this PC again.> MOVED-TO-CLOUD.txt
echo.
echo Sent. Now run this on the server:  sudo hq import
pause
exit /b 0
:nofiles
echo This folder has no .env or data. Run this from the hq folder you actually use.
pause
exit /b 1
:nots
echo Install Tailscale on this PC first: https://tailscale.com/download
pause
exit /b 1
:running
echo The HQ is still running. Close its black window, then double-click this again.
pause
exit /b 1
:failed
if exist hq-move.tgz del hq-move.tgz
echo That did not work. Send Claude a screenshot of this window.
pause
exit /b 1
