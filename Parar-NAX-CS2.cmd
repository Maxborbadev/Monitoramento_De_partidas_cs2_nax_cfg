@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-nax.ps1"
if errorlevel 1 echo Nao foi possivel parar o bridge com seguranca.
echo.
pause
