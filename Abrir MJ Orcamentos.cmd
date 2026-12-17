@echo off
setlocal
cd /d "%~dp0"
set "BASE_PATH=/"
if not exist "node_modules\vite\bin\vite.js" (
    call npm.cmd ci
    if errorlevel 1 goto falha
)
call npm.cmd run build
if errorlevel 1 goto falha
call npm.cmd run preview -- --port 4173 --strictPort --open
if errorlevel 1 goto falha
exit /b 0

:falha
echo.
echo Nao foi possivel abrir o aplicativo. Verifique a mensagem acima.
pause
exit /b 1
