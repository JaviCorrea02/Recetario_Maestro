import * as almacen from '../almacen.js';
import { clave, agrupar, evaluar, mismoProducto, restar, formatoCantidades, leerCantidades, mayuscula, PASILLOS } from '../ingredientes.js';
import { productos, pasilloDe, siempreEnCasa, leerEntrada, anadir, recordarPasillo } from '../productos.js';
import { h, icono, boton, botonIcono, hoja, aviso, imagenReceta, plural, COMIDAS, hoy, masDias, nombreDia } from '../ui.js';
import { recetas, fotoDe } from './recetas.js';
import { anadirDeRecetas } from './compra.js';
import { entradasDe } from './menu.js';

let zona = 'tengo'; // en el móvil se ve una parte cada vez; en el ordenador, las dos

export function vistaNevera(raiz) {
  const cuenta = h('p.suave');
  const entrada = h('input', { type: 'text', placeholder: 'Añadir: huevos, 1 l de leche', 'aria-label': 'Añadir a la nevera', autocomplete: 'off', enterkeyhint: 'done' });
  const sugeridos = h('div.chips.envuelve');
  const lista = h('div.pasillos-nevera');
  const ideas = h('div.ideas');
  const dudas = h('div.dudas');
  const partes = h('div.nevera');
  const pestanas = [['tengo', 'Qué tengo'], ['hacer', 'Qué puedo hacer']].map(([id, texto]) => h('button', {
    type: 'button', onclick: () => { zona = id; marcar(); },
  }, texto));
  const marcar = () => {
    partes.dataset.zona = zona;
    pestanas.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === (zona === 'tengo'))));
  };
  partes.append(
    h('section.parte-tengo', { 'aria-label': 'Qué tengo' },
      h('form.anadir', {
        onsubmit: (e) => {
          e.preventDefault();
          const nuevos = leerEntrada(entrada.value);
          if (nuevos.length) anadir('nevera', nuevos);
          entrada.value = ''; entrada.focus();
        },
      }, entrada, h('button.boton.principal', { type: 'submit', 'aria-label': 'Añadir' }, icono('mas'))),
      sugeridos, lista),
    h('section.parte-hacer', { 'aria-label': 'Qué puedo hacer' }, ideas),
  );
  raiz.append(h('header.cabecera', h('div', h('h1', 'Nevera'), cuenta)), dudas, h('div.conmutador', pestanas), partes);

  function pintar() {
    const hay = productos('nevera');
    cuenta.textContent = hay.length ? `${plural(hay.length, 'producto', 'productos')} en la nevera y la despensa` : 'También lo de la despensa y el congelador';
    dudas.replaceChildren(...preguntas());
    pintarSugeridos(hay);
    const grupos = PASILLOS.map((p) => [p, hay.filter((x) => (PASILLOS.includes(x.pasillo) ? x.pasillo : 'Otros') === p)]).filter(([, xs]) => xs.length);
    lista.replaceChildren(...(hay.length
      ? [h('p.suave.pista', icono('reloj'), h('span', 'Toca el reloj en lo que haya que gastar pronto: sus recetas saldrán primero.')),
        ...grupos.map(([p, xs]) => h('section.pasillo', h('h2', p), h('ul', xs.map(fila))))]
      : [h('p.suave', 'Apunta lo que tengas y te digo qué recetas salen con eso.')]));
    pintarIdeas(hay);
  }

  /** Lo que más usan tus recetas y aún no está apuntado: llenar la nevera a toques. */
  function pintarSugeridos(hay) {
    const fijos = siempreEnCasa();
    const veces = new Map();
    for (const r of recetas()) {
      for (const i of agrupar([{ texto: r.ingredientes }])) {
        if ([...fijos, ...hay.map((p) => p.nombre)].some((n) => mismoProducto(n, i.nombre))) continue;
        const v = veces.get(i.clave) || { nombre: i.nombre, n: 0 };
        v.n++; veces.set(i.clave, v);
      }
    }
    const top = [...veces.values()].sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es')).slice(0, 8);
    sugeridos.replaceChildren(...top.map((s) => h('button.chip', { type: 'button', 'aria-label': `Tengo ${s.nombre}`, onclick: () => anadir('nevera', [{ nombre: s.nombre }]) }, `+ ${s.nombre}`)));
  }

  function pintarIdeas(hay) {
    const fijos = siempreEnCasa();
    const todas = recetas();
    const posibles = todas.map((r) => ({ r, ...evaluar(r.ingredientes, hay, fijos) }))
      .filter((x) => x.usa.length)
      .map((x) => ({ ...x, pronto: x.usa.filter((p) => p.pronto).length }))
      // Primero lo que gasta cosas urgentes; después, lo que menos te obliga a comprar.
      .sort((a, b) => b.pronto - a.pronto || a.falta.length - b.falta.length || b.usa.length - a.usa.length);
    const grupos = [
      ['Lo tienes todo', posibles.filter((x) => !x.falta.length)],
      ['Te falta poco', posibles.filter((x) => x.falta.length && x.falta.length <= 2)],
      ['Te faltan más cosas', posibles.filter((x) => x.falta.length > 2).slice(0, 10)],
    ].filter(([, xs]) => xs.length);
    const vacio = !todas.length ? 'Todavía no tienes recetas guardadas. Añade alguna y aquí verás cuáles puedes hacer.'
      : !hay.length ? 'Apunta primero lo que tienes y aquí aparecerán las recetas que puedes hacer.'
        : 'Ninguna de tus recetas usa lo que tienes ahora mismo.';
    ideas.replaceChildren(...(grupos.length ? grupos.map(([t, xs]) => h('section', h('h2', t), h('ul', xs.map(idea)))) : [h('p.suave', vacio)]));
  }

  marcar(); pintar();
  return { pintar };
}

function idea({ r, usa, falta }) {
  const urgentes = usa.filter((p) => p.pronto).map((p) => p.nombre.toLowerCase());
  return h('li.idea',
    h('a', { href: `#/receta/${encodeURIComponent(r.id)}` }, imagenReceta(r, fotoDe(r.id), 'mini'),
      h('span.idea-texto', h('b', r.nombre),
        urgentes.length ? h('small.urgente', `Aprovecha: ${urgentes.join(', ')}`) : null,
        h('small', falta.length ? `Falta: ${falta.map((f) => f.toLowerCase()).join(', ')}` : r.minutos ? `${r.minutos} min` : 'Lista para cocinar'))),
    falta.length ? botonIcono('compra', `Comprar lo que falta para ${r.nombre}`, () => anadirDeRecetas([{ receta: r, raciones: r.raciones || 2 }])) : null);
}

function fila(p) {
  return h('li.producto',
    h('button.producto-boton', { type: 'button', 'aria-label': `Editar ${p.nombre}`, onclick: () => editar(p) }, h('span.producto-nombre', p.nombre), h('span.cantidad', formatoCantidades(p.cantidades))),
    botonIcono('reloj', `Gastar pronto: ${p.nombre}`, () => almacen.cambiar(p.id, { pronto: !p.pronto }), { 'aria-pressed': String(!!p.pronto) }),
    botonIcono('cerrar', `Se acabó: ${p.nombre}`, () => {
      const deshacer = almacen.borrar(p.id);
      aviso(`${p.nombre}: fuera de la nevera`, 'Deshacer', deshacer);
    }));
}

function editar(p) {
  hoja('Editar producto', (cerrar) => {
    const nombre = h('input', { type: 'text', id: 'n-nombre', value: p.nombre });
    const cantidad = h('input', { type: 'text', id: 'n-cantidad', value: formatoCantidades(p.cantidades), placeholder: '500 g (opcional)' });
    const pasillo = h('select', { id: 'n-pasillo' }, PASILLOS.map((x) => h('option', { value: x, selected: x === p.pasillo }, x)));
    return {
      cuerpo: [
        h('div.campo', h('label', { for: 'n-nombre' }, 'Producto'), nombre),
        h('div.campo', h('label', { for: 'n-cantidad' }, 'Cantidad'), cantidad),
        h('div.campo', h('label', { for: 'n-pasillo' }, 'Pasillo'), pasillo),
      ],
      pie: [
        boton('Se acabó, comprar', () => {
          const d1 = almacen.borrar(p.id), d2 = anadir('compra', [{ nombre: p.nombre, pasillo: p.pasillo }]);
          cerrar(); aviso(`${p.nombre}: apuntado en la compra`, 'Deshacer', () => { d1(); d2(); });
        }, { i: 'compra' }),
        boton('Guardar', () => {
          const n = nombre.value.trim() || p.nombre;
          almacen.cambiar(p.id, { nombre: n, cantidades: leerCantidades(cantidad.value), pasillo: pasillo.value });
          recordarPasillo(n, pasillo.value);
          cerrar();
        }, { clase: 'principal' }),
      ],
    };
  });
}

/** Lo que una receta gasta de la nevera: [{ p, queda }]; queda es null si no se puede calcular. */
export function gastoDe(receta, raciones) {
  const hay = productos('nevera');
  const gastos = new Map();
  for (const i of agrupar([{ texto: receta.ingredientes, factor: raciones / (receta.raciones || 2) }])) {
    const p = hay.find((x) => clave(x.nombre) === i.clave) || hay.find((x) => mismoProducto(x.nombre, i.nombre));
    if (!p) continue;
    const antes = gastos.get(p.id);
    // Si dos ingredientes salen del mismo producto, se descuentan los dos.
    const queda = antes && antes.queda === null ? null : restar(antes ? antes.queda : p.cantidades, i.cantidades);
    gastos.set(p.id, { p, queda: antes?.queda?.length === 0 ? [] : queda });
  }
  return [...gastos.values()];
}

// ---- «¿Lo cocinaste?» para los platos del menú cuyo día ya ha pasado ----

const DIAS_PREGUNTA = 7; // lo más antiguo ya no se pregunta

/** Platos con receta de los últimos días que siguen sin respuesta, del más antiguo al más reciente. */
const sinRespuesta = (hasta) => entradasDe(Array.from({ length: DIAS_PREGUNTA + 1 }, (_, i) => masDias(hoy(), -i)))
  .filter((e) => e.receta && !e.cocinado && e.fecha <= hasta);

/** Una pregunta por plato pasado, solo si su receta gasta algo que haya en la nevera. */
export function preguntas() {
  const ayer = masDias(hoy(), -1);
  return sinRespuesta(ayer)
    .map((e) => ({ e, receta: almacen.obtener(e.receta) }))
    .filter(({ e, receta }) => receta && gastoDe(receta, e.raciones).length)
    .slice(0, 3)
    .map(({ e, receta }) => h('section.duda',
      h('p', h('b', `¿Cocinaste «${receta.nombre}»?`), h('small', `${e.fecha === ayer ? 'Ayer' : mayuscula(nombreDia(e.fecha))}, ${COMIDAS[e.comida].toLowerCase()}`)),
      h('div.fila',
        boton('No', () => {
          almacen.cambiar(e.id, { cocinado: 'no' });
          aviso('La nevera se queda como está', 'Deshacer', () => almacen.cambiar(e.id, { cocinado: null }));
        }, { clase: 'pequeno', 'aria-label': `No cociné ${receta.nombre}` }),
        boton('Sí', () => cocinada(receta, e.raciones, e.id), { clase: 'pequeno principal', 'aria-label': `Sí, cociné ${receta.nombre}` }))));
}

/**
 * Tras cocinar: quita lo que se ha acabado y descuenta el resto.
 * Da por respondido el plato del menú `entrada` o, si se cocina desde la receta, el último
 * de esa receta sin responder, para no preguntar después por lo mismo.
 */
export function cocinada(receta, raciones, entrada = sinRespuesta(hoy()).filter((e) => e.receta === receta.id).at(-1)?.id) {
  const gastos = gastoDe(receta, raciones);
  hoja('¿Qué se ha acabado?', (cerrar) => {
    const acabados = new Set(gastos.filter((g) => g.queda?.length === 0).map((g) => g.p.id));
    return {
      cuerpo: [
        h('p.suave', 'Marca lo que ya no queda y lo quito de la nevera.'),
        h('ul', gastos.map(({ p, queda }) => h('li.producto', h('label',
          h('input', { type: 'checkbox', checked: acabados.has(p.id), onchange: (e) => (e.target.checked ? acabados.add(p.id) : acabados.delete(p.id)) }),
          h('span.marca', icono('hecho')), h('span.producto-nombre', p.nombre),
          h('span.cantidad', queda?.length ? `quedarán ${formatoCantidades(queda)}` : formatoCantidades(p.cantidades)))))),
      ],
      pie: boton('Actualizar la nevera', () => {
        const previos = gastos.map(({ p }) => ({ ...p, tipo: 'nevera' }));
        almacen.borrar(...acabados);
        almacen.guardarVarios(gastos.filter(({ p, queda }) => !acabados.has(p.id) && queda?.length).map(({ p, queda }) => ({ ...p, cantidades: queda, tipo: 'nevera' })));
        if (entrada) almacen.cambiar(entrada, { cocinado: 'si' });
        cerrar();
        aviso('Nevera actualizada', 'Deshacer', () => {
          almacen.guardarVarios(previos);
          if (entrada) almacen.cambiar(entrada, { cocinado: null });
        });
      }, { clase: 'principal' }),
    };
  });
}
