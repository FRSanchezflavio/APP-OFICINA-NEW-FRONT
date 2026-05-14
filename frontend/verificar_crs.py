# Script para verificar el CRS real de los shapefiles
# Ejecutar en QGIS Python Console: exec(open(r'D:\Estadistica\frontend\verificar_crs.py').read())

from osgeo import ogr, osr
import os

# Ruta base
base_path = r'Z:\MAPA DEL DELITO\MAPAS DEL DELITO POR JURISDICCIONES'

# Buscar el shapefile de prueba
test_file = None
for root, dirs, files in os.walk(base_path):
    for file in files:
        if file.endswith('.shp') and 'PRUEBA 1111' in root:
            test_file = os.path.join(root, file)
            break
    if test_file:
        break

if test_file:
    print("Analizando: " + test_file)
    
    # Abrir shapefile
    driver = ogr.GetDriverByName('ESRI Shapefile')
    ds = driver.Open(test_file, 0)
    
    if ds:
        layer = ds.GetLayer()
        
        # Obtener SRS
        srs = layer.GetSpatialRef()
        
        if srs:
            print("\n=== INFORMACION DEL CRS ===")
            print("Nombre: " + str(srs.GetName()))
            auth_code = srs.GetAuthorityCode(None)
            if auth_code:
                print("EPSG: " + str(auth_code))
            proj = srs.GetAttrValue('PROJECTION')
            if proj:
                print("Tipo de proyeccion: " + str(proj))
            
            # Verificar si esta proyectado o geografico
            if srs.IsProjected():
                print("\n--- Sistema PROYECTADO (coordenadas en metros)")
                print("Unidades: " + srs.GetLinearUnitsName())
            elif srs.IsGeographic():
                print("\n--- Sistema GEOGRAFICO (coordenadas en grados)")
                print("Unidades: " + srs.GetAngularUnitsName())
            
            # Mostrar primer punto como ejemplo
            feature = layer.GetNextFeature()
            if feature:
                geom = feature.GetGeometryRef()
                if geom:
                    point = geom.GetPoint(0)
                    print("\nPrimer punto en sistema original:")
                    print("X: " + str(point[0]))
                    print("Y: " + str(point[1]))
                    
                    # Transformar a WGS84
                    target_srs = osr.SpatialReference()
                    target_srs.ImportFromEPSG(4326)
                    transform = osr.CoordinateTransformation(srs, target_srs)
                    
                    geom_copy = geom.Clone()
                    geom_copy.Transform(transform)
                    wgs84_point = geom_copy.GetPoint(0)
                    
                    print("\nMismo punto transformado a WGS84:")
                    print("Longitud: " + str(wgs84_point[0]))
                    print("Latitud: " + str(wgs84_point[1]))
        else:
            print("No se pudo obtener el SRS del shapefile")
        
        ds = None
    else:
        print("No se pudo abrir el shapefile")
else:
    print("No se encontro el shapefile de prueba")
