// Almacén local: todo vive en IndexedDB y en memoria, así la app va igual sin conexión.
// Cada cosa (receta, comida planificada, producto…) es un registro independiente:
// { id, tipo, datos, modificado, borrado, pendiente }. `pendiente` = falta subirlo.

const memoria = new Map();
const oyentes = new Set();
let bd = null;
let avisoEnCola = false;
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('recetario') : null;

export async function abrir() {
  try {
    bd = await new Promise((ok, mal) => {
      const p = indexedDB.open('recetario', 1);
      p.onupgradeneeded = () => p.result.createObjectStore('registros', { keyPath: 'id' });
      p.onsuccess = () => ok(p.result);
      p.onerror = () => mal(p.error);
    });
    const filas = await new Promise((ok, mal) => {
      const p = bd.transaction('registros').objectStore('registros').getAll();
      p.onsuccess = () => ok(p.result);
      p.onerror = () => mal(p.error);
    });
    for (const f of filas) memoria.set(f.id, f);
    navigator.storage?.persist?.();
  } catch (e) {
    console.error('No se puede guardar en este navegador', e);
    bd = null;
  }
  // Otra pestaña ha cambiado algo.
  canal?.addEventListener('message', (e) => {
    for (const r of e.data) memoria.set(r.id, r);
    avisar({ externo: true });
  });
  return bd !== null;
}

function escribir(registros) {
  for (const r of registros) memoria.set(r.id, r);
  canal?.postMessage(registros);
  if (!bd) return Promise.resolve();
  return new Promise((ok, mal) => {
    const t = bd.transaction('registros', 'readwrite');
    for (const r of registros) t.objectStore('registros').put(r);
    // Sin esto, cerrar la app justo después de apuntar algo podría perderlo.
    t.commit?.();
    t.oncomplete = ok;
    t.onerror = t.onabort = () => mal(t.error);
  }).catch((e) => {
    console.error(e);
    window.dispatchEvent(new CustomEvent('error-guardado', { detail: e }));
  });
}

export function alCambiar(f) { oyentes.add(f); return () => oyentes.delete(f); }
let origen = {};
function avisar(info) {
  origen = { externo: origen.externo || info.externo, local: origen.local || info.local };
  if (avisoEnCola) return;
  avisoEnCola = true;
  queueMicrotask(() => {
    avisoEnCola = false;
    const o = origen; origen = {};
    for (const f of oyentes) f(o);
  });
}

export function nuevoId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function todos(tipo) {
  const r = [];
  for (const x of memoria.values()) if (x.tipo === tipo && !x.borrado) r.push({ id: x.id, ...x.datos });
  return r;
}

export function obtener(id) {
  const r = memoria.get(id);
  return r && !r.borrado ? { id: r.id, ...r.datos } : null;
}

function registro(tipo, datos, id, borrado) {
  const { id: _, ...limpio } = datos;
  // Nunca por detrás de la versión previa, aunque el reloj del dispositivo vaya mal.
  const modificado = Math.max(Date.now(), (memoria.get(id)?.modificado || 0) + 1);
  return { id, tipo, datos: limpio, modificado, borrado, pendiente: true };
}

/** Guarda uno o varios [{ tipo, id?, ...datos }] a la vez. Devuelve los ids. */
export function guardarVarios(lista) {
  const rs = lista.map(({ tipo, ...d }) => registro(tipo, d, d.id || nuevoId(), false));
  escribir(rs);
  avisar({ local: true });
  return rs.map((r) => r.id);
}
export const guardar = (tipo, datos) => guardarVarios([{ ...datos, tipo }])[0];

export function cambiar(id, parche) {
  const r = memoria.get(id);
  if (r && !r.borrado) guardarVarios([{ ...r.datos, ...parche, tipo: r.tipo, id }]);
}

/** Borra y devuelve una función que lo deshace. */
export function borrar(...ids) {
  const previos = ids.map((id) => memoria.get(id)).filter((r) => r && !r.borrado);
  escribir(previos.map((r) => registro(r.tipo, {}, r.id, true)));
  avisar({ local: true });
  return () => guardarVarios(previos.map((r) => ({ ...r.datos, tipo: r.tipo, id: r.id })));
}

// ---- Para la sincronización ----

export const pendientes = () => [...memoria.values()].filter((r) => r.pendiente);

export function marcarSubidos(subidos) {
  const rs = subidos
    .filter((s) => memoria.get(s.id)?.modificado === s.modificado) // si cambió mientras tanto, sigue pendiente
    .map((s) => ({ ...memoria.get(s.id), pendiente: false }));
  return escribir(rs);
}

export function marcarTodoPendiente() {
  return escribir([...memoria.values()].map((r) => ({ ...r, pendiente: true })));
}

export async function recibir(remotos) {
  const rs = remotos
    .filter((r) => r.modificado > (memoria.get(r.id)?.modificado || 0))
    .map((r) => ({ id: r.id, tipo: r.tipo, datos: r.datos, modificado: r.modificado, borrado: r.borrado, pendiente: false }));
  if (!rs.length) return;
  await escribir(rs);
  avisar({ externo: true });
}

// ---- Ajustes y copia de seguridad ----

const AJUSTES = {
  raciones: 2,
  comidas: ['comida', 'cena'],
  enCasa: 'sal\nagua\npimienta\naceite de oliva\naceite',
};
export const ajustes = () => ({ ...AJUSTES, ...obtener('ajustes') });
export const cambiarAjustes = (p) => guardar('ajustes', { ...ajustes(), ...p, id: 'ajustes' });

export function exportar() {
  return {
    app: 'recetario-maestro', version: 1, fecha: new Date().toISOString(),
    registros: [...memoria.values()].filter((r) => !r.borrado).map(({ id, tipo, datos }) => ({ id, tipo, datos })),
  };
}

const TIPOS = ['receta', 'foto', 'menu', 'compra', 'nevera', 'pasillo', 'ajustes'];
export function leerCopia(json) {
  const c = JSON.parse(json);
  if (c?.app !== 'recetario-maestro' || !Array.isArray(c.registros)) throw new Error('No es una copia de Recetario Maestro');
  return c.registros.filter((r) => typeof r?.id === 'string' && TIPOS.includes(r.tipo) && r.datos && typeof r.datos === 'object');
}
export const restaurar = (registros) =>
  guardarVarios(registros.map((r) => ({ ...r.datos, tipo: r.tipo, id: r.id })));
