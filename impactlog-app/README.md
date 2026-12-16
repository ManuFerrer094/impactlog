# Aplicación ImpactLog

Interfaz de captura, consulta e informes para la base Markdown de [`engineering-growth`](../engineering-growth/README.md).

## Desarrollo

```powershell
npm install
npm run dev
```

Abre http://127.0.0.1:3000. La aplicación lee las plantillas y registros durante el build. El despliegue de GitHub Pages configura automáticamente el propietario, repositorio, rama y `basePath`.

## Almacenamiento publicado

No existe una base de datos ni un backend. En la web publicada, un token fine-grained limitado al fork permite crear un commit atómico mediante la API de GitHub. El token se guarda en `sessionStorage` y desaparece al cerrar la sesión del navegador.

El workflow de Pages vuelve a construir la web después de cada commit. Los registros son públicos: no deben contener información confidencial.

## Comprobaciones

```powershell
npm run lint
npm run typecheck
npm run build
```
