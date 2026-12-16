@echo off
setlocal
cd /d "%~dp0"
echo Starting GymTime...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0server-windows.ps1"
echo.
echo GymTime has stopped. If there was an error, see the message above.
pause

