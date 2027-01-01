import * as almacen from '../almacen.js';
import { h, icono, boton, botonIcono, hoja, aviso, contador, imagenReceta, COMIDAS, hoy, masDias, lunesDe, semanaDe, nombreDia, diaMes, plural } from '../ui.js';
import { recetas, fotoDe, coincide } from './recetas.js';
import { compraDelMenu } from './compra.js';
import { preguntas } from './nevera.js';
import { mayuscula } from '../ingredientes.js';

const ORDEN = Object.keys(COMIDAS);
let lunes = null; // semana que se está viendo

export const entradasDe = (fechas) => almacen.todos('menu')
  .filter((e) => fechas.includes(e.fecha))
  .sort((a, b) => a.fecha.localeCompare(b.fecha) || ORDEN.indexOf(a.comida) - ORDEN.indexOf(b.comida) || (a.orden || 0) - (b.orden || 0));

const nombreDe = (e) => almacen.obtener(e.receta)?.nombre || e.nombre;

export function vistaMenu(raiz) {
  lunes ??= lunesDe(hoy());
  const titulo = h('p.suave');
  const dias = h('div.semana');
  const dudas = h('div.dudas');
  const acciones = h('div.acciones');
  const botonHoy = boton('Hoy', () => { lunes = lunesDe(hoy()); pintar(); irAHoy(); });
  raiz.append(
    h('header.cabecera', h('div', h('h1', 'Menú'), titulo),
      h('div.fila', botonHoy,
        botonIcono('atras', 'Semana anterior', () => { lunes = masDias(lunes, -7); pintar(); }),
        botonIcono('adelante', 'Semana siguiente', () => { lunes = masDias(lunes, 7); pintar(); }))),
    dudas, acciones, dias,
  );

  function pintar() {
    dudas.replaceChildren(...preguntas());
    const fechas = semanaDe(lunes);
    const entradas = entradasDe(fechas);
    const { comidas } = almacen.ajustes();
    titulo.textContent = `Del ${diaMes(fechas[0])} al ${diaMes(fechas[6])}`;
    botonHoy.disabled = fechas.includes(hoy());
    const anterior = entradasDe(semanaDe(masDias(lunes, -7)));
    acciones.replaceChildren(
      ...(entradas.some((e) => e.receta) ? [boton('Hacer la compra', () => compraDelMenu(entradas), { clase: 'principal', i: 'compra' })] : []),
      ...(!entradas.length && anterior.length ? [boton('Repetir la semana anterior', () => {
        const ids = almacen.guardarVarios(anterior.map(({ id, enCompra, cocinado, ...e }) => ({ ...e, tipo: 'menu', fecha: masDias(e.fecha, 7) })));
        aviso('Semana copiada', 'Deshacer', () => almacen.borrar(...ids));
      }, { i: 'copiar' })] : []),
    );
    dias.replaceChildren(...fechas.map((f) => {
      const delDia = entradas.filter((e) => e.fecha === f);
      // Si hay algo planificado en una comida que ahora está oculta, se sigue viendo.
      const visibles = ORDEN.filter((c) => comidas.includes(c) || delDia.some((e) => e.comida === c));
      return h(`section.dia${f === hoy() ? '.hoy' : ''}${f < hoy() ? '.pasado' : ''}`,
        h('h2', mayuscula(nombreDia(f)), h('small', diaMes(f))),
        visibles.map((c) => h('div.hueco-comida',
          h('div.hueco-titulo', h('h3', COMIDAS[c]),
            botonIcono('mas', `Añadir a ${COMIDAS[c].toLowerCase()} del ${nombreDia(f)}`, () => elegir(f, c))),
          delDia.filter((e) => e.comida === c).map(plato))));
    }));
  }
  const irAHoy = () => dias.querySelector('.hoy')?.scrollIntoView({ block: 'center' });
  pintar();
  // Si hay algo que preguntar está arriba del todo: no se baja hasta hoy.
  if (matchMedia('(max-width: 899px)').matches && deHoyLejos() && !dudas.childElementCount) requestAnimationFrame(irAHoy);
  return { pintar };
}
const deHoyLejos = () => lunes === lunesDe(hoy()) && masDias(lunes, 1) < hoy();

function plato(e) {
  return h(`button.plato${e.receta ? '' : '.libre'}`, { type: 'button', onclick: () => editarPlato(e.id) },
    h('span', nombreDe(e)), e.receta ? h('small', plural(e.raciones, 'ración', 'raciones')) : null);
}

function elegir(fecha, comida) {
  hoja(`${COMIDAS[comida]} del ${nombreDia(fecha)}`, (cerrar) => {
    const lista = h('div.opciones');
    const buscador = h('input', { type: 'search', placeholder: 'Busca una receta o escribe otra cosa', 'aria-label': 'Buscar receta o escribir un plato', oninput: () => pintar() });
    const anadir = (datos) => {
      almacen.guardar('menu', { fecha, comida, orden: Date.now(), ...datos });
      cerrar();
    };
    function pintar() {
      const t = buscador.value.trim();
      const rs = recetas().filter((r) => !t || coincide(r, t)).sort((a, b) => !!b.favorita - !!a.favorita);
      lista.replaceChildren(
        ...(t ? [h('button.opcion', { type: 'button', onclick: () => anadir({ nombre: mayuscula(t), raciones: 1 }) }, icono('mas'), h('span', `Apuntar «${t}» sin receta`))] : []),
        ...rs.map((r) => h('button.opcion', { type: 'button', onclick: () => anadir({ receta: r.id, nombre: r.nombre, raciones: almacen.ajustes().raciones }) },
          imagenReceta(r, fotoDe(r.id), 'mini'), h('span', r.nombre), r.minutos ? h('small', `${r.minutos} min`) : null)),
        ...(!t && !rs.length ? [h('p.suave', 'Aún no tienes recetas. Escribe el nombre de un plato para apuntarlo igualmente.')] : []),
      );
    }
    pintar();
    return { cuerpo: [h('label.buscador', icono('buscar'), buscador), lista] };
  }, { clase: 'alta' });
}

/** Selectores de día y comida, para planificar desde una receta o mover un plato. */
function selectores(fecha, comida) {
  const inicio = fecha < hoy() ? fecha : hoy();
  const fechas = [...new Set([fecha, ...Array.from({ length: 15 }, (_, i) => masDias(inicio, i))])].sort();
  const dia = h('select', { id: 'sel-dia' }, fechas.map((f) => h('option', { value: f, selected: f === fecha }, f === hoy() ? `Hoy, ${diaMes(f)}` : `${mayuscula(nombreDia(f))}, ${diaMes(f)}`)));
  const opciones = ORDEN.filter((c) => c === comida || almacen.ajustes().comidas.includes(c));
  const momento = h('select', { id: 'sel-comida' }, opciones.map((c) => h('option', { value: c, selected: c === comida }, COMIDAS[c])));
  return {
    dia, momento,
    el: h('div.dos', h('div.campo', h('label', { for: 'sel-dia' }, 'Día'), dia), h('div.campo', h('label', { for: 'sel-comida' }, 'Comida'), momento)),
  };
}

export function planificar({ fecha, receta, raciones }) {
  const { comidas } = almacen.ajustes();
  hoja('Planificar', (cerrar) => {
    const s = selectores(fecha, comidas.includes('comida') ? 'comida' : comidas[0]);
    return {
      cuerpo: [h('p', h('b', receta.nombre)), s.el, h('div.fila.separada', h('span', 'Raciones'), contador(raciones, (v) => { raciones = v; }))],
      pie: boton('Añadir al menú', () => {
        const id = almacen.guardar('menu', { fecha: s.dia.value, comida: s.momento.value, orden: Date.now(), receta: receta.id, nombre: receta.nombre, raciones });
        cerrar();
        aviso(`Añadida al ${nombreDia(s.dia.value)}`, 'Deshacer', () => almacen.borrar(id));
      }, { clase: 'principal' }),
    };
  });
}

function editarPlato(id) {
  const e = almacen.obtener(id);
  if (!e) return;
  hoja(nombreDe(e), (cerrar) => {
    let { raciones } = e;
    const s = selectores(e.fecha, e.comida);
    const existe = e.receta && almacen.obtener(e.receta);
    return {
      cuerpo: [
        existe ? h('a.boton', { href: `#/receta/${encodeURIComponent(e.receta)}`, onclick: cerrar }, icono('recetas'), h('span', 'Ver receta')) : null,
        e.receta && !existe ? h('p.suave', 'La receta se borró del recetario.') : null,
        s.el,
        e.receta ? h('div.fila.separada', h('span', 'Raciones'), contador(raciones, (v) => { raciones = v; })) : null,
      ],
      pie: [
        boton('Quitar', () => { const deshacer = almacen.borrar(id); cerrar(); aviso('Quitado del menú', 'Deshacer', deshacer); }, { clase: 'peligro', i: 'borrar' }),
        boton('Guardar', () => { almacen.cambiar(id, { fecha: s.dia.value, comida: s.momento.value, raciones, ...(s.dia.value !== e.fecha && { cocinado: null }) }); cerrar(); }, { clase: 'principal' }),
      ],
    };
  });
}
