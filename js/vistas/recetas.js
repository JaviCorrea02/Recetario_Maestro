import * as almacen from '../almacen.js';
import { interpretar, interpretarTodo, formatoCantidad, separarReceta, limpiarPaso, sinAcentos, mayuscula } from '../ingredientes.js';
import { h, icono, boton, botonIcono, hoja, aviso, contador, imagenReceta, reducirFoto, plural, hoy } from '../ui.js';
import { planificar } from './menu.js';
import { anadirDeRecetas } from './compra.js';
import { cocinada, gastoDe } from './nevera.js';
import { EJEMPLOS } from '../ejemplos.js';

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
export const recetas = () => almacen.todos('receta').sort(porNombre);
export const fotoDe = (id) => almacen.obtener(`foto:${id}`);

export function coincide(receta, busqueda) {
  const texto = sinAcentos([receta.nombre, ...(receta.etiquetas || []), receta.ingredientes].join(' '));
  return sinAcentos(busqueda).split(/\s+/).every((p) => texto.includes(p));
}

// La búsqueda se conserva al entrar en una receta y volver.
let busqueda = '', etiqueta = null;

export function vistaLista(raiz) {
  const cuenta = h('p.suave');
  const chips = h('div.chips');
  const rejilla = h('div.rejilla');
  const buscador = h('input', {
    type: 'search', placeholder: 'Buscar por nombre o ingrediente', 'aria-label': 'Buscar recetas', value: busqueda,
    oninput: (e) => { busqueda = e.target.value; pintar(); },
  });
  const barra = h('div.barra-busqueda', h('label.buscador', icono('buscar'), buscador), chips);
  raiz.append(
    h('header.cabecera', h('div', h('h1', 'Recetas'), cuenta),
      h('a.boton.principal', { href: '#/nueva' }, icono('mas'), h('span', 'Nueva receta'))),
    barra, rejilla,
  );

  function pintar() {
    const todas = recetas();
    cuenta.textContent = todas.length ? plural(todas.length, 'receta guardada', 'recetas guardadas') : '';
    barra.hidden = !todas.length;
    const etiquetas = [...new Set(todas.flatMap((r) => r.etiquetas || []))].sort((a, b) => a.localeCompare(b, 'es'));
    if (todas.some((r) => r.favorita)) etiquetas.unshift('Favoritas');
    if (etiqueta && !etiquetas.includes(etiqueta)) etiqueta = null;
    chips.replaceChildren(...etiquetas.map((e) => h('button.chip', {
      type: 'button', 'aria-pressed': String(e === etiqueta), onclick: () => { etiqueta = e === etiqueta ? null : e; pintar(); },
    }, e)));

    if (!todas.length) {
      rejilla.replaceChildren(h('div.vacio',
        h('h2', 'Tu recetario está por estrenar'),
        h('p', 'Escribe una receta o pégala entera desde una web o un mensaje: los ingredientes se separan solos.'),
        h('div.fila', h('a.boton.principal', { href: '#/nueva' }, icono('mas'), h('span', 'Crear la primera')),
          boton('Probar con ejemplos', () => {
            almacen.guardarVarios(EJEMPLOS.map((r) => ({ ...r, tipo: 'receta', creada: Date.now() })));
          }))));
      return;
    }
    const visibles = todas.filter((r) => coincide(r, busqueda)
      && (!etiqueta || (etiqueta === 'Favoritas' ? r.favorita : r.etiquetas?.includes(etiqueta))));
    rejilla.replaceChildren(...(visibles.length ? visibles.map(tarjeta) : [h('div.vacio',
      h('p', 'Ninguna receta coincide.'),
      boton('Quitar filtros', () => { busqueda = buscador.value = ''; etiqueta = null; pintar(); }))]));
  }
  pintar();
  return { pintar };
}

function tarjeta(r) {
  return h('a.tarjeta', { href: `#/receta/${encodeURIComponent(r.id)}` },
    imagenReceta(r, fotoDe(r.id)),
    h('div.tarjeta-texto', h('h2', r.nombre),
      h('p.meta', r.minutos ? h('span', icono('reloj'), `${r.minutos} min`) : null, r.favorita ? h('span.favorita', { title: 'Favorita' }, icono('corazon')) : null,
        (r.etiquetas || []).slice(0, 2).join(', '))));
}

// ---- Detalle ----

export function vistaReceta(raiz, id) {
  let raciones = null;
  let despierta = null;
  const hechos = new Set();
  const cuerpo = h('article.receta');
  raiz.append(cuerpo);

  async function mantenerPantalla(e) {
    const b = e.currentTarget;
    try {
      if (despierta) { await despierta.release(); despierta = null; }
      else despierta = await navigator.wakeLock.request('screen');
      b.setAttribute('aria-pressed', String(!!despierta));
      if (despierta) { aviso('La pantalla no se apagará mientras cocinas'); despierta.onrelease = () => { despierta = null; b.setAttribute('aria-pressed', 'false'); }; }
    } catch { aviso('Este navegador no permite mantener la pantalla encendida'); }
  }

  function pintar() {
    const r = almacen.obtener(id);
    if (!r) {
      cuerpo.replaceChildren(h('div.vacio', h('h2', 'Esta receta ya no existe'), h('a.boton', { href: '#/recetas' }, 'Volver a recetas')));
      return;
    }
    const base = r.raciones || 2;
    raciones ??= base;
    const lista = h('ul.ingredientes');
    const pintarIngredientes = () => lista.replaceChildren(...interpretarTodo(r.ingredientes).map((i, n) => {
      if (i.titulo) return h('li.subtitulo', i.titulo);
      const alternar = (e) => {
        hechos.has(n) ? hechos.delete(n) : hechos.add(n);
        e.currentTarget.setAttribute('aria-pressed', String(hechos.has(n)));
      };
      const cantidad = formatoCantidad(i.cantidad === null ? null : i.cantidad * raciones / base, i.unidad);
      return h('li', h('button.ingrediente', { type: 'button', 'aria-pressed': String(hechos.has(n)), onclick: alternar },
        h('span', cantidad ? h('b', cantidad) : null, cantidad ? ' ' : null, cantidad ? i.nombre : mayuscula(i.nombre), i.nota ? h('small', ` ${i.nota}`) : null)));
    }));
    pintarIngredientes();
    const pasos = (r.pasos || '').split('\n').map(limpiarPaso).filter(Boolean);
    const web = /^https?:\/\//i.test(r.url || '') ? r.url : null;

    cuerpo.replaceChildren(
      h('nav.receta-barra',
        h('a.boton-icono', { href: '#/recetas', 'aria-label': 'Volver a recetas', title: 'Volver a recetas' }, icono('atras')),
        h('span.hueco'),
        'wakeLock' in navigator ? botonIcono('pantalla', 'Mantener la pantalla encendida', mantenerPantalla, { 'aria-pressed': String(!!despierta) }) : null,
        botonIcono('corazon', 'Favorita', () => almacen.cambiar(id, { favorita: !r.favorita }), { 'aria-pressed': String(!!r.favorita) }),
        h('a.boton-icono', { href: `#/editar/${encodeURIComponent(id)}`, 'aria-label': 'Editar receta', title: 'Editar receta' }, icono('editar')),
        botonIcono('borrar', 'Borrar receta', () => {
          const deshacer = almacen.borrar(id, `foto:${id}`);
          location.hash = '#/recetas';
          aviso(`«${r.nombre}» borrada`, 'Deshacer', deshacer, 8000);
        })),
      imagenReceta(r, fotoDe(id), 'grande'),
      h('header.receta-titulo', h('h1', r.nombre),
        h('p.meta', r.minutos ? h('span', icono('reloj'), `${r.minutos} min`) : null, (r.etiquetas || []).join(', '))),
      h('div.acciones',
        boton('Planificar', () => planificar({ fecha: hoy(), receta: r, raciones }), { clase: 'principal', i: 'menu' }),
        boton('Añadir a la compra', () => anadirDeRecetas([{ receta: r, raciones }]), { i: 'compra' }),
        gastoDe(r, raciones).length ? boton('Ya la he cocinado', () => cocinada(r, raciones), { i: 'nevera' }) : null),
      h('section.bloque-ingredientes',
        h('div.fila.separada', h('h2', 'Ingredientes'),
          h('div.fila.raciones', h('span.suave', 'Raciones'), contador(raciones, (v) => { raciones = v; pintarIngredientes(); }))),
        lista.childElementCount ? lista : h('p.suave', 'Sin ingredientes todavía.')),
      h('section.bloque-pasos', h('h2', 'Preparación'),
        pasos.length ? h('ol.pasos', pasos.map((p) => h('li', p))) : h('p.suave', 'Sin pasos todavía.'),
        r.notas ? [h('h2', 'Notas'), h('p.notas', r.notas)] : null,
        web ? h('p', h('a', { href: web, target: '_blank', rel: 'noopener noreferrer' }, `Receta original en ${new URL(web).hostname.replace(/^www\./, '')}`)) : null),
    );
  }
  pintar();
  return { pintar, salir: () => despierta?.release() };
}

// ---- Editor ----

export function vistaEditor(raiz, id) {
  const original = id ? almacen.obtener(id) : null;
  if (id && !original) { location.replace('#/recetas'); return {}; }
  const claveBorrador = `recetario.borrador.${id || 'nueva'}`;
  let borrador = null;
  try { borrador = JSON.parse(localStorage.getItem(claveBorrador)); } catch { /* sin borrador */ }
  const v = { nombre: '', raciones: almacen.ajustes().raciones, minutos: '', etiquetas: [], ingredientes: '', pasos: '', notas: '', url: '', ...original };
  v.etiquetas = v.etiquetas.join(', ');
  if (borrador) Object.assign(v, borrador);

  let foto = original ? fotoDe(id)?.src || null : null;
  const fotoInicial = foto;

  const guardarBorrador = () => localStorage.setItem(claveBorrador, JSON.stringify(leer()));
  const campo = (nombre, texto, control, ayuda) => {
    control.name = nombre; control.id = `campo-${nombre}`;
    return h('div.campo', h('label', { for: control.id }, texto), control, ayuda);
  };
  const crece = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  const area = (valor, placeholder, rows) => h('textarea', { rows, placeholder, value: valor, oninput: (e) => crece(e.target) });

  const nombre = h('input', { type: 'text', value: v.nombre, required: true, maxlength: 120, autocomplete: 'off' });
  const raciones = h('input', { type: 'number', min: 1, max: 50, inputmode: 'numeric', value: v.raciones });
  const minutos = h('input', { type: 'number', min: 0, max: 5000, inputmode: 'numeric', value: v.minutos || '' });
  const etiquetas = h('input', { type: 'text', value: v.etiquetas, placeholder: 'Rápida, Pasta', autocomplete: 'off' });
  const ingredientes = area(v.ingredientes, '200 g de arroz\n2 dientes de ajo\nsal al gusto', 6);
  const pasos = area(v.pasos, 'Pica el ajo y dóralo.\nAñade el arroz y remueve.', 6);
  const notas = area(v.notas, '', 2);
  const url = h('input', { type: 'url', value: v.url, placeholder: 'https://', autocomplete: 'off' });
  const lectura = h('ul.lectura', { 'aria-label': 'Así se entienden los ingredientes' });
  const sugeridas = h('div.chips');
  const marcoFoto = h('div.marco-foto');
  const error = h('p.error', { role: 'alert' });

  const lista = (t) => [...new Map(t.split(',').map((e) => mayuscula(e.trim())).filter(Boolean).map((e) => [e.toLowerCase(), e])).values()];
  const leer = () => ({
    nombre: nombre.value, raciones: raciones.value, minutos: minutos.value, etiquetas: etiquetas.value,
    ingredientes: ingredientes.value, pasos: pasos.value, notas: notas.value, url: url.value,
  });

  function pintarLectura() {
    lectura.replaceChildren(...ingredientes.value.split('\n').map(interpretar).filter(Boolean).map((i) => (
      i.titulo ? h('li.subtitulo', i.titulo) : h('li', h('b', formatoCantidad(i.cantidad, i.unidad) || '·'), h('span', i.nombre)))));
  }
  function pintarSugeridas() {
    const puestas = lista(etiquetas.value).map((e) => e.toLowerCase());
    const usadas = [...new Set([...recetas().flatMap((r) => r.etiquetas || []), 'Rápida', 'Vegetariana', 'Postre'])];
    sugeridas.replaceChildren(...usadas.filter((e) => !puestas.includes(e.toLowerCase())).slice(0, 8).map((e) => h('button.chip', {
      type: 'button', onclick: () => { etiquetas.value = [...lista(etiquetas.value), e].join(', '); pintarSugeridas(); guardarBorrador(); },
    }, `+ ${e}`)));
  }
  function pintarFoto() {
    const entrada = h('input.oculto', {
      type: 'file', accept: 'image/*', id: 'campo-foto', onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try { foto = await reducirFoto(f); pintarFoto(); } catch { aviso('No se ha podido leer esa imagen'); }
      },
    });
    marcoFoto.replaceChildren(
      foto ? h('img', { src: foto, alt: 'Foto de la receta' }) : h('span.suave', 'Sin foto'),
      h('div.fila', entrada, h('label.boton', { for: 'campo-foto' }, icono('foto'), h('span', foto ? 'Cambiar foto' : 'Añadir foto')),
        foto ? boton('Quitar', () => { foto = null; pintarFoto(); }) : null));
  }

  function pegar() {
    hoja('Pegar una receta', (cerrar) => {
      const t = h('textarea', { rows: 12, 'aria-label': 'Texto de la receta', placeholder: 'Arroz con ajo\n\nIngredientes\n200 g de arroz\n2 dientes de ajo\n\nPreparación\nPica el ajo…' });
      return {
        cuerpo: [h('p.suave', 'Copia el texto completo de una web o un mensaje. Lo reparto en nombre, ingredientes y pasos, y luego lo revisas.'), t],
        pie: boton('Rellenar la receta', () => {
          if (!t.value.trim()) { t.focus(); return; }
          const r = separarReceta(t.value);
          if (r.nombre) nombre.value = r.nombre;
          if (r.ingredientes) ingredientes.value = r.ingredientes;
          if (r.pasos) pasos.value = r.pasos;
          if (r.raciones) raciones.value = r.raciones;
          if (r.minutos) minutos.value = r.minutos;
          pintarLectura(); guardarBorrador(); cerrar();
          [ingredientes, pasos].forEach(crece);
          if (!r.ingredientes) aviso('No he reconocido los ingredientes: escríbelos uno por línea');
        }, { clase: 'principal' }),
      };
    });
  }

  function guardar(e) {
    e.preventDefault();
    const d = leer();
    if (!d.nombre.trim()) { error.textContent = 'Ponle un nombre a la receta.'; nombre.focus(); return; }
    const receta = {
      ...original, tipo: 'receta', id: id || almacen.nuevoId(), creada: original?.creada || Date.now(),
      nombre: d.nombre.trim(), raciones: Math.min(50, Math.max(1, Math.round(+d.raciones) || 2)), minutos: Math.max(0, Math.round(+d.minutos)) || null,
      etiquetas: lista(d.etiquetas), ingredientes: d.ingredientes.trim(), pasos: d.pasos.trim(), notas: d.notas.trim(), url: d.url.trim(),
    };
    almacen.guardarVarios([receta]);
    if (foto !== fotoInicial) {
      if (foto) almacen.guardar('foto', { id: `foto:${receta.id}`, src: foto });
      else almacen.borrar(`foto:${receta.id}`);
    }
    localStorage.removeItem(claveBorrador);
    location.replace(`#/receta/${encodeURIComponent(receta.id)}`);
  }
  const volver = id ? `#/receta/${encodeURIComponent(id)}` : '#/recetas';

  const form = h('form.editor', { onsubmit: guardar, oninput: guardarBorrador, novalidate: true },
    h('header.cabecera', h('h1', id ? 'Editar receta' : 'Nueva receta'),
      boton('Pegar receta entera', pegar, { i: 'pegar' })),
    borrador ? h('p.nota-borrador', 'He recuperado lo que estabas escribiendo. ',
      h('button.enlace', { type: 'button', onclick: () => { localStorage.removeItem(claveBorrador); raiz.replaceChildren(); vistaEditor(raiz, id); } }, 'Descartar')) : null,
    campo('nombre', 'Nombre', nombre),
    h('div.dos', campo('raciones', 'Raciones', raciones), campo('minutos', 'Minutos', minutos)),
    campo('ingredientes', 'Ingredientes, uno por línea', ingredientes, lectura),
    campo('pasos', 'Preparación, un paso por línea', pasos),
    campo('etiquetas', 'Etiquetas, separadas por comas', etiquetas, sugeridas),
    h('div.campo', h('span.etiqueta', 'Foto'), marcoFoto),
    campo('notas', 'Notas', notas),
    campo('url', 'Enlace a la receta original', url),
    error,
    h('div.pie-editor', boton('Cancelar', () => { localStorage.removeItem(claveBorrador); location.replace(volver); }),
      h('button.boton.principal', { type: 'submit' }, icono('hecho'), h('span', 'Guardar receta'))),
  );
  ingredientes.addEventListener('input', pintarLectura);
  etiquetas.addEventListener('input', pintarSugeridas);
  raiz.append(form);
  pintarLectura(); pintarSugeridas(); pintarFoto();
  requestAnimationFrame(() => [ingredientes, pasos, notas].forEach(crece));
  return {}; // no se repinta: se perdería lo que se está escribiendo
}
