@echo off
echo Creando tabla de historial de análisis IA...
mysql -h 192.168.1.85 -u appuser -p7895123654 estadistica_delitos < "sql\crear_historial_analisis_ia.sql"
echo Tabla creada exitosamente.
pause