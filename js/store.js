/* ==========================================================================
   store.js — Capa de datos (localStorage) de PH La Milagrosa
   Nota académica: el hash es didáctico, NO apto para producción.
   En un sistema real se usa bcrypt/argon2 en el servidor.
   ========================================================================== */

const DB = (() => {
  const KEYS = {
    users: 'ph_users',
    session: 'ph_session',
    theme: 'ph_theme',
    logins: 'ph_login_history',
    locks: 'ph_locks',
    pagos: 'ph_pagos',
    reservas: 'ph_reservas',
    anuncios: 'ph_anuncios',
    pqrs: 'ph_pqrs',
    seed: 'ph_seed_v1'
  };

  const MAX_ATTEMPTS = 4;
  const LOCK_MINUTES = 2;
  const SESSION_HOURS = 8;

  /* ------------------------------------------------------ helpers básicos */
  const read = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn('No se pudo leer', key, err);
      return fallback;
    }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  /** Hash determinista (FNV-1a + sal) suficiente para una práctica académica. */
  const hash = (text, salt = 'ph-la-milagrosa') => {
    const input = `${salt}::${String(text)}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i);
      h1 = (h1 ^ code) * 0x01000193 >>> 0;
      h2 = (h2 + code * (i + 7)) * 0x27d4eb2f >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  };

  const norm = (value) => String(value || '').trim().toLowerCase();

  /* -------------------------------------------------------------- usuarios */
  const getUsers = () => read(KEYS.users, []);
  const saveUsers = (users) => write(KEYS.users, users);

  const findUser = (identifier) => {
    const id = norm(identifier);
    return getUsers().find((u) => norm(u.usuario) === id || norm(u.email) === id) || null;
  };
  const findUserById = (id) => getUsers().find((u) => u.id === id) || null;

  const createUser = (data) => {
    const users = getUsers();
    if (users.some((u) => norm(u.usuario) === norm(data.usuario))) {
      return { ok: false, field: 'usuario', message: 'Este usuario ya está registrado.' };
    }
    if (users.some((u) => norm(u.email) === norm(data.email))) {
      return { ok: false, field: 'email', message: 'Este correo ya está registrado.' };
    }
    const user = {
      id: uid('u'),
      nombre: data.nombre.trim(),
      email: data.email.trim(),
      usuario: data.usuario.trim(),
      passHash: hash(data.password),
      rol: data.rol || 'residente',
      apto: (data.apto || '').trim(),
      telefono: (data.telefono || '').trim(),
      pregunta: data.pregunta || '',
      respuestaHash: data.respuesta ? hash(norm(data.respuesta)) : '',
      creado: new Date().toISOString()
    };
    users.push(user);
    saveUsers(users);
    return { ok: true, user };
  };

  const updateUser = (id, patch) => {
    const users = getUsers();
    const index = users.findIndex((u) => u.id === id);
    if (index === -1) return { ok: false, message: 'Usuario no encontrado.' };
    users[index] = { ...users[index], ...patch };
    saveUsers(users);
    return { ok: true, user: users[index] };
  };

  const deleteUser = (id) => saveUsers(getUsers().filter((u) => u.id !== id));

  const setPassword = (id, password) => updateUser(id, { passHash: hash(password) });
  const checkPassword = (user, password) => !!user && user.passHash === hash(password);
  const checkAnswer = (user, respuesta) => !!user && !!user.respuestaHash && user.respuestaHash === hash(norm(respuesta));

  /* ------------------------------------------- bloqueo por intentos fallidos */
  const getLock = (identifier) => {
    const locks = read(KEYS.locks, {});
    const entry = locks[norm(identifier)];
    if (!entry) return { attempts: 0, until: 0, locked: false, remaining: 0 };
    const remaining = Math.max(0, Math.ceil((entry.until - Date.now()) / 1000));
    return { ...entry, locked: remaining > 0, remaining };
  };

  const registerFailedAttempt = (identifier) => {
    const locks = read(KEYS.locks, {});
    const key = norm(identifier);
    const entry = locks[key] || { attempts: 0, until: 0 };
    entry.attempts += 1;
    if (entry.attempts >= MAX_ATTEMPTS) {
      entry.until = Date.now() + LOCK_MINUTES * 60 * 1000;
      entry.attempts = 0;
    }
    locks[key] = entry;
    write(KEYS.locks, locks);
    return getLock(key);
  };

  const clearLock = (identifier) => {
    const locks = read(KEYS.locks, {});
    delete locks[norm(identifier)];
    write(KEYS.locks, locks);
  };

  /* --------------------------------------------------------------- sesión */
  const startSession = (user, remember) => {
    const session = {
      userId: user.id,
      rol: user.rol,
      usuario: user.usuario,
      remember: !!remember,
      inicio: new Date().toISOString(),
      expira: remember ? null : Date.now() + SESSION_HOURS * 3600 * 1000
    };
    write(KEYS.session, session);
    return session;
  };

  const getSession = () => {
    const session = read(KEYS.session, null);
    if (!session) return null;
    if (session.expira && Date.now() > session.expira) {
      localStorage.removeItem(KEYS.session);
      return null;
    }
    return session;
  };

  const currentUser = () => {
    const session = getSession();
    return session ? findUserById(session.userId) : null;
  };

  const endSession = () => localStorage.removeItem(KEYS.session);

  /* ----------------------------------------------------- historial accesos */
  const logAccess = (entry) => {
    const history = read(KEYS.logins, []);
    history.unshift({
      id: uid('log'),
      fecha: new Date().toISOString(),
      usuario: entry.usuario,
      resultado: entry.resultado,
      detalle: entry.detalle || '',
      agente: navigator.userAgent.includes('Mobile') ? 'Móvil' : 'Escritorio'
    });
    write(KEYS.logins, history.slice(0, 60));
  };
  const getHistory = (usuario) => {
    const history = read(KEYS.logins, []);
    return usuario ? history.filter((h) => norm(h.usuario) === norm(usuario)) : history;
  };

  /* ------------------------------------------------------- datos del conjunto */
  const collection = (key) => ({
    all: () => read(key, []),
    add(item) {
      const items = read(key, []);
      const record = { id: uid(key.replace('ph_', '')), creado: new Date().toISOString(), ...item };
      items.unshift(record);
      write(key, items);
      return record;
    },
    update(id, patch) {
      const items = read(key, []).map((i) => (i.id === id ? { ...i, ...patch } : i));
      write(key, items);
      return items.find((i) => i.id === id);
    },
    remove(id) {
      write(key, read(key, []).filter((i) => i.id !== id));
    }
  });

  const pagos = collection(KEYS.pagos);
  const reservas = collection(KEYS.reservas);
  const anuncios = collection(KEYS.anuncios);
  const pqrs = collection(KEYS.pqrs);

  /* ----------------------------------------------------------------- tema */
  const getTheme = () => localStorage.getItem(KEYS.theme) || 'light';
  const setTheme = (theme) => localStorage.setItem(KEYS.theme, theme);

  /* -------------------------------------------------- datos de demostración */
  const seed = () => {
    if (localStorage.getItem(KEYS.seed)) return;

    saveUsers([
      {
        id: 'u_admin', nombre: 'Laura Gómez Restrepo', email: 'admin@lamilagrosa.co',
        usuario: 'admin', passHash: hash('Admin123*'), rol: 'admin', apto: 'Oficina Administración',
        telefono: '3001234567', pregunta: 'mascota', respuestaHash: hash('luna'),
        creado: new Date().toISOString()
      },
      {
        id: 'u_res1', nombre: 'Carlos Andrés Pérez', email: 'residente@lamilagrosa.co',
        usuario: 'residente', passHash: hash('Residente123*'), rol: 'residente', apto: 'Torre 2 - Apto 502',
        telefono: '3109876543', pregunta: 'mascota', respuestaHash: hash('rocky'),
        creado: new Date().toISOString()
      }
    ]);

    write(KEYS.pagos, [
      { id: 'p1', userId: 'u_res1', apto: 'Torre 2 - Apto 502', concepto: 'Administración - Agosto', valor: 385000, estado: 'pendiente', vence: '2026-08-31' },
      { id: 'p2', userId: 'u_res1', apto: 'Torre 2 - Apto 502', concepto: 'Administración - Julio', valor: 385000, estado: 'pagado', vence: '2026-07-31' },
      { id: 'p3', userId: 'u_res1', apto: 'Torre 2 - Apto 502', concepto: 'Cuota extraordinaria fachada', valor: 120000, estado: 'pagado', vence: '2026-06-30' }
    ]);

    write(KEYS.anuncios, [
      { id: 'a1', titulo: 'Mantenimiento de ascensores', cuerpo: 'Torre 1 y 2 tendrán mantenimiento preventivo el 20 de agosto de 8:00 a.m. a 12:00 m.', tipo: 'Mantenimiento', creado: new Date().toISOString() },
      { id: 'a2', titulo: 'Asamblea ordinaria de copropietarios', cuerpo: 'Se realizará el 30 de agosto en el salón social. Se requiere quórum del 60%.', tipo: 'Asamblea', creado: new Date().toISOString() },
      { id: 'a3', titulo: 'Nuevo horario de piscina', cuerpo: 'A partir de septiembre la piscina estará disponible de 6:00 a.m. a 8:00 p.m.', tipo: 'General', creado: new Date().toISOString() }
    ]);

    write(KEYS.reservas, [
      { id: 'r1', userId: 'u_res1', apto: 'Torre 2 - Apto 502', zona: 'Salón social', fecha: '2026-08-22', hora: '18:00', estado: 'aprobada', creado: new Date().toISOString() }
    ]);

    write(KEYS.pqrs, [
      { id: 'q1', userId: 'u_res1', apto: 'Torre 2 - Apto 502', tipo: 'Petición', asunto: 'Poda de zonas verdes', mensaje: 'Solicito la poda del jardín frente a la torre 2.', estado: 'abierta', creado: new Date().toISOString() }
    ]);

    localStorage.setItem(KEYS.seed, '1');
  };

  const resetDemo = () => {
    Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
    seed();
  };

  return {
    KEYS, MAX_ATTEMPTS, LOCK_MINUTES,
    hash, norm, uid,
    getUsers, findUser, findUserById, createUser, updateUser, deleteUser,
    setPassword, checkPassword, checkAnswer,
    getLock, registerFailedAttempt, clearLock,
    startSession, getSession, currentUser, endSession,
    logAccess, getHistory,
    pagos, reservas, anuncios, pqrs,
    getTheme, setTheme,
    seed, resetDemo
  };
})();

DB.seed();
