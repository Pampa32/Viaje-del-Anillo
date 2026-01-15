# Viaje del Anillo 🧙‍♂️🗺️

App web que convierte el viaje de Frodo por la Tierra Media en una experiencia interactiva basada en progreso (km/pasos), con mapa, hitos narrativos e imágenes por actos.

## Características
- Mapa interactivo con recorrido y marcadores
- Progreso del viaje y sistema de hitos
- Integración con backend PHP + MySQL
- Imágenes por acto / ambientación dinámica

## Requisitos
- PHP (XAMPP recomendado)
- MySQL / MariaDB
- Servidor local (Apache)

## Instalación local (XAMPP)
1. Copia la carpeta del proyecto dentro de `htdocs`
2. Importa la base de datos usando `api/schema.sql`
3. Copia `api/config.example.php` a `api/config.php` y rellena credenciales
4. Abre el proyecto en el navegador: `http://localhost/Viaje_del_anillo/`

## Notas de seguridad
- `api/config.php` no se incluye en el repositorio (contiene credenciales).
