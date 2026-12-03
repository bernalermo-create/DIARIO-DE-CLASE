/* OAuth y Google Picker con acceso limitado al archivo elegido. */
var GoogleSheetsAccess = (function () {
  'use strict';
  var SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var loaded;
  var access;

  function loadScript(src, label) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      function failure(message) {
        clearTimeout(timer);
        script.remove();
        reject(new Error(message));
      }
      var timer = setTimeout(function () {
        failure(label + ' tardó demasiado en responder.');
      }, 15000);
      script.src = src;
      script.async = true;
      script.onload = function () {
        clearTimeout(timer);
        resolve();
      };
      script.onerror = function () {
        failure('El navegador no pudo cargar ' + label + '.');
      };
      document.head.appendChild(script);
    });
  }

  function load() {
    if (!window.isSecureContext || !['https:', 'http:'].includes(location.protocol)) {
      return Promise.reject(new Error('Abre Diario de Clase Azul desde GitHub Pages para conectar Google Sheets.'));
    }
    if (!loaded) {
      loaded = Promise.all([
        window.google?.accounts?.oauth2 ? null : loadScript('https://accounts.google.com/gsi/client', 'el inicio de sesión de Google'),
        window.gapi ? null : loadScript('https://apis.google.com/js/api.js', 'la biblioteca de Google Picker')
      ]).then(function () {
        return new Promise(function (resolve, reject) {
          gapi.load('picker', {
            callback: resolve,
            onerror: function () { reject(new Error('Google Picker no se pudo iniciar.')); },
            timeout: 15000,
            ontimeout: function () { reject(new Error('Google Picker tardó demasiado en responder.')); }
          });
        });
      }).catch(function (err) {
        loaded = null;
        throw err;
      });
    }
    return loaded;
  }

  function activeToken(settings) {
    return access?.clientId === settings.clientId && access.until > Date.now() ? access.value : null;
  }

  function token(settings) {
    var active = activeToken(settings);
    if (active) return Promise.resolve(active);
    var oauth = window.google?.accounts?.oauth2;
    if (!oauth) return Promise.reject(new Error('Google todavía se está cargando. Vuelve a pulsar el botón.'));
    return new Promise(function (resolve, reject) {
      var client = oauth.initTokenClient({
        client_id: settings.clientId,
        scope: SCOPE,
        callback: function (response) {
          if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, SCOPE)) {
            reject(new Error('Google no autorizó el acceso al archivo. Revisa los permisos e inténtalo de nuevo.'));
            return;
          }
          access = {
            clientId: settings.clientId, value: response.access_token,
            until: Date.now() + (Number(response.expires_in) - 60) * 1000
          };
          resolve(access.value);
        },
        error_callback: function () {
          reject(new Error('Se cerró o se bloqueó la ventana de Google. Abre la autorización de nuevo.'));
        }
      });
      client.requestAccessToken({ prompt: '' });
    });
  }

  function select(settings, value) {
    var api = window.google.picker;
    var type = 'application/vnd.google-apps.spreadsheet';
    return new Promise(function (resolve, reject) {
      var view = new api.DocsView(api.ViewId.SPREADSHEETS).setMimeTypes(type)
        .setMode(api.DocsViewMode.LIST);
      var picker = new api.PickerBuilder().addView(view)
        .setAppId(settings.projectNumber)
        .setDeveloperKey(settings.apiKey)
        .setOAuthToken(value)
        .setOrigin(location.origin)
        .setLocale('es')
        .setTitle('Selecciona la copia de la hoja del Diario')
        .setCallback(function (data) {
          if (data.action === api.Action.CANCEL) resolve(null);
          if (data.action === api.Action.ERROR) reject(new Error('Google no pudo abrir el selector. Revisa los parámetros del proyecto.'));
          if (data.action !== api.Action.PICKED) return;
          var file = data.docs?.[0];
          if (!file || !/^[\w-]{10,}$/.test(file.id)) {
            reject(new Error('Selecciona un archivo de Google Sheets.'));
            return;
          }
          resolve({ id: file.id, name: String(file.name || 'Google Sheets') });
        }).build();
      picker.setVisible(true);
    });
  }

  return {
    load: load, token: token, activeToken: activeToken, select: select,
    clearToken: function () { access = null; }
  };
})();
