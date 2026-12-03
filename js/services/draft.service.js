/* Un borrador de clase nueva por navegador. Nunca lo agrega al respaldo. */
var DraftService = (function () {
  'use strict';
  var KEY='draftClassV2', fields=['groupId','fecha','tema','desarrollo','tarea','fechaTarea','observaciones','motivo'];
  return {
    async get(){
      var stored=await DB.getCfg(KEY);
      return stored && typeof stored==='object' && !Array.isArray(stored) ? stored : null;
    },
    async save(data){
      var clean={};
      fields.forEach(function(k){clean[k]=typeof data[k] === 'string' ? data[k] : '';});
      clean.cancelada=data.cancelada ? 1 : 0;
      clean.destacado=data.destacado ? 1 : 0;
      clean.siblings=Array.isArray(data.siblings) ? data.siblings.filter(function(id){return typeof id==='string';}) : [];
      clean.savedAt=new Date().toISOString();
      await DB.setCfg(KEY,clean);
      return clean;
    },
    async clear(){await DB.setCfg(KEY,null);}
  };
})();
