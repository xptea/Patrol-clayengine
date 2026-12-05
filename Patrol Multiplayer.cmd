@echo off
if /i "%~1"=="install" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0platform\Install-PatrolRelay.ps1"
) else (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0platform\Start-PatrolMenu.ps1"
)
if errorlevel 1 pause
