@echo off
title Importar Abigeato y Fincas
color 0E
echo ========================================
echo   IMPORTAR ABIGEATO Y FINCAS
echo ========================================
echo.
echo Este script importara los datos de:
echo   - Abigeato (desde disco Z:)
echo   - Fincas (desde disco Z:)
echo.
echo IMPORTANTE: Verifica que estes conectado a la red
echo             y que el disco Z: este accesible
echo.
pause
echo.
echo Iniciando importacion...
echo.
cd /d "%~dp0"
node importar_abigeato_fincas.js
echo.
echo ========================================
echo   PROCESO FINALIZADO
echo ========================================
echo.
pause
