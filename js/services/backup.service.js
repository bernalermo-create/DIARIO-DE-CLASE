/* Respaldo transportable del Diario. No incluye PIN, sesión ni credenciales. */
var BackupService = (function () {
  'use strict';
  var APP_ID = 'com.diarioclase.profesional';
  var TABLES = ['grupos', 'clases', 'horario', 'estudiantes'];
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var plain = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); };
  var safeId = function (s) { return typeof s === 'string' && /^[\w.:-]{1,120}$/.test(s) && !['__proto__','constructor','prototype'].includes(s); };
  var isDate = function (s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s;
  };
  var isHour = function (s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); };
  var textFields = {
    grupos: ['nombre','asignatura','grado','createdAt','updatedAt'],
    clases: ['periodo','tema','desarrollo','tarea','observaciones','asistencia','motivo','createdAt','updatedAt'],
    horario: ['aula','createdAt','updatedAt'],
    estudiantes: ['nombre','createdAt','updatedAt']
  };

  function validRows(rows, table) {
    if (!Array.isArray(rows)) throw new Error('La sección "' + table + '" debe ser una lista.');
    var ids = new Set();
    return rows.map(function (row, i) {
      function invalid() { throw new Error('Registro no válido o repetido en ' + table + ' (fila ' + (i + 1) + ').'); }
      if (!plain(row) || !safeId(row.id) || ids.has(row.id)) invalid();
      ids.add(row.id);
      var clean = { id: row.id };
      textFields[table].forEach(function (k) {
        if (!own(row,k) || row[k] == null) return;
        if (typeof row[k] === 'number' && k === 'grado') { clean[k] = String(row[k]); return; }
        if (typeof row[k] !== 'string') invalid();
        clean[k] = row[k];
      });
      if (table === 'grupos') {
        if (!clean.nombre || !clean.nombre.trim()) invalid();
        clean.color = /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : '#2D6A4F';
        clean.icono = Utils.GROUP_ICONS.includes(row.icono) ? row.icono : '📘';
        return clean;
      }
      if (!safeId(row.groupId)) invalid();
      clean.groupId = row.groupId;
      if (table === 'clases') {
        if (!isDate(row.fecha) || (row.fechaTarea && !isDate(row.fechaTarea))) invalid();
        clean.fecha = row.fecha;
        clean.fechaTarea = row.fechaTarea || '';
        ['tareaRevisada','destacado','cancelada'].forEach(function (k) { clean[k] = +row[k] === 1 ? 1 : 0; });
        // Se conserva la asistencia histórica sin activar un módulo de asistencia.
        if (plain(row.asistenciaLista)) invalid();
        if (Array.isArray(row.asistenciaLista)) clean.asistenciaLista = row.asistenciaLista;
      }
      if (table === 'horario') {
        if (!Number.isInteger(+row.dia) || +row.dia < 0 || +row.dia > 19 ||
            !isHour(row.horaInicio) || !isHour(row.horaFin) || row.horaInicio >= row.horaFin) invalid();
        clean.dia = +row.dia;
        clean.horaInicio = row.horaInicio;
        clean.horaFin = row.horaFin;
      }
      if (table === 'estudiantes') {
        if (!clean.nombre || !clean.nombre.trim()) invalid();
        if (Number.isSafeInteger(+row.numero)) clean.numero = +row.numero;
      }
      return clean;
    });
  }

  function validPrefs(prefs) {
    if (prefs === undefined) return {};
    if (!plain(prefs)) throw new Error('La configuración académica no es válida.');
    var checked = {};
    var validate = {
      academicPeriods: function (v) {
        return Array.isArray(v) && v.every(function (p) {
          return plain(p) && typeof p.nombre === 'string' && p.nombre.trim() &&
            isDate(p.inicio) && isDate(p.fin) && p.inicio <= p.fin;
        });
      },
      scheduleMode: function (v) { return ['semana','ciclo'].includes(v); },
      cycleDays: function (v) { return Number.isInteger(v) && v >= 2 && v <= 20; },
      cycleAutoMode: function (v) { return typeof v === 'boolean'; },
      cycleAnchor: function (v) {return plain(v) && isDate(v.date) && Number.isInteger(v.day) && v.day >= 0 && v.day < 20; },
      cycleCurrentDay: function (v) { return Number.isInteger(v) && v >= 0 && v < 20; }
    };
    Object.keys(validate).forEach(function (k) {
      if (!own(prefs,k)) return;
      if (prefs[k] !== null && !validate[k](prefs[k])) throw new Error('Configuración académica no válida: ' + k + '.');
      checked[k] = prefs[k];
    });
    return checked;
  }

  async function prepare(source) {
    if (typeof source !== 'string' && source.size > 12 * 1024 * 1024) throw new Error('El archivo supera 12 MB.');
    var raw = typeof source === 'string' ? source : await source.text();
    var obj;
    try { obj = JSON.parse(raw.replace(/^\uFEFF/, '')); }
    catch (_) { throw new Error('El archivo no es JSON válido.'); }
    if (!plain(obj) || (own(obj,'appId') && obj.appId !== APP_ID) ||
        (own(obj,'version') && ![1,2,3].includes(obj.version))) throw new Error('Archivo de Diario de Clase no reconocido.');
    var legacy = !obj.version || obj.version === 1;
    var oldNames = { grupos:'groups', clases:'classes', horario:'schedule', estudiantes:'students' };
    var data = {};
    TABLES.forEach(function (t) {
      if (own(obj,t)) data[t] = validRows(obj[t],t);
      else if (legacy && own(obj,oldNames[t])) data[t] = validRows(obj[oldNames[t]],t);
    });
    if (!own(data,'grupos') || !own(data,'clases') ||
        (obj.version === 3 && !TABLES.every(function(t) { return own(data,t); }))) {
      throw new Error('Faltan secciones obligatorias del respaldo.');
    }
    return { data: data, prefs: validPrefs(obj.configAcademica) };
  }

  async function plan(prepared) {
    var now = await DB.exportAll();
    var data = Object.assign({}, prepared.data);
    var selectedGroups = new Map(data.grupos.map(function (g) { return [g.id,g]; }));
    var existingGroups = new Map(now.grupos.map(function (g) { return [g.id,g]; }));
    var keptGroups = 0;
    ['clases','horario','estudiantes'].forEach(function (t) {
      var present = own(data,t);
      (present ? data[t] : now[t]).forEach(function (r) {
        if (selectedGroups.has(r.groupId)) return;
        if (present || !existingGroups.has(r.groupId)) {
          throw new Error('Hay registros de ' + t + ' que no tienen un grupo válido. No se cambió ningún dato.');
        }
        selectedGroups.set(r.groupId, existingGroups.get(r.groupId));
        keptGroups++;
      });
    });
    data.grupos = Array.from(selectedGroups.values());
    var counts = {};
    var preserved = [];
    var emptied = [];
    TABLES.forEach(function (t) {
      counts[t] = (own(data,t) ? data[t] : now[t]).length;
      if (!own(data,t)) preserved.push(t);
      else if (now[t].length && !data[t].length) emptied.push(t);
    });
    return { data:data, counts:counts, keptGroups:keptGroups, preserved:preserved, emptied:emptied };
  }

  return {
    validateRecords: validRows,

    async exportJSON() {
      try {
        var data = await DB.exportAll();
        var payload = Object.assign({ version: 3, exportedAt: new Date().toISOString(), appId: APP_ID }, data, {
          configAcademica: await DB.readAcademicPreferences()
        });
        var stamp = new Date().toTimeString().slice(0,8).replace(/:/g,'');
        var filename = 'diario-clase-' + Utils.today() + '-' + stamp + '.json';
        Utils.downloadBrowser(filename, JSON.stringify(payload,null,2), 'application/json');
        return { ok:true, filename:filename };
      } catch (_) {
        return { ok:false, msg:'No se pudo preparar el respaldo.' };
      }
    },
    async previewJSON(source) {
      try {
        var prepared = await prepare(source);
        var change = await plan(prepared);
        return Object.assign({ ok:true, prepared:prepared }, change);
      } catch (e) {
        return { ok:false, msg:e.message };
      }
    },
    async importJSON(source) {
      var preview = await this.previewJSON(source);
      if (!preview.ok) return preview;
      return this.apply(preview);
    },
    async apply(preview) {
      try {
        // Volver a leer antes de aplicar para no reasignar datos omitidos.
        var change = await plan(preview.prepared);
        await DB.importAll(change.data, { prefs:preview.prepared.prefs });
        return { ok:true, counts:change.counts };
      } catch (_) {
        return { ok:false, msg:'No se restauró el archivo. Los datos anteriores siguen intactos. Verifica el espacio del navegador.' };
      }
    },
    storageInfo() {
      var total = 0;
      try {
        for (var i=0; i<localStorage.length; i++) {
          var k = localStorage.key(i);
          if (DB.ownsBrowserStorageKey(k)) total += 2 * (k.length + (localStorage.getItem(k) || '').length);
        }
      } catch (_) {}
      var limit = 5 * 1024 * 1024;
      return { usedBytes:total, limitBytes:limit, pct:Math.round(total / limit * 100), usedLabel:Utils.bytes(total) };
    }
  };
})();
