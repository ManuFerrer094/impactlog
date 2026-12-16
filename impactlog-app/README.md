# Aplicación ImpactLog

Interfaz de captura, consulta e informes para la base Markdown de [`engineering-growth`](../engineering-growth/README.md).

## Desarrollo

```powershell
npm install
npm run dev
```

Abre http://127.0.0.1:3000. La aplicación lee los registros durante el build. El despliegue de GitHub Pages configura automáticamente el propietario, repositorio, rama y `basePath`.

Cada registro tiene tipo, fecha, título, descripción en Markdown y etiquetas opcionales. El informe muestra el contenido completo de cada registro, de modo que sirve también impreso o en PDF.

## Almacenamiento publicado

No existe una base de datos ni un backend. En la web publicada, un token fine-grained limitado al fork permite crear un commit atómico mediante la API de GitHub. El token se guarda en `sessionStorage` y desaparece al cerrar la sesión del navegador.

El workflow de Pages vuelve a construir la web después de cada commit. Al guardar, editar o eliminar, la aplicación muestra el progreso de la publicación: consulta `build-info.json` (el commit con el que se construyó la web, tomado de `GITHUB_SHA`) hasta que incluye el cambio y entonces recarga el panel o el registro. Los registros son públicos: no deben contener información confidencial.

## Editar o eliminar registros

Abre un registro desde el panel y usa **Editar** (modifica el Markdown) o **Eliminar**. Cada cambio crea un commit en el fork con el mismo token. En los ficheros de `career-development/` solo se modifica o elimina la entrada seleccionada, no el fichero completo.

Antes de escribir se comprueba que el contenido en GitHub coincide con el que muestra la web. Si se ha modificado desde el último despliegue, la operación se rechaza para no tocar el registro equivocado: espera a que la web se actualice y vuelve a intentarlo. El historial de Git conserva siempre la versión anterior.

## Comprobaciones

```powershell
npm run lint
npm run typecheck
npm run build
```
