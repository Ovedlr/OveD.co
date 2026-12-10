# Portafolio Oved · Instalación

Archivos:
- index.html: sitio público y panel administrativo (ruta #admin).
- Codigo.gs: servidor en Google Apps Script (contenido, clave del panel y mensajes de contacto).

## 1. Probar sin servidor
Abre index.html en el navegador. Funciona en modo de prueba: el panel entra con la clave "demo" y los cambios y mensajes se guardan solo en ese navegador.

## 2. Instalar el servidor (una sola vez)
1. Entra a script.google.com con tu cuenta y crea un proyecto nuevo llamado "Portafolio Oved".
2. Borra el contenido de Código.gs y pega Codigo.gs.
3. Configuración del proyecto → Propiedades del script → agrega:
   ADMIN_CLAVE = una clave larga que solo tú conozcas.
   CORREO_AVISO = franklr76@gmail.com (opcional, para recibir cada solicitud por correo).
4. En el editor elige la función instalar y pulsa Ejecutar. Acepta los permisos. Se crea la hoja "Portafolio Oved · Base de datos" en tu Drive.
5. Implementar → Nueva implementación → Tipo: Aplicación web. Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario. Copia la URL que termina en /exec.

## 3. Conectar el sitio
En index.html busca `const API_URL = '';` y pega la URL entre las comillas.
Entra a tu-sitio/#admin con tu ADMIN_CLAVE. La primera vez, ve a Respaldo y pulsa "Volver al contenido inicial" para guardar el contenido en el servidor.

## 4. Publicar
Opción recomendada, igual que Barakah: repositorio en GitHub (por ejemplo Ovedlr/portafolio) con index.html en la raíz, publicado con Cloudflare Pages o GitHub Pages y tu dominio.

## Actualizar el servidor
Pega el nuevo código → Implementar → Gestionar implementaciones → Editar → Nueva versión. La URL no cambia.

## Seguridad
- La clave del panel vive solo en Propiedades del script, nunca en el código.
- Sesión de 6 horas; bloqueo de 15 minutos tras 8 intentos fallidos.
- El formulario tiene trampa para bots y límite de un envío por minuto por correo.
