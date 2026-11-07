@echo off
rem Double-click launcher. ExecutionPolicy is bypassed for this run only, system policy stays unchanged.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0RESTORE-DEV-ENV.ps1" %*
echo.
pause
