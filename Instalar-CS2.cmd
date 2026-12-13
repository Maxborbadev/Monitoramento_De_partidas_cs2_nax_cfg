@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-cs2.ps1"
if errorlevel 1 echo A instalacao nao foi concluida. Leia a mensagem acima.
echo.
pause
