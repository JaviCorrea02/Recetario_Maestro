// Sincronización con Supabase por su API REST, sin librerías.
// Primero sube lo pendiente y luego baja lo que haya cambiado desde la última vez.
// Si dos dispositivos tocan el mismo registro, gana la modificación más reciente.
import { SUPABASE_URL, SUPABASE_CLAVE } from '../config.js';
import * as almacen from './almacen.js';

const URL_BASE = SUPABASE_URL.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const CLAVE = SUPABASE_CLAVE.trim();
const SOLAPE_MS = 60_000; // se vuelve a pedir el último minuto por si algo llegó a la vez
const PAGINA = 200;

export const configurado = Boolean(URL_BASE && CLAVE);

const leer = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const escribir = (k, v) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)));
const sesion = () => leer('recetario.sesion');

// fase: sin-configurar | sin-sesion | al-dia | sincronizando | sin-conexion | error
let estado = { fase: !configurado ? 'sin-configurar' : sesion() ? 'al-dia' : 'sin-sesion', detalle: '' };
const oyentes = new Set();
export const verEstado = () => ({ ...estado, email: sesion()?.email, ultima: leer('recetario.ultima') });
export function alCambiarEstado(f) { oyentes.add(f); return () => oyentes.delete(f); }
function poner(fase, detalle = '') { estado = { fase, detalle }; for (const f of oyentes) f(verEstado()); }

class SinSesion extends Error {}
class ErrorServidor extends Error {}

async function pedir(ruta, opciones = {}) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 30_000);
  try {
    return await fetch(URL_BASE + ruta, {
      ...opciones, signal: control.signal, cache: 'no-store',
      headers: { apikey: CLAVE, 'Content-Type': 'application/json', ...opciones.headers },
    });
  } finally { clearTimeout(reloj); }
}

async function mensaje(r) {
  try { const j = await r.json(); return j.msg || j.message || j.error_description || `Error ${r.status}`; }
  catch { return `Error ${r.status}`; }
}

function guardarSesion(j) {
  escribir('recetario.sesion', {
    acceso: j.access_token, refresco: j.refresh_token,
    caduca: Date.now() + (j.expires_in || 3600) * 1000,
    usuario: j.user.id, email: j.user.email,
  });
}

export async function entrar(email, contrasena) {
  let r;
  try {
    r = await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: contrasena }) });
  } catch { throw new Error('No hay conexión con el servidor. Revisa internet y la dirección de config.js.'); }
  if (!r.ok) {
    const m = await mensaje(r);
    if (/invalid login/i.test(m)) throw new Error('El correo o la contraseña no son correctos.');
    if (/not confirmed/i.test(m)) throw new Error('Ese usuario está sin confirmar. En Supabase, bórralo y créalo de nuevo marcando «Auto Confirm User».');
    if (/api key/i.test(m)) throw new Error('La clave de config.js no es válida.');
    throw new Error(m);
  }
  const j = await r.json();
  guardarSesion(j);
  if (leer('recetario.usuario') !== URL_BASE + j.user.id) {
    // Cuenta nueva en este dispositivo: hay que subir lo local y bajarlo todo.
    escribir('recetario.cursor', null);
    await almacen.marcarTodoPendiente();
    escribir('recetario.usuario', URL_BASE + j.user.id);
  }
  poner('al-dia');
  return sincronizar();
}

export function salir() {
  const s = sesion();
  if (s) pedir('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: `Bearer ${s.acceso}` } }).catch(() => {});
  escribir('recetario.sesion', null);
  poner('sin-sesion');
}

async function renovar() {
  const s = sesion();
  if (!s) throw new SinSesion();
  const r = await pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresco }) });
  if (r.status >= 400 && r.status < 500 && r.status !== 429) { escribir('recetario.sesion', null); throw new SinSesion(); }
  if (!r.ok) throw new ErrorServidor(await mensaje(r));
  guardarSesion(await r.json());
}

async function api(ruta, opciones = {}, reintento = false) {
  if ((sesion()?.caduca || 0) < Date.now() + 60_000) await renovar();
  if (!sesion()) throw new SinSesion();
  const r = await pedir(ruta, { ...opciones, headers: { ...opciones.headers, Authorization: `Bearer ${sesion().acceso}` } });
  if (r.status === 401 && !reintento) { await renovar(); return api(ruta, opciones, true); }
  if (!r.ok) throw new ErrorServidor(await mensaje(r));
  return r;
}

async function subir() {
  const cola = almacen.pendientes();
  while (cola.length) {
    // Lotes de hasta 100 registros o ~1 MB (las fotos pesan).
    const lote = []; let peso = 0;
    while (cola.length && lote.length < 100 && (peso < 1e6 || !lote.length)) {
      peso += JSON.stringify(cola[0].datos).length;
      lote.push(cola.shift());
    }
    await api('/rest/v1/registros?on_conflict=usuario,id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(lote.map(({ id, tipo, datos, modificado, borrado }) => ({ id, tipo, datos, modificado, borrado }))),
    });
    await almacen.marcarSubidos(lote);
  }
}

async function bajar() {
  const cursor = leer('recetario.cursor');
  const desde = cursor ? `&servidor=gte.${encodeURIComponent(new Date(Date.parse(cursor) - SOLAPE_MS).toISOString())}` : '';
  let maximo = cursor, ultimo = null;
  for (;;) {
    const tras = ultimo === null ? '' : `&id=gt.${encodeURIComponent(ultimo)}`;
    const r = await api(`/rest/v1/registros?select=id,tipo,datos,modificado,borrado,servidor&order=id.asc&limit=${PAGINA}${desde}${tras}`);
    const filas = await r.json();
    if (!filas.length) break;
    await almacen.recibir(filas);
    for (const f of filas) if (!maximo || Date.parse(f.servidor) > Date.parse(maximo)) maximo = f.servidor;
    ultimo = filas[filas.length - 1].id;
  }
  if (maximo) escribir('recetario.cursor', maximo);
}

let enCurso = null, otraVez = false;
export function sincronizar() {
  if (!configurado || !sesion()) return Promise.resolve();
  if (enCurso) { otraVez = true; return enCurso; }
  enCurso = (async () => {
    do {
      otraVez = false;
      poner('sincronizando');
      try {
        const tarea = async () => { await subir(); await bajar(); };
        // Con varias pestañas abiertas, solo sincroniza una a la vez.
        if (navigator.locks) await navigator.locks.request('recetario-sync', tarea); else await tarea();
        escribir('recetario.ultima', Date.now());
        if (!sesion()) throw new SinSesion();
        poner('al-dia');
      } catch (e) {
        if (e instanceof SinSesion && estado.fase === 'sin-sesion') { /* ha salido a propósito */ }
        else if (e instanceof SinSesion) poner('sin-sesion', 'La sesión ha caducado. Vuelve a entrar.');
        else if (e instanceof ErrorServidor) { console.error(e); poner('error', e.message); }
        else { console.warn('Sin conexión:', e); poner('sin-conexion'); }
        break;
      }
    } while (otraVez);
    enCurso = null;
  })();
  return enCurso;
}

let espera = null;
export function iniciar() {
  if (!configurado) return;
  almacen.alCambiar(({ local }) => {
    if (!local) return;
    clearTimeout(espera);
    espera = setTimeout(sincronizar, 1200);
  });
  document.addEventListener('visibilitychange', sincronizar);
  window.addEventListener('online', sincronizar);
  setInterval(() => { if (!document.hidden) sincronizar(); }, 30_000);
  sincronizar();
}
