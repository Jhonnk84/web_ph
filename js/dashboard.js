/* ==========================================================================
   dashboard.js — Panel del residente
   ========================================================================== */

(() => {
  UI.initCommon();
  const user = UI.requireSession('residente');
  if (!user) return;

  UI.initTabs();

  const $ = (id) => document.getElementById(id);
  const estadoBadge = (estado) => {
    const map = {
      pagado: 'badge--ok', aprobada: 'badge--ok', cerrada: 'badge--ok',
      pendiente: 'badge--warn', abierta: 'badge--warn', 'en trámite': 'badge--info',
      vencido: 'badge--err', rechazada: 'badge--err'
    };
    return `<span class="badge ${map[estado] || ''}">${UI.escapeHtml(estado)}</span>`;
  };

  /* ------------------------------------------------------------- cabecera */
  $('userAvatar').textContent = UI.initials(user.nombre);
  $('userMeta').textContent = `${user.nombre} · ${user.apto || 'Sin apartamento asignado'}`;
  $('welcome').textContent = `Hola, ${user.nombre.split(' ')[0]}`;
  $('welcomeSub').textContent = `${user.apto || 'Residente'} · último ingreso ${UI.dateTime(DB.getSession().inicio)}`;

  /* -------------------------------------------------------------- resumen */
  const misPagos = () => DB.pagos.all().filter((p) => p.userId === user.id);
  const misReservas = () => DB.reservas.all().filter((r) => r.userId === user.id);
  const misPqrs = () => DB.pqrs.all().filter((q) => q.userId === user.id);

  const renderResumen = () => {
    const pagos = misPagos();
    const pendientes = pagos.filter((p) => p.estado !== 'pagado');
    const saldo = pendientes.reduce((acc, p) => acc + Number(p.valor), 0);

    $('kpis').innerHTML = [
      { value: UI.money(saldo), label: 'Saldo pendiente' },
      { value: pendientes.length, label: 'Cuotas por pagar' },
      { value: misReservas().length, label: 'Reservas registradas' },
      { value: misPqrs().filter((q) => q.estado !== 'cerrada').length, label: 'PQRS abiertas' }
    ].map((k) => `
      <div class="card"><div class="kpi"><div>
        <div class="kpi__value">${k.value}</div>
        <div class="kpi__label">${k.label}</div>
      </div></div></div>`).join('');

    const proximo = pendientes.sort((a, b) => a.vence.localeCompare(b.vence))[0];
    $('proximoPago').innerHTML = proximo
      ? `<p style="margin:0 0 .4rem;"><strong>${UI.escapeHtml(proximo.concepto)}</strong></p>
         <p style="margin:0 0 .4rem;">Valor: <strong>${UI.money(proximo.valor)}</strong></p>
         <p style="margin:0 0 .6rem;">Vence: ${UI.dateOnly(proximo.vence)}</p>
         ${estadoBadge(proximo.estado)}`
      : '<p style="margin:0;">Estás al día con la administración. ¡Gracias!</p>';

    const anuncio = DB.anuncios.all()[0];
    $('ultimoAnuncio').innerHTML = anuncio
      ? `<p style="margin:0 0 .3rem;"><strong>${UI.escapeHtml(anuncio.titulo)}</strong></p>
         <p style="margin:0 0 .5rem;">${UI.escapeHtml(anuncio.cuerpo)}</p>
         <span class="badge badge--info">${UI.escapeHtml(anuncio.tipo)}</span>`
      : '<p style="margin:0;">No hay anuncios publicados.</p>';
  };

  /* --------------------------------------------------------------- cartera */
  const renderPagos = () => {
    const pagos = misPagos();
    const saldo = pagos.filter((p) => p.estado !== 'pagado').reduce((a, p) => a + Number(p.valor), 0);
    $('saldoBadge').textContent = `Saldo: ${UI.money(saldo)}`;
    $('pagosBody').innerHTML = pagos.length ? pagos.map((p) => `
      <tr>
        <td>${UI.escapeHtml(p.concepto)}</td>
        <td>${UI.money(p.valor)}</td>
        <td>${UI.dateOnly(p.vence)}</td>
        <td>${estadoBadge(p.estado)}</td>
        <td>${p.estado === 'pagado' ? '' : `<button class="btn btn--soft btn--sm" data-pagar="${p.id}">Registrar pago</button>`}</td>
      </tr>`).join('') : '<tr><td colspan="5">No hay movimientos registrados.</td></tr>';

    $('pagosBody').querySelectorAll('[data-pagar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        DB.pagos.update(btn.dataset.pagar, { estado: 'pagado', pagadoEl: new Date().toISOString() });
        UI.toast('Pago registrado. La administración lo verificará.', 'ok');
        renderPagos();
        renderResumen();
      });
    });
  };

  /* -------------------------------------------------------------- reservas */
  const renderReservas = () => {
    const items = misReservas();
    $('reservasList').innerHTML = items.length ? items.map((r) => `
      <li class="list__item">
        <div>
          <h4>${UI.escapeHtml(r.zona)}</h4>
          <p>${UI.dateOnly(r.fecha)} · ${UI.escapeHtml(r.hora)}</p>
        </div>
        <div class="list__meta">${estadoBadge(r.estado)}<br />
          ${r.estado === 'pendiente' ? `<button class="btn btn--ghost btn--sm" data-cancelar="${r.id}" style="margin-top:.4rem;">Cancelar</button>` : ''}
        </div>
      </li>`).join('') : '<li class="list__item">Aún no tienes reservas.</li>';

    $('reservasList').querySelectorAll('[data-cancelar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        DB.reservas.remove(btn.dataset.cancelar);
        UI.toast('Reserva cancelada.', 'warn');
        renderReservas();
        renderResumen();
      });
    });
  };

  const reservaForm = $('reservaForm');
  const reservaValidator = UI.createValidator(reservaForm, {
    zona: (v) => (v ? '' : 'Selecciona la zona común.'),
    fecha: (v) => {
      if (!v) return 'Selecciona la fecha.';
      const hoy = new Date().toISOString().slice(0, 10);
      if (v < hoy) return 'La fecha no puede ser anterior a hoy.';
      return '';
    },
    hora: (v) => (v ? '' : 'Selecciona la hora.')
  });

  reservaForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!reservaValidator.validateAll()) return;
    const zona = reservaForm.elements.zona.value;
    const fecha = reservaForm.elements.fecha.value;
    const hora = reservaForm.elements.hora.value;

    const ocupada = DB.reservas.all().some((r) => r.zona === zona && r.fecha === fecha && r.hora === hora);
    if (ocupada) {
      UI.setFieldState(reservaForm.elements.hora, 'Esa zona ya está reservada en ese horario.');
      UI.toast('Horario no disponible.', 'err');
      return;
    }

    DB.reservas.add({ userId: user.id, apto: user.apto, zona, fecha, hora, estado: 'pendiente' });
    UI.toast('Reserva solicitada. Queda pendiente de aprobación.', 'ok');
    reservaForm.reset();
    reservaForm.querySelectorAll('.field').forEach((f) => f.classList.remove('is-valid', 'is-invalid'));
    renderReservas();
    renderResumen();
  });

  /* ------------------------------------------------------------- cartelera */
  const renderAnuncios = () => {
    const items = DB.anuncios.all();
    $('anunciosList').innerHTML = items.length ? items.map((a) => `
      <li class="list__item">
        <div>
          <h4>${UI.escapeHtml(a.titulo)}</h4>
          <p>${UI.escapeHtml(a.cuerpo)}</p>
        </div>
        <div class="list__meta">${estadoBadge(a.tipo)}<br />${UI.dateTime(a.creado)}</div>
      </li>`).join('') : '<li class="list__item">No hay anuncios publicados.</li>';
  };

  /* ------------------------------------------------------------------ PQRS */
  const renderPqrs = () => {
    const items = misPqrs();
    $('pqrsList').innerHTML = items.length ? items.map((q) => `
      <li class="list__item">
        <div>
          <h4>${UI.escapeHtml(q.asunto)}</h4>
          <p>${UI.escapeHtml(q.tipo)} · ${UI.escapeHtml(q.mensaje)}</p>
          ${q.respuesta ? `<p style="margin-top:.4rem;"><strong>Respuesta:</strong> ${UI.escapeHtml(q.respuesta)}</p>` : ''}
        </div>
        <div class="list__meta">${estadoBadge(q.estado)}<br />${UI.dateTime(q.creado)}</div>
      </li>`).join('') : '<li class="list__item">No has radicado PQRS.</li>';
  };

  const pqrsForm = $('pqrsForm');
  const pqrsValidator = UI.createValidator(pqrsForm, {
    tipo: (v) => (v ? '' : 'Selecciona el tipo de solicitud.'),
    asunto: (v) => (v.trim().length >= 5 ? '' : 'El asunto debe tener al menos 5 caracteres.'),
    mensaje: (v) => (v.trim().length >= 15 ? '' : 'Describe la situación con al menos 15 caracteres.')
  });

  pqrsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!pqrsValidator.validateAll()) return;
    DB.pqrs.add({
      userId: user.id, apto: user.apto,
      tipo: pqrsForm.elements.tipo.value,
      asunto: pqrsForm.elements.asunto.value.trim(),
      mensaje: pqrsForm.elements.mensaje.value.trim(),
      estado: 'abierta'
    });
    UI.toast('PQRS radicada correctamente.', 'ok');
    pqrsForm.reset();
    pqrsForm.querySelectorAll('.field').forEach((f) => f.classList.remove('is-valid', 'is-invalid'));
    renderPqrs();
    renderResumen();
  });

  /* -------------------------------------------------------------- historial */
  const renderHistorial = () => {
    const items = DB.getHistory(user.usuario);
    $('historialBody').innerHTML = items.length ? items.map((h) => `
      <tr>
        <td>${UI.dateTime(h.fecha)}</td>
        <td>${estadoBadge(h.resultado === 'exitoso' ? 'exitoso' : h.resultado)}</td>
        <td>${UI.escapeHtml(h.detalle)}</td>
        <td>${UI.escapeHtml(h.agente)}</td>
      </tr>`).join('') : '<tr><td colspan="4">Sin registros.</td></tr>';
  };

  /* ----------------------------------------------------------------- perfil */
  const perfilForm = $('perfilForm');
  perfilForm.elements.pNombre.value = user.nombre;
  perfilForm.elements.pEmail.value = user.email;
  perfilForm.elements.pApto.value = user.apto;
  perfilForm.elements.pTelefono.value = user.telefono;

  const perfilValidator = UI.createValidator(perfilForm, {
    pNombre: (v) => (v.trim().split(/\s+/).length >= 2 ? '' : 'Incluye nombre y apellido.'),
    pEmail: (v) => {
      if (!UI.EMAIL_RE.test(v.trim())) return 'Formato de correo inválido.';
      const other = DB.getUsers().find((u) => DB.norm(u.email) === DB.norm(v) && u.id !== user.id);
      return other ? 'Ese correo ya pertenece a otro usuario.' : '';
    },
    pApto: (v) => (v.trim() ? '' : 'Indica torre y apartamento.'),
    pTelefono: (v) => (/^\d{7,10}$/.test(v.trim()) ? '' : 'Ingresa entre 7 y 10 dígitos.')
  });

  perfilForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!perfilValidator.validateAll()) {
      UI.showAlert($('perfilAlert'), 'Corrige los campos marcados.', 'err');
      return;
    }
    DB.updateUser(user.id, {
      nombre: perfilForm.elements.pNombre.value.trim(),
      email: perfilForm.elements.pEmail.value.trim(),
      apto: perfilForm.elements.pApto.value.trim(),
      telefono: perfilForm.elements.pTelefono.value.trim()
    });
    UI.showAlert($('perfilAlert'), 'Datos actualizados correctamente.', 'ok');
    UI.toast('Perfil actualizado', 'ok');
    setTimeout(() => window.location.reload(), 900);
  });

  const passForm = $('passForm');
  const passValidator = UI.createValidator(passForm, {
    actual: (v) => (v ? '' : 'Ingresa tu contraseña actual.'),
    nueva: (v) => {
      if (!v) return 'Ingresa la nueva contraseña.';
      const { checks } = UI.passwordScore(v);
      if (!checks.length) return 'Debe tener al menos 8 caracteres.';
      if (!checks.upper || !checks.lower) return 'Debe combinar mayúsculas y minúsculas.';
      if (!checks.number) return 'Debe incluir al menos un número.';
      if (!checks.symbol) return 'Debe incluir al menos un símbolo.';
      return '';
    },
    nueva2: (v, f) => (v === f.elements.nueva.value && v ? '' : 'Las contraseñas no coinciden.')
  });

  passForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!passValidator.validateAll()) return;
    const actual = DB.findUserById(user.id);
    if (!DB.checkPassword(actual, passForm.elements.actual.value)) {
      UI.setFieldState(passForm.elements.actual, 'La contraseña actual no es correcta.');
      UI.showAlert($('passAlert'), 'No pudimos verificar tu contraseña actual.', 'err');
      return;
    }
    DB.setPassword(user.id, passForm.elements.nueva.value);
    DB.logAccess({ usuario: user.usuario, resultado: 'seguridad', detalle: 'Cambio de contraseña' });
    passForm.reset();
    UI.showAlert($('passAlert'), 'Contraseña actualizada correctamente.', 'ok');
    UI.toast('Contraseña actualizada', 'ok');
    renderHistorial();
  });

  /* ------------------------------------------------------------- arranque */
  renderResumen();
  renderPagos();
  renderReservas();
  renderAnuncios();
  renderPqrs();
  renderHistorial();
})();
