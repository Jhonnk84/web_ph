/* ==========================================================================
   registro.js — Registro de residentes con validación en tiempo real
   ========================================================================== */

(() => {
  UI.initCommon();
  if (UI.redirectIfLogged()) return;

  const form = document.getElementById('registroForm');
  const alertBox = document.getElementById('registroAlert');
  const fill = document.getElementById('strengthFill');
  const label = document.getElementById('strengthLabel');
  const rules = document.getElementById('strengthRules');
  const terminos = form.elements.terminos;
  const terminosError = document.getElementById('terminosError');

  /* ------------------------------------------ indicador de fortaleza clave */
  const renderStrength = (value) => {
    const { checks, label: text, color, pct } = UI.passwordScore(value);
    fill.style.width = `${value ? pct : 0}%`;
    fill.style.background = color;
    label.textContent = value ? `Seguridad: ${text}` : 'Seguridad: sin evaluar';
    rules.querySelectorAll('li').forEach((li) => li.classList.toggle('ok', !!checks[li.dataset.rule]));
  };
  form.elements.password.addEventListener('input', (e) => renderStrength(e.target.value));

  /* ----------------------------------------------------------- validación */
  const validator = UI.createValidator(form, {
    nombre: (v) => {
      const value = v.trim();
      if (!value) return 'El nombre completo es obligatorio.';
      if (value.length < 6) return 'Escribe tu nombre completo (mínimo 6 caracteres).';
      if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' ]+$/.test(value)) return 'El nombre solo admite letras y espacios.';
      if (value.split(/\s+/).length < 2) return 'Incluye nombre y apellido.';
      return '';
    },
    email: (v) => {
      const value = v.trim();
      if (!value) return 'El correo electrónico es obligatorio.';
      if (!UI.EMAIL_RE.test(value)) return 'Formato de correo inválido (ejemplo: nombre@dominio.com).';
      if (DB.getUsers().some((u) => DB.norm(u.email) === DB.norm(value))) return 'Este correo ya está registrado.';
      return '';
    },
    usuario: (v) => {
      const value = v.trim();
      if (!value) return 'El usuario es obligatorio.';
      if (!/^[a-zA-Z0-9._]{4,16}$/.test(value)) return 'Entre 4 y 16 caracteres: letras, números, punto o guion bajo.';
      if (DB.getUsers().some((u) => DB.norm(u.usuario) === DB.norm(value))) return 'Este usuario ya está en uso.';
      return '';
    },
    apto: (v) => (v.trim() ? '' : 'Indica tu torre y apartamento.'),
    telefono: (v) => {
      const value = v.trim();
      if (!value) return 'El teléfono es obligatorio.';
      if (!/^\d{7,10}$/.test(value)) return 'Ingresa entre 7 y 10 dígitos, sin espacios.';
      return '';
    },
    password: (v) => {
      if (!v) return 'La contraseña es obligatoria.';
      const { checks } = UI.passwordScore(v);
      if (!checks.length) return 'Debe tener al menos 8 caracteres.';
      if (!checks.upper || !checks.lower) return 'Debe combinar mayúsculas y minúsculas.';
      if (!checks.number) return 'Debe incluir al menos un número.';
      if (!checks.symbol) return 'Debe incluir al menos un símbolo.';
      return '';
    },
    password2: (v, f) => {
      if (!v) return 'Confirma la contraseña.';
      if (v !== f.elements.password.value) return 'Las contraseñas no coinciden.';
      return '';
    },
    pregunta: (v) => (v ? '' : 'Selecciona una pregunta de seguridad.'),
    respuesta: (v) => (v.trim().length >= 3 ? '' : 'La respuesta debe tener al menos 3 caracteres.')
  });

  // Revalidar la confirmación cuando cambia la contraseña principal
  form.elements.password.addEventListener('input', () => {
    if (form.elements.password2.dataset.touched) validator.validateField('password2');
  });

  terminos.addEventListener('change', () => {
    terminosError.textContent = terminos.checked ? '' : 'Debes aceptar los términos.';
  });

  /* -------------------------------------------------------------- submit */
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const validos = validator.validateAll();
    terminosError.textContent = terminos.checked ? '' : 'Debes aceptar los términos.';

    if (!validos || !terminos.checked) {
      UI.showAlert(alertBox, 'Corrige los errores señalados para continuar.', 'err');
      form.querySelector('.is-invalid .input, .is-invalid .select')?.focus();
      return;
    }

    const result = DB.createUser({
      nombre: form.elements.nombre.value,
      email: form.elements.email.value,
      usuario: form.elements.usuario.value,
      password: form.elements.password.value,
      apto: form.elements.apto.value,
      telefono: form.elements.telefono.value,
      pregunta: form.elements.pregunta.value,
      respuesta: form.elements.respuesta.value,
      rol: 'residente'
    });

    if (!result.ok) {
      UI.showAlert(alertBox, result.message, 'err');
      if (result.field) UI.setFieldState(form.elements[result.field], result.message);
      return;
    }

    DB.logAccess({ usuario: result.user.usuario, resultado: 'registro', detalle: 'Cuenta creada' });
    UI.showAlert(alertBox, 'Cuenta creada con éxito. Redirigiendo al login...', 'ok');
    UI.toast('Registro exitoso', 'ok');
    form.reset();
    renderStrength('');
    setTimeout(() => { window.location.href = 'login.html?motivo=registro'; }, 1200);
  });
})();
