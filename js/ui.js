// Piezas comunes de la interfaz.

/** h('button.clase', { onclick, title }, hijos…) — el texto nunca se interpreta como HTML. */
export function h(sel, props, ...hijos) {
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props) || props === null) {
    hijos.unshift(props); props = {};
  }
  const [etiqueta, ...clases] = sel.split('.');
  const el = document.createElement(etiqueta || 'div');
  if (clases.length) el.className = clases.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false && x !== ''));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
const TRAZOS = {
  recetas: 'M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z',
  menu: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7M8 14.5h3M8 17h6',
  compra: 'M4 9h16l-1.7 10.5H5.7zM8.5 9l2.5-5M15.5 9L13 4M9.5 12.5v4M14.5 12.5v4',
  nevera: 'M7 3.5h10v17H7zM7 10h10M9.5 6v1.5M9.5 12.5v3',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', cerrar: 'M6 6l12 12M18 6L6 18',
  atras: 'M15 5l-7 7 7 7', adelante: 'M9 5l7 7-7 7', buscar: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4',
  hecho: 'M5 12.5l4.5 4.5L19 7.5', editar: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  borrar: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5',
  corazon: 'M12 19.5S4.5 15 4.5 9.5A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7.5 1.5C19.5 15 12 19.5 12 19.5z',
  reloj: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 1.5', opciones: 'M6 12h.01M12 12h.01M18 12h.01',
  compartir: 'M12 15V4M8 7.5L12 4l4 3.5M5 13v6.5h14V13', foto: 'M4 7.5h4l1.5-2.5h5L16 7.5h4V19H4zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  pantalla: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1',
  pegar: 'M8 5.5H5.5V20h13V5.5H16M9 4h6v3.5H9zM9 12h6M9 15.5h4',
  copiar: 'M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9',
};
export function icono(nombre) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `icono i-${nombre}`); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', TRAZOS[nombre]); s.append(p);
  return s;
}

export const boton = (texto, onclick, { clase = '', i, ...props } = {}) =>
  h(`button.boton${clase ? '.' + clase.replace(/ /g, '.') : ''}`, { type: 'button', onclick, ...props }, i && icono(i), h('span', texto));
export const botonIcono = (i, etiqueta, onclick, props = {}) =>
  h('button.boton-icono', { type: 'button', 'aria-label': etiqueta, title: etiqueta, onclick, ...props }, icono(i));

/** Panel modal: sube desde abajo en el móvil, centrado en el ordenador. */
export function hoja(titulo, crear, { clase = '' } = {}) {
  const idTitulo = `hoja-${Math.random().toString(36).slice(2)}`;
  const d = h(`dialog.hoja${clase ? '.' + clase : ''}`, { 'aria-labelledby': idTitulo });
  const cerrar = () => d.close();
  const { cuerpo, pie } = crear(cerrar);
  d.append(
    h('header.hoja-cabecera', h('h2', { id: idTitulo }, titulo), botonIcono('cerrar', 'Cerrar', cerrar)),
    h('div.hoja-cuerpo', cuerpo),
  );
  if (pie) d.append(h('footer.hoja-pie', pie));
  let pulsadoFuera = false;
  d.addEventListener('pointerdown', (e) => { pulsadoFuera = e.target === d; });
  d.addEventListener('click', (e) => { if (e.target === d && pulsadoFuera) cerrar(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return { cerrar, dialogo: d };
}

let relojAviso;
export function aviso(texto, accion, alPulsar, ms = 5000) {
  const zona = document.getElementById('avisos');
  clearTimeout(relojAviso);
  const quitar = () => { zona.replaceChildren(); zona.hidePopover?.(); };
  zona.replaceChildren(h('div.aviso', h('span', texto),
    accion && h('button', { type: 'button', onclick: () => { quitar(); alPulsar(); } }, accion)));
  // Como popover queda por encima incluso de un panel modal abierto.
  if (zona.showPopover) { if (zona.matches(':popover-open')) zona.hidePopover(); zona.showPopover(); }
  relojAviso = setTimeout(quitar, ms);
}

/** Selector − n + */
export function contador(valor, alCambiar, { min = 1, max = 50, etiqueta = 'raciones' } = {}) {
  const n = h('output', String(valor));
  const pon = (v) => {
    valor = Math.min(max, Math.max(min, v)); n.textContent = valor;
    menos.disabled = valor <= min; mas.disabled = valor >= max; alCambiar(valor);
  };
  const menos = botonIcono('menos', `Menos ${etiqueta}`, () => pon(valor - 1));
  const mas = botonIcono('mas', `Más ${etiqueta}`, () => pon(valor + 1));
  menos.disabled = valor <= min; mas.disabled = valor >= max;
  return h('div.contador', menos, n, mas);
}

// ---- Azulejo: cada receta sin foto recibe el suyo, siempre el mismo ----

const PALETAS = [
  ['#f4f6fb', '#1f3f9e', '#f2b705'], ['#f4f6fb', '#1f3f9e', '#6fa3dc'],
  ['#fdf3d0', '#1f3f9e', '#d9480f'], ['#e9f2ee', '#17614f', '#f2b705'],
  ['#1f3f9e', '#f4f6fb', '#f2b705'], ['#f4f6fb', '#17614f', '#1f3f9e'],
];
// Un cuarto de azulejo (0..50); se repite girado en las cuatro esquinas.
const MOTIVOS = [
  (a, b) => `<path d="M0 0H34A34 34 0 0 1 0 34Z" fill="${a}"/><path d="M0 0H18A18 18 0 0 1 0 18Z" fill="${b}"/><path d="M50 50V36L36 50Z" fill="${a}"/>`,
  (a, b) => `<path d="M50 50C50 24 26 0 0 0C0 26 24 50 50 50Z" fill="${a}"/><circle cx="25" cy="25" r="6" fill="${b}"/><path d="M50 0H36A14 14 0 0 0 50 14Z" fill="${b}"/>`,
  (a, b) => `<path d="M50 6L6 50H22L50 22Z" fill="${a}"/><path d="M50 50V34L34 50Z" fill="${b}"/><path d="M0 0H20L0 20Z" fill="${b}"/>`,
  (a, b) => `<path d="M0 26A26 26 0 0 0 26 0H36A36 36 0 0 1 0 36Z" fill="${a}"/><path d="M50 50C36 50 32 42 32 32C42 32 50 36 50 50Z" fill="${b}"/><circle cx="6" cy="6" r="8" fill="${b}"/>`,
];
export function azulejo(semilla) {
  let n = 2166136261;
  for (const c of semilla) n = Math.imul(n ^ c.codePointAt(0), 16777619) >>> 0;
  n = (n ^ (n >>> 13)) >>> 0;
  const [fondo, a, b] = PALETAS[n % PALETAS.length];
  const cuarto = MOTIVOS[(n >>> 5) % MOTIVOS.length](a, b);
  const giros = [0, 90, 180, 270].map((g) => `<g transform="rotate(${g} 50 50)">${cuarto}</g>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="${fondo}"/>${giros}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function imagenReceta(receta, foto, clase = '') {
  const el = h(`div.imagen${clase ? '.' + clase : ''}`);
  if (foto?.src?.startsWith('data:image/')) el.append(h('img', { src: foto.src, alt: '', loading: 'lazy', decoding: 'async' }));
  else { el.classList.add('azulejo'); el.style.backgroundImage = azulejo(receta.id || receta.nombre); }
  return el;
}

/** Reduce una foto a un JPEG de unos 100 KB. */
export async function reducirFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const e = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = h('canvas');
    c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.78);
  } finally { URL.revokeObjectURL(url); }
}

// ---- Fechas (siempre locales, en formato AAAA-MM-DD) ----

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deIso = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
export const masDias = (s, n) => { const d = deIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const hoy = () => iso(new Date());
export const lunesDe = (s) => masDias(s, -((deIso(s).getDay() + 6) % 7));
export const semanaDe = (lunes) => Array.from({ length: 7 }, (_, i) => masDias(lunes, i));
export const nombreDia = (s, estilo = 'long') => deIso(s).toLocaleDateString('es-ES', { weekday: estilo });
export const diaMes = (s) => deIso(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

export const COMIDAS = { desayuno: 'Desayuno', comida: 'Comida', merienda: 'Merienda', cena: 'Cena' };
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
