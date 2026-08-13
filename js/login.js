/* ==========================================================================
   login.js — Autenticación, bloqueo temporal y redirección por rol
   ========================================================================== */

(() => {
  UI.initCommon();
  if (UI.redirectIfLogged()) return;

  const form = document.getElementById('loginForm');
  const alertBox = document.getElementById('loginAlert');
  const submit = document.getElementById('loginSubmit');
  const identificador = form.elements.identificador;
  let lockTimer = null;

  /* --------------------------------------------- mensajes según el motivo */
  const motivo = new URLSearchParams(location.search).get('motivo');
  const mensajes = {
    registro: ['Cuenta creada correctamente. Ya puedes iniciar sesión.', 'ok'],
    salir: ['Sesión cerrada. ¡Hasta pronto!', 'info'],
    sesion: ['Tu sesión expiró o no has iniciado sesión.', 'info'],
    password: ['Contraseña actualizada. Inicia sesión con la nueva contraseña.', 'ok']
  };
  if (motivo && mensajes[motivo]) UI.showAlert(alertBox, mensajes[motivo][0], mensajes[motivo][1]);

  /* --------------------------------------------------- validación en vivo */
  const validator = UI.createValidator(form, {
    identificador: (v) => {
      if (!v.trim()) return 'Ingresa tu usuario o correo electrónico.';
      if (v.includes('@') && !UI.EMAIL_RE.test(v.trim())) return 'El formato del correo no es válido.';
      return '';
    },
    password: (v) => (v ? '' : 'Ingresa tu contraseña.')
  });

  /* ------------------------------------------------------ bloqueo temporal */
  const renderLock = () => {
    const lock = DB.getLock(identificador.value);
    clearInterval(lockTimer);
    if (!lock.locked) {
      submit.disabled = false;
      submit.textContent = 'Ingresar';
      return false;
    }
    submit.disabled = true;
    const tick = () => {
      const current = DB.getLock(identificador.value);
      if (!current.locked) {
        clearInterval(lockTimer);
        submit.disabled = false;
        submit.textContent = 'Ingresar';
        UI.showAlert(alertBox, 'Ya puedes intentar de nuevo.', 'info');
        return;
      }
      submit.textContent = `Bloqueado (${current.remaining}s)`;
      UI.showAlert(alertBox, `Demasiados intentos fallidos. Espera ${current.remaining} segundos antes de volver a intentar.`, 'err');
    };
    tick();
    lockTimer = setInterval(tick, 1000);
    return true;
  };

  identificador.addEventListener('blur', renderLock);
  renderLock();

  /* ------------------------------------------------------------ submit */
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validator.validateAll()) {
      UI.showAlert(alertBox, 'Revisa los campos marcados en rojo.', 'err');
      return;
    }

    const id = identificador.value.trim();
    const password = form.elements.password.value;

    if (renderLock()) return;

    const user = DB.findUser(id);
    if (!user || !DB.checkPassword(user, password)) {
      const lock = DB.registerFailedAttempt(id);
      DB.logAccess({ usuario: id, resultado: 'fallido', detalle: user ? 'Contraseña incorrecta' : 'Usuario inexistente' });
      const restantes = DB.MAX_ATTEMPTS - lock.attempts;
      if (lock.locked) {
        renderLock();
      } else {
        UI.showAlert(alertBox, `Credenciales incorrectas. Te quedan ${restantes} intento(s) antes del bloqueo temporal.`, 'err');
      }
      UI.setFieldState(form.elements.password, 'Usuario o contraseña incorrectos.');
      form.elements.password.select();
      return;
    }

    DB.clearLock(id);
    DB.startSession(user, form.elements.recordar.checked);
    DB.logAccess({ usuario: user.usuario, resultado: 'exitoso', detalle: `Rol ${user.rol}` });
    UI.showAlert(alertBox, `¡Bienvenido, ${user.nombre.split(' ')[0]}! Redirigiendo a tu panel...`, 'ok');
    submit.disabled = true;
    submit.textContent = 'Ingresando...';

    setTimeout(() => {
      window.location.href = user.rol === 'admin' ? 'admin.html' : 'dashboard.html';
    }, 700);
  });

  /* -------------------------------------------------- restaurar datos demo */
  document.getElementById('resetDemo').addEventListener('click', () => {
    if (!confirm('Se borrarán los usuarios y registros creados y se restaurarán los datos de demostración. ¿Continuar?')) return;
    DB.resetDemo();
    UI.toast('Datos de demostración restaurados.', 'ok');
    UI.showAlert(alertBox, 'Base local reiniciada. Usa admin / Admin123* o residente / Residente123*.', 'info');
  });
})();
