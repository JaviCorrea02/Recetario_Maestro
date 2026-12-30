import * as almacen from '../almacen.js';
import { interpretar, clave, sumar, agrupar, adivinarPasillo, formatoCantidades, leerCantidades, mayuscula, PASILLOS } from '../ingredientes.js';
import { h, icono, boton, botonIcono, hoja, aviso, COMIDAS, hoy, masDias, lunesDe, semanaDe, nombreDia, plural } from '../ui.js';
import { entradasDe } from './menu.js';

const productos = () => almacen.todos('compra').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const pasilloDe = (nombre) => almacen.obtener(`pasillo:${clave(nombre)}`)?.pasillo || adivinarPasillo(nombre);

/** Añade productos sumando con lo que ya hay sin comprar. Devuelve cómo deshacerlo. */
function anadir(nuevos) {
  const porClave = new Map(productos().filter((p) => !p.comprado).map((p) => [clave(p.nombre), p]));
  const guardar = new Map(), previos = [], creados = [];
  for (const n of nuevos) {
    const k = clave(n.nombre);
    let p = porClave.get(k);
    if (p && !guardar.has(p.id)) previos.push({ ...p, tipo: 'compra' });
    if (!p) {
      p = { id: almacen.nuevoId(), nombre: mayuscula(n.nombre), cantidades: [], pasillo: pasilloDe(n.nombre), comprado: false };
      creados.push(p.id);
    }
    p = { ...p, cantidades: n.cantidades.reduce((cs, c) => sumar(cs, c.cantidad, c.unidad), p.cantidades || []) };
    porClave.set(k, p);
    guardar.set(p.id, { ...p, tipo: 'compra' });
  }
  almacen.guardarVarios([...guardar.values()]);
  return () => { almacen.borrar(...creados); almacen.guardarVarios(previos); };
}

export function vistaCompra(raiz) {
  const cuenta = h('p.suave');
  const lista = h('div.pasillos');
  const acciones = h('div.acciones');
  const entrada = h('input', { type: 'text', placeholder: 'Añadir: 2 l de leche', 'aria-label': 'Añadir a la lista', autocomplete: 'off', enterkeyhint: 'done' });
  raiz.append(
    h('header.cabecera', h('div', h('h1', 'Compra'), cuenta),
      h('div.fila', botonIcono('compartir', 'Compartir la lista', compartir))),
    h('form.anadir', {
      onsubmit: (e) => {
        e.preventDefault();
        // Se pueden escribir varias cosas separadas por comas: «pan, leche, 1,5 kg de patatas»
        const nuevos = entrada.value.split(/\n|,(?!\d)/).map(interpretar).filter((i) => i?.nombre)
          .map((i) => ({ nombre: i.nombre, cantidades: sumar([], i.cantidad, i.unidad) }));
        if (nuevos.length) anadir(nuevos);
        entrada.value = '';
        entrada.focus();
      },
    }, entrada, h('button.boton.principal', { type: 'submit', 'aria-label': 'Añadir' }, icono('mas'))),
    acciones, lista,
  );

  function pintar() {
    const todos = productos();
    const faltan = todos.filter((p) => !p.comprado);
    const comprados = todos.filter((p) => p.comprado);
    cuenta.textContent = !todos.length ? '' : faltan.length ? `${faltan.length === 1 ? 'Falta' : 'Faltan'} ${plural(faltan.length, 'producto', 'productos')}` : 'Lo tienes todo';
    const semana = entradasDe([...semanaDe(lunesDe(hoy())), ...semanaDe(sumarSemana())]).filter((e) => e.receta && e.fecha >= hoy() && !e.enCompra);
    acciones.replaceChildren(...(semana.length ? [boton('Añadir lo del menú', () => compraDelMenu(semana), { i: 'menu' })] : []));

    const grupos = PASILLOS.map((pasillo) => [pasillo, faltan.filter((p) => (PASILLOS.includes(p.pasillo) ? p.pasillo : 'Otros') === pasillo)]).filter(([, ps]) => ps.length);
    lista.replaceChildren(
      ...(!todos.length ? [h('div.vacio', h('h2', 'La lista está vacía'), h('p', 'Escribe arriba lo que necesites, o planifica el menú y añade todos sus ingredientes de una vez.'),
        h('a.boton', { href: '#/menu' }, icono('menu'), h('span', 'Ir al menú')))] : []),
      ...grupos.map(([pasillo, ps]) => h('section.pasillo', h('h2', pasillo), h('ul', ps.map(fila)))),
      ...(comprados.length ? [h('section.pasillo.comprados',
        h('div.fila.separada', h('h2', `En el carro (${comprados.length})`),
          boton('Vaciar', () => {
            const deshacer = almacen.borrar(...comprados.map((p) => p.id));
            aviso(`${plural(comprados.length, 'producto quitado', 'productos quitados')} de la lista`, 'Deshacer', deshacer, 8000);
          }, { clase: 'pequeno' })),
        h('ul', comprados.map(fila)))] : []),
    );
  }

  async function compartir() {
    const faltan = productos().filter((p) => !p.comprado);
    if (!faltan.length) { aviso('No hay nada pendiente que compartir'); return; }
    const texto = PASILLOS.map((x) => [x, faltan.filter((p) => p.pasillo === x)]).filter(([, ps]) => ps.length)
      .map(([x, ps]) => `${x}\n${ps.map((p) => `- ${p.nombre}${p.cantidades?.length ? `: ${formatoCantidades(p.cantidades)}` : ''}`).join('\n')}`).join('\n\n');
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Lista de la compra', text: texto });
      else { await navigator.clipboard.writeText(texto); aviso('Lista copiada. Pégala donde quieras'); }
    } catch (e) { if (e.name !== 'AbortError') aviso('No se ha podido compartir la lista'); }
  }
  pintar();
  return { pintar };
}
const sumarSemana = () => lunesDe(masDias(hoy(), 7));

function fila(p) {
  return h('li.producto',
    h('label', h('input', { type: 'checkbox', checked: p.comprado, onchange: (e) => almacen.cambiar(p.id, { comprado: e.target.checked }) }),
      h('span.marca', icono('hecho')), h('span.producto-nombre', p.nombre), h('span.cantidad', formatoCantidades(p.cantidades))),
    botonIcono('opciones', `Editar ${p.nombre}`, () => editar(p)));
}

function editar(p) {
  hoja('Editar producto', (cerrar) => {
    const nombre = h('input', { type: 'text', id: 'p-nombre', value: p.nombre });
    const cantidad = h('input', { type: 'text', id: 'p-cantidad', value: formatoCantidades(p.cantidades), placeholder: '500 g' });
    const pasillo = h('select', { id: 'p-pasillo' }, PASILLOS.map((x) => h('option', { value: x, selected: x === p.pasillo }, x)));
    return {
      cuerpo: [
        h('div.campo', h('label', { for: 'p-nombre' }, 'Producto'), nombre),
        h('div.campo', h('label', { for: 'p-cantidad' }, 'Cantidad'), cantidad),
        h('div.campo', h('label', { for: 'p-pasillo' }, 'Pasillo'), pasillo, h('p.suave', 'Lo recordaré la próxima vez.')),
      ],
      pie: [
        boton('Borrar', () => { const deshacer = almacen.borrar(p.id); cerrar(); aviso(`${p.nombre} fuera de la lista`, 'Deshacer', deshacer); }, { clase: 'peligro', i: 'borrar' }),
        boton('Guardar', () => {
          const n = nombre.value.trim() || p.nombre;
          almacen.cambiar(p.id, { nombre: n, cantidades: leerCantidades(cantidad.value), pasillo: pasillo.value });
          if (pasillo.value !== pasilloDe(n)) almacen.guardar('pasillo', { id: `pasillo:${clave(n)}`, pasillo: pasillo.value });
          cerrar();
        }, { clase: 'principal' }),
      ],
    };
  });
}

/** Repasa los ingredientes de unas recetas antes de pasarlos a la lista. */
function repasar({ titulo, fuentes, cabecera, alAnadir }) {
  hoja(titulo, (cerrar) => {
    const enCasa = new Set(almacen.ajustes().enCasa.split('\n').filter((x) => x.trim()).map(clave));
    const elegidos = new Map(); // clave -> sí/no, solo lo que se ha tocado a mano
    const lista = h('ul.repaso');
    const accion = boton('', () => {
      const ps = marcados();
      const deshacerLista = ps.length ? anadir(ps) : () => {};
      const deshacerOrigen = alAnadir?.() || (() => {});
      cerrar();
      aviso(ps.length ? `${plural(ps.length, 'producto añadido', 'productos añadidos')} a la compra` : 'Marcado como comprado', 'Deshacer', () => { deshacerLista(); deshacerOrigen(); });
    }, { clase: 'principal' });
    const actuales = () => agrupar(fuentes());
    const marcado = (i) => elegidos.get(i.clave) ?? !enCasa.has(i.clave);
    const marcados = () => actuales().filter(marcado);
    const pintarBoton = () => {
      const n = marcados().length;
      accion.lastChild.textContent = n ? `Añadir ${plural(n, 'producto', 'productos')}` : 'Nada que añadir';
      accion.disabled = !n;
    };
    function pintar() {
      const is = actuales().sort((a, b) => enCasa.has(a.clave) - enCasa.has(b.clave) || PASILLOS.indexOf(pasilloDe(a.nombre)) - PASILLOS.indexOf(pasilloDe(b.nombre)));
      lista.replaceChildren(...is.map((i) => h('li.producto', h('label',
        h('input', { type: 'checkbox', checked: marcado(i), onchange: (e) => { elegidos.set(i.clave, e.target.checked); pintarBoton(); } }),
        h('span.marca', icono('hecho')), h('span.producto-nombre', i.nombre, enCasa.has(i.clave) ? h('small', ' sueles tener') : null), h('span.cantidad', formatoCantidades(i.cantidades))))));
      if (!is.length) lista.replaceChildren(h('li.suave', 'No hay ingredientes que añadir.'));
      pintarBoton();
    }
    const arriba = cabecera?.(pintar);
    pintar();
    return { cuerpo: [arriba, h('p.suave', 'Desmarca lo que ya tengas en casa.'), lista], pie: accion };
  }, { clase: 'alta' });
}

const fuente = (receta, raciones) => ({ texto: receta.ingredientes, factor: raciones / (receta.raciones || 2) });

export function anadirDeRecetas(lista) {
  repasar({ titulo: 'Añadir a la compra', fuentes: () => lista.map((x) => fuente(x.receta, x.raciones)) });
}

export function compraDelMenu(entradas) {
  const platos = entradas.map((e) => ({ e, receta: e.receta && almacen.obtener(e.receta) })).filter((x) => x.receta);
  if (!platos.length) { aviso('Los platos de esta semana no tienen receta'); return; }
  const activos = new Set(platos.filter(({ e }) => e.fecha >= hoy() && !e.enCompra).map(({ e }) => e.id));
  const elegidos = () => platos.filter(({ e }) => activos.has(e.id));
  repasar({
    titulo: 'Compra del menú',
    fuentes: () => elegidos().map(({ e, receta }) => fuente(receta, e.raciones)),
    cabecera: (repintar) => h('div.chips.envuelve', platos.map(({ e, receta }) => h('button.chip.doble', {
      type: 'button', 'aria-pressed': String(activos.has(e.id)),
      onclick: (ev) => {
        activos.has(e.id) ? activos.delete(e.id) : activos.add(e.id);
        ev.currentTarget.setAttribute('aria-pressed', String(activos.has(e.id)));
        repintar();
      },
    }, h('small', `${mayuscula(nombreDia(e.fecha, 'short'))}, ${COMIDAS[e.comida].toLowerCase()}${e.enCompra ? ' (ya añadida)' : ''}`), receta.nombre))),
    alAnadir: () => {
      const ids = elegidos().map(({ e }) => e.id);
      for (const id of ids) almacen.cambiar(id, { enCompra: true });
      return () => { for (const id of ids) almacen.cambiar(id, { enCompra: false }); };
    },
  });
}
