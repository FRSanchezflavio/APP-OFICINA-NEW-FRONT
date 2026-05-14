@echo off
title Sistema de Mapa Delictual - INICIANDO
color 0A
echo ========================================
echo   SISTEMA DE MAPA DELICTUAL
echo ========================================
echo.
echo Iniciando sistema completo...
echo.

echo [1/2] Iniciando Backend (Servidor)...
cd /d "%~dp0backend"
call npm install >nul 2>&1
start cmd /k "title BACKEND - Puerto 3001 - NO CERRAR && color 0B && node server.js"

echo.
echo [2/2] Esperando 5 segundos para que el backend este listo...
timeout /t 5 /nobreak >nul

echo.
echo Iniciando Frontend (Aplicacion Web)...
cd /d "%~dp0webapp"
call npm install >nul 2>&1
start cmd /k "title FRONTEND - NO CERRAR && color 0E && npm run dev"

echo.
echo ========================================
echo   SISTEMA INICIADO CORRECTAMENTE
echo ========================================
echo.
echo Se abrieron 2 ventanas:
echo   - BACKEND (ventana azul) - Puerto 3001
echo   - FRONTEND (ventana amarilla) - Se abrira en el navegador
echo.
echo IMPORTANTE: NO CIERRES ninguna de las dos ventanas
echo             mientras uses la aplicacion
echo.
echo Para detener el sistema, cierra ambas ventanas
echo.
echo Presiona cualquier tecla para cerrar esta ventana...
pause >nul
