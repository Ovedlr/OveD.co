/**
 * Portafolio Oved · Servidor (Google Apps Script)
 * Guarda el contenido del portafolio y los mensajes de contacto en una hoja de Drive.
 *
 * Propiedades del script (Configuración del proyecto → Propiedades del script):
 *   ADMIN_CLAVE   clave del panel (obligatoria). Nunca la escribas en este código.
 *   CORREO_AVISO  correo que recibe aviso de cada mensaje nuevo (opcional).
 *   HOJA_ID       la crea la función instalar(); no la cambies.
 */

const VERSION = 'v1 · 2026-12-09';
const MAX_CELDA = 45000; // Sheets admite 50.000 caracteres por celda

function instalar() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('HOJA_ID');
  let ss;
  if (id) { ss = SpreadsheetApp.openById(id); }
  else { ss = SpreadsheetApp.create('Portafolio Oved · Base de datos'); props.setProperty('HOJA_ID', ss.getId()); }
  hoja_(ss, 'Contenido', ['Parte']);
  hoja_(ss, 'Mensajes', ['ID', 'Fecha', 'Nombre', 'Correo', 'Teléfono', 'Servicio', 'Mensaje', 'Estado']);
  const sobra = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (sobra && ss.getSheets().length > 2) ss.deleteSheet(sobra);
  if (!props.getProperty('ADMIN_CLAVE')) Logger.log('FALTA: crea la propiedad ADMIN_CLAVE antes de usar el panel.');
  Logger.log('Listo. Hoja: ' + ss.getUrl());
}

function hoja_(ss, nombre, encabezados) {
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(encabezados); h.setFrozenRows(1); }
  return h;
}
function libro_() {
  const id = PropertiesService.getScriptProperties().getProperty('HOJA_ID');
  if (!id) throw new Error('Servidor sin instalar: ejecuta instalar().');
  return SpreadsheetApp.openById(id);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- Lectura pública ---------- */
function doGet(e) {
  try {
    const accion = (e && e.parameter && e.parameter.accion) || 'contenido';
    if (accion === 'contenido') return json_({ ok: true, contenido: leerContenido_() });
    if (accion === 'version') return json_({ ok: true, version: VERSION });
    return json_({ ok: false, error: 'Acción desconocida' });
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}

/* ---------- Escritura ---------- */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    switch (d.accion) {
      case 'contacto': return json_(contacto_(d.datos || {}));
      case 'login':    return json_(login_(d.clave));
      case 'guardar':  exigir_(d.token); guardarContenido_(d.contenido); return json_({ ok: true });
      case 'mensajes': exigir_(d.token); return json_({ ok: true, mensajes: mensajes_() });
      case 'atender':  exigir_(d.token); atender_(d.id); return json_({ ok: true });
      default: return json_({ ok: false, error: 'Acción desconocida' });
    }
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}

/* ---------- Sesión ---------- */
function login_(clave) {
  const cache = CacheService.getScriptCache();
  const intentos = Number(cache.get('intentos') || 0);
  if (intentos >= 8) throw new Error('Demasiados intentos. Espera 15 minutos.');
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_CLAVE');
  if (!real) throw new Error('Falta configurar ADMIN_CLAVE en el servidor.');
  if (String(clave || '') !== real) { cache.put('intentos', String(intentos + 1), 900); Utilities.sleep(800); throw new Error('Clave incorrecta'); }
  const token = Utilities.getUuid();
  cache.put('tok_' + token, '1', 21600); // 6 horas
  return { ok: true, token: token };
}
function exigir_(token) {
  if (!token || !CacheService.getScriptCache().get('tok_' + token)) throw new Error('Sesión vencida. Vuelve a entrar.');
}

/* ---------- Contenido (JSON partido en filas) ---------- */
function leerContenido_() {
  const h = libro_().getSheetByName('Contenido');
  const n = h.getLastRow();
  if (n < 2) return null;
  const txt = h.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0]).replace(/^~/, '')).join('');
  return txt ? JSON.parse(txt) : null;
}
function guardarContenido_(c) {
  if (!c || typeof c !== 'object' || !c.perfil || !Array.isArray(c.proyectos)) throw new Error('Contenido no válido');
  const txt = JSON.stringify(c);
  if (txt.length > 2000000) throw new Error('Contenido demasiado grande');
  const partes = [];
  for (let i = 0; i < txt.length; i += MAX_CELDA) partes.push(['~' + txt.slice(i, i + MAX_CELDA)]); // el ~ evita que Sheets lea una parte como fórmula
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const h = libro_().getSheetByName('Contenido');
    if (h.getLastRow() > 1) h.getRange(2, 1, h.getLastRow() - 1, 1).clearContent();
    h.getRange(2, 1, partes.length, 1).setNumberFormat('@').setValues(partes);
  } finally { lock.releaseLock(); }
}

/* ---------- Mensajes de contacto ---------- */
function limpio_(s, max) { return String(s || '').replace(/[\u0000-\u001f]/g, ' ').replace(/^[=+\-@]/, "'").trim().slice(0, max); }
function contacto_(d) {
  if (d.web) return { ok: true }; // trampa para bots
  const nombre = limpio_(d.nombre, 120), correo = limpio_(d.correo, 160), mensaje = limpio_(d.mensaje, 2000);
  if (!nombre || !/^\S+@\S+\.\S+$/.test(correo) || !mensaje) throw new Error('Faltan datos obligatorios');
  const cache = CacheService.getScriptCache(), clave = 'c_' + correo.toLowerCase();
  if (cache.get(clave)) throw new Error('Ya recibí tu mensaje. Espera un minuto antes de enviar otro.');
  cache.put(clave, '1', 60);
  const id = 'M' + Date.now().toString(36).toUpperCase();
  const fecha = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  libro_().getSheetByName('Mensajes').appendRow([id, fecha, nombre, correo, limpio_(d.telefono, 40), limpio_(d.servicio, 120), mensaje, 'nuevo']);
  const aviso = PropertiesService.getScriptProperties().getProperty('CORREO_AVISO');
  if (aviso) {
    try {
      MailApp.sendEmail({ to: aviso, replyTo: correo, subject: 'Portafolio: nueva solicitud de ' + nombre,
        body: 'Servicio: ' + (d.servicio || '—') + '\nCorreo: ' + correo + '\nTeléfono: ' + (d.telefono || '—') + '\n\n' + mensaje });
    } catch (err) { console.warn('No se envió el aviso: ' + err); }
  }
  return { ok: true, id: id };
}
function mensajes_() {
  const h = libro_().getSheetByName('Mensajes');
  if (h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, 8).getDisplayValues().reverse().map(r => ({
    id: r[0], fecha: r[1], nombre: r[2], correo: r[3], telefono: r[4], servicio: r[5], mensaje: r[6], estado: r[7]
  }));
}
function atender_(id) {
  const h = libro_().getSheetByName('Mensajes');
  const ids = h.getRange(2, 1, Math.max(h.getLastRow() - 1, 1), 1).getValues();
  const i = ids.findIndex(r => r[0] === id);
  if (i < 0) throw new Error('Mensaje no encontrado');
  h.getRange(i + 2, 8).setValue('atendido');
}
