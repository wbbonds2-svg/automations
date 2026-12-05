@echo off
REM Double-click to update the HQ to the newest version. Keeps your .env, data and workspaces.
cd /d "%~dp0"
echo Close the HQ window first if it is running. Updating...
set "HQDIR=%~dp0."
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $z=Join-Path $env:TEMP 'hq-update.zip'; $d=Join-Path $env:TEMP 'hq-update'; Invoke-WebRequest 'https://github.com/wbbonds2-svg/automations/archive/refs/heads/claude/ai-company-dashboard-2ct98s.zip' -OutFile $z; if (Test-Path $d) { Remove-Item $d -Recurse -Force }; Expand-Archive $z $d -Force; $src = Join-Path (Get-ChildItem $d | Select-Object -First 1).FullName 'hq'; robocopy $src $env:HQDIR /E /XD data node_modules workspaces /XF .env update.bat /NFL /NDL /NJH /NJS | Out-Null; if ($LASTEXITCODE -ge 8) { throw 'Copy failed' }"
if errorlevel 1 (
  echo Update FAILED. Send Claude a screenshot of this window.
  pause
  exit /b 1
)
call npm install
echo.
echo Update complete. Double-click start.bat to run the HQ.
pause
