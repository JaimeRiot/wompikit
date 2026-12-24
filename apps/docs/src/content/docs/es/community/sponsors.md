---

title: Patrocinar WompiKit
description: Cómo patrocinar el mantenimiento de WompiKit en GitHub Sponsors y qué reconocimientos reciben las personas patrocinadoras.
---

WompiKit se mantiene como un proyecto comunitario con licencia MIT. Si el SDK, el checkout, el Integration Lab SV o las guías te resultan útiles en tu trabajo, puedes financiar su mantenimiento a través de **[GitHub Sponsors](https://github.com/sponsors/JaimeRiot)**.

Patrocinar es voluntario. No cambia la licencia MIT, no da acceso exclusivo al código ni condiciona la hoja de ruta del proyecto.

## Formas de apoyo

En la página de GitHub Sponsors puedes elegir:

- **Patrocinio mensual recurrente** o **pago único**, según la opción y el nivel configurados por el mantenedor.
- **Importe personalizado**, si el nivel lo permite.
- **Visibilidad pública o privada** en cada patrocinio, sin coste adicional: tu privacidad la decides tú.

## Cómo se reconoce a quienes patrocinan

### 1. Insignia oficial «Sponsor» de GitHub (automática)

Cada persona patrocinadora recibe la insignia **Sponsor** de GitHub. Aparece en tu perfil de GitHub y junto a tus comentarios en issues y pull requests de los repositorios que patrocinas. No requiere ninguna configuración adicional por parte del proyecto.

### 2. Listado de patrocinadores en el README (automático)

El [README del repositorio](https://github.com/JaimeRiot/wompikit#patrocinadores) muestra:

- El **contador público** de personas patrocinadoras en el badge del encabezado.
- Los **avatares con enlace a GitHub** de quienes patrocinan de forma pública y activa, agrupados por nivel cuando la automatización tiene acceso a los niveles.
- Una actualización programada mediante GitHub Actions, que abre un pull request de actualización solo cuando cambia la lista.

La lista refleja **patrocinios activos**: si una patrocinación se cancela, deja de aparecer en la siguiente sincronización. El historial de agradecimientos del README permanece en el control de versiones del repositorio.

### 3. Reconocimiento manual opcional

Si donas por un canal distinto a GitHub Sponsors o prefieres ser mencionada de forma puntual (por ejemplo, con un enlace a tu web o proyecto en lugar de tu perfil), puedes indicarlo en el issue o correo de contacto del proyecto. Publicamos el nombre o enlace que tú autorices, previa confirmación.

### 4. Agradecimientos en hitos del proyecto

En lanzamientos importantes o anuncios de la comunidad podemos incluir un agradecimiento general a quienes mantienen el proyecto, siempre citando únicamente a quienes tienen patrocinio público y consentimiento para ser mencionados.

## Privacidad: qué se publica y qué no

| Dato                                       | ¿Se muestra en el README?                        |
| ------------------------------------------ | ------------------------------------------------ |
| Usuario de GitHub y avatar                 | Solo si tu patrocinio es **público**             |
| Enlace a tu perfil                         | Solo si tu patrocinio es **público**             |
| Nombre de la empresa u organización        | Solo si patrocinas como **organización pública** |
| Importe o nivel económico exacto           | **No**, solo agrupación opcional por nivel       |
| Correo electrónico o datos de facturación  | **Nunca**                                        |
| Patrocinios configurados como **privados** | **Nunca**                                        |

El script de actualización solicita únicamente patrocinios con visibilidad pública (`privacyLevel: PUBLIC` e `includePrivate: false`) y filtra el resultado antes de escribir el archivo. Si prefieres dejar de aparecer en la lista sin cancelar tu patrocinio, puedes cambiar la visibilidad a **Privado** en la configuración de GitHub Sponsors; en la siguiente sincronización se eliminará tu entrada.

## Qué hace posible tu patrocinio

El mantenimiento de WompiKit incluye tiempo para:

- Seguir los cambios de la API de Wompi El Salvador y corregir errores de integración.
- Mantener las pruebas unitarias, de integración y el emulador local **Integration Lab SV**.
- Modernizar y mantener los componentes React, el checkout y los paquetes npm publicados.
- Mantener al día la documentación bilingüe en español e inglés.

## Nota para quien mantenga la automatización

- `.github/FUNDING.yml` habilita el botón **Sponsor** en GitHub.
- `.github/workflows/sponsors.yml` ejecuta `.github/scripts/update-sponsors.mjs` cada día y bajo demanda (`workflow_dispatch`).
- Con el `GITHUB_TOKEN` predeterminado, el script obtiene los patrocinadores públicos básicos (`login`, avatar y perfil). Para agrupar por nivel se puede añadir un secret opcional `SPONSORS_TOKEN` con scope `read:user` de GitHub Sponsors; sin ese secret el script funciona igualmente y nunca expone patrocinios privados.
