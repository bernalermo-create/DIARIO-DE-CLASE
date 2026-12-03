/* Adaptador de la API de Sheets. Las pestañas heredadas se leen una sola vez. */
var SheetsStorage = (function () {
  'use strict';
  var TAB = 'Diario Azul (sincronización)';
  var LABEL = 'Diario de Clase Azul';
  var TABLES = ['grupos', 'clases', 'horario', 'estudiantes'];
  var LEGACY = ['Grupos', 'Clases', 'Horario', 'Estudiantes', 'Eliminados'];
  var IDENTIFIER = /^[\w.:-]{1,120}$/;
  var HEADER = ['Sección', 'ID', 'Eliminado en', 'Registro JSON'];
  var VERSION_ID_BASE = 1925000000;

  function validId(id) {
    return typeof id === 'string' && IDENTIFIER.test(id) && !['constructor', 'prototype', '__proto__'].includes(id);
  }

  function iso(value) {
    var date = typeof value === 'number' ? new Date(Date.UTC(1899, 11, 30) + value * 86400000) : new Date(value);
    return value !== '' && value != null && Number.isFinite(+date) ? date.toISOString() : '';
  }

  function day(value) {
    var local = typeof value === 'string' && value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (local) {
      var candidate = local[3] + '-' + local[2].padStart(2, '0') + '-' + local[1].padStart(2, '0');
      return iso(candidate).slice(0, 10) === candidate ? candidate : '';
    }
    return iso(value).slice(0, 10);
  }

  function hour(value) {
    if (typeof value === 'number') {
      var minutes = Math.round((((value % 1) + 1) % 1) * 1440) % 1440;
      return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
    }
    var time = String(value ?? '').trim();
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(time)) return time.split(':').slice(0, 2).join(':').padStart(5, '0');
    if (/^\d{4}-\d{2}-\d{2}T/.test(time) && iso(time)) {
      return new Date(Date.parse(time) - 300 * 60000).toISOString().slice(11, 16);
    }
    return time;
  }

  function flag(value) {
    return /^(1|true|s[ií])$/i.test(String(value).trim()) ? 1 : 0;
  }

  var columns = {
    grupos: { id: 'id', nombre: 'nombre', asignatura: 'asignatura', grado: 'grado', color: 'color', icono: 'icono', actualizadoen: 'updatedAt' },
    clases: { id: 'id', grupoid: 'groupId', fecha: 'fecha', periodo: 'periodo', tema: 'tema', desarrollo: 'desarrollo',
      tarea: 'tarea', fechaentrega: 'fechaTarea', fechatarea: 'fechaTarea', revisada: 'tareaRevisada', observaciones: 'observaciones',
      cancelada: 'cancelada', motivo: 'motivo', destacada: 'destacado', asistencia: 'asistencia', asistencialista: 'asistenciaLista', actualizadoen: 'updatedAt' },
    horario: { id: 'id', grupoid: 'groupId', dia: 'dia', horainicio: 'horaInicio', horafin: 'horaFin', aula: 'aula', actualizadoen: 'updatedAt' },
    estudiantes: { id: 'id', grupoid: 'groupId', numero: 'numero', nombre: 'nombre', actualizadoen: 'updatedAt' }
  };

  var converters = {
    fecha: day, fechaTarea: day, horaInicio: hour, horaFin: hour, updatedAt: iso,
    tareaRevisada: flag, cancelada: flag, destacado: flag, dia: Number, numero: Number,
    asistenciaLista: function (value) {
      var list = JSON.parse(value);
      if (!Array.isArray(list)) throw new Error('Lista histórica inválida.');
      return list;
    }
  };

  function legacyRows(values, table) {
    if (values.length < 2) return [];
    var keys = values[0].map(function (header) {
      var name = String(header).normalize('NFD').replace(/[\u0300-\u036f\s_]/g, '').toLowerCase();
      return Object.hasOwn(columns[table], name) ? columns[table][name] : '';
    });
    if (!keys.includes('id')) {
      throw new Error('La pestaña ' + table + ' no tiene una columna ID. Usa un respaldo con identificadores para evitar registros duplicados.');
    }
    var rows = values.slice(1).filter(function (row) { return row.some(function (v) { return v !== ''; }); });
    return rows.map(function (row, index) {
      try {
        var record = {};
        keys.forEach(function (key, i) {
          if (key && row[i] !== undefined && row[i] !== '') {
            record[key] = Object.hasOwn(converters, key) ? converters[key](row[i]) : String(row[i]);
            if (key === 'id' || key === 'groupId') record[key] = record[key].trim();
            if (['fecha', 'fechaTarea', 'updatedAt'].includes(key) && !record[key]) throw new Error('Fecha inválida.');
          }
        });
        return record;
      } catch (_) {
        throw new Error('Revisa la fila ' + (index + 2) + ' en ' + table + '.');
      }
    });
  }

  function entries(data, deleted) {
    var map = new Map();
    TABLES.forEach(function (table) {
      BackupService.validateRecords(data[table], table).forEach(function (record) {
        map.set(table + ':' + record.id, { table: table, id: record.id, record: record });
      });
    });
    deleted.forEach(function (entry) {
      if (!TABLES.includes(entry.table) || !validId(entry.id) || !entry.at) throw new Error('Hay un registro de eliminación inválido en Sheets.');
      var key = entry.table + ':' + entry.id;
      var previous = map.get(key);
      var timestamp = previous ? (previous.record ? iso(previous.record.updatedAt) : previous.at) : '';
      if (entry.at >= timestamp) map.set(key, entry);
    });
    return map;
  }

  function readLegacy(ranges) {
    var data = {};
    TABLES.forEach(function (table, i) { data[table] = legacyRows(ranges[i] || [], table); });
    var deleted = (ranges[4] || []).slice(1).filter(function (row) { return row.some(function (v) { return v !== ''; }); })
      .map(function (row) { return { id: String(row[0] ?? '').trim(), table: String(row[1] ?? '').trim().toLowerCase(), at: iso(row[2]) }; });
    return entries(data, deleted);
  }

  function readAzul(rows) {
    if (rows[0]?.[0] !== LABEL || rows[0]?.[1] !== '1' || !/^[1-9]\d*$/.test(rows[0]?.[2]) ||
        HEADER.some(function (cell, i) { return rows[1]?.[i] !== cell; })) {
      throw new Error('La pestaña de sincronización de Azul tiene un formato inesperado. Revisa el archivo antes de sincronizar.');
    }
    var data = Object.fromEntries(TABLES.map(function (table) { return [table, []]; }));
    var deleted = [];
    var seen = new Set();
    rows.slice(2).forEach(function (row, i) {
      var [table, id, at] = row;
      var key = table + ':' + id;
      if (!TABLES.includes(table) || !validId(id) || seen.has(key)) throw new Error('Revisa la fila ' + (i + 3) + ' de la pestaña de Azul.');
      seen.add(key);
      if (at) {
        if (row.slice(3).join('')) throw new Error('La eliminación contiene datos en la fila ' + (i + 3) + '.');
        deleted.push({ table: table, id: id, at: iso(at) });
        return;
      }
      var record;
      try { record = JSON.parse(row.slice(3).join('')); }
      catch (_) { throw new Error('Registro ilegible en la fila ' + (i + 3) + ' de Azul.'); }
      if (record?.id !== id) throw new Error('Identificador incoherente en la fila ' + (i + 3) + ' de Azul.');
      data[table].push(record);
    });
    var version = Number(rows[0][2]);
    if (!Number.isSafeInteger(version)) throw new Error('Versión de sincronización inválida.');
    return {
      version: version, records: entries(data, deleted), rowCount: rows.length,
      columnCount: rows.reduce(function (max, row) { return Math.max(max, row.length); }, 0)
    };
  }

  async function rejectedRequest(response, suffix, body) {
    var errorBody = (await response.json().catch(function () { return null; }))?.error;
    var failure = typeof errorBody?.message === 'string' && errorBody.message.match(/\brequests\[(\d+)\]/i);
    var operation = failure && Object.keys(body?.requests?.[Number(failure[1])] || {})[0];
    var readStage = suffix.startsWith('/values:batchGet') ? 'leer los registros' : 'identificar las pestañas';
    var stages = {
      addSheet: 'crear la pestaña de Azul',
      appendDimension: 'ampliar la pestaña de Azul',
      createDeveloperMetadata: 'proteger la versión de la escritura',
      updateCells: 'guardar los registros de Azul'
    };
    var stage = body ? stages[operation] || 'guardar la sincronización' : readStage;
    var status = /^[A-Z][A-Z0-9_]{1,40}$/.test(errorBody?.status || '') ? ' · ' + errorBody.status : '';
    return 'Google Sheets rechazó la solicitud al ' + stage + ' (HTTP 400' + status + ').';
  }

  async function request(file, token, suffix, body) {
    var response = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(file) + suffix, {
      method: body ? 'POST' : 'GET',
      headers: body ? { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } : { Authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) {
      var msg = {
        401: 'La autorización caducó. Autoriza a Google y vuelve a revisar.',
        403: 'Sheets denegó el acceso. Revisa los permisos del archivo y que la API de Google Sheets esté habilitada.',
        404: 'Google Sheets no encontró el archivo. Selecciónalo de nuevo.',
        429: 'Sheets recibió demasiadas solicitudes. Espera un momento y vuelve a revisar.'
      };
      var explanation = response.status === 400 ? await rejectedRequest(response, suffix, body) :
        msg[response.status] || 'Google Sheets no completó la operación (HTTP ' + response.status + ').';
      var error = new Error(explanation);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  async function read(file, token) {
    var metadata = new URLSearchParams({
      fields: 'properties(title),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))'
    });
    var workbook = await request(file, token, '?' + metadata);
    var sheets = workbook.sheets.map(function (sheet) { return sheet.properties; });
    var journal = sheets.find(function (sheet) { return sheet.title === TAB; });
    var names = journal ? [TAB] : LEGACY.filter(function (title) { return sheets.some(function (sheet) { return sheet.title === title; }); });
    if (!journal && !names.includes('Grupos')) throw new Error('Selecciona la copia del Diario que contiene la pestaña Grupos.');
    var search = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' });
    names.forEach(function (name) { search.append('ranges', "'" + name + "'"); });
    var values = await request(file, token, '/values:batchGet?' + search);
    var base = { title: workbook.properties.title, sheets: sheets, journal: journal };
    if (journal) return Object.assign(base, readAzul(values.valueRanges[0].values || []));
    var all = new Map(names.map(function (name, i) { return [name, values.valueRanges[i].values || []]; }));
    return Object.assign(base, { version: 0, rowCount: 0, records: readLegacy(LEGACY.map(function (name) { return all.get(name); })) });
  }

  function encode(entry) {
    if (!entry.record) return [entry.table, entry.id, entry.at];
    var json = JSON.stringify(entry.record);
    // Divide por puntos de código para que un emoji nunca quede partido entre celdas.
    var chunks = json.match(/[\s\S]{1,20000}/gu);
    return [entry.table, entry.id, ''].concat(chunks);
  }

  async function write(file, token, base, records) {
    var rows = [[LABEL, '1', String(base.version + 1)], HEADER].concat(Array.from(records.values(), encode));
    var width = Math.max.apply(null, rows.map(function (row) { return row.length; }));
    var height = Math.max(base.rowCount, rows.length);
    var sheetId = base.journal?.sheetId;
    var requests = [];
    if (!base.journal) {
      sheetId = 31415926;
      while (base.sheets.some(function (sheet) { return sheet.sheetId === sheetId; })) sheetId++;
      requests.push({ addSheet: { properties: {
        sheetId: sheetId, title: TAB, gridProperties: { rowCount: Math.max(100, height), columnCount: Math.max(10, width), frozenRowCount: 2 }
      } } });
    } else {
      var grid = base.journal.gridProperties;
      for (var [dimension, length, needed] of [['ROWS', grid.rowCount, height], ['COLUMNS', grid.columnCount, width]]) {
        if (needed > length) requests.push({ appendDimension: { sheetId: sheetId, dimension: dimension, length: needed - length } });
      }
    }
    // Dos intentos sobre la misma versión utilizan el mismo ID. Sheets rechaza
    // un ID de metadatos repetido y revierte todo ese lote.
    var revisionId = VERSION_ID_BASE + base.version;
    if (!Number.isSafeInteger(revisionId) || revisionId > 2147483647) throw new Error('Versión de sincronización fuera del rango admitido.');
    requests.push({ createDeveloperMetadata: { developerMetadata: {
      metadataId: revisionId, metadataKey: 'DiarioDeClaseAzulRevision', metadataValue: String(base.version),
      location: { sheetId: sheetId }, visibility: 'DOCUMENT'
    } } });
    requests.push({ updateCells: {
      range: { sheetId: sheetId, startRowIndex: 0, endRowIndex: height, startColumnIndex: 0,
        endColumnIndex: Math.max(width, base.columnCount || 0) },
      fields: 'userEnteredValue',
      rows: rows.map(function (row) {
        return { values: row.map(function (value) { return { userEnteredValue: { stringValue: value } }; }) };
      })
    } });
    await request(file, token, ':batchUpdate', { requests: requests });
  }

  return { read: read, write: write, entries: entries, tables: TABLES, iso: iso };
})();
