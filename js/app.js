import * as almacen from './almacen.js';
import * as sync from './sync.js';
import { h, icono, aviso, hoy } from './ui.js';
import { vistaLista, vistaReceta, vistaEditor } from './vistas/recetas.js';
import { vistaMenu } from './vistas/menu.js';
import { vistaCompra } from './vistas/compra.js';
import { vistaNevera } from './vistas/nevera.js';
import { vistaAjustes } from './vistas/ajustes.js';

const RUTAS = {
  recetas: { vista: vistaLista, pestana: 'recetas', titulo: 'Recetas' },
  receta: { vista: vistaReceta, pestana: 'recetas', titulo: 'Receta' },
  nueva: { vista: vistaEditor, pestana: 'recetas', titulo: 'Nueva receta' },
  editar: { vista: vistaEditor, pestana: 'recetas', titulo: 'Editar receta' },
  menu: { vista: vistaMenu, pestana: 'menu', titulo: 'Menú' },
  compra: { vista: vistaCompra, pestana: 'compra', titulo: 'Compra' },
  nevera: { vista: vistaNevera, pestana: 'nevera', titulo: 'Nevera' },
  ajustes: { vista: vistaAjustes, pestana: 'ajustes', titulo: 'Ajustes' },
};
const PESTANAS = [['recetas', 'Recetas'], ['menu', 'Menú'], ['compra', 'Compra'], ['nevera', 'Nevera'], ['ajustes', 'Ajustes']];

const contenido = document.getElementById('contenido');
const nav = document.getElementById('nav');
const enlaces = PESTANAS.map(([id, texto]) => h('a', { href: `#/${id}`, 'data-id': id }, h('span.nav-icono', icono(id)), h('span', texto)));
nav.append(h('p.marca-app', 'Recetario Maestro'), ...enlaces);

let actual = {}, rutaActual = null;
const alturas = new Map(); // posición de scroll de cada pantalla

function navegar() {
  const [, nombre = 'recetas', id] = location.hash.split('/');
  const ruta = RUTAS[nombre] || RUTAS.recetas;
  if (rutaActual !== null) alturas.set(rutaActual, scrollY);
  actual.salir?.();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  rutaActual = location.hash;
  contenido.replaceChildren();
  contenido.dataset.vista = nombre;
  window.scrollTo(0, 0);
  actual = ruta.vista(contenido, id ? decodeURIComponent(id) : undefined) || {};
  if (nombre === 'recetas') window.scrollTo(0, alturas.get(rutaActual) || 0);
  document.title = `${ruta.titulo} · Recetario Maestro`;
  for (const a of enlaces) a.dataset.id === ruta.pestana ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
}

const enlace = (id) => enlaces.find((a) => a.dataset.id === id);
function marcarNav() {
  const n = almacen.todos('compra').filter((p) => !p.comprado).length;
  enlace('compra').querySelector('.globo')?.remove();
  if (n) enlace('compra').firstChild.append(h('span.globo', { 'aria-label': `${n} pendientes` }, String(n)));
  enlace('ajustes').classList.toggle('atencion', ['error', 'sin-sesion'].includes(sync.verEstado().fase));
}

const guardado = await almacen.abrir();
almacen.alCambiar(() => {
  const y = scrollY;
  // Al repintar se conserva el foco en el control equivalente (casillas, botones…).
  const activo = contenido.contains(document.activeElement) ? [...contenido.querySelectorAll('button,a,input')].indexOf(document.activeElement) : -1;
  actual.pintar?.();
  if (activo >= 0 && !contenido.contains(document.activeElement)) contenido.querySelectorAll('button,a,input')[activo]?.focus({ preventScroll: true });
  if (scrollY !== y) window.scrollTo(0, y);
  marcarNav();
});
sync.alCambiarEstado(marcarNav);
window.addEventListener('hashchange', navegar);
// La app puede quedarse abierta de un día para otro: al volver se repinta con la fecha de hoy.
let dia = hoy();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dia !== hoy()) { dia = hoy(); actual.pintar?.(); }
});
window.addEventListener('error-guardado', () => aviso('No se ha podido guardar: el dispositivo no tiene espacio', null, null, 10000));
navegar();
marcarNav();
sync.iniciar();
if (!guardado) aviso('Este navegador no permite guardar datos (¿modo privado?). Se perderán al cerrar.', null, null, 15000);

if ('serviceWorker' in navigator) {
  const habia = navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch((e) => console.error(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (habia) aviso('Hay una versión nueva', 'Actualizar', () => location.reload(), 15000);
  });
}
