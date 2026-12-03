/* Iconos locales. Cada nombre apunta a geometría fija, nunca a datos importados. */
var DeskIcon = (function () {
  var shapes = {
    home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
    groups:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-15a3 3 0 0 1 0 6m5 9v-2a5 5 0 0 0-4-5"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h.01m4 0h.01m4 0h.01"/>',
    book:'<path d="M6 3h14v18H6a3 3 0 0 1 0-6h14M6 3a3 3 0 0 0-3 3v12m5-10h8m-8 4h6"/>',
    check:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1.5 1.5m9 9L18 18m0-12-1.5 1.5m-9 9L6 18"/><circle cx="12" cy="12" r="7"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pencil:'<path d="m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4"/>',
    search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>'
  };
  return function (name) {
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (shapes[name] || shapes.book) + '</svg>';
  };
})();

var DeskViews = (function () {
  'use strict';
  var esc = Utils.esc;
  function groupMap(groups) { return new Map(groups.map(function(g){return [g.id,g];})); }
  function groupLabel(g) { return g ? g.nombre + (g.asignatura ? ' · ' + g.asignatura : '') : 'Grupo no disponible'; }
  function heading(label, title, desc) {
    return '<header class="desk-heading"><p class="desk-kicker">' + esc(label) + '</p><h1>' + esc(title) + '</h1><p>' + esc(desc) + '</p></header>';
  }
  function empty(icon, title, desc) {
    return '<div class="desk-empty"><div class="desk-empty-icon">' + DeskIcon(icon) + '</div><strong>' +
      esc(title) + '</strong><p>' + esc(desc) + '</p></div>';
  }
  function scope(groups) {
    return '<label class="desk-filter"><span>Grupo</span><select class="select" id="deskGroupFilter"><option value="">Todos los grupos</option>' +
      groups.map(function(g){return '<option value="' + esc(g.id) + '">' + esc(groupLabel(g)) + '</option>';}).join('') + '</select></label>';
  }
  function open(container, rows) {
    container.querySelectorAll('[data-desk-open]').forEach(function(btn){
      btn.onclick = function(){
        var record = rows.find(function(r){return r.id === btn.dataset.deskOpen;});
        if (record) Router.go('nueva-clase',{groupId:record.groupId,classId:record.id});
      };
    });
  }
  function taskStatus(c, today) {
    if (+c.tareaRevisada) return 'revisada';
    if (!c.fechaTarea) return 'sin fecha';
    return c.fechaTarea < today ? 'vencida' : c.fechaTarea === today ? 'hoy' : 'próxima';
  }
  function taskItem(c, groups, today, compact) {
    var status = taskStatus(c,today);
    var g = groups.get(c.groupId);
    return '<article class="desk-line"><div class="desk-line-copy"><p class="desk-line-title">' + esc(c.tarea) + '</p>' +
      '<p class="desk-meta">' + esc(groupLabel(g)) + (c.fechaTarea ? ' · ' + esc(Utils.dateShort(c.fechaTarea)) : '') + '</p>' +
      '<span class="desk-badge" data-status="' + esc(status) + '">' + esc(status) + '</span></div>' +
      (compact ? '' : '<button type="button" class="btn btn-secondary btn-sm" data-desk-open="' + esc(c.id) + '">Ver clase</button>') +
      '<button type="button" class="btn btn-secondary btn-sm" data-task-done="' + esc(c.id) + '">' +
      (status === 'revisada' ? 'Reabrir' : 'Marcar revisada') + '</button></article>';
  }
  function bindTasks(container, refresh) {
    container.querySelectorAll('[data-task-done]').forEach(function(btn){
      btn.onclick = async function(){
        if(btn.disabled) return;
        btn.disabled=true;
        try {
          var record=await ClassesService.toggleTareaRevisada(btn.dataset.taskDone);
          if (!record) { Toast.warning('La clase ya no existe.'); return; }
          Toast.success(+record.tareaRevisada ? 'Tarea marcada como revisada.' : 'Tarea reabierta.');
          await refresh();
        } catch (_) {
          Toast.error('No se pudo cambiar el estado de la tarea.');
        } finally {btn.disabled=false;}
      };
    });
  }
  function metric(label,value,icon,tint) {
    return '<div class="desk-metric"><div class="desk-metric-icon ' + tint + '">' + DeskIcon(icon) +
      '</div><div><strong>' + value + '</strong><span>' + esc(label) + '</span></div></div>';
  }
  function headerActions() {
    return '<div class="desk-hero-actions"><button type="button" class="btn desk-hero-primary" id="deskNew">' + DeskIcon('plus') +
      ' Registrar clase</button><button type="button" class="btn desk-hero-secondary" id="deskSchedule">Ver horario ' + DeskIcon('arrow') + '</button></div>';
  }

  return {
    home:{
      async render(container,params) {
        var today = Utils.today();
        var [groups, blocks, classes, draft, mode] = await Promise.all([
          GroupsService.getAll(), ScheduleService.getTodayBlocks(), ClassesService.getAll(), DraftService.get(), ScheduleService.getMode()
        ]);
        if (Router.currentView !== 'home') return;
        var map = groupMap(groups);
        var tasks = classes.filter(function(c){return c.tarea && !+c.cancelada && !+c.tareaRevisada;});
        var due = tasks.filter(function(c){return c.fechaTarea && c.fechaTarea <= today;})
          .sort(function(a,b){return a.fechaTarea.localeCompare(b.fechaTarea);});
        var dateText = Utils.dateLong(today);
        var todayRecords = classes.filter(function(c){return c.fecha === today && !+c.cancelada;}).length;
        var active = ScheduleService.getCurrentBlock(blocks);
        var tab = params && params.focus === 'tareas' ? 'tareas' : '';
        container.innerHTML =
          '<section class="desk-layout">' +
          '<section class="desk-hero" aria-labelledby="deskTitle"><div class="desk-hero-pattern" aria-hidden="true"><i></i><i></i><i></i></div>' +
          '<div class="desk-hero-inner"><p class="desk-kicker"><span></span> BITÁCORA DOCENTE</p>' +
          '<h1 id="deskTitle">Tu jornada, <em>en orden.</em></h1>' +
          '<p class="desk-hero-date">' + esc(dateText) + '</p>' + headerActions() + '</div></section>' +
          '<div class="desk-metrics" aria-label="Resumen del día">' + metric('Bloques de hoy',blocks.length,'calendar','mint') +
          metric('Clases registradas hoy',todayRecords,'book','lavender') + metric('Tareas para revisar',due.length,'check','peach') + '</div>' +
          (draft ? '<div class="desk-draft-callout"><div class="desk-metric-icon peach">' + DeskIcon('pencil') + '</div><div><strong>Hay un borrador sin registrar</strong><p>' +
             esc(draft.tema || groupLabel(map.get(draft.groupId))) + '</p></div><button type="button" class="btn btn-secondary btn-sm" id="deskResume">Continuar borrador ' + DeskIcon('arrow') + '</button></div>' : '') +
          '<div class="desk-home-grid"><section class="card desk-panel"><div class="desk-panel-head"><div><p class="desk-kicker">Agenda</p><h2>Horario de hoy</h2></div><span class="desk-badge">' +
          (mode === 'ciclo' ? 'Ciclo rotativo' : 'Semana') + '</span></div>' +
          (!groups.length ? empty('groups','Todavía no hay grupos','Crea tu primer grupo y asigna un bloque en Horario.') +
              '<button type="button" class="btn btn-secondary btn-sm" id="deskFirstGroup">Ir a Mis grupos</button>' :
            !blocks.length ? empty('calendar','No hay bloques para hoy','Puedes registrar una clase sin tener un bloque en el horario.') :
              blocks.map(function(b) {
                var g = map.get(b.groupId);
                var status = b === active ? '<span class="desk-badge" data-status="en curso">En curso</span>' : '';
                return '<article class="desk-line desk-schedule-row"><div class="desk-time"><strong>' + esc(b.horaInicio) + '</strong><small>' + esc(b.horaFin) +
                  '</small></div><div class="desk-line-copy"><p class="desk-line-title">' + esc(groupLabel(g)) + '</p>' +
                  '<p class="desk-meta">' + (b.aula ? esc(b.aula) : 'Bloque de clase') + '</p>' + status + '</div>' +
                  (g ? '<button type="button" class="btn btn-secondary btn-sm" data-desk-reg="' + esc(g.id) + '">Registrar</button>' : '') + '</article>';
              }).join('')) + '</section>' +
          '<section class="card desk-panel"><div class="desk-panel-head"><div><p class="desk-kicker">Seguimiento</p><h2>Por revisar</h2></div>' +
          '<button type="button" class="desk-link" id="deskTasks">Todas ' + DeskIcon('arrow') + '</button></div>' +
          (due.length ? due.slice(0,4).map(function(c){return taskItem(c,map,today,true);}).join('') :
            empty('check','Estás al día','Aquí aparecen las tareas con entrega hoy o vencidas.')) + '</section></div>' +
          '<footer class="desk-local"><span class="desk-dot"></span> Edición local · los registros se guardan en este navegador.' +
          '<button type="button" class="desk-link" id="deskBackup">Respaldos ' + DeskIcon('arrow') + '</button></footer></section>';
        container.querySelector('#deskNew').onclick = function(){ Router.go('nueva-clase'); };
        container.querySelector('#deskSchedule').onclick = function(){ Router.go('horario'); };
        container.querySelector('#deskTasks').onclick = function(){ Router.go('tareas'); };
        container.querySelector('#deskBackup').onclick = function(){ Router.go('config'); };
        var first = container.querySelector('#deskFirstGroup');
        if (first) first.onclick = function(){Router.go('grupos');};
        var resume = container.querySelector('#deskResume');
        if(resume) resume.onclick = function(){Router.go('nueva-clase',{resumeDraft:true});};
        container.querySelectorAll('[data-desk-reg]').forEach(function(btn){
          btn.onclick = function(){Router.go('nueva-clase',{groupId:btn.dataset.deskReg});};
        });
        bindTasks(container,function(){return DeskViews.home.render(container,{focus:'tareas'});});
        if (tab) container.querySelector('#deskTasks').focus({preventScroll:true});
      }
    },

    tasks:{
      async render(container) {
        var groups=await GroupsService.getAll(), map=groupMap(groups);
        if (Router.currentView !== 'tareas') return;
        var today=Utils.today(), selected='pendientes';
        var options=[['pendientes','Por revisar'],['vencida','Vencidas'],['hoy','Para hoy'],['próxima','Próximas'],['sin fecha','Sin fecha'],['revisada','Revisadas']];
        container.innerHTML='<div class="desk-layout">' +
          heading('Seguimiento','Centro de tareas','Revisa entregas de todos tus cursos en un solo lugar.') +
          '<section class="card desk-panel"><div class="desk-toolbar">' + scope(groups) +
          '<div class="desk-chips" aria-label="Estado de la tarea">' + options.map(function(o){
            return '<button class="desk-chip" type="button" data-task-filter="' + esc(o[0]) + '" aria-pressed="' +
              (o[0]===selected) + '">' + esc(o[1]) + '</button>';}).join('') + '</div></div>' +
          '<p class="desk-result-count" id="deskTaskCount" role="status"></p><div id="deskTaskRows"></div></section></div>';
        var sel=container.querySelector('#deskGroupFilter'), list=container.querySelector('#deskTaskRows');
        var turn=0;
        async function draw(){
          var request=++turn, all=await ClassesService.getAll();
          if (request!==turn || !list.isConnected) return;
          var filtered=all.filter(function(c){
            var status=taskStatus(c,today);
            return !!c.tarea && !+c.cancelada && (!sel.value || c.groupId===sel.value) &&
              (selected==='pendientes' ? status!=='revisada' : status===selected);
          }).sort(function(a,b){return (a.fechaTarea || '9999').localeCompare(b.fechaTarea || '9999');});
          container.querySelector('#deskTaskCount').textContent=filtered.length + (filtered.length===1 ? ' tarea' : ' tareas');
          list.innerHTML=filtered.length ? filtered.map(function(c){return taskItem(c,map,today,false);}).join('') :
            empty('check','No hay tareas para este filtro','Prueba otro estado o selecciona todos los grupos.');
          open(list,filtered);
          bindTasks(list,draw);
        }
        container.querySelectorAll('[data-task-filter]').forEach(function(btn){
          btn.onclick=function(){
            selected=btn.dataset.taskFilter;
            container.querySelectorAll('[data-task-filter]').forEach(function(b){b.setAttribute('aria-pressed',b===btn);});
            draw();
          };
        });
        sel.onchange=draw;
        await draw();
      }
    },

    journal:{
      async render(container) {
        var [groups,rows]=await Promise.all([GroupsService.getAll(),ClassesService.getAll()]);
        if (Router.currentView !== 'bitacora') return;
        var map=groupMap(groups);
        container.innerHTML='<div class="desk-layout">' +
          heading('Historial','Bitácora de clases','Encuentra lo que trabajaste, en qué curso y en qué fecha.') +
          '<section class="card desk-panel"><div class="desk-toolbar desk-journal-filters">' +
          '<label class="desk-filter"><span>Buscar</span><span class="desk-search">' + DeskIcon('search') +
          '<input class="input" type="search" id="deskSearch" placeholder="Tema, actividad o tarea"></span></label>' + scope(groups) +
          '<label class="desk-filter"><span>Desde</span><input class="input" type="date" id="deskFrom"></label>' +
          '<label class="desk-filter"><span>Hasta</span><input class="input" type="date" id="deskTo"></label></div>' +
          '<p class="desk-result-count" id="deskJournalCount" role="status"></p><div id="deskJournalRows"></div>' +
          '<button type="button" class="btn btn-secondary btn-sm mt-3" id="deskMore">Mostrar más</button></section></div>';
        var q=container.querySelector('#deskSearch'), gid=container.querySelector('#deskGroupFilter'),
          from=container.querySelector('#deskFrom'), to=container.querySelector('#deskTo'),
          list=container.querySelector('#deskJournalRows'), count=container.querySelector('#deskJournalCount'),
          more=container.querySelector('#deskMore'), limit=30;
        function norm(s){return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
        function draw(){
          var query=norm(q.value).trim().split(/\s+/).filter(Boolean);
          if(from.value && to.value && from.value>to.value){
            count.textContent='La fecha inicial no puede ser posterior a la final.';
            list.innerHTML=''; more.hidden=true; return;
          }
          var filtered=rows.filter(function(c){
            var words=norm([c.tema,c.desarrollo,c.tarea,c.observaciones,c.motivo,groupLabel(map.get(c.groupId))].join(' '));
            return (!gid.value || c.groupId===gid.value) && (!from.value || c.fecha>=from.value) &&
              (!to.value || c.fecha<=to.value) && query.every(function(term){return words.includes(term);});
          });
          count.textContent=filtered.length + (filtered.length===1 ? ' registro' : ' registros');
          more.hidden=filtered.length<=limit;
          list.innerHTML=filtered.length ? filtered.slice(0,limit).map(function(c){
            return '<article class="desk-line"><div class="desk-line-copy"><p class="desk-line-title">' +
              esc(+c.cancelada ? 'No hubo clase' : c.tema || 'Clase sin título') + '</p><p class="desk-meta">' +
              esc(groupLabel(map.get(c.groupId))) + ' · ' + esc(Utils.dateShort(c.fecha)) +
              '</p><p class="desk-snippet">' + esc(Utils.cut(+c.cancelada ? c.motivo : c.desarrollo || c.tarea || '',135)) +
              '</p></div><button class="btn btn-secondary btn-sm" type="button" data-desk-open="' + esc(c.id) + '">Abrir</button></article>';
          }).join('') : empty('book','No hay registros para mostrar','Cambia la búsqueda o registra tu primera clase.');
          open(list,filtered);
        }
        function reset(){limit=30;draw();}
        [q,gid,from,to].forEach(function(e){e.addEventListener('input',reset);});
        more.onclick=function(){limit+=30;draw();};
        draw();
      }
    }
  };
})();
