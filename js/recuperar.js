/* ==========================================================================
   recuperar.js — Recuperación de contraseña en tres pasos
   ========================================================================== */

(() => {
  UI.initCommon();

  const PREGUNTAS = {
    mascota: '¿Nombre de tu primera mascota?',
    ciudad: '¿Ciudad donde naciste?',
    colegio: '¿Nombre de tu colegio?'
  };

  const alertBox = document.getElementById('recuperarAlert');
  const hint = document.getElementById('stepHint');
  const step1 = document.getElementById('step1');
  const step2 = document.getElementById('step2');
  const step3 = document.getElementById('step3');
  const preguntaTexto = document.getElementById('preguntaTexto');
  const fill = document.getElementById('strengthFill');
  const label = document.getElementById('strengthLabel');
  const rules = document.getElementById('strengthRules');

  let target = null;
  let intentos = 0;

  const showStep = (step) => {
    [step1, step2, step3].forEach((f, i) => f.classList.toggle('hidden', i !== step - 1));
    hint.textContent = [
      'Ingresa tu usuario o correo para iniciar el proceso.',
      'Responde la pregunta de seguridad para verificar tu identidad.',
      'Define tu nueva contraseña.'
    ][step - 1];
  };

  /* ------------------------------------------------------------- paso 1 */
  const v1 = UI.createValidator(step1, {
    identificador: (v) => (v.trim() ? '' : 'Ingresa tu usuario o correo electrónico.')
  });

  step1.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!v1.validateAll()) return;
    const user = DB.findUser(step1.elements.identificador.value);
    if (!user) {
      UI.showAlert(alertBox, 'No encontramos una cuenta con esos datos.', 'err');
      return;
    }
    if (!user.respuestaHash) {
      UI.showAlert(alertBox, 'Esta cuenta no tiene pregunta de seguridad. Contacta a la administración.', 'err');
      return;
    }
    target = user;
    intentos = 0;
    preguntaTexto.textContent = `${PREGUNTAS[user.pregunta] || 'Pregunta de seguridad'} (cuenta: ${user.usuario})`;
    UI.showAlert(alertBox, 'Cuenta encontrada. Verifica tu identidad.', 'ok');
    showStep(2);
    step2.elements.respuesta.focus();
  });

  /* ------------------------------------------------------------- paso 2 */
  const v2 = UI.createValidator(step2, {
    respuesta: (v) => (v.trim() ? '' : 'Escribe tu respuesta de seguridad.')
  });

  step2.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!v2.validateAll() || !target) return;
    if (!DB.checkAnswer(target, step2.elements.respuesta.value)) {
      intentos += 1;
      DB.logAccess({ usuario: target.usuario, resultado: 'fallido', detalle: 'Respuesta de seguridad incorrecta' });
      if (intentos >= 3) {
        UI.showAlert(alertBox, 'Demasiados intentos. Reinicia el proceso o contacta a la administración.', 'err');
        target = null;
        step2.reset();
        showStep(1);
        return;
      }
      UI.setFieldState(step2.elements.respuesta, 'La respuesta no coincide.');
      UI.showAlert(alertBox, `Respuesta incorrecta. Intento ${intentos} de 3.`, 'err');
      return;
    }
    UI.showAlert(alertBox, 'Identidad verificada. Crea tu nueva contraseña.', 'ok');
    showStep(3);
    step3.elements.nueva.focus();
  });

  step2.querySelector('[data-restart]').addEventListener('click', () => {
    target = null;
    step1.reset();
    step2.reset();
    UI.showAlert(alertBox, '', 'info');
    alertBox.classList.add('hidden');
    showStep(1);
  });

  /* ------------------------------------------------------------- paso 3 */
  const renderStrength = (value) => {
    const { checks, label: text, color, pct } = UI.passwordScore(value);
    fill.style.width = `${value ? pct : 0}%`;
    fill.style.background = color;
    label.textContent = value ? `Seguridad: ${text}` : 'Seguridad: sin evaluar';
    rules.querySelectorAll('li').forEach((li) => li.classList.toggle('ok', !!checks[li.dataset.rule]));
  };
  step3.elements.nueva.addEventListener('input', (e) => renderStrength(e.target.value));

  const v3 = UI.createValidator(step3, {
    nueva: (v) => {
      if (!v) return 'La contraseña es obligatoria.';
      const { checks } = UI.passwordScore(v);
      if (!checks.length) return 'Debe tener al menos 8 caracteres.';
      if (!checks.upper || !checks.lower) return 'Debe combinar mayúsculas y minúsculas.';
      if (!checks.number) return 'Debe incluir al menos un número.';
      if (!checks.symbol) return 'Debe incluir al menos un símbolo.';
      return '';
    },
    nueva2: (v, f) => {
      if (!v) return 'Confirma la nueva contraseña.';
      if (v !== f.elements.nueva.value) return 'Las contraseñas no coinciden.';
      return '';
    }
  });

  step3.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!v3.validateAll() || !target) return;
    if (DB.checkPassword(target, step3.elements.nueva.value)) {
      UI.setFieldState(step3.elements.nueva, 'La nueva contraseña no puede ser igual a la anterior.');
      return;
    }
    DB.setPassword(target.id, step3.elements.nueva.value);
    DB.clearLock(target.usuario);
    DB.logAccess({ usuario: target.usuario, resultado: 'recuperacion', detalle: 'Contraseña restablecida' });
    UI.toast('Contraseña actualizada', 'ok');
    window.location.href = 'login.html?motivo=password';
  });

  showStep(1);
})();
