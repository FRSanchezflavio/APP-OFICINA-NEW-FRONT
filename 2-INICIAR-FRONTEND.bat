@echo off
echo ========================================
echo   INICIANDO FRONTEND (Aplicacion Web)
echo ========================================
echo.
echo IMPORTANTE: Espera 5 segundos a que el backend este listo
timeout /t 5 /nobreak
echo.
cd /d "%~dp0webapp"
echo Instalando dependencias si es necesario...
call npm install
echo.
echo Compilando y abriendo aplicacion...
echo La aplicacion se abrira automaticamente en tu navegador
echo.
start cmd /k "title FRONTEND - No cerrar esta ventana && npm run dev"
echo.
echo Frontend iniciado en una nueva ventana
echo Presiona cualquier tecla para cerrar esta ventana...
pause >nul
