const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.resolve(__dirname, '../../js');
const copyId = 'copia_ficticia_123';
const stamp = '2026-11-25T18:00:00.000Z';
const legacy = {
  Grupos: [['ID', 'Nombre', 'Asignatura', 'Grado'], ['grupo-9', 'Grupo 9', 'Ciencias', 9]],
  Clases: [['ID', 'GrupoID', 'Fecha', 'Tema', 'ActualizadoEn'], ['clase-1', 'grupo-9', '25/11/2026', 'Ecosistemas', stamp]],
  Horario: [['ID', 'GrupoID', 'Dia', 'HoraInicio', 'HoraFin'], ['bloque-1', 'grupo-9', 0, 7 / 24, 8 / 24]],
  Estudiantes: [['ID', 'GrupoID', 'Numero', 'Nombre'], ['estudiante-1', 'grupo-9', 1, 'Estudiante ficticio']],
  Archivo: [['=TODAY()', 'Comentario que debe quedar intacto']]
};

function copyWorkbook() {
  const state = {
    tabs: new Map(Object.entries(structuredClone(legacy)).map(([name, values], index) => [name, {
      values, properties: { title: name, sheetId: index, gridProperties: { rowCount: 20, columnCount: 20 } }
    }])),
    guards: new Set(),
    reads: 0,
    writes: 0,
    broken: false,
    lostReply: false,
    rejectWrite: null,
    beforeBatch: null
  };
  const response = (data, status = 200) => ({ ok: status === 200, status, json: async () => data });
  state.fetch = async (input, options) => {
    const url = new URL(input);
    assert.equal(url.hostname, 'sheets.googleapis.com');
    assert.ok(url.pathname.startsWith('/v4/spreadsheets/' + copyId));
    assert.equal(options.headers.Authorization, 'Bearer token-de-prueba');
    if (url.pathname.endsWith('/values:batchGet')) {
      const names = url.searchParams.getAll('ranges').map(range => range.slice(1, -1));
      return response({ valueRanges: names.map(name => ({ values: structuredClone(state.tabs.get(name).values) })) });
    }
    if (options.method === 'GET') {
      state.reads++;
      const fields = 'properties(title),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))';
      if (url.searchParams.get('fields') !== fields) {
        return response({ error: { status: 'INVALID_ARGUMENT', message: 'Invalid fields selection' } }, 400);
      }
      return response({
        properties: { title: 'Copia de pruebas' },
        sheets: [...state.tabs.values()].map(tab => ({ properties: structuredClone(tab.properties) }))
      });
    }
    await state.beforeBatch?.();
    if (state.broken) return response({}, 503);
    const { requests } = JSON.parse(options.body);
    if (state.rejectWrite) {
      const index = requests.findIndex(req => Object.hasOwn(req, state.rejectWrite));
      return response({ error: { status: 'INVALID_ARGUMENT', message: 'Invalid requests[' + index + ']: Estudiante ficticio' } }, 400);
    }
    const tabs = structuredClone(state.tabs);
    const guards = new Set(state.guards);
    for (const command of requests) {
      if (command.addSheet) {
        const props = command.addSheet.properties;
        if (tabs.has(props.title)) return response({}, 400);
        tabs.set(props.title, { values: [], properties: props });
      }
      assert.equal(Object.hasOwn(command, 'addNamedRange'), false);
      if (command.createDeveloperMetadata) {
        const meta = command.createDeveloperMetadata.developerMetadata;
        assert.ok(Number.isInteger(meta.metadataId) && meta.metadataId > 0 && meta.metadataId <= 2147483647);
        assert.equal(meta.visibility, 'DOCUMENT');
        assert.ok([...tabs.values()].some(tab => tab.properties.sheetId === meta.location.sheetId));
        if (guards.has(meta.metadataId)) return response({}, 400);
        guards.add(meta.metadataId);
      }
      if (command.updateCells) {
        const { range, rows } = command.updateCells;
        const tab = [...tabs.values()].find(sheet => sheet.properties.sheetId === range.sheetId);
        assert.match(tab.properties.title, /^Diario Azul/);
        assert.equal(command.updateCells.fields, 'userEnteredValue');
        tab.values = rows.map(row => row.values.map(cell => {
          assert.deepEqual(Object.keys(cell.userEnteredValue), ['stringValue']);
          return cell.userEnteredValue.stringValue;
        }));
      }
    }
    state.writes++;
    state.tabs = tabs;
    state.guards = guards;
    if (state.lostReply) throw new TypeError('Conexión perdida después del lote');
    return response({});
  };
  return state;
}

async function device(book, authorized = true) {
  const values = new Map();
  const queue = [];
  const events = new Map();
  const notices = [];
  const document = { visibilityState: 'visible', addEventListener: (name, handler) => events.set(name, handler) };
  const navigator = { onLine: true };
  let downloaded = 0;
  let prompts = 0;
  const token = 'token-de-prueba';
  const context = vm.createContext({
    window: { addEventListener: (name, handler) => events.set(name, handler) },
    document, navigator, setTimeout: callback => queue.push(callback),
    GoogleSheetsAccess: {
      activeToken: () => authorized ? token : null,
      load: async () => {},
      token: async () => { prompts++; authorized = true; return token; },
      clearToken: () => { authorized = false; }
    },
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: key => values.delete(key)
    },
    console: { log() {} }, crypto: webcrypto, TextEncoder, URLSearchParams, AbortSignal,
    fetch: book.fetch
  });
  for (const file of ['db', 'utils', 'services/backup.service', 'services/sheets-storage.service', 'services/sheets-sync.service',
    'services/sheets-auto-sync.service']) {
    vm.runInContext(readFileSync(path.join(root, file + '.js'), 'utf8'), context, { filename: file });
  }
  const { DB, SheetsSync, SheetsAutoSync } = context;
  await DB.init();
  const file = { id: copyId, name: 'Copia de pruebas' };
  const settings = { clientId: 'cliente-ficticio' };
  return {
    db: DB,
    preview: () => SheetsSync.preview(copyId, token),
    apply: preview => SheetsSync.apply(preview, token),
    setupAuto: async () => {
      await DB.setCfg('sheetsSelectedFile', file);
      await DB.setCfg('sheetsGoogleSettings', settings);
      await SheetsAutoSync.setEnabled(file, settings, true);
    },
    start: () => SheetsAutoSync.start((message, auth) => notices.push({ message, auth }), () => downloaded++),
    schedule: SheetsAutoSync.schedule,
    authorize: SheetsAutoSync.authorize,
    fire: event => events.get(event)(),
    document, navigator, notices,
    downloaded: () => downloaded,
    prompts: () => prompts,
    flush: async () => {
      while (queue.length) await queue.shift()();
    }
  };
}

const data = value => JSON.parse(JSON.stringify(value));
const changes = (download = 0, upload = 0, removeLocal = 0, removeSheet = 0) => ({
  download, upload, removeLocal, removeSheet
});
const sampleClass = (id, topic) => ({ id, groupId: 'grupo-9', fecha: '2026-12-02', tema: topic, updatedAt: stamp });

test('lee una copia de hoja antigua, sincroniza una clase, conserva sus pestañas y evita duplicados', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  const before = await a.preview();
  assert.equal(book.writes, 0);
  assert.equal((await a.db.exportAll()).clases.length, 0);
  assert.equal(before.title, 'Copia de pruebas');
  assert.deepEqual(data(before.changes), changes(4));
  await a.apply(before);
  const initial = await a.db.exportAll();
  assert.equal(initial.clases[0].fecha, '2026-11-25');
  assert.equal(initial.horario[0].horaInicio, '07:00');
  assert.equal(initial.estudiantes[0].nombre, 'Estudiante ficticio');
  await a.db.upsert('clases', sampleClass('clase-local', '= texto literal 😀'));
  assert.deepEqual(data(await a.apply(await a.preview())), changes(0, 1));
  assert.deepEqual(data(await a.apply(await a.preview())), changes());
  assert.equal(book.writes, 2);
  const b = await device(book);
  await b.apply(await b.preview());
  assert.deepEqual(data((await b.db.getAll('clases')).map(row => row.id).sort()), ['clase-1', 'clase-local']);
  assert.equal((await b.db.getById('clases', 'clase-local')).tema, '= texto literal 😀');
  for (const [title, rows] of Object.entries(legacy)) assert.deepEqual(book.tabs.get(title).values, rows);
});

test('una respuesta perdida se recupera sin volver a enviar la clase', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  await a.apply(await a.preview());
  await a.db.upsert('clases', sampleClass('clase-local', 'Una sola vez'));
  book.lostReply = true;
  await assert.rejects(a.apply(await a.preview()), /Conexión perdida/);
  book.lostReply = false;
  assert.equal(book.writes, 2);
  assert.deepEqual(data(await a.apply(await a.preview())), changes());
  assert.equal(book.writes, 2);
});

test('un cambio incompatible detiene la sincronización sin sobrescribir ninguno', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  const b = await device(book);
  await a.apply(await a.preview());
  await b.apply(await b.preview());
  await a.db.upsert('clases', sampleClass('clase-1', 'Edición A'));
  await b.db.upsert('clases', sampleClass('clase-1', 'Edición B'));
  await a.apply(await a.preview());
  await assert.rejects(b.preview(), /cambios incompatibles/);
  assert.equal((await b.db.getById('clases', 'clase-1')).tema, 'Edición B');
  assert.equal(book.writes, 2);
});

test('dos escrituras simultáneas no pierden registros de ninguno de los dos navegadores', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  const b = await device(book);
  await a.apply(await a.preview());
  await b.apply(await b.preview());
  await a.db.upsert('clases', sampleClass('clase-a', 'A'));
  await b.db.upsert('clases', sampleClass('clase-b', 'B'));
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  let arrivals = 0;
  book.beforeBatch = async () => {
    if (++arrivals === 2) release();
    await barrier;
  };
  const result = await Promise.allSettled([a.apply(await a.preview()), b.apply(await b.preview())]);
  assert.equal(result.filter(item => item.status === 'fulfilled').length, 1);
  book.beforeBatch = null;
  await a.apply(await a.preview());
  await b.apply(await b.preview());
  await a.apply(await a.preview());
  for (const client of [a, b]) {
    assert.deepEqual(data((await client.db.getAll('clases')).map(row => row.id).sort()), ['clase-1', 'clase-a', 'clase-b']);
  }
});

test('las eliminaciones confirmadas se propagan sin borrar las filas heredadas', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  const b = await device(book);
  await a.apply(await a.preview());
  await b.apply(await b.preview());
  await a.db.remove('clases', 'clase-1');
  assert.deepEqual(data(await a.apply(await a.preview())), changes(0, 0, 0, 1));
  assert.deepEqual(data(await b.apply(await b.preview())), changes(0, 0, 1, 0));
  assert.equal((await b.db.getAll('clases')).length, 0);
  await b.apply(await b.preview());
  assert.equal((await b.db.getAll('clases')).length, 0);
  assert.deepEqual(book.tabs.get('Clases').values, legacy.Clases);
});

test('una falla de Google deja intacto el navegador y solo se escribe después de confirmar', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  const preview = await a.preview();
  assert.equal((await a.db.exportAll()).grupos.length, 0);
  book.broken = true;
  await assert.rejects(a.apply(preview), /HTTP 503/);
  assert.equal((await a.db.exportAll()).grupos.length, 0);
  assert.equal(book.writes, 0);
});

test('un rechazo 400 distingue la operación y omite los datos que Google devuelva', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  const preview = await a.preview();
  book.rejectWrite = 'updateCells';
  await assert.rejects(a.apply(preview), error => {
    assert.match(error.message, /guardar los registros de Azul \(HTTP 400 · INVALID_ARGUMENT\)/);
    assert.doesNotMatch(error.message, /Estudiante ficticio/);
    return true;
  });
  assert.equal(book.writes, 0);
  assert.equal((await a.db.exportAll()).grupos.length, 0);
});

test('una hoja antigua sin IDs se rechaza antes de cualquier escritura', async () => {
  const book = copyWorkbook();
  book.tabs.get('Grupos').values = [['Nombre'], ['Grupo 9']];
  const a = await device(book);
  await assert.rejects(a.preview(), /columna ID/);
  assert.equal(book.writes, 0);
});

test('un registro idéntico con ID distinto requiere revisión en el primer enlace', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  await a.db.upsert('grupos', { id: 'grupo-duplicado', nombre: 'Grupo 9', asignatura: 'Ciencias', grado: '9' });
  await assert.rejects(a.preview(), /identificadores distintos/);
  assert.equal(book.writes, 0);
});

test('guardar una clase y volver al Diario sincroniza la copia una sola vez', async () => {
  const book = copyWorkbook();
  const computer = await device(book);
  const phone = await device(book);
  await computer.apply(await computer.preview());
  await phone.apply(await phone.preview());
  await computer.setupAuto();
  await phone.setupAuto();
  computer.start();
  phone.start();
  await computer.flush();
  await phone.flush();
  assert.equal(book.writes, 1);

  await computer.db.upsert('clases', sampleClass('clase-automatica', 'Clase automática ficticia'));
  computer.schedule();
  computer.schedule();
  await computer.flush();
  assert.match(computer.notices.at(-1).message, /1 enviados y 0 recibidos/);
  assert.equal(book.writes, 2);
  phone.fire('visibilitychange');
  await phone.flush();
  assert.match(phone.notices.at(-1).message, /0 enviados y 1 recibidos/);
  assert.equal(phone.downloaded(), 1);
  assert.equal((await phone.db.getById('clases', 'clase-automatica')).tema, 'Clase automática ficticia');
  phone.fire('pageshow');
  await phone.flush();
  assert.match(phone.notices.at(-1).message, /al día/);
  assert.equal(book.writes, 2);
  assert.equal((await phone.db.getAll('clases')).length, 2);
  for (const [title, rows] of Object.entries(legacy)) assert.deepEqual(book.tabs.get(title).values, rows);
});

test('una sesión nueva pide autorización y una conexión recuperada envía lo pendiente', async () => {
  const book = copyWorkbook();
  const a = await device(book, false);
  await a.apply(await a.preview());
  await a.setupAuto();
  const reads = book.reads;
  a.start();
  await a.flush();
  assert.equal(a.notices.at(-1).auth, true);
  assert.equal(a.prompts(), 0);
  assert.equal(book.reads, reads);
  a.navigator.onLine = false;
  await a.db.upsert('clases', sampleClass('clase-sin-red', 'Guardada sin internet'));
  a.schedule();
  await a.flush();
  assert.match(a.notices.at(-1).message, /sin conexión/);
  assert.equal(book.writes, 1);
  a.navigator.onLine = true;
  a.fire('online');
  await a.flush();
  await a.authorize();
  await a.flush();
  assert.equal(a.prompts(), 1);
  assert.equal(book.writes, 2);
});

test('un borrado queda para revisión y cambiar de archivo no transfiere datos automáticamente', async () => {
  const book = copyWorkbook();
  const a = await device(book);
  await assert.rejects(a.setupAuto(), /primero una sincronización manual/);
  await a.apply(await a.preview());
  await a.setupAuto();
  a.start();
  await a.flush();
  await a.db.remove('clases', 'clase-1');
  await a.db.upsert('clases', sampleClass('pendiente', 'En espera de revisión'));
  a.schedule();
  await a.flush();
  assert.match(a.notices.at(-1).message, /revisión manual/);
  assert.equal(book.writes, 1);

  const reads = book.reads;
  await a.db.setCfg('sheetsSelectedFile', { id: 'archivo_distinto', name: 'Otro archivo' });
  a.schedule();
  await a.flush();
  assert.equal(book.reads, reads);
  assert.equal(book.writes, 1);
  assert.equal(a.notices.at(-1).message, '');
});
