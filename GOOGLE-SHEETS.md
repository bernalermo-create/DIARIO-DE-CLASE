# Sincronizar Diario de Clase Azul con Google Sheets

Azul mantiene los registros en el navegador. El primer enlace se confirma en
**Configuración → Google Sheets**. Usa el permiso
[`drive.file`](https://developers.google.com/workspace/sheets/api/scopes)
para trabajar únicamente con archivos seleccionados en Google Picker.

## Configuración inicial

En un proyecto de Google Cloud de la cuenta que va a autorizar la conexión:

1. Habilita **Google Picker API** y **Google Sheets API**.
2. Configura la pantalla de consentimiento y añade el permiso
   `https://www.googleapis.com/auth/drive.file`. Si el proyecto está en
   pruebas, agrega como usuario de prueba la cuenta que abrirá la copia.
3. Crea un cliente OAuth **Aplicación web**. Agrega
   `https://bernalermo-create.github.io` a los orígenes autorizados de
   JavaScript. Si vas a probar por localhost, registra también su origen
   exacto, incluido el puerto.
4. Crea una clave de navegador para Picker. Restringe su uso a
   **Google Picker API** y, en la lista de sitios web, incluye
   `https://docs.google.com/*` además del sitio del Diario. Si usas la
   vista previa, registra `http://localhost:8765/*` en la clave.
   Anota el número de proyecto, el ID del cliente web y la clave de navegador. En Azul, ingrésalos en
   **Google Sheets → Configurar acceso de Google**. El cliente web no
   requiere que pegues un secreto de OAuth.

[Configuración oficial de Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker)

## Probar con una copia del archivo anterior

1. En Google Sheets, abre la hoja anterior y usa **Archivo → Hacer una
   copia**. Nómbrala de manera que puedas distinguirla al seleccionarla.
   Guarda también un JSON desde el Diario que contiene los registros actuales.
2. Abre Azul en un perfil de navegador dedicado a la prueba. Autoriza a
   Google y selecciona la **copia**. En **Revisar sincronización** comprueba
   el nombre del archivo y el resumen antes de confirmar.
3. Verifica que los grupos, clases, horarios y estudiantes coincidan con la
   copia. Crea una clase ficticia y sincroniza. Revisa una vez más.
   En la segunda revisión, esa clase ya no se debe contar como pendiente
   de enviar o de recibir.
4. Tras validar la copia, vuelve al perfil habitual del Diario. Selecciona
   el archivo original y revisa el resumen antes de confirmar el primer
   enlace. Los registros creados en el perfil de prueba quedan separados.

## Cómo se conservan los registros

- La primera sincronización lee las pestañas anteriores que estén presentes.
  Las pestañas con registros deben tener la columna `ID`. Azul usa esos
  identificadores para prevenir duplicados y conserva las pestañas anteriores.
- La sincronización escribe exclusivamente en **Diario Azul
  (sincronización)**, dentro del mismo archivo. Después del primer enlace,
  esa pestaña es la fuente remota de Azul. Registra las clases desde el
  Diario y evita editar manualmente esa pestaña.
- Si dos cambios del mismo registro son incompatibles o si una escritura
  concurrente gana la operación, vuelve a revisar antes de confirmar. Los
  respaldos JSON siguen disponibles.

## Sincronización automática

1. Completa primero una sincronización manual en cada navegador para
   confirmar la hoja y revisar los registros.
2. En **Configuración → Google Sheets**, activa **Sincronizar automáticamente
   al guardar clases y al volver al Diario**. El ajuste se guarda para la
   hoja vinculada en ese navegador.
3. Si aparece **Autorizar Google** al abrir una sesión nueva o al caducar el
   acceso, pulsa el botón. Mientras la autorización siga vigente, Azul
   sincroniza al guardar una clase, al abrir o volver al Diario y al recuperar
   la conexión a internet.

Las eliminaciones y los conflictos requieren revisión manual. Si estás
probando este modo, actívalo primero en la vista previa con la copia del
archivo y comprueba que la clase ficticia llegue una sola vez a la copia.
