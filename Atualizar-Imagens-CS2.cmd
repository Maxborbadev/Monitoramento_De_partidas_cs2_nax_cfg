@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\embed-map-backgrounds.ps1"
if errorlevel 1 goto failed
node "%~dp0scripts\sync-phonebox-html.mjs"
if errorlevel 1 goto failed
echo.
echo Imagens e painel atualizados.
pause
exit /b 0
:failed
echo A atualizacao nao foi concluida. Leia a mensagem acima.
echo.
pause
exit /b 1
