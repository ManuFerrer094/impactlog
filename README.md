# ImpactLog

Registro personal de crecimiento profesional basado en Markdown. Permite conservar evidencias, revisar el progreso y generar informes para reviews técnicas.

| Carpeta | Contenido |
| --- | --- |
| [engineering-growth](engineering-growth/README.md) | Base de conocimiento: diario, ADR, investigaciones, experimentos, aprendizaje y evidencias profesionales. |
| [impactlog-app](impactlog-app/README.md) | Aplicación Next.js con panel, captura semanal e informes imprimibles. |

## Crea tu propio ImpactLog gratis

1. Pulsa **Fork** en GitHub y conserva el nombre `impactlog` (también funciona otro nombre).
2. En tu fork abre **Settings → Pages → Build and deployment** y selecciona **GitHub Actions**.
3. Abre **Actions → Publicar ImpactLog → Run workflow**.
4. Cuando termine, visita `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.
5. En **Nuevo registro**, sigue el enlace para crear un token fine-grained limitado a ese repositorio y concede solamente `Contents: Read and write`.

El repositorio y la web son públicos en el plan gratuito. No incluyas información confidencial, datos de clientes, credenciales, enlaces internos ni código privado. El token se conserva solo en la pestaña durante la sesión y nunca se incorpora al repositorio.

Cada registro crea un commit en tu fork. Ese commit vuelve a ejecutar el workflow; la aplicación muestra el progreso y vuelve al panel cuando la web ya incluye el cambio (normalmente uno o dos minutos).

## Desarrollo local

```powershell
cd impactlog-app
npm install
npm run dev
```

Abre http://127.0.0.1:3000. Para probar el guardado contra GitHub, define `NEXT_PUBLIC_GITHUB_OWNER`, `NEXT_PUBLIC_GITHUB_REPOSITORY` y `NEXT_PUBLIC_GITHUB_BRANCH` antes de iniciar la aplicación.

## Actualizar un fork

Usa **Sync fork → Update branch** desde GitHub. Tus registros viven en `engineering-growth`; si una actualización toca el mismo archivo, GitHub pedirá resolver el conflicto antes de mezclarla.

La decisión de almacenamiento está documentada en el [ADR 0001](docs/adr/0001-use-markdown-files-as-storage.md). Las decisiones sobre el propio proyecto viven en `docs/adr/`, fuera de `engineering-growth`, para que no aparezcan como registros tuyos.
