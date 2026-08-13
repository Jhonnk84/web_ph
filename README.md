# PH La Milagrosa — Portal web con módulo de autenticación

Proyecto web académico para la unidad residencial **PH La Milagrosa**. Incluye sitio público,
registro y login funcionales, recuperación de contraseña, dashboards diferenciados por rol y
módulos internos de la copropiedad.

Desarrollado con **HTML5, CSS3 y JavaScript puro (ES6)**, sin dependencias ni proceso de build.
La persistencia se realiza en `localStorage`.

## Cuentas de demostración

| Rol | Usuario | Contraseña | Respuesta de seguridad |
|-----|---------|------------|------------------------|
| Administrador | `admin` | `Admin123*` | `luna` |
| Residente | `residente` | `Residente123*` | `rocky` |

También puedes crear cuentas nuevas desde `registro.html` (se crean con rol Residente).

## Estructura

```
web_ph/
├── index.html          Landing pública de la copropiedad
├── login.html          Inicio de sesión
├── registro.html       Registro de residentes
├── recuperar.html      Recuperación de contraseña en 3 pasos
├── dashboard.html      Panel del residente
├── admin.html          Panel de administración
├── css/styles.css      Sistema de diseño (variables, modo oscuro, responsive)
└── js/
    ├── store.js        Capa de datos: usuarios, sesión, hash, colecciones y semilla demo
    ├── ui.js           Utilidades: tema, toasts, validaciones, guardas de ruta, formatos
    ├── login.js        Login, bloqueo temporal y redirección por rol
    ├── registro.js     Registro con validación en tiempo real y fortaleza de contraseña
    ├── recuperar.js    Flujo de recuperación con pregunta de seguridad
    ├── dashboard.js    Lógica del panel del residente
    └── admin.js        Lógica del panel de administración
```

## Requerimientos mínimos cubiertos

**Registro**: nombre completo, correo, usuario, contraseña, confirmación, campos obligatorios,
validación de formato de correo, validación de complejidad de contraseña y verificación de
coincidencia entre contraseñas.

**Login**: usuario **o** correo, contraseña, validación de credenciales, mensajes de error y
éxito, botón para mostrar/ocultar contraseña, acceso a dashboard y cierre de sesión.

## Funcionalidades adicionales

1. **Roles de usuario y dashboards diferenciados** — el login redirige a `admin.html` o
   `dashboard.html` según el rol; las páginas están protegidas con guardas que devuelven al login
   si no hay sesión válida o el rol no corresponde.
2. **Indicador de seguridad de contraseña y validación en tiempo real** — barra de fortaleza y
   checklist de reglas; cada campo se valida al escribir y al perder el foco.
3. **Bloqueo temporal por intentos fallidos** — tras 4 intentos el acceso se bloquea 2 minutos con
   cuenta regresiva visible.
4. **Recuperación de contraseña** — flujo de 3 pasos con pregunta de seguridad y nueva contraseña.
5. **Recordar sesión** — sin marcar, la sesión expira en 8 horas; marcada, permanece activa.
6. **Modo oscuro persistente** — respeta la preferencia del sistema y guarda la elección.
7. **Historial de accesos / auditoría** — el residente ve sus accesos; el administrador ve todos
   los eventos (exitosos, fallidos, registros, cierres) con filtro.
8. **Perfil del usuario** — edición de datos y cambio de contraseña verificando la actual.

## Módulos internos

- **Residente**: resumen con indicadores, cartera y registro de pagos, reserva de zonas comunes
  con control de choques de horario, cartelera, PQRS con seguimiento, historial y perfil.
- **Administrador**: indicadores generales, gestión de usuarios (cambio de rol, reinicio de clave,
  eliminación), creación y control de cuotas, aprobación de reservas, publicación de anuncios,
  respuesta de PQRS y auditoría de accesos.

## Ejecución local

Abre `index.html` directamente en el navegador, o sirve la carpeta para un entorno más realista:

```bash
python -m http.server 5500
# luego visita http://localhost:5500
```

El login queda disponible en `http://localhost:5500/login.html`.

Para volver al estado inicial de datos usa el botón **Restaurar datos demo** en la página de login.

## Publicación

- **Netlify**: arrastra la carpeta del proyecto a *Deploy manually*. No requiere comando de build;
  el directorio de publicación es la raíz.
- **GitHub Pages**: sube el repositorio y activa Pages sobre la rama `main`, carpeta `/root`.
- **Vercel**: importa el repositorio como proyecto estático (*Other*, sin build command).

Enlace del login publicado: `https://<tu-dominio>/login.html`

## Nota de seguridad

El hash de contraseñas en `js/store.js` es **didáctico** (FNV-1a con sal fija) y los datos viven en
el navegador del usuario. En un entorno productivo la autenticación debe ejecutarse en el servidor
con `bcrypt`/`argon2`, HTTPS, tokens firmados y almacenamiento en base de datos.
