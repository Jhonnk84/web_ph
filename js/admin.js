/* ==========================================================================
   admin.js — Panel de administración (rol admin)
   ========================================================================== */

(() => {
  UI.initCommon();
  const admin = UI.requireSession('admin');
  if (!admin) return;

  UI.initTabs();

  const $ = (id) => document.getElementById(id);
  const badge = (estado) => {
    const map = {
      pagado: 'badge--ok', aprobada: 'badge--ok', cerrada: 'badge--ok', exitoso: 'badge--ok',
      pendiente: 'badge--warn', abierta: 'badge--warn', registro: 'badge--info',
      fallido: 'badge--err', rechazada: 'badge--err', cierre: 'badge--info'
    };
    return `<span class="badge ${map[estado] || ''}">${UI.escapeHtml(estado)}</span>`;
  };
  const aptoDe = (userId) => DB.findUserById(userId)?.apto || 'Sin asignar';

  /* ------------------------------------------------------------- cabecera */
  $('userAvatar').textContent = UI.initials(admin.nombre);
  $('userMeta').textContent = `${admin.nombre} · ${admin.email}`;
  $('welcomeSub').textContent = `Sesión iniciada ${UI.dateTime(DB.getSession().inicio)}`;

  /* -------------------------------------------------------------- resumen */
  const renderResumen = () => {
    const users = DB.getUsers();
    const pagos = DB.pagos.all();
    const cartera = pagos.filter((p) => p.estado !== 'pagado').reduce((a, p) => a + Number(p.valor), 0);
    const reservasPend = DB.reservas.all().filter((r) => r.estado === 'pendiente');
    const pqrsAbiertas = DB.pqrs.all().filter((q) => q.estado !== 'cerrada');

    $('kpis').innerHTML = [
      { value: users.filter((u) => u.rol === 'residente').length, label: 'Residentes registrados' },
      { value: UI.money(cartera), label: 'Cartera por recaudar' },
      { value: reservasPend.length, label: 'Reservas por aprobar' },
      { value: pqrsAbiertas.length, label: 'PQRS abiertas' }
    ].map((k) => `
      <div class="card"><div class="kpi"><div>
        <div class="kpi__value">${k.value}</div>
        <div class="kpi__label">${k.label}</div>
      </div></div></div>`).join('');

    const pendientes = [
      ...reservasPend.map((r) => ({ titulo: `Reserva ${r.zona}`, detalle: `${aptoDe(r.userId)} · ${UI.dateOnly(r.fecha)}`, tipo: 'pendiente' })),
      ...pqrsAbiertas.map((q) => ({ titulo: q.asunto, detalle: `${q.tipo} · ${aptoDe(q.userId)}`, tipo: 'abierta' }))
    ];
    $('pendientesList').innerHTML = pendientes.length ? pendientes.map((p) => `
      <li class="list__item">
        <div><h4>${UI.escapeHtml(p.titulo)}</h4><p>${UI.escapeHtml(p.detalle)}</p></div>
        <div class="list__meta">${badge(p.tipo)}</div>
      </li>`).join('') : '<li class="list__item">Todo al día. No hay pendientes.</li>';

    $('ultimosAccesos').innerHTML = DB.getHistory().slice(0, 6).map((h) => `
      <li class="list__item">
        <div><h4>${UI.escapeHtml(h.usuario)}</h4><p>${UI.escapeHtml(h.detalle || '—')}</p></div>
        <div class="list__meta">${badge(h.resultado)}<br />${UI.dateTime(h.fecha)}</div>
      </li>`).join('') || '<li class="list__item">Sin registros.</li>';
  };

  /* ----------------------------------------------------------- residentes */
  const renderUsuarios = () => {
    const filtro = DB.norm($('buscarUsuario').value);
    const users = DB.getUsers().filter((u) => !filtro
      || DB.norm(u.nombre).includes(filtro)
      || DB.norm(u.usuario).includes(filtro)
      || DB.norm(u.email).includes(filtro)
      || DB.norm(u.apto).includes(filtro));

    $('usuariosBody').innerHTML = users.length ? users.map((u) => `
      <tr>
        <td>${UI.escapeHtml(u.nombre)}</td>
        <td>${UI.escapeHtml(u.usuario)}</td>
        <td>${UI.escapeHtml(u.email)}</td>
        <td>${UI.escapeHtml(u.apto || '—')}</td>
        <td>${badge(u.rol)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn--soft btn--sm" data-rol="${u.id}">${u.rol === 'admin' ? 'Hacer residente' : 'Hacer admin'}</button>
          <button class="btn btn--ghost btn--sm" data-reset="${u.id}">Reiniciar clave</button>
          ${u.id === admin.id ? '' : `<button class="btn btn--danger btn--sm" data-del="${u.id}">Eliminar</button>`}
        </td>
      </tr>`).join('') : '<tr><td colspan="6">No hay usuarios que coincidan.</td></tr>';

    $('usuariosBody').querySelectorAll('[data-rol]').forEach((b) => b.addEventListener('click', () => {
      const u = DB.findUserById(b.dataset.rol);
      if (u.id === admin.id && !confirm('Cambiarás tu propio rol y perderás el acceso al panel de administración. ¿Continuar?')) return;
      DB.updateUser(u.id, { rol: u.rol === 'admin' ? 'residente' : 'admin' });
      UI.toast(`Rol de ${u.usuario} actualizado.`, 'ok');
      if (u.id === admin.id) { UI.logout(); return; }
      renderUsuarios();
      renderResumen();
      renderResidentesSelect();
    }));

    $('usuariosBody').querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', () => {
      const u = DB.findUserById(b.dataset.reset);
      if (!confirm(`Se asignará la contraseña temporal Temporal123* a ${u.usuario}. ¿Continuar?`)) return;
      DB.setPassword(u.id, 'Temporal123*');
      DB.clearLock(u.usuario);
      DB.logAccess({ usuario: u.usuario, resultado: 'seguridad', detalle: `Clave reiniciada por ${admin.usuario}` });
      UI.toast('Contraseña temporal asignada: Temporal123*', 'warn', 6000);
      renderAuditoria();
    }));

    $('usuariosBody').querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const u = DB.findUserById(b.dataset.del);
      if (!confirm(`¿Eliminar la cuenta de ${u.nombre}? Esta acción no se puede deshacer.`)) return;
      DB.deleteUser(u.id);
      UI.toast('Usuario eliminado.', 'err');
      renderUsuarios();
      renderResumen();
      renderResidentesSelect();
    }));
  };
  $('buscarUsuario').addEventListener('input', renderUsuarios);

  /* --------------------------------------------------------------- cartera */
  const renderResidentesSelect = () => {
    const residentes = DB.getUsers().filter((u) => u.rol === 'residente');
    $('residente').innerHTML = '<option value="">Selecciona un residente</option>'
      + residentes.map((u) => `<option value="${u.id}">${UI.escapeHtml(u.nombre)} — ${UI.escapeHtml(u.apto || 'sin apto')}</option>`).join('');
  };

  const renderCartera = () => {
    const pagos = DB.pagos.all();
    const total = pagos.filter((p) => p.estado !== 'pagado').reduce((a, p) => a + Number(p.valor), 0);
    $('carteraTotal').textContent = `Por recaudar: ${UI.money(total)}`;
    $('carteraBody').innerHTML = pagos.length ? pagos.map((p) => `
      <tr>
        <td>${UI.escapeHtml(p.apto || aptoDe(p.userId))}</td>
        <td>${UI.escapeHtml(p.concepto)}</td>
        <td>${UI.money(p.valor)}</td>
        <td>${badge(p.estado)}</td>
        <td style="white-space:nowrap;">
          ${p.estado === 'pagado'
            ? `<button class="btn btn--ghost btn--sm" data-pendiente="${p.id}">Marcar pendiente</button>`
            : `<button class="btn btn--soft btn--sm" data-pagado="${p.id}">Marcar pagado</button>`}
          <button class="btn btn--danger btn--sm" data-borrar="${p.id}">Eliminar</button>
        </td>
      </tr>`).join('') : '<tr><td colspan="5">No hay cuotas registradas.</td></tr>';

    const refresh = () => { renderCartera(); renderResumen(); };
    $('carteraBody').querySelectorAll('[data-pagado]').forEach((b) => b.addEventListener('click', () => {
      DB.pagos.update(b.dataset.pagado, { estado: 'pagado' }); UI.toast('Pago confirmado.', 'ok'); refresh();
    }));
    $('carteraBody').querySelectorAll('[data-pendiente]').forEach((b) => b.addEventListener('click', () => {
      DB.pagos.update(b.dataset.pendiente, { estado: 'pendiente' }); UI.toast('Cuota marcada como pendiente.', 'warn'); refresh();
    }));
    $('carteraBody').querySelectorAll('[data-borrar]').forEach((b) => b.addEventListener('click', () => {
      if (!confirm('¿Eliminar esta cuota?')) return;
      DB.pagos.remove(b.dataset.borrar); UI.toast('Cuota eliminada.', 'err'); refresh();
    }));
  };

  const cuotaForm = $('cuotaForm');
  const cuotaValidator = UI.createValidator(cuotaForm, {
    residente: (v) => (v ? '' : 'Selecciona el residente.'),
    concepto: (v) => (v.trim().length >= 5 ? '' : 'Describe el concepto (mínimo 5 caracteres).'),
    valor: (v) => (Number(v) >= 1000 ? '' : 'El valor debe ser mayor o igual a 1.000.'),
    vence: (v) => (v ? '' : 'Selecciona la fecha de vencimiento.')
  });

  cuotaForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!cuotaValidator.validateAll()) return;
    const userId = cuotaForm.elements.residente.value;
    DB.pagos.add({
      userId,
      apto: aptoDe(userId),
      concepto: cuotaForm.elements.concepto.value.trim(),
      valor: Number(cuotaForm.elements.valor.value),
      vence: cuotaForm.elements.vence.value,
      estado: 'pendiente'
    });
    UI.toast('Cuota creada y notificada al residente.', 'ok');
    cuotaForm.reset();
    cuotaForm.querySelectorAll('.field').forEach((f) => f.classList.remove('is-valid', 'is-invalid'));
    renderCartera();
    renderResumen();
  });

  /* -------------------------------------------------------------- reservas */
  const renderReservas = () => {
    const items = DB.reservas.all();
    $('reservasBody').innerHTML = items.length ? items.map((r) => `
      <tr>
        <td>${UI.escapeHtml(r.apto || aptoDe(r.userId))}</td>
        <td>${UI.escapeHtml(r.zona)}</td>
        <td>${UI.dateOnly(r.fecha)}</td>
        <td>${UI.escapeHtml(r.hora)}</td>
        <td>${badge(r.estado)}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn--soft btn--sm" data-aprobar="${r.id}">Aprobar</button>
          <button class="btn btn--ghost btn--sm" data-rechazar="${r.id}">Rechazar</button>
        </td>
      </tr>`).join('') : '<tr><td colspan="6">No hay solicitudes.</td></tr>';

    const refresh = () => { renderReservas(); renderResumen(); };
    $('reservasBody').querySelectorAll('[data-aprobar]').forEach((b) => b.addEventListener('click', () => {
      DB.reservas.update(b.dataset.aprobar, { estado: 'aprobada' }); UI.toast('Reserva aprobada.', 'ok'); refresh();
    }));
    $('reservasBody').querySelectorAll('[data-rechazar]').forEach((b) => b.addEventListener('click', () => {
      DB.reservas.update(b.dataset.rechazar, { estado: 'rechazada' }); UI.toast('Reserva rechazada.', 'warn'); refresh();
    }));
  };

  /* ------------------------------------------------------------- cartelera */
  const renderAnuncios = () => {
    const items = DB.anuncios.all();
    $('anunciosList').innerHTML = items.length ? items.map((a) => `
      <li class="list__item">
        <div><h4>${UI.escapeHtml(a.titulo)}</h4><p>${UI.escapeHtml(a.cuerpo)}</p></div>
        <div class="list__meta">${badge(a.tipo)}<br />${UI.dateTime(a.creado)}<br />
          <button class="btn btn--ghost btn--sm" data-del-anuncio="${a.id}" style="margin-top:.4rem;">Eliminar</button>
        </div>
      </li>`).join('') : '<li class="list__item">No hay anuncios publicados.</li>';

    $('anunciosList').querySelectorAll('[data-del-anuncio]').forEach((b) => b.addEventListener('click', () => {
      DB.anuncios.remove(b.dataset.delAnuncio);
      UI.toast('Anuncio eliminado.', 'err');
      renderAnuncios();
    }));
  };

  const anuncioForm = $('anuncioForm');
  const anuncioValidator = UI.createValidator(anuncioForm, {
    titulo: (v) => (v.trim().length >= 5 ? '' : 'El título debe tener al menos 5 caracteres.'),
    tipoAnuncio: (v) => (v ? '' : 'Selecciona la categoría.'),
    cuerpo: (v) => (v.trim().length >= 20 ? '' : 'El contenido debe tener al menos 20 caracteres.')
  });

  anuncioForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!anuncioValidator.validateAll()) return;
    DB.anuncios.add({
      titulo: anuncioForm.elements.titulo.value.trim(),
      tipo: anuncioForm.elements.tipoAnuncio.value,
      cuerpo: anuncioForm.elements.cuerpo.value.trim()
    });
    UI.toast('Anuncio publicado en la cartelera.', 'ok');
    anuncioForm.reset();
    anuncioForm.querySelectorAll('.field').forEach((f) => f.classList.remove('is-valid', 'is-invalid'));
    renderAnuncios();
    renderResumen();
  });

  /* ------------------------------------------------------------------ PQRS */
  const renderPqrs = () => {
    const items = DB.pqrs.all();
    $('pqrsList').innerHTML = items.length ? items.map((q) => `
      <li class="list__item" style="flex-direction:column;align-items:stretch;">
        <div style="display:flex;gap:.8rem;">
          <div>
            <h4>${UI.escapeHtml(q.asunto)}</h4>
            <p>${UI.escapeHtml(q.tipo)} · ${UI.escapeHtml(q.apto || aptoDe(q.userId))}</p>
            <p>${UI.escapeHtml(q.mensaje)}</p>
            ${q.respuesta ? `<p style="margin-top:.4rem;"><strong>Respuesta:</strong> ${UI.escapeHtml(q.respuesta)}</p>` : ''}
          </div>
          <div class="list__meta">${badge(q.estado)}<br />${UI.dateTime(q.creado)}</div>
        </div>
        ${q.estado === 'cerrada' ? '' : `
        <form class="form" data-responder="${q.id}" style="margin-top:.8rem;">
          <div class="field">
            <label for="resp_${q.id}">Respuesta de la administración</label>
            <textarea class="textarea" id="resp_${q.id}" placeholder="Escribe la respuesta"></textarea>
            <span class="field__error"></span>
          </div>
          <button class="btn btn--sm" type="submit">Responder y cerrar</button>
        </form>`}
      </li>`).join('') : '<li class="list__item">No hay PQRS radicadas.</li>';

    $('pqrsList').querySelectorAll('[data-responder]').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const textarea = form.querySelector('textarea');
        const error = form.querySelector('.field__error');
        if (textarea.value.trim().length < 10) {
          error.textContent = 'La respuesta debe tener al menos 10 caracteres.';
          return;
        }
        DB.pqrs.update(form.dataset.responder, {
          respuesta: textarea.value.trim(),
          estado: 'cerrada',
          respondidoPor: admin.usuario
        });
        UI.toast('PQRS respondida y cerrada.', 'ok');
        renderPqrs();
        renderResumen();
      });
    });
  };

  /* -------------------------------------------------------------- auditoría */
  const renderAuditoria = () => {
    const filtro = $('filtroResultado').value;
    const items = DB.getHistory().filter((h) => !filtro || h.resultado === filtro);
    $('auditoriaBody').innerHTML = items.length ? items.map((h) => `
      <tr>
        <td>${UI.dateTime(h.fecha)}</td>
        <td>${UI.escapeHtml(h.usuario)}</td>
        <td>${badge(h.resultado)}</td>
        <td>${UI.escapeHtml(h.detalle || '—')}</td>
        <td>${UI.escapeHtml(h.agente)}</td>
      </tr>`).join('') : '<tr><td colspan="5">Sin registros para este filtro.</td></tr>';
  };
  $('filtroResultado').addEventListener('change', renderAuditoria);

  /* ------------------------------------------------------------- arranque */
  renderResumen();
  renderUsuarios();
  renderResidentesSelect();
  renderCartera();
  renderReservas();
  renderAnuncios();
  renderPqrs();
  renderAuditoria();
})();
