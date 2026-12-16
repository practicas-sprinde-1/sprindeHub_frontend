# Sprinde Hub — Frontend

Sprinde Hub centraliza la información de clientes, proyectos y dispositivos. Cada ficha de proyecto reúne sus entornos, repositorios, servicios, dominios, enlaces de documentación, comandos y notas. La aplicación también permite gestionar el acceso de usuarios y consultar los registros de actividad.

## Arquitectura

**HTML, CSS y módulos JavaScript nativos.** El navegador carga las páginas y los módulos de `js/pages/` sin compilación previa. Los módulos de `js/api/` usan `fetch`. El [cliente HTTP](js/api/methods.js) gestiona los tokens de las peticiones protegidas y [response-error.js](js/api/response-error.js) convierte los errores de la API en mensajes para la interfaz.

La API REST de Sprinde Hub se ejecuta por separado. Está implementada con FastAPI en el repositorio `BACKEND/api_hub`.

## Requisitos y arranque local

Para desarrollo, usa un navegador compatible con módulos ES y **Visual Studio Code** con **Live Server** instalado.

1. Abre la carpeta `FRONTEND` en Visual Studio Code y pulsa **Go Live** en Live Server. Sirve esa carpeta como raíz para que funcionen `/index.html`, `/pages/`, `/js/` y `/css/`.
2. Para conectar con la API de Sprinde Hub, tenla en ejecución. Con la dirección configurada en este repositorio, `http://127.0.0.1:8000/health` debe devolver `{"status":"ok"}`.
3. En el origen que abre Live Server, accede a `/pages/login.html` e inicia sesión con el correo y la contraseña de una cuenta activa de la API. Al entrar se abre el listado de proyectos en `/index.html`.

### URL de la API y CORS

La dirección que usa el navegador se define en [js/api/config.js](js/api/config.js).

```js
export const API_BASE_URL = "http://127.0.0.1:8000/api/v1";
```

Si la API usa otra dirección, ajusta `API_BASE_URL` con su prefijo `/api/v1`. Cuando el frontend y la API tienen orígenes distintos, el backend debe permitir el origen exacto del frontend en `CORS_ORIGINS`. Para servir el frontend en `http://127.0.0.1:5500`, el ajuste en el `.env` de la API es el siguiente.

```dotenv
CORS_ORIGINS=["http://127.0.0.1:5500"]
```

La API lee este ajuste al arrancar. Si cambia el esquema, el host o el puerto del frontend, incluye el origen resultante en la lista.

## Pantallas principales

| Pantalla | Ruta | Funciones |
| --- | --- | --- |
| Proyectos | `/index.html`, `/pages/project.html?id=<id>` | Listado con búsqueda y paginación. Vistas de activos, archivados y favoritos. La ficha agrupa los recursos del proyecto y permite copiar comandos al portapapeles. |
| Alta de proyecto | `/pages/new-project.html` | `ADMIN` y `USER` pueden guardar el proyecto y sus recursos en una sola solicitud. Solo `ADMIN` puede crear un cliente en ese mismo paso. |
| Clientes | `/pages/clients.html`, `/pages/client.html?id=<id>` | Listado con búsqueda, paginación y vistas de activos, archivados y favoritos. La ficha muestra CIF, teléfono, estado y listas paginadas de proyectos y dispositivos asociados. |
| Alta de cliente | `/pages/new-client.html` | Formulario de alta de clientes para `ADMIN`. El botón **Nuevo cliente** del listado abre un diálogo de alta. |
| Dispositivos | `/pages/tags.html` | Inventario por cliente con tipo, marca, modelo, MAC e IP. Incluye búsqueda y paginación. `ADMIN` y `USER` disponen de alta, edición y borrado según su acceso al cliente. |
| Usuarios | `/pages/users.html` | Gestión de cuentas, roles, estado y asignación de clientes por un administrador. |
| Registros | `/pages/logs.html` | Historial de actividad para administradores, con filtros por fecha, acción, usuario y entidad. Incluye enlaces a las fichas de clientes o proyectos cuando están disponibles. |
| Perfil | `/pages/profile.html` | Datos de la cuenta, clientes asociados y edición del perfil y de la contraseña. |

El selector de tema claro y oscuro guarda la preferencia del navegador en `localStorage`. Los favoritos de proyectos y clientes se guardan por usuario. El listado de favoritos aplica los permisos de acceso vigentes.

### Alta de clientes y proyectos

En **Nuevo proyecto**, `ADMIN` puede introducir los datos de un cliente nuevo o pulsar **Usar cliente existente**. Con `USER`, el formulario muestra directamente el selector de clientes activos asignados. El botón de guardar se habilita al elegir uno.

- **Cliente.** El nombre y el teléfono son obligatorios. El CIF es opcional.
- **Proyecto.** El nombre es obligatorio y la descripción es opcional. Cada servicio necesita un nombre. Las URL de los recursos deben ser direcciones completas que empiecen por `http://` o `https://`.

Si la API devuelve un error de validación (`422`), los formularios que usan [field-errors.js](js/components/field-errors.js) muestran el mensaje junto al campo correspondiente y llevan el foco al primer campo con error. Si algún error no corresponde a un campo visible, aparece también un aviso general.

### Archivar, reactivar y borrar

- Al editar un cliente o proyecto, cambia **Estado** a **Inactivo** para archivarlo o a **Activo** para reactivarlo. Guarda el cambio para que la ficha aparezca en la vista correspondiente del listado.
- Para crear o editar un dispositivo necesitas un cliente activo y debes indicar el tipo, la marca y el modelo. La MAC y la IP son opcionales. Los dispositivos de clientes archivados siguen visibles en el inventario.
- Al borrar un proyecto se borran sus recursos. Al borrar un cliente se borran sus dispositivos y sus proyectos quedan sin cliente asignado.

### Historial de actividad

La columna y el filtro **Usuario** usan el nombre guardado al registrar la acción, que se conserva cuando se renombra o se elimina la cuenta. La tabla indica **Entidad eliminada** cuando el recurso del registro ya no existe.

Las fechas se muestran y se filtran en la zona horaria del navegador. El intervalo incluye todo el día de la fecha de fin. Al volver a **Registros** desde el historial del navegador, la tabla vuelve a consultar los datos.

## Acceso y sesión

| Rol | Acceso |
| --- | --- |
| `ADMIN` | Accede a todos los clientes. Puede dar de alta clientes, administrar usuarios y sus asignaciones y consultar los registros. |
| `USER` | Puede editar, archivar, reactivar y borrar clientes asignados, así como gestionar sus proyectos y dispositivos. Para crear un proyecto debe seleccionar un cliente activo asignado. |
| `GUEST` | Consulta los clientes asignados y sus recursos. Puede marcar favoritos y descargar copias de los clientes a los que tiene acceso. |

En **Usuarios**, `ADMIN` da de alta las cuentas con `GUEST` como rol preseleccionado. La API exige conservar al menos un administrador activo. La página `/pages/register.html` redirige al inicio de sesión porque `REGISTRATION_DISABLED` está activado. El endpoint `POST /api/v1/auth/register` exige permisos de administrador. [Configuración del formulario de registro](js/pages/register.js)

El inicio de sesión guarda los tokens JWT de acceso y renovación en `sessionStorage`. Las peticiones protegidas envían `Authorization: Bearer`. Ante un `401`, el cliente HTTP intenta renovar el acceso si dispone de un token de renovación. Si lo consigue, reintenta la petición una vez. Si falta el token de renovación, la API lo rechaza o el reintento devuelve otro `401`, se vuelve a la pantalla de acceso. La API aplica los permisos de cada operación y comprueba el acceso al cliente al consultar o modificar sus recursos.

**Salir** borra los tokens y el perfil de la sesión. Al recuperar una página protegida desde la caché del historial, la cabecera comprueba la sesión y actualiza el nombre de usuario. Si cambia la cuenta o su rol, la página se recarga. Los listados y fichas de clientes y proyectos, y el listado de dispositivos, vuelven a consultar sus datos antes de mostrarlos.

## Copias y restauración por cliente

- **Descargar JSON** y **Descargar CSV** exportan la ficha, los dispositivos, los proyectos y sus recursos. Los tres roles pueden descargar copias de los clientes a los que tienen acceso.
- **Importar copia** está disponible en la ficha para `ADMIN` y `USER` con acceso al cliente. Actualiza los datos y el estado del cliente, sustituye sus dispositivos y reemplaza los recursos de los proyectos incluidos por los de la copia.
- **Crear cliente desde copia** está disponible en el listado **Clientes** para `ADMIN`.

La importación admite archivos JSON y CSV. La API rechaza las copias con nombres de proyecto, direcciones MAC o IP repetidos. Crea o actualiza los proyectos según su nombre. Si un proyecto de la copia ya pertenece a otro cliente, se rechaza la importación. Si coincide con un proyecto sin cliente asignado, un `ADMIN` debe confirmar la vinculación.

## Estructura del proyecto

```text
index.html          Punto de entrada y listado de proyectos
pages/              Páginas HTML de la aplicación
css/
  base/             Variables, estilos globales y reset
  components/       Estilos de componentes reutilizables
  pages/            Estilos específicos de pantallas
js/
  api/              Configuración, cliente HTTP y módulos por recurso
  pages/            Lógica de cada pantalla y del listado inicial
  components/       Cabecera, tablas, paginación y componentes compartidos
  features/         Formularios, diálogos y flujo de copias de clientes
  utils/            Funciones de renderizado, permisos de edición y errores HTTP
jsconfig.json       Comprobación de JavaScript con checkJs
```

## Endpoints que consume el frontend

Las rutas de esta tabla son relativas al prefijo `/api/v1`. Los módulos de integración están en [js/api/](js/api/).

| Uso | Peticiones principales |
| --- | --- |
| Sesión | `POST /auth/login`, `POST /auth/refresh` |
| Perfil | `GET /users/me`, `PATCH /users/me`, `PATCH /users/me/password` |
| Proyectos | `GET /projects`, `GET /projects/{project_id}`, `POST /projects/create-completed-project` |
| Ficha de cliente | `GET /clients/{client_id}`, `GET /projects/client/{client_id}`, `GET /tags/client/{client_id}` |
| Clientes y dispositivos | `GET /clients`, `GET /clients/light`, `POST /clients`, `GET /tags` |
| Favoritos | `GET /clients/favorites`, `GET /projects/favorites` |
| Archivo y reactivación | `PATCH /clients/{client_id}/archive`, `PATCH /clients/{client_id}/restore`, `PATCH /projects/{project_id}/archive`, `PATCH /projects/{project_id}/restore` |
| Copias | `GET /clients/{client_id}/backup?format=json` (también admite `format=csv`), `POST /clients/{client_id}/backup/import`, `POST /clients/backup/import` |
| Usuarios y asignaciones | `GET /admin/users`, `POST /admin/users`, `PATCH /admin/users/{user_id}`, `DELETE /admin/users/{user_id}`, `GET /admin/user-clients/{user_id}` |
| Registros | `GET /admin/logs/page`, `GET /admin/logs/authors` |

Los listados paginados usan `limit` y `offset`. Los que ofrecen búsqueda envían `search` cuando hay texto. Con la API local en ejecución, puedes consultar los parámetros y modelos de respuesta. [Documentación interactiva de la API](http://127.0.0.1:8000/docs)

## Verificación local

[jsconfig.json](jsconfig.json) habilita `checkJs` para los módulos JavaScript en el editor. La prueba funcional se realiza manualmente en el navegador con la API en ejecución.

1. Inicia sesión y comprueba que se abre **Proyectos** y que puedes navegar a **Clientes** y **Dispositivos**.
2. En la ficha de un cliente con proyectos y dispositivos, comprueba que ambas listas se cargan y que puedes avanzar si hay más registros. Descarga una copia **JSON** o **CSV** desde la ficha.
3. Con `ADMIN`, abre **Usuarios** y **Registros** y prueba la búsqueda y los filtros de usuario y fecha. En **Nuevo proyecto**, comprueba que puedes elegir entre un cliente nuevo y uno existente.
4. Con `USER`, comprueba que **Nuevo proyecto** solo ofrece clientes activos asignados. Con `GUEST`, abre un cliente asignado y comprueba que las fichas de clientes y proyectos no ofrecen edición ni borrado.
5. Abre una ficha y vuelve atrás desde el navegador para comprobar que se actualiza el listado. Después pulsa **Salir** y vuelve atrás para comprobar que se vuelve a pedir el acceso.

### Diagnóstico de acceso

| Síntoma | Qué revisar |
| --- | --- |
| El formulario indica «No se ha podido conectar con el servidor» | Comprueba `/health`, la URL de `API_BASE_URL` y que `CORS_ORIGINS` incluya el origen que muestra Live Server. |
| Error `404` para `/pages/login.html` al navegar | Comprueba que Live Server sirve la carpeta `FRONTEND` como raíz. |
| Aparece **Reintentar** al comprobar la sesión, recuperar una página o cargar los clientes existentes | Comprueba la conexión con la API y pulsa **Reintentar**. |
| **Nuevo proyecto** indica «No tienes clientes asignados para crear un proyecto» | Comprueba con un administrador que la cuenta `USER` tenga asignado al menos un cliente activo. Después pulsa **Reintentar**. |
| Una ficha devuelve `403` | Comprueba que la cuenta esté activa y, para `USER` y `GUEST`, que tenga asignado el cliente correspondiente. |
| La ficha del cliente o proyecto indica que ya no está disponible | Comprueba que el enlace lleve un `?id=` válido y que la ficha siga existiendo. |
