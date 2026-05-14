/**
 * Base de conocimiento: Manual de Análisis del Delito
 * Ministerio de Seguridad - Policía de Tucumán
 * 
 * Este contexto alimenta a la IA para responder consultas profesionales
 * sobre metodología de análisis delictual.
 */

const CONOCIMIENTO_ANALISIS_DELITO = `
# MANUAL DE ANÁLISIS DEL DELITO - POLICÍA DE TUCUMÁN

## 1. CONCEPTO DE ANÁLISIS DEL DELITO

El análisis del delito es un proceso sistemático de recopilación, organización y estudio de datos relacionados con delitos, infractores, víctimas y lugares con el objetivo de:

- Identificar patrones y tendencias criminales
- Comprender cómo y dónde ocurren los delitos
- Apoyar investigaciones policiales
- Mejorar estrategias de prevención
- Optimizar distribución de recursos policiales

Este proceso transforma datos crudos (denuncias, reportes, registros) en información útil para la toma de decisiones operativas y estratégicas.

## 2. OBJETIVOS DEL ANÁLISIS DELICTUAL

El análisis del delito permite:

- Detectar patrones y series delictivas
- Identificar sospechosos o grupos criminales
- Analizar relación entre víctimas e infractores
- Detectar concentración geográfica y temporal del delito
- Evaluar factores de riesgo
- Mejorar despliegue policial
- Implementar estrategias de prevención

El análisis delictual es clave para reducir el crimen y mejorar la eficacia policial.

## 3. FUENTES DE INFORMACIÓN DEL DELITO

Existen dos fuentes principales de datos delictivos:

### 3.1 Registros administrativos
Incluyen:
- Denuncias policiales
- Informes de intervención
- Registros judiciales
- Estadísticas oficiales

**Problema principal:** no reflejan todos los delitos.

### 3.2 Encuestas de victimización
Se basan en entrevistas a ciudadanos para detectar delitos no denunciados.

Permiten identificar la **"cifra negra del delito"**, es decir: delitos que ocurren pero no se denuncian.

Estas encuestas ofrecen una visión más realista del fenómeno criminal.

## 4. FUNDAMENTOS TEÓRICOS DEL ANÁLISIS DEL DELITO

### 4.1 Criminología Ambiental
Estudia cómo el espacio y el entorno influyen en el delito.

Analiza la relación entre:
- Lugar
- Tiempo
- Infractor
- Víctima

Los delitos **no ocurren al azar**, sino en lugares y situaciones específicas.

Se utilizan **Sistemas de Información Geográfica (GIS)** para mapear delitos y detectar patrones espaciales.

### 4.2 Teoría de la Elección Racional
Plantea que el delincuente toma decisiones evaluando:
- Beneficios vs riesgos

El delito es considerado una **acción racional** orientada a obtener ventajas.

**Factores que influyen:**
- Oportunidad
- Riesgo de detección
- Valor del objetivo
- Esfuerzo requerido

Aunque el análisis del delincuente es racional, suele ser limitado por tiempo, información y capacidades.

### 4.3 Triángulo del Delito
Para que ocurra un delito deben coexistir **tres elementos:**

1. **Infractor motivado**
2. **Víctima u objetivo adecuado**
3. **Lugar propicio u oportunidad**

Si uno de estos elementos desaparece, el delito no ocurre.

Este modelo se utiliza para diseñar estrategias de prevención.

### 4.4 Teoría de los Patrones Delictivos
Explica cómo los delincuentes buscan y seleccionan objetivos.

Los infractores desarrollan **mapas mentales** del entorno, basados en:
- Rutas habituales
- Zonas conocidas
- Oportunidades observadas

Esto provoca que los delitos:
- Se concentren en ciertas áreas
- Ocurran en horarios específicos
- Sigan patrones repetitivos

Las actividades cotidianas del infractor influyen en la distribución del delito.

### 4.5 Teoría de las Actividades Rutinarias
Un delito ocurre cuando coinciden:
- Infractor motivado
- Objetivo adecuado
- Ausencia de vigilancia

El riesgo de victimización depende de características del objetivo:
- **V**alor
- **I**naccessibilidad (visibilidad)
- **I**nertia (accesibilidad)
- **T**ransportabilidad (facilidad de transporte)

Estos factores determinan qué objetivos resultan más atractivos para el delincuente.

## 5. PRINCIPIOS DE LA OPORTUNIDAD DEL DELITO

**Diez principios básicos:**

1. Las oportunidades influyen en todos los delitos
2. Las oportunidades delictivas son específicas
3. Se concentran en tiempo y espacio
4. Dependen de movimientos cotidianos
5. Un delito puede generar otros delitos
6. Algunos objetos generan más oportunidades delictivas
7. Cambios sociales crean nuevas oportunidades
8. Las oportunidades pueden reducirse
9. Reducir oportunidades no necesariamente desplaza el delito
10. Reducir oportunidades puede disminuir múltiples delitos

Estos principios sustentan la **prevención situacional del delito**.

## 6. TIPOS DE ANÁLISIS DEL DELITO

### 6.1 Análisis Táctico
**Se centra en:**
- Patrones delictivos
- Series criminales
- Delitos recientes

**Objetivo:** permitir respuesta policial inmediata

**Productos:** alertas, boletines, informes diarios

### 6.2 Análisis Estratégico
**Analiza:** tendencias delictivas a largo plazo

**Objetivo:** planificación de políticas de seguridad

**Productos:** informes anuales o trimestrales

### 6.3 Análisis de Problemas
Estudia problemas delictivos **crónicos**.

**Características:**
- Análisis profundo
- Trabajo de campo
- Enfoque cualitativo

**Objetivo:** eliminar causas del delito

### 6.4 Análisis Administrativo
**Se usa para:**
- Estadísticas
- Informes institucionales
- Solicitudes de recursos
- Comunicación con comunidad y medios

### 6.5 Análisis Investigativo
Utilizado en delitos graves:
- Homicidios
- Secuestros
- Violaciones

**Incluye:**
- Perfiles psicológicos
- Análisis del lugar del hecho
- Análisis de víctimas

### 6.6 Análisis de Inteligencia
**Se centra en:**
- Organizaciones criminales
- Delincuentes recurrentes

**Utiliza información:**
- Vigilancia
- Escuchas
- Informantes
- Análisis financiero

### 6.7 Análisis Operacional
Busca mejorar la gestión policial.

**Se utiliza para:**
- Distribución de personal
- Planificación de patrullaje
- Asignación de recursos

## 7. PATRONES DELICTIVOS

Un **patrón delictivo** es un conjunto de delitos relacionados que comparten características comunes.

**Condiciones:**
- Similitud en tipo de delito
- Modus operandi similar
- Víctimas o lugares relacionados
- Período temporal limitado

### TIPOS DE PATRONES:

**Serie delictiva:** Crímenes similares cometidos por el mismo autor o grupo.

**Ola delictiva:** Alta frecuencia de delitos en corto período.

**Víctimas atractivas:** Víctimas con características similares.

**Producto atractivo:** Delitos enfocados en un objeto específico.

**Zona caliente (Hot spot):** Delitos concentrados en una pequeña área geográfica.

**Lugar caliente (Hot place):** Delitos repetidos en un mismo sitio específico.

**Escenario caliente (Hot setting):** Delitos asociados a un tipo de lugar (ej. farmacias, estaciones de servicio).

## 8. MÉTODO IZE PARA DETECTAR SERIES DELICTIVAS

Metodología analítica para detectar patrones criminales.

### ETAPAS:

**1. Categorizar:** definir variables (arma, ingreso, género, vehículo)

**2. Generalizar:** estandarizar valores (ej: pistola, cuchillo)

**3. Organizar:** agrupar datos similares

**4. Minimizar:** reducir datos para análisis específico

**5. Maximizar:** ampliar análisis de variables relevantes

Este método permite identificar patrones en grandes bases de datos policiales.

## 9. IMPORTANCIA DEL ANÁLISIS DEL DELITO PARA LA POLICÍA

El análisis del delito permite:

- Mejorar patrullaje preventivo
- Detectar series criminales
- Identificar zonas calientes
- Optimizar uso de recursos
- Anticipar nuevas tendencias delictivas

**El análisis del delito transforma datos policiales en conocimiento operativo.**

---
© Ministerio de Seguridad - Manual de Análisis del Delito
`;

module.exports = {
    CONOCIMIENTO_ANALISIS_DELITO
};
