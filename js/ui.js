/* ==========================================================================
   ui.js — Utilidades compartidas: tema, toasts, validaciones y guardas
   ========================================================================== */

const UI = (() => {
  /* ----------------------------------------------------------------- tema */
  const applyTheme = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.innerHTML = theme === 'dark' ? iconSun() : iconMoon();
      btn.setAttribute('aria-label', theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro');
      btn.title = btn.getAttribute('aria-label');
    });
  };

  const initTheme = () => {
    const stored = localStorage.getItem(DB.KEYS.theme);
    const theme = stored || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    applyTheme(theme);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        DB.setTheme(next);
        applyTheme(next);
      });
    });
  };

  const iconMoon = () => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
  const iconSun = () => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
  const iconEye = () => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const iconEyeOff = () => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18"/><path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.4 3.3M6.5 6.8A17 17 0 0 0 2 12s3.6 7 10 7c1.5 0 2.8-.3 4-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

  /* --------------------------------------------------------------- toasts */
  const toast = (message, type = 'info', ms = 3800) => {
    let box = document.querySelector('.toasts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'toasts';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), ms);
  };

  /* ------------------------------------------------ mostrar/ocultar clave */
  const initPasswordToggles = () => {
    document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
      const input = document.getElementById(btn.dataset.togglePass);
      if (!input) return;
      btn.innerHTML = iconEye();
      btn.setAttribute('aria-label', 'Mostrar contraseña');
      btn.addEventListener('click', () => {
        const visible = input.type === 'text';
        input.type = visible ? 'password' : 'text';
        btn.innerHTML = visible ? iconEye() : iconEyeOff();
        btn.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
        input.focus();
      });
    });
  };

  /* ---------------------------------------------------------- validación */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

  const passwordChecks = (value) => ({
    length: value.length >= 8,
    upper: /[A-Z]/.test(value),
    lower: /[a-z]/.test(value),
    number: /\d/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value)
  });

  const passwordScore = (value) => {
    const checks = passwordChecks(value);
    const passed = Object.values(checks).filter(Boolean).length;
    const levels = [
      { label: 'Muy débil', color: '#d63b3b', pct: 12 },
      { label: 'Débil', color: '#d63b3b', pct: 28 },
      { label: 'Aceptable', color: '#d98707', pct: 52 },
      { label: 'Buena', color: '#2f9be0', pct: 76 },
      { label: 'Fuerte', color: '#12a05c', pct: 90 },
      { label: 'Muy fuerte', color: '#12a05c', pct: 100 }
    ];
    return { checks, passed, ...levels[value ? passed : 0] };
  };

  const setFieldState = (input, message) => {
    const field = input.closest('.field');
    if (!field) return !message;
    const box = field.querySelector('.field__error');
    field.classList.toggle('is-invalid', !!message);
    field.classList.toggle('is-valid', !message && input.value.trim() !== '');
    if (box) box.textContent = message || '';
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    return !message;
  };

  const clearFieldState = (input) => {
    const field = input.closest('.field');
    if (!field) return;
    field.classList.remove('is-invalid', 'is-valid');
    const box = field.querySelector('.field__error');
    if (box) box.textContent = '';
  };

  /**
   * Valida un formulario con reglas declarativas.
   * rules: { inputId: (value, form) => string | '' }
   */
  const createValidator = (form, rules) => {
    const run = (id) => {
      const input = form.elements[id];
      if (!input) return true;
      return setFieldState(input, rules[id](input.value, form) || '');
    };
    Object.keys(rules).forEach((id) => {
      const input = form.elements[id];
      if (!input) return;
      input.addEventListener('input', () => { if (input.dataset.touched) run(id); });
      input.addEventListener('blur', () => { input.dataset.touched = '1'; run(id); });
    });
    return {
      validateField: run,
      validateAll: () => Object.keys(rules).map((id) => {
        const input = form.elements[id];
        if (input) input.dataset.touched = '1';
        return run(id);
      }).every(Boolean)
    };
  };

  const showAlert = (el, message, type = 'err') => {
    if (!el) return;
    el.className = `alert alert--${type}`;
    el.textContent = message;
    el.classList.toggle('hidden', !message);
  };

  /* ------------------------------------------------------ guardas de ruta */
  const requireSession = (rolPermitido) => {
    const session = DB.getSession();
    if (!session) {
      window.location.replace('login.html?motivo=sesion');
      return null;
    }
    const user = DB.findUserById(session.userId);
    if (!user) {
      DB.endSession();
      window.location.replace('login.html?motivo=sesion');
      return null;
    }
    if (rolPermitido && user.rol !== rolPermitido) {
      window.location.replace(user.rol === 'admin' ? 'admin.html' : 'dashboard.html');
      return null;
    }
    return user;
  };

  const redirectIfLogged = () => {
    const user = DB.currentUser();
    if (user) {
      window.location.replace(user.rol === 'admin' ? 'admin.html' : 'dashboard.html');
      return true;
    }
    return false;
  };

  const logout = () => {
    const session = DB.getSession();
    if (session) DB.logAccess({ usuario: session.usuario, resultado: 'cierre', detalle: 'Cierre de sesión' });
    DB.endSession();
    window.location.replace('login.html?motivo=salir');
  };

  const initLogout = () => {
    document.querySelectorAll('[data-logout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (confirm('¿Deseas cerrar la sesión?')) logout();
      });
    });
  };

  /* ------------------------------------------------------------- formatos */
  const money = (value) => new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', maximumFractionDigits: 0
  }).format(Number(value) || 0);

  const dateTime = (iso) => new Date(iso).toLocaleString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  const dateOnly = (value) => {
    if (!value) return '—';
    const d = value.includes('T') ? new Date(value) : new Date(`${value}T00:00:00`);
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
  };

  const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

  const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  /* ---------------------------------------------------- menús responsivos */
  const initNav = () => {
    const toggle = document.querySelector('[data-nav-toggle]');
    const links = document.querySelector('.nav__links');
    if (toggle && links) toggle.addEventListener('click', () => links.classList.toggle('is-open'));

    const menuBtn = document.querySelector('[data-menu-toggle]');
    const sidebar = document.querySelector('.sidebar');
    const backdrop = document.querySelector('.sidebar-backdrop');
    if (menuBtn && sidebar) {
      const close = () => {
        sidebar.classList.remove('is-open');
        backdrop?.classList.remove('is-open');
      };
      menuBtn.addEventListener('click', () => {
        sidebar.classList.toggle('is-open');
        backdrop?.classList.toggle('is-open');
      });
      backdrop?.addEventListener('click', close);
      sidebar.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        if (window.innerWidth <= 900) close();
      }));
    }
  };

  const initTabs = (onChange) => {
    const buttons = document.querySelectorAll('[data-panel]');
    const show = (name) => {
      buttons.forEach((b) => b.classList.toggle('is-active', b.dataset.panel === name));
      document.querySelectorAll('[data-panel-content]').forEach((p) => {
        p.classList.toggle('hidden', p.dataset.panelContent !== name);
      });
      const active = document.querySelector(`[data-panel="${name}"]`);
      const title = document.querySelector('[data-panel-title]');
      if (title && active) title.textContent = active.dataset.title || active.textContent.trim();
      if (typeof onChange === 'function') onChange(name);
    };
    buttons.forEach((b) => b.addEventListener('click', () => show(b.dataset.panel)));
    if (buttons.length) show(buttons[0].dataset.panel);
    return show;
  };

  const initCommon = () => {
    initTheme();
    initPasswordToggles();
    initNav();
    initLogout();
  };

  return {
    initCommon, initTheme, initPasswordToggles, initNav, initTabs, initLogout,
    toast, showAlert, EMAIL_RE, passwordChecks, passwordScore,
    setFieldState, clearFieldState, createValidator,
    requireSession, redirectIfLogged, logout,
    money, dateTime, dateOnly, initials, escapeHtml,
    iconEye, iconEyeOff
  };
})();
