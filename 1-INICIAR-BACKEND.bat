@echo off
echo ========================================
echo   INICIANDO BACKEND (Servidor API)
echo ========================================
echo.
cd /d "%~dp0backend"
echo Instalando dependencias si es necesario...
call npm install
echo.
echo Iniciando servidor backend en http://localhost:3001
echo.
start cmd /k "title BACKEND - No cerrar esta ventana && node server.js"
echo.
echo Backend iniciado en una nueva ventana
echo Presiona cualquier tecla para cerrar esta ventana...
pause >nul
