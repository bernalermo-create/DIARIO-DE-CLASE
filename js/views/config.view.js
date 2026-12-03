/* ═══════════════════════════════════════════════════════════════
   config.view.js — Configuración: respaldo, exportar, PIN, Sheets
═══════════════════════════════════════════════════════════════ */

var ConfigView = (function () {
  'use strict';

  return {
    async render(container) {
      var info    = BackupService.storageInfo();
      var canRecover = await DB.hasRecovery();
      var pinEnabled = !!(await DB.getCfg('pinEnabled'));
      var currentAccent = Utils.normalizeAccent(await DB.getCfg('colorAccent'));

      container.innerHTML =
        '<div class="page-header">' +
          '<div><h1 class="page-title">Configuración</h1>' +
          '<p class="page-subtitle">Respaldo, preferencias y acceso local</p></div>' +
        '</div>' +

        /* ── Almacenamiento ── */
        '<div class="card">' +
          '<h3 class="section-title">🎨 Color de la app</h3>' +
          '<p class="text-sm text-muted" style="margin-bottom:12px">Elige el color de los botones y acentos. El modo claro/oscuro se cambia con el ícono 🌙/☀️ arriba.</p>' +
          '<div class="flex gap-2" style="flex-wrap:wrap" id="accentPicker">' +
            [
              { id: 'blue',   label: 'Azul',   color: '#1D6FE0' },
              { id: 'indigo', label: 'Índigo', color: '#5B4FE8' },
              { id: 'rose',   label: 'Rosa',   color: '#DB2777' },
              { id: 'orange', label: 'Naranja',color: '#EA580C' }
            ].map(function (t) {
              var sel = t.id === currentAccent;
              return '<button type="button" class="accent-swatch" data-accent-id="' + t.id + '" aria-pressed="' + sel + '" aria-label="' + t.label + '" title="' + t.label + '" ' +
                'style="width:44px;height:44px;border-radius:50%;background:' + t.color + ';border:3px solid ' + (sel ? 'var(--ink)' : 'transparent') + ';cursor:pointer;display:grid;place-items:center;color:#fff;font-size:16px">' +
                (sel ? '✓' : '') +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>' +

        /* ── Almacenamiento ── */
        '<div class="card mt-3">' +
          '<h3 class="section-title">💾 Edición local · Sin conexión</h3>' +
          '<p class="text-sm text-muted">El Diario guarda tus registros en este navegador. Usa el mismo perfil y dirección para seguir trabajando.</p>' +
          '<p class="text-sm text-muted">Usado: ' + info.usedLabel + ' de ~5 MB (' + info.pct + '%)</p>' +
          '<div style="background:var(--border);border-radius:var(--r-full);height:8px;margin-top:10px;overflow:hidden">' +
            '<div style="width:' + Math.min(info.pct, 100) + '%;background:var(--primary);height:100%;transition:width .4s"></div>' +
          '</div>' +
        '</div>' +

        /* ── Respaldo ── */
        '<div class="card mt-3">' +
          '<h3 class="section-title">📦 Respaldo de datos</h3>' +
          '<p class="text-sm text-muted" style="margin-bottom:14px">El JSON incluye grupos, clases, horario, estudiantes y configuración académica. Guarda el archivo en un lugar seguro. El CSV es solo para consultar las clases.</p>' +
          '<div class="flex gap-2" style="flex-wrap:wrap">' +
            '<button class="btn btn-primary" id="btnExportJSON">↓ Exportar JSON</button>' +
            '<button class="btn btn-secondary" id="btnExportCSV">↓ Exportar CSV</button>' +
            '<button class="btn btn-secondary" id="btnImport" type="button">↑ Importar respaldo</button><input type="file" id="importFile" accept=".json,application/json" hidden>' +
          '</div>' +
          (canRecover ? '<button class="btn btn-secondary mt-3" id="btnRecover">Deshacer la última restauración o borrado</button>' : '') +
        '</div>' +

        SheetsSettingsView.content() +

        /* ── Periodos académicos ── */
        '<div class="card mt-3">' +
          '<h3 class="section-title">📅 Periodos académicos</h3>' +
          '<p class="text-sm text-muted" style="margin-bottom:10px">Define las fechas de cada periodo una vez, y el sistema asigna automáticamente el periodo al registrar una clase, sin tener que escribirlo cada vez.</p>' +
          '<div id="periodsList"></div>' +
          '<div class="flex gap-2 mt-3" style="flex-wrap:wrap">' +
            '<button class="btn btn-secondary btn-sm" id="btnAddPeriod">+ Agregar periodo</button>' +
            '<button class="btn btn-primary btn-sm" id="btnSavePeriods">💾 Guardar periodos</button>' +
          '</div>' +
        '</div>' +

        /* ── Seguridad ── */
        '<div class="card mt-3">' +
          '<h3 class="section-title">🔒 Seguridad</h3>' +
          '<p class="text-xs text-warning" style="margin-bottom:8px;font-size:11px">⚠️ PIN: barrera de UI (guardado con SHA-256). Con 4 dígitos no es seguridad criptográfica real: quien tenga acceso al dispositivo puede quitarlo.</p>' +
          '<div class="flex items-center justify-between">' +
            '<div>' +
              '<p class="font-bold" style="font-size:14px">PIN de acceso</p>' +
              '<p class="text-sm text-muted">Protege la app con un código de 4 dígitos</p>' +
            '</div>' +
            '<label class="toggle-switch">' +
              '<input type="checkbox" id="pinToggle"' + (pinEnabled ? ' checked' : '') + '>' +
              '<span class="toggle-slider"></span>' +
            '</label>' +
          '</div>' +
          '<div id="pinSection" style="' + (pinEnabled ? '' : 'display:none') + ';margin-top:14px">' +
            '<div class="field">' +
              '<label class="field-label">Nuevo PIN (4 dígitos)</label>' +
              '<input class="input" type="password" id="pinInput" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="••••" style="letter-spacing:.3em;font-size:20px;text-align:center">' +
            '</div>' +
            '<button class="btn btn-primary mt-3" id="btnSavePin">Guardar PIN</button>' +
          '</div>' +
        '</div>' +

        /* ── Tema ── */
        '<div class="card mt-3">' +
          '<h3 class="section-title">🎨 Apariencia</h3>' +
          '<div class="flex gap-2">' +
            '<button class="btn btn-secondary btn-sm' + (document.body.getAttribute('data-theme') !== 'dark' ? ' active" style="border-color:var(--primary)' : '') + '" id="btnLightTheme">☀️ Claro</button>' +
            '<button class="btn btn-secondary btn-sm' + (document.body.getAttribute('data-theme') === 'dark' ? ' active" style="border-color:var(--primary)' : '') + '" id="btnDarkTheme">🌙 Oscuro</button>' +
          '</div>' +
        '</div>' +

        /* ── Peligro ── */
        '<div class="card mt-3" style="border-color:var(--danger-s)">' +
          '<h3 class="section-title" style="color:var(--danger)">⚠️ Zona de peligro</h3>' +
          '<p class="text-sm text-muted" style="margin-bottom:12px">Descarga un respaldo antes de borrar datos.</p>' +
          '<button class="btn btn-danger btn-sm" id="btnBorrarTodo">🗑️ Borrar todos los datos</button>' +
        '</div>';

      /* ── Estilos toggle switch ── */
      if (!document.getElementById('toggleStyle')) {
        var st = document.createElement('style');
        st.id = 'toggleStyle';
        st.textContent =
          '.toggle-switch{position:relative;display:inline-block;width:48px;height:26px}' +
          '.toggle-switch input{opacity:0;width:0;height:0}' +
          '.toggle-slider{position:absolute;cursor:pointer;inset:0;background:var(--border);border-radius:26px;transition:.3s}' +
          '.toggle-slider::before{content:"";position:absolute;height:20px;width:20px;left:3px;bottom:3px;background:white;border-radius:50%;transition:.3s}' +
          '.toggle-switch input:checked+.toggle-slider{background:var(--primary)}' +
          '.toggle-switch input:checked+.toggle-slider::before{transform:translateX(22px)}';
        document.head.appendChild(st);
      }

      /* ── Handlers ── */
      SheetsSettingsView.mount(container).catch(function () {
        var status = container.querySelector('#sheetsStatus');
        if (status) status.textContent = 'No se pudo leer la configuración de Google Sheets.';
      });

      // Exportar JSON
      document.getElementById('btnExportJSON').onclick = async function () {
        var res = await BackupService.exportJSON();
        if (res.ok) Toast.success('Respaldo exportado: ' + res.filename);
        else Toast.error(res.msg);
      };

      // Exportar CSV
      document.getElementById('btnExportCSV').onclick = async function () {
        var res = await ExportService.exportCSV(null);
        if (res.ok) Toast.success('CSV exportado (' + res.count + ' clases).');
        else Toast.error('Error al exportar CSV.');
      };

      // Validar y mostrar el impacto antes de reemplazar nada.
      var input = document.getElementById('importFile');
      var importBtn = document.getElementById('btnImport');
      importBtn.onclick = function () { input.click(); };
      input.onchange = async function () {
        var file = input.files[0];
        if (!file) return;
        importBtn.disabled = true;
        try {
          var preview = await BackupService.previewJSON(file);
          if (!preview.ok) { Toast.error(preview.msg); return; }
          var c = preview.counts;
          var message = 'Quedarán ' + c.grupos + ' grupos, ' + c.clases + ' clases, ' +
            c.horario + ' bloques y ' + c.estudiantes + ' estudiantes. Se reemplazan las secciones incluidas.';
          if (preview.preserved.length) message += ' El archivo no trae estas secciones y se conservan: ' + preview.preserved.join(', ') + '.';
          if (preview.keptGroups) message += ' Se conservan ' + preview.keptGroups + ' grupos vinculados a datos que no trae el archivo.';
          if (preview.emptied.length) message += ' ATENCIÓN: el archivo dejará vacías estas secciones: ' + preview.emptied.join(', ') + '.';
          if (!await Modal.confirm({ title:'Revisar respaldo', message:message, confirmLabel:'Restaurar', danger:true })) return;
          var result = await BackupService.apply(preview);
          if (!result.ok) { Toast.error(result.msg); return; }
          Toast.success('Respaldo restaurado.');
          await Router.go('home');
        } finally {
          input.value = '';
          importBtn.disabled = false;
        }
      };

      var recover = document.getElementById('btnRecover');
      if (recover) recover.onclick = async function () {
        if (!await Modal.confirm({
          title:'Volver a la copia anterior',
          message:'Se reemplazarán los datos actuales por los que tenías antes de la última restauración o reemplazo de datos. Si hiciste cambios después, descarga primero un JSON.',
          confirmLabel:'Volver a la copia anterior', danger:true
        })) return;
        try {
          if (await DB.restorePrevious()) {
            Toast.success('Datos anteriores recuperados.');
            await Router.go('home');
          } else {
            Toast.warning('Ya no hay una copia anterior.');
          }
        } catch (_) { Toast.error('No se pudo recuperar. No se cambiaron los datos actuales.'); }
      };

      // Selector de color de acento
      document.querySelectorAll('.accent-swatch').forEach(function (sw) {
        sw.onclick = async function () {
          var id = sw.dataset.accentId;
          document.body.setAttribute('data-accent', id);
          await DB.setCfg('colorAccent', id);
          document.querySelectorAll('.accent-swatch').forEach(function (s) {
            s.style.border = '3px solid transparent';
            s.textContent = '';
            s.setAttribute('aria-pressed','false');
          });
          sw.style.border = '3px solid var(--ink)';
          sw.textContent = '✓';
          sw.setAttribute('aria-pressed','true');
          Toast.success('Color actualizado.');
        };
      });

      /* ── Periodos académicos ── */
      var periodsListEl = document.getElementById('periodsList');
      var periodsData = (await PeriodsService.getAll()).slice();

      function renderPeriodsList() {
        periodsListEl.innerHTML = periodsData.map(function (p, i) {
          return '<div class="flex gap-2 mt-2" style="align-items:flex-end;flex-wrap:wrap">' +
            '<div class="field" style="flex:1;min-width:140px"><label class="field-label" style="font-size:11px">Nombre</label>' +
              '<input class="input periodNombre" data-i="' + i + '" type="text" value="' + Utils.esc(p.nombre) + '"></div>' +
            '<div class="field"><label class="field-label" style="font-size:11px">Inicio</label>' +
              '<input class="input periodInicio" data-i="' + i + '" type="date" value="' + p.inicio + '"></div>' +
            '<div class="field"><label class="field-label" style="font-size:11px">Fin</label>' +
              '<input class="input periodFin" data-i="' + i + '" type="date" value="' + p.fin + '"></div>' +
            '<button type="button" class="btn btn-xs btn-ghost" style="color:var(--danger)" data-del-period="' + i + '">✕</button>' +
          '</div>';
        }).join('');

        periodsListEl.querySelectorAll('.periodNombre').forEach(function (el) {
          el.addEventListener('input', function () { periodsData[+el.dataset.i].nombre = el.value; });
        });
        periodsListEl.querySelectorAll('.periodInicio').forEach(function (el) {
          el.addEventListener('input', function () { periodsData[+el.dataset.i].inicio = el.value; });
        });
        periodsListEl.querySelectorAll('.periodFin').forEach(function (el) {
          el.addEventListener('input', function () { periodsData[+el.dataset.i].fin = el.value; });
        });
        periodsListEl.querySelectorAll('[data-del-period]').forEach(function (btn) {
          btn.onclick = function () { periodsData.splice(+btn.dataset.delPeriod, 1); renderPeriodsList(); };
        });
      }
      renderPeriodsList();

      document.getElementById('btnAddPeriod').onclick = function () {
        periodsData.push({ nombre: 'Nuevo periodo', inicio: Utils.today(), fin: Utils.today() });
        renderPeriodsList();
      };
      document.getElementById('btnSavePeriods').onclick = async function () {
        var saved = await PeriodsService.save(periodsData);
        periodsData = saved.slice();
        renderPeriodsList();
        Toast.success('✓ Periodos guardados.');
      };

      // PIN
      document.getElementById('pinToggle').onchange = function (e) {
        document.getElementById('pinSection').style.display = e.target.checked ? '' : 'none';
        if (!e.target.checked) DB.setCfg('pinEnabled', false);
      };
      document.getElementById('btnSavePin').onclick = async function () {
        var pin = document.getElementById('pinInput').value;
        if (!/^\d{4}$/.test(pin)) { Toast.error('El PIN debe ser de exactamente 4 dígitos.'); return; }
        await DB.setCfg('pinHash', await Utils.hashPin(pin));
        await DB.setCfg('pinEnabled', true);
        Toast.success('PIN guardado. Se pedirá al abrir la app.');
      };

      // Tema
      document.getElementById('btnLightTheme').onclick = async function () {
        document.body.setAttribute('data-theme', 'light');
        await DB.setCfg('theme', 'light');
        ConfigView.render(container);
      };
      document.getElementById('btnDarkTheme').onclick = async function () {
        document.body.setAttribute('data-theme', 'dark');
        await DB.setCfg('theme', 'dark');
        ConfigView.render(container);
      };

      // Borrar todo
      document.getElementById('btnBorrarTodo').onclick = async function () {
        var ok = await Modal.confirm({
          title: '⚠️ Borrar todo',
          message: '¿Eliminar TODOS los grupos, clases, horarios y estudiantes de este navegador?',
          confirmLabel: 'Borrar todo',
          danger: true
        });
        if (!ok) return;
        try {
          await DB.importAll({ grupos: [], clases: [], horario: [], estudiantes: [] });
        } catch (err) {
          Toast.error('No se pudo borrar. Los datos no se cambiaron.');
          return;
        }
        Toast.success('Todos los datos eliminados.');

        Router.go('home');
      };
    }
  };
})();
