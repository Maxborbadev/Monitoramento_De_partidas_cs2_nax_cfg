@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
node "%~dp0scripts\sync-phonebox-html.mjs"
if errorlevel 1 echo A sincronizacao nao foi concluida. Leia a mensagem acima.
echo.
pause
