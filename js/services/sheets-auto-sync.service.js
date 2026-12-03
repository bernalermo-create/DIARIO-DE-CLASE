/* Sincroniza la hoja autorizada solo después de un primer enlace confirmado. */
var SheetsAutoSync = (function () {
  'use strict';
  var KEY = 'sheetsAutomaticFile';
  var timer;
  var pending = false;
  var running = false;
  var paused = false;
  var started = false;
  var context;
  var onStatus;
  var onDownload;
  var generation = 0;

  async function setting(file, settings) {
    var [enabled, checkpoint] = await Promise.all([
      DB.getCfg(KEY), DB.getCfg('sheetsCheckpoint')
    ]);
    var available = !!file && !!settings && checkpoint?.file === file.id;
    return {
      available: available,
      enabled: available && enabled?.file === file.id && enabled?.clientId === settings.clientId
    };
  }

  async function selected() {
    var [file, settings] = await Promise.all([
      DB.getCfg('sheetsSelectedFile'), DB.getCfg('sheetsGoogleSettings')
    ]);
    if (!(await setting(file, settings)).enabled) return null;
    return { file: file, settings: settings };
  }

  function show(message, authorize) {
    onStatus?.(message, !!authorize);
  }

  function schedule() {
    if (!started) return;
    pending = true;
    if (running || paused || timer !== undefined || document.visibilityState === 'hidden') return;
    timer = setTimeout(function () {
      timer = undefined;
      return run();
    }, 250);
  }

  function changed() {
    generation++;
    schedule();
  }

  async function setEnabled(file, settings, enabled) {
    if (enabled && !(await setting(file, settings)).available) {
      throw new Error('Completa primero una sincronización manual con esta hoja.');
    }
    await DB.setCfg(KEY, enabled ? { file: file.id, clientId: settings.clientId } : null);
    changed();
  }

  function pause() {
    paused = true;
    return function () {
      paused = false;
      if (pending) schedule();
    };
  }

  async function authRequired() {
    show('Google Sheets: preparando la autorización…');
    await GoogleSheetsAccess.load();
    show('Google Sheets: autoriza el acceso para continuar la sincronización.', true);
  }

  async function run() {
    if (running || paused || document.visibilityState === 'hidden') return;
    running = true;
    pending = false;
    var version = generation;
    try {
      context = await selected();
      if (!context) { show(''); return; }
      if (!navigator.onLine) {
        show('Google Sheets: sin conexión. Los cambios quedan guardados en el Diario.');
        return;
      }
      var active = context;
      var token = GoogleSheetsAccess.activeToken(active.settings);
      if (!token) { await authRequired(); return; }
      show('Google Sheets: revisando cambios…');
      var preview = await SheetsSync.preview(active.file.id, token);
      if (!SheetsSync.safeForAutomatic(preview)) {
        show('Google Sheets: hay cambios que requieren revisión manual en Configuración.');
        return;
      }
      if (!preview.changes.upload && !preview.changes.download) {
        show('Google Sheets: al día.');
        return;
      }
      var changes = await SheetsSync.apply(preview, token, async function () {
        var current = await selected();
        return current?.file.id === active.file.id && current.settings.clientId === active.settings.clientId &&
          !paused && generation === version && navigator.onLine;
      });
      if (!changes) return;
      show('Google Sheets: ' + changes.upload + ' enviados y ' + changes.download + ' recibidos.');
      if (changes.download) onDownload?.();
    } catch (err) {
      if (err.status === 401) {
        GoogleSheetsAccess.clearToken();
        show('Google Sheets: la autorización caducó. Autoriza el acceso para continuar.', true);
      } else {
        show('Google Sheets: sincronización en pausa. ' + (err.message || 'Revisa la conexión.') +
          ' Puedes volver a revisar en Configuración.');
      }
    } finally {
      running = false;
      if (pending) schedule();
    }
  }

  async function authorize() {
    if (!context || running) return;
    var version = generation;
    try {
      show('Google Sheets: abriendo la autorización…');
      await GoogleSheetsAccess.token(context.settings);
      if (version === generation) schedule();
    } catch (err) {
      show('Google Sheets: ' + (err.message || 'La autorización está pendiente.'), true);
    }
  }

  function start(updateStatus, refreshHome) {
    if (started) return;
    started = true;
    onStatus = updateStatus;
    onDownload = refreshHome;
    window.addEventListener('online', schedule);
    window.addEventListener('pageshow', schedule);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') schedule();
    });
    schedule();
  }

  return { start: start, schedule: schedule, changed: changed, setting: setting,
    setEnabled: setEnabled, pause: pause, authorize: authorize };
})();
