var SheetsSettingsView = (function () {
  'use strict';
  var CONFIG = 'sheetsGoogleSettings';
  var LINK = 'sheetsSelectedFile';

  function content() {
    return '<section class="card mt-3" aria-labelledby="sheetsTitle">' +
      '<h3 id="sheetsTitle" class="section-title">Google Sheets</h3>' +
      '<p class="text-sm text-muted">Selecciona primero una copia de tu hoja anterior. Azul lee sus registros y sincroniza en una pestaña propia del archivo.</p>' +
      '<p id="sheetsLink" class="text-sm font-bold mt-3"></p>' +
      '<div class="flex gap-2 mt-3" style="flex-wrap:wrap">' +
        '<button type="button" class="btn btn-secondary" id="sheetsSelect" aria-describedby="sheetsStatus">Seleccionar hoja</button>' +
        '<button type="button" class="btn btn-primary" id="sheetsPreview" disabled>Revisar sincronización</button>' +
        '<button type="button" class="btn btn-ghost" id="sheetsDisconnect" hidden>Desvincular</button>' +
      '</div>' +
      '<p class="text-sm mt-2" id="sheetsStatus" role="status">Comprobando la configuración de Google…</p>' +
      '<div class="mt-3"><label class="text-sm font-bold"><input type="checkbox" id="sheetsAutomatic" disabled aria-describedby="sheetsAutomaticHint"> ' +
        'Sincronizar automáticamente al guardar clases y al volver al Diario</label>' +
        '<p class="text-sm text-muted mt-2" id="sheetsAutomaticHint"></p></div>' +
      '<details id="sheetsSetup" class="mt-3"><summary>Configurar acceso de Google</summary>' +
        '<p class="text-sm text-muted mt-2">Estos datos se guardan en este navegador y perfil, para esta dirección del Diario.</p>' +
        '<div class="field mt-3"><label class="field-label" for="sheetsClient">ID de cliente OAuth web</label>' +
        '<input class="input" type="text" id="sheetsClient" spellcheck="false" autocomplete="off"></div>' +
        '<div class="field"><label class="field-label" for="sheetsProject">Número de proyecto de Google Cloud</label>' +
        '<input class="input" type="text" id="sheetsProject" inputmode="numeric" autocomplete="off"></div>' +
        '<div class="field"><label class="field-label" for="sheetsKey">Clave de API de navegador para Google Picker</label>' +
        '<input class="input" type="password" id="sheetsKey" spellcheck="false" autocomplete="off"></div>' +
        '<button type="button" class="btn btn-secondary" id="sheetsSave">Guardar configuración</button>' +
      '</details></section>';
  }

  async function mount(container) {
    var get = function (id) { return container.querySelector('#' + id); };
    var select = get('sheetsSelect');
    var review = get('sheetsPreview');
    var disconnect = get('sheetsDisconnect');
    var status = get('sheetsStatus');
    var save = get('sheetsSave');
    var auto = get('sheetsAutomatic');
    var autoHint = get('sheetsAutomaticHint');
    var linkLabel = get('sheetsLink');
    var [settings, linked] = await Promise.all([DB.getCfg(CONFIG), DB.getCfg(LINK)]);
    var automatic = await SheetsAutoSync.setting(linked, settings);
    var working = false;
    var ready = false;
    var needsSetup = 'Completa y guarda los tres campos en Configurar acceso de Google.';

    function refresh() {
      linkLabel.textContent = linked ? 'Hoja vinculada: ' + linked.name : 'Sin hoja vinculada';
      select.setAttribute('aria-busy', String(working));
      review.disabled = working || !ready || !linked;
      disconnect.hidden = !linked;
      disconnect.disabled = working;
      save.disabled = working;
      auto.checked = automatic.enabled;
      auto.disabled = working || !automatic.available;
      autoHint.textContent = automatic.available ?
        'Con Google autorizado, Azul envía y recibe cambios. Los borrados y los conflictos se revisan manualmente.' :
        'Disponible después de la primera sincronización manual con esta hoja.';
    }

    async function run(action) {
      if (working) return;
      working = true;
      status.textContent = '';
      refresh();
      try {
        await action();
      } catch (err) {
        if (err.status === 401) GoogleSheetsAccess.clearToken();
        status.textContent = err.message || 'No se pudo completar la conexión con Google Sheets.';
      } finally {
        working = false;
        if (status.isConnected) refresh();
      }
    }

    async function prepareGoogle() {
      ready = false;
      var saved = 'Configuración guardada en este navegador.';
      status.textContent = saved + ' Cargando Google Picker…';
      try {
        await GoogleSheetsAccess.load();
        ready = true;
        status.textContent = saved + ' Ya puedes seleccionar la copia de tu hoja.';
      } catch (err) {
        status.textContent = saved + ' Google Picker no está disponible. ' +
          (err.message || 'Revisa la conexión.') + ' Pulsa Seleccionar hoja para reintentar.';
      }
    }

    save.onclick = function () {
      run(async function () {
        var next = {
          clientId: get('sheetsClient').value.trim(),
          projectNumber: get('sheetsProject').value.trim(),
          apiKey: get('sheetsKey').value.trim()
        };
        if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(next.clientId)) {
          throw new Error('Revisa el ID de cliente web. Debe terminar en .apps.googleusercontent.com.');
        }
        if (!/^\d{5,}$/.test(next.projectNumber)) throw new Error('El número de proyecto debe contener solo dígitos.');
        if (!/^[\w-]{20,}$/.test(next.apiKey)) throw new Error('Revisa que hayas pegado la clave de API completa.');
        try {
          await DB.setCfg(CONFIG, next);
        } catch (_) {
          throw new Error('El navegador no pudo guardar la configuración. Revisa que esté permitido guardar datos del sitio.');
        }
        GoogleSheetsAccess.clearToken();
        settings = next;
        automatic = await SheetsAutoSync.setting(linked, settings);
        SheetsAutoSync.changed();
        await prepareGoogle();
      });
    };

    select.onclick = function () {
      run(async function () {
        if (!settings) {
          get('sheetsSetup').open = true;
          status.textContent = needsSetup;
          get('sheetsClient').focus();
          return;
        }
        if (!ready) {
          await prepareGoogle();
          return;
        }
        status.textContent = 'Abriendo la autorización de Google…';
        var token = await GoogleSheetsAccess.token(settings);
        var file = await GoogleSheetsAccess.select(settings, token);
        if (!file) {
          status.textContent = 'Selección cancelada.';
          return;
        }
        if (linked?.id !== file.id) await SheetsAutoSync.setEnabled(linked, settings, false);
        await DB.setCfg(LINK, file);
        linked = file;
        automatic = await SheetsAutoSync.setting(linked, settings);
        SheetsAutoSync.changed();
        status.textContent = 'Hoja seleccionada. Revisa los cambios antes de sincronizar.';
      });
    };

    review.onclick = function () {
      if (working) return;
      var release = SheetsAutoSync.pause();
      run(async function () {
        var token = await GoogleSheetsAccess.token(settings);
        status.textContent = 'Leyendo la hoja y comparando los registros…';
        var preview = await SheetsSync.preview(linked.id, token);
        if (!status.isConnected) return;
        var counts = preview.changes;
        var summary = [
          'Recibir en el Diario: ' + counts.download,
          'Enviar a Sheets: ' + counts.upload,
          'Eliminar del Diario: ' + counts.removeLocal,
          'Marcar como eliminados en Sheets: ' + counts.removeSheet
        ];
        if (preview.initializes) summary.push('Se creará la pestaña de sincronización de Azul.');
        var confirmed = await Modal.confirm({
          title: 'Revisar sincronización',
          message: '<strong>' + Utils.esc(preview.title) + '</strong><br>' + summary.join('<br>'),
          confirmLabel: 'Sincronizar',
          danger: !!(counts.removeLocal || counts.removeSheet)
        });
        if (!confirmed) {
          status.textContent = 'Sincronización cancelada.';
          return;
        }
        status.textContent = 'Sincronizando…';
        await SheetsSync.apply(preview, token);
        automatic = await SheetsAutoSync.setting(linked, settings);
        SheetsAutoSync.changed();
        status.textContent = 'Sincronización completada. ' + counts.download + ' recibidos y ' + counts.upload + ' enviados.';
      }).finally(release);
    };

    auto.onchange = function () {
      var enabled = auto.checked;
      run(async function () {
        await SheetsAutoSync.setEnabled(linked, settings, enabled);
        automatic = await SheetsAutoSync.setting(linked, settings);
        status.textContent = enabled ? 'Sincronización automática activada para esta hoja.' : 'Sincronización automática desactivada.';
      });
    };

    disconnect.onclick = function () {
      run(async function () {
        await SheetsAutoSync.setEnabled(linked, settings, false);
        await DB.setCfg(LINK, null);
        GoogleSheetsAccess.clearToken();
        linked = null;
        automatic = await SheetsAutoSync.setting(linked, settings);
        SheetsAutoSync.changed();
        status.textContent = 'Hoja desvinculada.';
      });
    };

    if (settings) {
      get('sheetsClient').value = settings.clientId;
      get('sheetsProject').value = settings.projectNumber;
      get('sheetsKey').value = settings.apiKey;
      run(prepareGoogle);
    } else {
      status.textContent = needsSetup;
    }
    refresh();
  }

  return { content: content, mount: mount };
})();
