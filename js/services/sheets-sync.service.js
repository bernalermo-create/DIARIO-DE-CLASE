/* Fusión bidireccional de los registros de Azul con el archivo seleccionado. */
var SheetsSync = (function () {
  'use strict';
  var TABLES = SheetsStorage.tables;
  var CONFIG_KEY = 'sheetsCheckpoint';
  var encoder = new TextEncoder();
  var busy = false;

  function recordContent(entry) {
    if (!entry?.record) return null;
    var record = entry.record;
    return JSON.stringify(Object.fromEntries(Object.keys(record).sort().filter(function (key) {
      return !['createdAt', 'updatedAt'].includes(key) && record[key] !== '' &&
        !(Array.isArray(record[key]) && record[key].length === 0);
    }).map(function (key) { return [key, record[key]]; })));
  }

  function snapshot(map) {
    return JSON.stringify(Array.from(map.keys()).sort().map(function (key) {
      return [key, recordContent(map.get(key))];
    }));
  }

  async function digest(value) {
    if (value === null) return null;
    var bytes = await crypto.subtle.digest('SHA-256', encoder.encode(value));
    return Array.from(new Uint8Array(bytes), function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
  }

  function timestamp(entry) {
    return entry?.record ? SheetsStorage.iso(entry.record.updatedAt) : entry?.at || '';
  }

  function possibleDuplicates(local, remote) {
    // Dos IDs distintos con el mismo contenido pueden ser un registro recreado o dos registros legítimos.
    function signature(entry) {
      var content = JSON.parse(recordContent(entry));
      delete content.id;
      return entry.table + ':' + JSON.stringify(content);
    }
    var onlyHere = new Set();
    local.forEach(function (entry, key) {
      if (!remote.has(key)) onlyHere.add(signature(entry));
    });
    return Array.from(remote.entries()).some(function ([key, entry]) {
      return entry.record && !local.has(key) && onlyHere.has(signature(entry));
    });
  }

  async function reconcile(file, local, remote, checkpoint) {
    var last = checkpoint?.file === file ? checkpoint : null;
    if (last && remote.version < last.version) {
      throw new Error('Falta la versión de Sheets que este navegador sincronizó. Revisa si se restauró o cambió la pestaña de Azul.');
    }
    if (!last && possibleDuplicates(local, remote.records)) {
      throw new Error('Hay registros iguales con identificadores distintos. Revisa los posibles duplicados en el Diario y la copia antes de sincronizar.');
    }
    var keys = Array.from(new Set([...local.keys(), ...remote.records.keys(), ...Object.keys(last?.records || {})])).sort();
    var merged = new Map();
    var changes = { download: 0, upload: 0, removeLocal: 0, removeSheet: 0 };
    var conflicts = 0;
    var anchors = {};
    var now = new Date().toISOString();
    var candidates = await Promise.all(keys.map(async function (key) {
      var here = local.get(key);
      var there = remote.records.get(key);
      var current = recordContent(here);
      var stored = recordContent(there);
      return { key: key, here: here, there: there, current: current, stored: stored,
        currentHash: await digest(current), storedHash: await digest(stored) };
    }));

    for (var item of candidates) {
      var key = item.key;
      var here = item.here;
      var there = item.there;
      var current = item.currentHash;
      var stored = item.storedHash;
      var winner;

      if (current === stored) {
        winner = there || here;
      } else if (last && Object.hasOwn(last.records, key)) {
        var previous = last.records[key];
        if (!there && previous !== null) {
          // Un registro sincronizado desapareció de la pestaña sin una marca de eliminación.
          conflicts++;
          continue;
        }
        if (stored === previous) {
          winner = here || { table: there.table, id: there.id, at: now };
        } else if (current === previous) {
          winner = there;
        }
      } else if (!here) {
        winner = there;
      } else if (!there) {
        winner = here;
      } else {
        var localAt = timestamp(here);
        var remoteAt = timestamp(there);
        // En el primer enlace solo se elige un ganador si las fechas son concluyentes.
        if (localAt > remoteAt) winner = here;
        if (remoteAt > localAt) winner = there;
      }

      if (!winner && current !== stored) {
        conflicts++;
        continue;
      }
      if (winner) merged.set(key, winner);
      var content = recordContent(winner);
      if (winner) anchors[key] = content === item.current ? current : stored;
      if (content !== item.current) changes[content === null ? 'removeLocal' : 'download']++;
      if (content !== item.stored) changes[content === null ? 'removeSheet' : 'upload']++;
    }

    if (conflicts) {
      throw new Error('Hay ' + conflicts + ' registro(s) con cambios incompatibles. Exporta un respaldo y revisa las diferencias antes de volver a sincronizar.');
    }
    var data = Object.fromEntries(TABLES.map(function (table) { return [table, []]; }));
    merged.forEach(function (entry) {
      if (entry.record) data[entry.table].push(entry.record);
    });
    var groupIds = new Set(data.grupos.map(function (group) { return group.id; }));
    if (TABLES.slice(1).some(function (table) {
      return data[table].some(function (record) { return !groupIds.has(record.groupId); });
    })) throw new Error('Hay clases, horarios o estudiantes sin un grupo válido. Corrige los grupos antes de sincronizar.');

    return { data: data, records: merged, anchors: anchors, changes: changes };
  }

  async function prepare(file, token) {
    var [data, remote, checkpoint] = await Promise.all([
      DB.exportAll(), SheetsStorage.read(file, token), DB.getCfg(CONFIG_KEY)
    ]);
    var local = SheetsStorage.entries(data, []);
    var result = await reconcile(file, local, remote, checkpoint);
    return Object.assign(result, {
      file: file, title: remote.title, remote: remote, localSignature: snapshot(local),
      checkpoint: checkpoint, initializes: remote.version === 0
    });
  }

  function checkPreview(before, current) {
    if (before.localSignature !== current.localSignature || before.title !== current.title ||
        before.remote.version !== current.remote.version || snapshot(before.remote.records) !== snapshot(current.remote.records) ||
        JSON.stringify(before.checkpoint) !== JSON.stringify(current.checkpoint) ||
        JSON.stringify(before.changes) !== JSON.stringify(current.changes)) {
      throw new Error('Los datos cambiaron desde la vista previa. Vuelve a revisar la sincronización.');
    }
  }

  function safeForAutomatic(preview) {
    return !preview.initializes && preview.checkpoint?.file === preview.file &&
      !preview.changes.removeLocal && !preview.changes.removeSheet;
  }

  async function apply(preview, token, automaticCheck) {
    if (busy) throw new Error('Ya hay una sincronización en curso.');
    busy = true;
    try {
      var current = await prepare(preview.file, token);
      checkPreview(preview, current);
      if (automaticCheck && (!safeForAutomatic(current) || !await automaticCheck())) return null;
      var writes = current.initializes || current.changes.upload || current.changes.removeSheet;
      if (writes) await SheetsStorage.write(current.file, token, current.remote, current.records);

      await DB.updateLocal(function (state) {
        if (current.localSignature !== snapshot(SheetsStorage.entries(state.data, [])) ||
            JSON.stringify(state.prefs[CONFIG_KEY]) !== JSON.stringify(current.checkpoint)) {
          throw new Error('El Diario cambió durante la sincronización. Vuelve a revisar antes de continuar.');
        }
        if (current.changes.download || current.changes.removeLocal) state.data = current.data;
        state.prefs[CONFIG_KEY] = { file: current.file, version: current.remote.version + (writes ? 1 : 0), records: current.anchors };
      }, !!(current.changes.download || current.changes.removeLocal));
      return current.changes;
    } finally {
      busy = false;
    }
  }

  return { preview: prepare, apply: apply, safeForAutomatic: safeForAutomatic };
})();
