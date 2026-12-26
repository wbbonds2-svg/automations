@echo off
REM Double-click to start the HQ (dashboard + agents). Keep this window open.
cd /d "%~dp0"
if exist MOVED-TO-CLOUD.txt (
  echo Your HQ runs in the cloud now. Running it here too would double your AI cost and emails.
  type MOVED-TO-CLOUD.txt
  pause
  exit /b 1
)
title Company HQ - keep this window open
call npm start
pause
