/* ═══════════════════════════════════════════════════════════════
   clase-form.view.js — Formulario de registro / edición de clase
   Versión optimizada para uso rápido en celular (durante o al terminar la clase)
═══════════════════════════════════════════════════════════════ */

var ClaseFormView = (function () {
  'use strict';

  return {
    async render(container, params) {
      params = params || {};
      var editId     = params.classId || null;
      var preGroupId = params.groupId || null;
      var grupos     = await GroupsService.getAll();
      var existing   = editId ? await ClassesService.getById(editId) : null;
      var copySource = (!existing && params.copyFrom) ? await ClassesService.getById(params.copyFrom) : null;

      var latestDraft = !editId ? await DraftService.get() : null;
      var resuming = !!(params.resumeDraft && latestDraft);
      var canWriteDraft = !editId && (!latestDraft || resuming);
      var draftSlotWarning = false;
      var wroteDraft = resuming;
      var d = existing || (resuming ? latestDraft : null) || {
        groupId: preGroupId || (copySource ? copySource.groupId : ''),
        fecha: Utils.today(),
        periodo: copySource ? (copySource.periodo || '') : '',
        tema: copySource ? (copySource.tema || '') : '',
        desarrollo: copySource ? (copySource.desarrollo || '') : '',
        tarea: copySource ? (copySource.tarea || '') : '',
        fechaTarea: '', tareaRevisada: 0,
        observaciones: '', destacado: 0,
        cancelada: params.precancelada ? 1 : 0, motivo: ''
      };

      if (!grupos.length) {
        container.innerHTML =
          '<div class="empty-state card"><div class="empty-icon">🏫</div>' +
          '<p class="empty-title">Primero crea un grupo</p>' +
          '<p class="empty-desc">Necesitas al menos un grupo para registrar una clase.</p>' +
          '<button class="btn btn-primary mt-3" id="btnGoGrupos">Crear grupo</button></div>';
        document.getElementById('btnGoGrupos').onclick = function () { Router.go('grupos'); };
        return;
      }

      Router.setTitle(editId ? 'Editar clase' : (copySource ? 'Copiar tarea' : 'Registrar clase'));

      // Botón para usar última clase como plantilla (solo en nuevas clases)
      var lastClassBtn = '';
      if (!editId && !copySource) {
        lastClassBtn =
          '<button type="button" class="btn btn-sm btn-secondary" id="fcUseLast" style="margin-bottom:12px;width:100%">' +
            'Usar última clase como plantilla' +
          '</button>';
      }

      container.innerHTML =
        '<div class="page-header desk-form-header"><div><p class="desk-kicker">BITÁCORA · REGISTRO</p>' +
          '<h1 class="page-title">' + (editId ? 'Editar clase' : (copySource ? '📋 Copiar tarea' : 'Registrar clase')) + '</h1><p class="page-subtitle">Anota lo trabajado y deja lista la próxima tarea.</p></div>' +
          '<button class="btn btn-secondary btn-sm" id="fcCancel">Salir del formulario</button>' +
        '</div>' +

        (copySource ? '<div class="card" style="padding:10px 14px;margin-bottom:12px;border-left:3px solid var(--accent)"><p class="text-sm" style="margin:0">Copiando tema/tarea de la clase del ' + Utils.esc(copySource.fecha) + '. Ajusta lo que necesites.</p></div>' : '') +

        (!editId ? '<div class="desk-draft-callout desk-form-draft"><div class="desk-metric-icon mint">' + DeskIcon('pencil') +
          '</div><div><strong id="fcDraftStatus" role="status">' + (resuming ? 'Borrador recuperado' :
            (latestDraft ? 'Tu borrador anterior se conserva' : 'Borrador automático')) + '</strong><p id="fcDraftHint">' +
              (latestDraft && !resuming ? 'Puedes continuar el anterior o registrar esta clase aparte.' : 'Se guarda en este navegador mientras escribes.') +
            '</p></div>' +
            (latestDraft && !resuming ? '<button class="btn btn-secondary btn-sm" id="fcResume">Continuar anterior</button>' : '') +
            (resuming ? '<button class="btn btn-secondary btn-sm" id="fcDiscard">Descartar borrador</button>' : '') +
            '</div>' : '') +
        '<div class="card desk-form-card">' +

          /* Grupo + Fecha */
          '<div class="form-row">' +
            '<div class="field">' +
              '<label class="field-label" for="fcGroup">Grupo <span class="field-req">*</span></label>' +
              '<select class="select" id="fcGroup">' +
                '<option value="">Seleccionar grupo…</option>' +
                grupos.map(function (g) {
                  return '<option value="' + g.id + '"' + (d.groupId === g.id ? ' selected' : '') + '>' +
                    Utils.esc(g.nombre + (g.asignatura ? ' — ' + g.asignatura : '')) + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div class="field">' +
              '<label class="field-label" for="fcFecha">Fecha <span class="field-req">*</span></label>' +
              '<input class="input" type="date" id="fcFecha" value="' + Utils.esc(d.fecha) + '">' +
            '</div>' +
          '</div>' +
          '<p class="text-xs text-muted" id="fcPeriodoLabel" style="margin:6px 2px 0"></p>' +
          '<input type="hidden" id="fcPeriodo" value="' + Utils.esc(d.periodo) + '">' +

          '<div class="field mt-3" id="fcSiblingsWrap" style="display:none">' +
            '<label class="field-label">Duplicar a otros grupos del mismo grado</label>' +
            '<div id="fcSiblingsList" class="flex gap-2" style="flex-wrap:wrap"></div>' +
          '</div>' +

          lastClassBtn +
          /* No hubo clase */
          '<label class="mt-3" style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;font-weight:600;padding:10px 12px;background:var(--bg);border-radius:var(--r-sm)">' +
            '<input type="checkbox" id="fcCancelada"' + (+d.cancelada ? ' checked' : '') + '>' +
            '❌ No hubo clase este día' +
          '</label>' +
          '<div id="fcMotivoWrap" style="display:' + (+d.cancelada ? '' : 'none') + ';margin-top:10px">' +
            '<label class="field-label" for="fcMotivo">Motivo <span class="field-req">*</span></label>' +
            '<select class="select" id="fcMotivo">' +
              '<option value="">Seleccionar…</option>' +
              ['Día festivo / feriado', 'Reunión de docentes', 'Actividad institucional', 'Paro / huelga', 'Incapacidad médica', 'Suspensión de clases', 'Permiso / diligencia personal', 'Otro'].map(function (m) {
                return '<option value="' + Utils.esc(m) + '"' + (d.motivo === m ? ' selected' : '') + '>' + Utils.esc(m) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +

          '<div id="fcContentSection" style="display:' + (+d.cancelada ? 'none' : '') + '">' +

            '<div class="field mt-3">' +
              '<label class="field-label" for="fcTema">Tema de la clase</label>' +
              '<input class="input" type="text" id="fcTema" inputmode="text" autocomplete="off" placeholder="Ej: Ecuaciones de primer grado" value="' + Utils.esc(d.tema) + '">' +
            '</div>' +
            '<div class="field">' +
              '<label class="field-label" for="fcDesarrollo">Desarrollo</label>' +
              '<textarea class="textarea" id="fcDesarrollo" rows="4" placeholder="¿Qué se hizo durante la clase?">' + Utils.esc(d.desarrollo) + '</textarea>' +
            '</div>' +
            '<div class="field">' +
              '<label class="field-label" for="fcTarea">Tarea (opcional)</label>' +
              '<textarea class="textarea" id="fcTarea" rows="2" placeholder="Describe la tarea o actividad para casa…">' + Utils.esc(d.tarea) + '</textarea>' +
            '</div>' +
            '<div class="field" id="fcFechaEntregaWrap" style="' + (d.tarea ? '' : 'display:none') + '">' +
              '<label class="field-label" for="fcFechaTarea">Fecha de entrega</label>' +
              '<input class="input" type="date" id="fcFechaTarea" value="' + Utils.esc(d.fechaTarea) + '">' +
            '</div>' +
            (existing ?
              '<label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;margin-top:8px">' +
                '<input type="checkbox" id="fcRevisada"' + (+d.tareaRevisada ? ' checked' : '') + '>' +
                'Tarea revisada ✓' +
              '</label>' : '') +

            /* Más opciones (colapsable) */
            '<button type="button" class="btn btn-sm btn-ghost mt-2" id="fcToggleMore" style="padding-left:0">▾ Más opciones</button>' +
            '<div id="fcMoreWrap" style="display:none">' +
              '<div class="field">' +
                '<label class="field-label" for="fcObs">Observaciones</label>' +
                '<textarea class="textarea" id="fcObs" rows="2" placeholder="Notas adicionales, aspectos a mejorar…">' + Utils.esc(d.observaciones) + '</textarea>' +
              '</div>' +
              '<label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer">' +
                '<input type="checkbox" id="fcDestacado"' + (+d.destacado ? ' checked' : '') + '>' +
                'Marcar como destacada ⭐' +
              '</label>' +
            '</div>' +

          '</div><!-- /fcContentSection -->' +

        '</div>' +
        '<div class="form-bottom-spacer"></div>' +
        '<div class="sticky-save-bar desk-save">' +
          '<button class="btn btn-primary btn-block" id="fcSave" style="min-height:52px;font-size:16px">💾 Guardar</button>' +
        '</div>';

      /* ── Periodo automático ── */
      var fechaEl        = document.getElementById('fcFecha');
      var periodoEl      = document.getElementById('fcPeriodo');
      var periodoLabelEl = document.getElementById('fcPeriodoLabel');
      var periodoIsAuto  = !existing || !d.periodo;
      async function autoFillPeriodo() {
        if (periodoIsAuto) {
          var p = await PeriodsService.getPeriodForDate(fechaEl.value);
          periodoEl.value = p || '';
        }
        periodoLabelEl.textContent = periodoEl.value ? '📅 Periodo: ' + periodoEl.value : '📅 Periodo: sin definir para esta fecha';
      }
      fechaEl.addEventListener('change', function(){ periodoIsAuto=true; autoFillPeriodo(); });
      autoFillPeriodo();

      /* ── Más opciones ── */
      var moreBtn  = document.getElementById('fcToggleMore');
      var moreWrap = document.getElementById('fcMoreWrap');
      if (moreBtn) {
        moreBtn.onclick = function () {
          var open = moreWrap.style.display !== 'none';
          moreWrap.style.display = open ? 'none' : '';
          moreBtn.textContent = open ? '▾ Más opciones' : '▴ Menos opciones';
        };
      }

      /* ── Fecha de entrega ── */
      var tareaEl = document.getElementById('fcTarea');
      var wrapEl  = document.getElementById('fcFechaEntregaWrap');
      if (tareaEl) {
        tareaEl.addEventListener('input', function () {
          wrapEl.style.display = tareaEl.value.trim() ? '' : 'none';
        });
      }

      /* ── No hubo clase ── */
      var canceladaEl   = document.getElementById('fcCancelada');
      var motivoWrapEl  = document.getElementById('fcMotivoWrap');
      var contentSecEl  = document.getElementById('fcContentSection');
      canceladaEl.addEventListener('change', function () {
        motivoWrapEl.style.display  = canceladaEl.checked ? '' : 'none';
        contentSecEl.style.display  = canceladaEl.checked ? 'none' : '';
        refreshSiblings();
      });

      /* ── Grupos hermanos ── */
      var groupSelEl     = document.getElementById('fcGroup');
      var siblingsWrapEl = document.getElementById('fcSiblingsWrap');
      var siblingsListEl = document.getElementById('fcSiblingsList');

      var nextSiblingSelection = resuming ? (latestDraft.siblings || []) : [];
      async function refreshSiblings() {
        var gid = groupSelEl.value;
        var selected = nextSiblingSelection;
        nextSiblingSelection = [];
        siblingsListEl.innerHTML = '';
        if (!gid || canceladaEl.checked) { siblingsWrapEl.style.display = 'none'; return; }
        var siblings = await GroupsService.getSiblingsByGrade(gid);
        if (!groupSelEl.isConnected || gid !== groupSelEl.value || canceladaEl.checked) return;
        if (!siblings.length) { siblingsWrapEl.style.display = 'none'; return; }
        siblingsWrapEl.style.display = '';
        siblingsListEl.innerHTML = siblings.map(function (s) {
          return '<label style="display:flex;align-items:center;gap:6px;font-size:13px;border:1px solid var(--border);padding:6px 10px;border-radius:var(--r-sm);cursor:pointer">' +
            '<input type="checkbox" class="fcSiblingChk" value="' + Utils.esc(s.id) + '"' + (selected.includes(s.id) ? ' checked' : '') + '> ' +
            Utils.esc(s.nombre + (s.asignatura ? ' — ' + s.asignatura : '')) +
          '</label>';
        }).join('');
        siblingsListEl.querySelectorAll('input').forEach(function(el){el.addEventListener('change',saveDraft);});
      }
      groupSelEl.addEventListener('change', refreshSiblings);
      refreshSiblings();

      /* ── Usar última clase como plantilla ── */
      var useLastBtn = document.getElementById('fcUseLast');
      if (useLastBtn) {
        useLastBtn.onclick = async function () {
          var gid = groupSelEl.value;
          if (!gid) {
            Toast.warning('Primero selecciona un grupo');
            return;
          }
          var clases = await ClassesService.getByGroup(gid);
          var lastReal = clases.find(function (c) { return !+c.cancelada; });
          if (!lastReal) {
            Toast.info('No hay clases anteriores de este grupo');
            return;
          }
          document.getElementById('fcTema').value = lastReal.tema || '';
          document.getElementById('fcDesarrollo').value = lastReal.desarrollo || '';
          document.getElementById('fcTarea').value = lastReal.tarea || '';
          if (lastReal.tarea) {
            document.getElementById('fcFechaEntregaWrap').style.display = '';
          }
          saveDraft();
          Toast.success('Plantilla cargada. Ajusta lo que necesites.');
          // Enfocar el campo de desarrollo para editar rápido
          document.getElementById('fcDesarrollo').focus();
        };
      }

      function readForm() {
        return {
          id:            editId || undefined,
          groupId:       document.getElementById('fcGroup').value,
          fecha:         document.getElementById('fcFecha').value,
          periodo:       document.getElementById('fcPeriodo').value,
          tema:          document.getElementById('fcTema') ? document.getElementById('fcTema').value : '',
          desarrollo:    document.getElementById('fcDesarrollo') ? document.getElementById('fcDesarrollo').value : '',
          observaciones: document.getElementById('fcObs') ? document.getElementById('fcObs').value : '',
          tarea:         document.getElementById('fcTarea') ? document.getElementById('fcTarea').value : '',
          fechaTarea:    document.getElementById('fcFechaTarea') ? document.getElementById('fcFechaTarea').value : '',
          tareaRevisada: document.getElementById('fcRevisada') ? (document.getElementById('fcRevisada').checked ? 1 : 0) : 0,
          destacado:     document.getElementById('fcDestacado') ? (document.getElementById('fcDestacado').checked ? 1 : 0) : 0,
          cancelada:     canceladaEl.checked ? 1 : 0,
          motivo:        document.getElementById('fcMotivo') ? document.getElementById('fcMotivo').value : '',
          asistencia:    existing ? existing.asistencia : '',
          asistenciaLista: existing ? existing.asistenciaLista : [],
          createdAt:     existing ? existing.createdAt : undefined
        };
      }
      function selectedSiblings() {
        return Array.from(siblingsListEl.querySelectorAll('.fcSiblingChk:checked')).map(function(c){return c.value;});
      }
      async function saveDraft() {
        if (!canWriteDraft || !groupSelEl.isConnected) return;
        var data=readForm();
        var hasText=[data.tema,data.desarrollo,data.tarea,data.observaciones,data.motivo].some(function(v){return v.trim();});
        if (!hasText && !wroteDraft) return;
        data.siblings=selectedSiblings();
        try {
          if(hasText) { await DraftService.save(data); wroteDraft=true; }
          else { await DraftService.clear(); wroteDraft=false; }
          var status=container.querySelector('#fcDraftStatus');
          if(status && groupSelEl.isConnected) status.textContent=hasText ? 'Borrador guardado' : 'Borrador automático';
          draftSlotWarning=false;
        } catch (_) {
          var hint=container.querySelector('#fcDraftHint');
          if(hint && groupSelEl.isConnected) hint.textContent='No se pudo guardar el borrador. No cierres antes de copiar tu texto.';
          draftSlotWarning=true;
        }
      }
      if (canWriteDraft) {
        ['fcGroup','fcFecha','fcTema','fcDesarrollo','fcTarea','fcFechaTarea','fcObs','fcMotivo','fcCancelada','fcDestacado'].forEach(function(id){
          var el=container.querySelector('#'+id);
          if(el) el.addEventListener(el.tagName==='SELECT' || el.type==='date' || el.type==='checkbox' ? 'change' : 'input',saveDraft);
        });
      }
      var resumeBtn=container.querySelector('#fcResume');
      if(resumeBtn) resumeBtn.onclick=async function(){
        var data=readForm();
        if ([data.tema,data.desarrollo,data.tarea,data.observaciones,data.motivo].some(function(v){return v.trim();}) &&
            !await Modal.confirm({title:'Continuar borrador anterior',message:'Se perderá lo que escribiste en este formulario nuevo.',confirmLabel:'Continuar'})) return;
        Router.go('nueva-clase',{resumeDraft:true});
      };
      var discardBtn=container.querySelector('#fcDiscard');
      if(discardBtn) discardBtn.onclick=async function(){
        if (!await Modal.confirm({title:'Descartar borrador',message:'Se eliminará el texto que no has registrado.',confirmLabel:'Descartar',danger:true})) return;
        try { await DraftService.clear(); await Router.go('home'); }
        catch (_) { Toast.error('No se pudo eliminar el borrador.'); }
      };
      document.getElementById('fcCancel').onclick = async function () {
        var data=readForm();
        var hasText=[data.tema,data.desarrollo,data.tarea,data.observaciones,data.motivo].some(function(v){return v.trim();});
        var changed=existing && Object.keys(data).some(function(k){
          return !['asistenciaLista','createdAt','periodo'].includes(k) && String(data[k] || '')!==String(existing[k] || '');
        });
        if ((changed || (hasText && (!canWriteDraft || draftSlotWarning))) &&
            !await Modal.confirm({title:'Salir del formulario',message:'Hay cambios que no se han guardado. ¿Quieres salir?',confirmLabel:'Salir'})) return;
        if (preGroupId) Router.go('grupo', { groupId: preGroupId });
        else Router.go('home');
      };

      var saveBtn = document.getElementById('fcSave');
      saveBtn.onclick = async function () {
        if (saveBtn.disabled) return;
        saveBtn.disabled = true;
        var stored=false;
        try {
          var saveData=readForm();
          var res = await ClassesService.save(saveData, selectedSiblings());
          if (!res.ok) { Toast.error(res.msg); return; }
          stored=true;
          SheetsAutoSync.schedule();
          if (canWriteDraft) {
            try { await DraftService.clear(); }
            catch (_) { Toast.warning('La clase se guardó. No se pudo limpiar el borrador.'); }
          }
          if (res.record.tarea && res.record.fechaTarea) {
            GroupsService.getById(res.record.groupId).then(function (grp) {
              if (grp) return NotificationsService.scheduleTaskReminder(res.record, grp.nombre);
            }).catch(function () {});
          }
          Toast.success((editId ? 'Clase actualizada.' : (saveData.cancelada ? 'Novedad registrada.' : 'Clase registrada.')) +
            (res.copies ? ' También guardada en ' + res.copies + ' ' + Utils.plural(res.copies,'grupo') + '.' : ''));
          await Router.go('grupo', {groupId:saveData.groupId});
        } catch (_) {
          Toast.error(stored ? 'La clase se guardó, pero no se pudo abrir el grupo.' : 'No se pudo guardar. Revisa el formulario antes de reintentar.');
        } finally { saveBtn.disabled = false; }
      };

      // Enfocar automáticamente el campo más útil al abrir (especialmente en móvil)
      setTimeout(function () {
        if (editId || copySource || resuming || !groupSelEl.isConnected || window.matchMedia('(max-width: 768px)').matches) return;
        var temaEl = document.getElementById('fcTema');
        var desEl  = document.getElementById('fcDesarrollo');
        if (temaEl && !temaEl.value) {
          temaEl.focus();
        } else if (desEl) {
          desEl.focus();
        }
      }, 300);
    }
  };
})();
