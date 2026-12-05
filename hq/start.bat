@echo off
REM Double-click to start the HQ (dashboard + agents). Keep this window open.
cd /d "%~dp0"
title Company HQ - keep this window open
call npm start
pause
