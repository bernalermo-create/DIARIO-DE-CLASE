/* ═══════════════════════════════════════════════════════════════
   app.js — Router y arranque principal
   Orquesta la navegación entre vistas y la inicialización.
═══════════════════════════════════════════════════════════════ */

/* ── ROUTER ─────────────────────────────────────────────────── */
var Router = (function () {
  'use strict';

  var _current    = 'home';
  var _params     = null;
  var _history    = [];
  var _container  = null;
  var _fab        = null;

  var VIEWS = {
    'home':       DeskViews.home,
    'tareas':     DeskViews.tasks,
    'bitacora':   DeskViews.journal,
    'grupos':     GruposView,
    'grupo':      GrupoDetalleView,
    'nueva-clase':ClaseFormView,
    'horario':    HorarioView,
    'config':     ConfigView
  };

  var NAV_ITEMS = [
    { id:'home', label:'Hoy', icon:'home' },
    { id:'grupos', label:'Mis grupos', short:'Grupos', icon:'groups' },
    { id:'horario', label:'Horario', icon:'calendar' },
    { id:'bitacora', label:'Bitácora', icon:'book' },
    { id:'tareas', label:'Tareas', icon:'check' },
    { id:'config', label:'Configuración', short:'Ajustes', icon:'settings' }
  ];

  function _updateNav(viewId) {
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(function (el) {
      var v = el.dataset.view;
      var active = v === viewId || (viewId === 'grupo' && v === 'grupos');
      el.classList.toggle('active',active);
      if(active) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
    });
  }

  function _updateTopbar(viewId, params) {
    var titleEl = document.getElementById('topbarTitle');
    if (!titleEl) return;
    var titles = {
      'home':       'Hoy',
      'tareas':     'Tareas',
      'bitacora':   'Bitácora',
      'grupos':     'Mis grupos',
      'horario':    'Horario',
      'config':     'Configuración',
      'nueva-clase':'Registrar clase',
      'grupo':      'Grupo'
    };
    titleEl.textContent = titles[viewId] || '';
    var backBtn = document.getElementById('topbarBack');
    if (backBtn) backBtn.style.display = _history.length > 0 ? '' : 'none';
  }

  function _hideFab() {
    var fab = document.getElementById('globalFab');
    if (fab) fab.style.display = 'none';
  }

  return {
    get currentView() { return _current; },

    async go(viewId, params, walkingBack) {
      if (!VIEWS[viewId]) { console.warn('[Router] Vista desconocida:', viewId); return; }

      // Guardar historial para el botón Atrás
      if (!walkingBack && _current !== viewId) { _history.push({ view:_current, params:_params }); if (_history.length > 45) _history.shift(); }
      _current = viewId;
      _params  = params || null;

      _container = document.getElementById('appContent');
      if (!_container) return;

      // Cerrar sidebar en móvil
      document.getElementById('appShell').classList.remove('mobile-open');
      // Scroll al tope
      _container.scrollTop = 0;
      _container.dataset.screen = viewId;

      _hideFab();
      _updateNav(viewId);
      _updateTopbar(viewId, params);

      try {
        await VIEWS[viewId].render(_container, params);
      } catch (err) {
        if (_current !== viewId) return;
        _container.innerHTML =
          '<div class="card" style="border-left:3px solid var(--danger);padding:20px;margin-top:16px">' +
          '<p class="font-bold" style="color:var(--danger)">Error al cargar la vista</p>' +
          '<pre style="font-size:11px;margin-top:8px;white-space:pre-wrap;overflow:auto">' +
          Utils.esc(err.message || String(err)) + '</pre></div>';
        console.error('[Router]', err);
      }
    },

    back() {
      var prev = _history.pop();
      if (prev) this.go(prev.view, prev.params, true);
      else this.go('home');
    },

    setTitle(title) {
      var el = document.getElementById('topbarTitle');
      if (el) el.textContent = title;
    },

    buildSidebar() {
      var el = document.getElementById('sidebar');
      if (!el) return;
      el.innerHTML =
        '<div class="sidebar-brand">' +
          '<div class="sidebar-brand-mark">' + DeskIcon('book') + '</div>' +
          '<span class="sidebar-brand-text"><strong>Diario de Clase</strong><small>Bitácora docente</small></span>' +
        '</div>' +
        '<nav class="sidebar-nav" aria-label="Navegación principal"><p class="desk-nav-label">TU ESPACIO</p>' +
          NAV_ITEMS.map(function (n) {
            return '<a href="#" class="nav-item" data-view="' + n.id + '" aria-label="' + n.label + '" title="' + n.label + '">' +
              '<span class="nav-emoji">' + DeskIcon(n.icon) + '</span>' +
              '<span class="nav-item-label">' + n.label + '</span>' +
            '</a>';
          }).join('') +
        '</nav>' +
        '<div class="sidebar-footer"><span class="desk-side-local"><i></i> Edición local</span>' +
          '<button class="sidebar-toggle" id="collapseBtn" aria-label="Contraer o expandir menú" title="Colapsar menú">◀</button>' +
        '</div>';

      el.querySelectorAll('.nav-item').forEach(function (link) {
        link.addEventListener('click', function (e) {
          e.preventDefault();
          Router.go(link.dataset.view);
        });
      });

      document.getElementById('collapseBtn').onclick = async function () {
        var shell = document.getElementById('appShell');
        var c = shell.classList.toggle('sidebar-collapsed');
        await DB.setCfg('sidebarCollapsed', c);
        document.getElementById('collapseBtn').textContent = c ? '▶' : '◀';
      };
    },

    buildBottomNav() {
      var el = document.getElementById('bottomNav');
      if (!el) return;
      el.innerHTML = NAV_ITEMS.map(function (n) {
        return '<a href="#" class="bottom-nav-item" data-view="' + n.id + '">' +
          '<span class="bottom-nav-emoji">' + DeskIcon(n.icon) + '</span>' +
          '<span class="bottom-nav-label">' + (n.short || n.label) + '</span>' +
        '</a>';
      }).join('');
      el.querySelectorAll('.bottom-nav-item').forEach(function (link) {
        link.addEventListener('click', function (e) {
          e.preventDefault();
          Router.go(link.dataset.view);
        });
      });
    },

    buildTopbar() {
      var el = document.getElementById('topbar');
      if (!el) return;
      el.innerHTML =
        '<div class="topbar-left">' +
          '<button class="icon-btn" id="mobileMenuBtn" style="display:none" aria-label="Menú">☰</button>' +
          '<button class="icon-btn" id="topbarBack" style="display:none" aria-label="Volver">‹</button>' +
          '<span id="topbarTitle" class="topbar-title">Hoy</span>' +
        '</div>' +
        '<div class="topbar-right">' +
          '<div id="liveClock" class="live-clock">--:--:-- --</div>' +
          '<button class="icon-btn" id="themeBtn" title="Cambiar tema">🌙</button>' +
          '<button class="btn btn-primary btn-sm" id="topbarNewBtn">' + DeskIcon('plus') + ' Clase</button>' +
        '</div>';

      document.getElementById('topbarBack').onclick = function () { Router.back(); };
      document.getElementById('topbarNewBtn').onclick = function () { Router.go('nueva-clase'); };

      // Tema
      document.getElementById('themeBtn').onclick = async function () {
        var cur  = document.body.getAttribute('data-theme');
        var next = cur === 'dark' ? 'light' : 'dark';
        document.body.setAttribute('data-theme', next);
        document.getElementById('themeBtn').textContent = next === 'dark' ? '☀️' : '🌙';
        await DB.setCfg('theme', next);
      };

      // Botón menú móvil
      var mq = window.matchMedia('(max-width: 768px)');
      function syncBtn() {
        var btn = document.getElementById('mobileMenuBtn');
        if (btn) btn.style.display = mq.matches ? 'grid' : 'none';
      }
      try { mq.addEventListener('change', syncBtn); }
      catch (e) { try { mq.addListener(syncBtn); } catch (e2) {} }
      syncBtn();

      document.getElementById('mobileMenuBtn').onclick = function () {
        document.getElementById('appShell').classList.toggle('mobile-open');
      };

      // Backdrop táctil (cierra sidebar en móvil)
      var backdrop = document.getElementById('sidebarBackdrop');
      if (backdrop) {
        backdrop.addEventListener('click', function () {
          document.getElementById('appShell').classList.remove('mobile-open');
        });
        backdrop.addEventListener('touchend', function (e) {
          e.preventDefault();
          document.getElementById('appShell').classList.remove('mobile-open');
        }, { passive: false });
      }
    }
  };
})();

/* ── PIN LOCK ────────────────────────────────────────────────── */
async function checkPin() {
  var pinEnabled = await DB.getCfg('pinEnabled');
  if (!pinEnabled) return true;
  var stored = await DB.getCfg('pinHash');
  if (!stored) return true;

  return new Promise(function (resolve) {
    var attempts = 0;
    var MAX_ATTEMPTS = 5, LOCK_MS = 5 * 60 * 1000;

    var overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:var(--bg);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:32px;';
    overlay.innerHTML =
      '<div class="sidebar-brand-mark" style="width:60px;height:60px;border-radius:16px;font-size:28px">D</div>' +
      '<h2 style="font-size:20px;font-weight:800">Diario de Clase</h2>' +
      '<p class="text-muted" style="font-size:14px;text-align:center">Ingresa tu PIN para continuar</p>' +
      '<input id="pinEntry" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" ' +
        'style="width:140px;text-align:center;letter-spacing:.4em;font-size:28px;padding:12px;' +
        'border:2px solid var(--border);border-radius:12px;background:var(--surface);outline:none" ' +
        'placeholder="••••">' +
      '<p id="pinError" style="color:var(--danger);font-size:13px;min-height:18px"></p>';

    document.body.appendChild(overlay);
    var input = document.getElementById('pinEntry');
    input.focus();

    function showLocked(until) {
      var min = Math.max(1, Math.ceil((until - Date.now()) / 60000));
      document.getElementById('pinError').textContent = 'Demasiados intentos. Espera ' + min + ' min.';
      input.value = '';
      input.disabled = true;
      setTimeout(function () { input.disabled = false; document.getElementById('pinError').textContent = ''; input.focus(); }, Math.max(0, until - Date.now()));
    }

    // El bloqueo persiste: recargar la página no reinicia los intentos.
    DB.getCfg('pinLockUntil').then(function (until) {
      if (until && +until > Date.now()) showLocked(+until);
    });

    input.addEventListener('input', async function () {
      if (input.value.length !== 4) return;
      var entered = input.value;
      if (await Utils.verifyPin(entered, stored)) {
        if (stored.indexOf('sha256$') !== 0) await DB.setCfg('pinHash', await Utils.hashPin(entered)); // migra formato anterior → SHA-256
        overlay.remove();
        resolve(true);
      } else {
        attempts++;
        document.getElementById('pinError').textContent =
          'PIN incorrecto.' + (attempts >= 3 ? ' ' + (MAX_ATTEMPTS - attempts) + ' intentos restantes.' : '');
        input.value = '';
        input.classList.add('error');
        setTimeout(function () { input.classList.remove('error'); }, 600);
        if (attempts >= MAX_ATTEMPTS) {
          attempts = 0;
          var until = Date.now() + LOCK_MS;
          await DB.setCfg('pinLockUntil', until);
          showLocked(until);
        }
      }
    });
  });
}

/* ── INIT PRINCIPAL ──────────────────────────────────────────── */
async function initApp() {
  try {
    // 1. Inicializar base de datos
    await DB.init();

    // 2. Restaurar preferencias
    var theme     = (await DB.getCfg('theme'))           || 'light';
    var accent    = Utils.normalizeAccent(await DB.getCfg('colorAccent'));
    var collapsed = (await DB.getCfg('sidebarCollapsed')) || false;

    document.body.setAttribute('data-theme', theme);
    document.body.setAttribute('data-accent', accent);
    var shell = document.getElementById('appShell');
    if (collapsed) {
      shell.classList.add('sidebar-collapsed');
    }

    // 3. Construir layout
    Router.buildSidebar();
    Router.buildTopbar();
    Router.buildBottomNav();

    // 4. Actualizar ícono de tema
    var themeBtn = document.getElementById('themeBtn');
    if (themeBtn) themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';

    // 5. Restaurar estado colapsado del botón
    if (collapsed) {
      var cb = document.getElementById('collapseBtn');
      if (cb) cb.textContent = '▶';
    }

    // 6. Verificar PIN
    var ok = await checkPin();
    if (!ok) return;

    // 7. Inicializar notificaciones
    await NotificationsService.init();

    // 8. Iniciar reloj
    Clock.start();

    // 9. Navegar a inicio
    await Router.go('home');

    var syncNotice = document.getElementById('sheetsAutoNotice');
    var syncStatus = document.getElementById('sheetsAutoStatus');
    var syncAuthorize = document.getElementById('sheetsAutoAuthorize');
    syncAuthorize.onclick = SheetsAutoSync.authorize;
    SheetsAutoSync.start(function (message, authorize) {
      syncNotice.hidden = !message;
      syncStatus.textContent = message;
      syncAuthorize.hidden = !authorize;
    }, function () {
      if (Router.currentView === 'home') Router.go('home');
    });

    // 10. Ocultar splash
    var splash = document.getElementById('splashScreen');
    if (splash) splash.remove();

    // 11. Programar recordatorios de tareas
    setTimeout(function () {
      NotificationsService.syncTaskReminders();
    }, 1500);

    console.log('[App] Iniciada correctamente.');

  } catch (err) {
    // Mostrar error visible en pantalla
    document.body.innerHTML =
      '<div style="font-family:sans-serif;padding:32px;color:#B3261E;max-width:600px;margin:0 auto">' +
      '<h2 style="margin-bottom:10px">Error al iniciar la aplicación</h2>' +
      '<pre style="font-size:12px;white-space:pre-wrap;background:#fbe9e7;padding:16px;border-radius:8px;overflow:auto">' +
      Utils.esc(err.message || String(err)) + '</pre>' +
      '<p style="margin-top:14px;font-size:13px;color:#555">' +
      'Verifica que el navegador permita guardar datos. No borres sus datos para intentar repararlo.</p></div>';
    console.error('[App] Error en init:', err);
  }
}

// Arrancar cuando el DOM esté listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
