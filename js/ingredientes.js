// Interpreta líneas de ingredientes en español, las suma y les asigna un pasillo.
// No toca el DOM ni el almacén: son funciones puras (ver pruebas/).

const FRACCIONES = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };

const NUMEROS = {
  un: 1, una: 1, uno: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12,
};

// forma escrita (sin acentos, en minúsculas) -> [unidad base, factor]
const UNIDADES = {};
const PLURALES = {};
function unidad(base, plural, formas, factor = 1) {
  if (plural) PLURALES[base] = plural;
  for (const f of formas.split(' ')) UNIDADES[f] = [base, factor];
}
unidad('g', null, 'g gr grs gramo gramos');
unidad('g', null, 'kg kgs kilo kilos kilogramo kilogramos', 1000);
unidad('g', null, 'mg', 0.001);
unidad('ml', null, 'ml mililitro mililitros cc');
unidad('ml', null, 'cl centilitro centilitros', 10);
unidad('ml', null, 'dl decilitro decilitros', 100);
unidad('ml', null, 'l litro litros', 1000);
unidad('cucharada', 'cucharadas', 'cucharada cucharadas cda cdas cs');
unidad('cucharadita', 'cucharaditas', 'cucharadita cucharaditas cdta cdtas cdita cditas');
unidad('taza', 'tazas', 'taza tazas');
unidad('vaso', 'vasos', 'vaso vasos');
unidad('diente', 'dientes', 'diente dientes');
unidad('cabeza', 'cabezas', 'cabeza cabezas');
unidad('lata', 'latas', 'lata latas');
unidad('bote', 'botes', 'bote botes tarro tarros');
unidad('brik', 'briks', 'brik briks brick bricks');
unidad('botella', 'botellas', 'botella botellas');
unidad('paquete', 'paquetes', 'paquete paquetes pqte');
unidad('bolsa', 'bolsas', 'bolsa bolsas');
unidad('sobre', 'sobres', 'sobre sobres');
unidad('pizca', 'pizcas', 'pizca pizcas');
unidad('puñado', 'puñados', 'punado punados');
unidad('chorrito', 'chorritos', 'chorrito chorritos chorro chorros');
unidad('manojo', 'manojos', 'manojo manojos');
unidad('ramita', 'ramitas', 'rama ramas ramita ramitas');
unidad('hoja', 'hojas', 'hoja hojas');
unidad('loncha', 'lonchas', 'loncha lonchas');
unidad('rebanada', 'rebanadas', 'rebanada rebanadas');
unidad('rodaja', 'rodajas', 'rodaja rodajas');
unidad('filete', 'filetes', 'filete filetes');
unidad('docena', 'docenas', 'docena docenas');
unidad('', null, 'ud uds unidad unidades');

export const sinAcentos = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// Lee una cantidad al principio del texto. Devuelve { cantidad, resto } o null.
function leerCantidad(texto) {
  let t = texto.trim();
  let m = t.match(/^(\d+(?:[.,]\d+)?)\s*([½¼¾⅓⅔⅛])/);
  if (m) return { cantidad: numero(m[1]) + FRACCIONES[m[2]], resto: t.slice(m[0].length) };
  m = t.match(/^([½¼¾⅓⅔⅛])/);
  if (m) return { cantidad: FRACCIONES[m[1]], resto: t.slice(1) };
  m = t.match(/^(\d+)\s+(?:y\s+)?(\d+)\s*\/\s*(\d+)/);
  if (m && +m[3]) return { cantidad: +m[1] + m[2] / m[3], resto: t.slice(m[0].length) };
  m = t.match(/^(\d+)\s*\/\s*(\d+)/);
  if (m && +m[2]) return { cantidad: m[1] / m[2], resto: t.slice(m[0].length) };
  // Intervalos «2-3» o «2 o 3»: se compra para el máximo.
  m = t.match(/^\d+(?:[.,]\d+)?\s*(?:-|–|a|o)\s*(\d+(?:[.,]\d+)?)(?=\s|[a-zA-Z]|$)/);
  if (m) return { cantidad: numero(m[1]), resto: t.slice(m[0].length) };
  m = t.match(/^\d+(?:[.,]\d+)?/);
  if (m) return { cantidad: numero(m[0]), resto: t.slice(m[0].length) };
  m = t.match(/^(\p{L}+)\s+/u);
  const n = m && NUMEROS[sinAcentos(m[1])];
  if (n) return { cantidad: n, resto: t.slice(m[0].length) };
  return null;
}

function numero(s) {
  // «1.500» son mil quinientos; «1.5» y «1,5» son uno y medio.
  if (/^\d{1,3}\.\d{3}$/.test(s)) return +s.replace('.', '');
  return +s.replace(',', '.');
}

function leerUnidad(texto) {
  const t = texto.trim();
  const m = t.match(/^(\p{L}+)\.?(?=\s|$|\()/u);
  if (!m) return null;
  const u = UNIDADES[sinAcentos(m[1])];
  return u ? { base: u[0], factor: u[1], resto: t.slice(m[0].length).trim() } : null;
}

/**
 * «200 g de harina» -> { nombre:'harina', cantidad:200, unidad:'g', nota:'' }
 * «Para la salsa:»  -> { titulo:'Para la salsa' }
 * cantidad es null cuando no se indica («sal al gusto»).
 */
export function interpretar(linea) {
  let t = linea.replace(/^\s*(?:[-*•·–]\s+|[•·])/, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (/:$/.test(t)) return { titulo: t.slice(0, -1).trim() };

  t = t.replace(/^(un poco|un poquito|algo) de\s+/i, '');

  const notas = [];
  t = t.replace(/\(([^)]*)\)/g, (_, n) => { if (n.trim()) notas.push(n.trim()); return ' '; })
    .replace(/\s+/g, ' ').trim();
  t = t.replace(/,?\s*(al gusto|a gusto|c\/s|c\.s\.|cantidad necesaria|opcional)\.?$/i, (_, n) => {
    notas.push(n.toLowerCase()); return '';
  });

  let cantidad = null, base = '', nombre = t;
  const q = leerCantidad(t);
  if (q && q.resto.trim()) {
    cantidad = q.cantidad;
    nombre = q.resto.trim();
    const u = leerUnidad(nombre);
    if (u && u.resto) {
      base = u.base; cantidad *= u.factor; nombre = u.resto;
      // «1 kilo y medio de patatas»
      const extra = nombre.match(/^y (medio|media|cuarto)\s+/i);
      if (extra) {
        cantidad += u.factor * (/cuarto/i.test(extra[1]) ? 0.25 : 0.5);
        nombre = nombre.slice(extra[0].length);
      }
    }
  } else {
    // «Harina: 200 g», «Harina 200 g», «Huevos 3»
    const m = t.match(/^(\D+?)\s*[:\-–]?\s*((?:\d|[½¼¾⅓⅔⅛]).*)$/);
    const q2 = m && leerCantidad(m[2]);
    if (q2) {
      const resto = q2.resto.trim();
      const u = leerUnidad(resto);
      if (!resto || (u && !u.resto)) {
        nombre = m[1].trim(); cantidad = q2.cantidad * (u ? u.factor : 1); base = u ? u.base : '';
      }
    }
    // «Un poco de perejil», «pizca de sal»
    if (cantidad === null) {
      const u = leerUnidad(nombre);
      if (u && /^de\s/i.test(u.resto)) { cantidad = u.factor; base = u.base; nombre = u.resto; }
    }
  }
  nombre = nombre.replace(/^(de|del)\s+/i, '');
  if (cantidad !== null) {
    const coma = nombre.indexOf(',');
    if (coma > 0) { notas.push(nombre.slice(coma + 1).trim()); nombre = nombre.slice(0, coma); }
  }
  nombre = nombre.replace(/[\s.,;:]+$/, '').trim();
  if (!nombre) return null;
  return { nombre, cantidad, unidad: base, nota: notas.filter(Boolean).join(', ') };
}

export const interpretarTodo = (texto) =>
  (texto || '').split('\n').map(interpretar).filter(Boolean);

const ADJETIVOS = /\b(muy )?(grande|mediano|mediana|pequeno|pequena|picado|picada|troceado|troceada|cortado|cortada|pelado|pelada|maduro|madura)s?\b/g;

/** Clave para comparar nombres: «Cebollas grandes» y «cebolla» dan la misma. */
export function clave(nombre) {
  const t = sinAcentos(nombre).replace(ADJETIVOS, ' ').replace(/[^a-z0-9ñ ]/g, ' ');
  const k = t.split(/\s+/).filter(Boolean).map((p) => {
    if (p.length <= 3) return p;
    return p.replace(/s$/, '').replace(/e$/, '').replace(/c$/, 'z');
  }).join(' ');
  return k || sinAcentos(nombre);
}

/** Suma una cantidad a una lista [{cantidad, unidad}], juntando unidades iguales. */
export function sumar(cantidades, cantidad, unidadBase) {
  if (cantidad === null || cantidad === undefined) return cantidades;
  const igual = cantidades.find((c) => c.unidad === unidadBase);
  if (igual) return cantidades.map((c) => (c === igual ? { ...c, cantidad: c.cantidad + cantidad } : c));
  return [...cantidades, { cantidad, unidad: unidadBase }];
}

/** Junta ingredientes de varias recetas: [{texto, factor}] -> [{clave, nombre, cantidades}] */
export function agrupar(recetas) {
  const mapa = new Map();
  for (const { texto, factor = 1 } of recetas) {
    for (const ing of interpretarTodo(texto)) {
      if (ing.titulo) continue;
      const k = clave(ing.nombre);
      const previo = mapa.get(k) || { clave: k, nombre: mayuscula(ing.nombre), cantidades: [] };
      previo.cantidades = sumar(previo.cantidades, ing.cantidad === null ? null : ing.cantidad * factor, ing.unidad);
      mapa.set(k, previo);
    }
  }
  return [...mapa.values()];
}

export const mayuscula = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const nf = (n, dec) => n.toLocaleString('es-ES', { maximumFractionDigits: dec, useGrouping: false });

export function formatoCantidad(cantidad, unidadBase) {
  if (cantidad === null || cantidad === undefined) return '';
  if (unidadBase === 'g') {
    if (cantidad >= 1000) return `${nf(cantidad / 1000, 2)} kg`;
    return `${nf(cantidad, cantidad < 10 ? 1 : 0)} g`;
  }
  if (unidadBase === 'ml') {
    if (cantidad >= 1000) return `${nf(cantidad / 1000, 2)} l`;
    return `${nf(cantidad, cantidad < 10 ? 1 : 0)} ml`;
  }
  const entero = Math.floor(cantidad + 0.02);
  const resto = cantidad - entero;
  const frac = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]
    .find(([v]) => Math.abs(resto - v) < 0.02);
  let n;
  if (Math.abs(resto) < 0.021) n = String(entero);
  else if (frac) n = (entero || '') + frac[1];
  else n = nf(cantidad, cantidad < 1 ? 2 : 1);
  if (!unidadBase) return n;
  return `${n} ${cantidad > 1.02 ? PLURALES[unidadBase] || unidadBase : unidadBase}`;
}

export const formatoCantidades = (cs) =>
  (cs || []).map((c) => formatoCantidad(c.cantidad, c.unidad)).join(' + ');

/** Lee «500 g», «2» o «1 lata + 200 g» escritos a mano. */
export function leerCantidades(texto) {
  let cs = [];
  for (const trozo of texto.split('+')) {
    const q = leerCantidad(trozo + ' ');
    if (!q) continue;
    const u = leerUnidad(q.resto);
    cs = sumar(cs, q.cantidad * (u ? u.factor : 1), u ? u.base : '');
  }
  return cs;
}

/** Separa un texto pegado (web, WhatsApp…) en nombre, ingredientes y pasos. */
export function separarReceta(texto) {
  const lineas = texto.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const r = { nombre: '', ingredientes: [], pasos: [], raciones: null, minutos: null };
  let zona = 'inicio';
  for (const l of lineas) {
    const p = sinAcentos(l).replace(/[^a-z0-9 ]/g, '').trim();
    if (/^(los )?ingredientes\b/.test(p) && p.length < 50) {
      zona = 'ingredientes';
      const n = p.match(/(\d+) (personas|raciones|comensales)/);
      if (n) r.raciones = +n[1];
      continue;
    }
    if (/^(preparacion|elaboracion|instrucciones|pasos|modo de|como (se )?hac|como prepar)/.test(p) && p.length < 60) {
      zona = 'pasos'; continue;
    }
    if (zona !== 'pasos' && l.length < 60) {
      const n = p.match(/^(?:para |raciones |comensales )?(\d+) ?(personas|raciones|comensales)?$/);
      if (n && (n[2] || /^(raciones|comensales|para)/.test(p))) { r.raciones = +n[1]; continue; }
      const min = zona === 'inicio' && p.match(/(\d+) ?min/);
      if (min) { r.minutos = +min[1]; continue; }
    }
    if (zona === 'inicio') { if (!r.nombre) r.nombre = l; continue; }
    r[zona].push(zona === 'pasos' ? limpiarPaso(l) : l.replace(/^[-*•·]\s*/, ''));
  }
  // Sin encabezado de ingredientes: las líneas que empiezan por cantidad lo son.
  if (!r.ingredientes.length) {
    const resto = lineas.filter((l) => l !== r.nombre);
    for (const l of resto) {
      const i = interpretar(l);
      if (r.pasos.includes(limpiarPaso(l))) continue;
      if (i && !i.titulo && i.cantidad !== null && l.length < 70 && !/^\d+[.)]\s/.test(l)) r.ingredientes.push(l);
      else if (l.length > 40 && zona === 'inicio') r.pasos.push(limpiarPaso(l));
    }
  }
  return { ...r, ingredientes: r.ingredientes.join('\n'), pasos: r.pasos.filter(Boolean).join('\n') };
}

export const limpiarPaso = (l) =>
  l.trim().replace(/^(?:paso\s*)?\d+\s*(?:[.)º:-]+)\s*/i, '').replace(/^[-*•·]\s*/, '');

export const PASILLOS = [
  'Frutas y verduras', 'Carne', 'Pescado', 'Lácteos y huevos', 'Panadería',
  'Despensa', 'Especias y salsas', 'Congelados', 'Bebidas', 'Casa', 'Otros',
];

// pasillo -> [palabras sueltas, expresiones de varias palabras separadas por comas]
const PISTAS = {
  'Frutas y verduras': ['acelga aguacate ajo albahaca alcachofa apio arandano berenjena berza boniato brocoli calabacin calabaza canonigo cebolla cebolleta cebollino cereza champinon chirivia cilantro ciruela col coliflor endivia escarola esparrago espinaca frambuesa fresa granada haba hierbabuena hinojo jengibre judia kale kiwi lechuga lima limon lombarda mandarina mango manzana melocoton melon menta mora nabo naranja nectarina papaya patata pepino pera perejil pimiento pina platano pomelo puerro rabano remolacha rucula sandia seta tomate uva verdura fruta zanahoria ensalada', 'judias verdes'],
  Carne: ['alita bacon beicon butifarra carne cerdo chorizo chuleta codillo conejo cordero costilla fuet hamburguesa jamon lomo longaniza morcilla muslo panceta pavo pechuga pollo salchicha salchichon secreto solomillo ternera tocino mortadela entrecot carrillera albondiga', ''],
  Pescado: ['almeja bacalao boqueron caballa calamar cangrejo chipiron dorada gamba langostino lenguado lubina marisco mejillon merluza pescado pulpo rape salmon sardina sepia trucha emperador', 'atun fresco'],
  'Lácteos y huevos': ['burrata cuajada huevo kefir leche mantequilla margarina mascarpone mozzarella nata parmesano feta queso requeson ricotta yogur', 'clara de huevo, yema de huevo'],
  Panadería: ['baguette bollo croissant pan pita hojaldre', 'pan rallado, tortilla de trigo, masa de pizza, masa de hojaldre'],
  Despensa: ['aceite aceituna alubia almendra anchoa arroz atun azucar avellana avena bicarbonato cacahuete cacao cafe caldo cereal chocolate cuscus coco datil espagueti fideo garbanzo galleta gelatina harina infusion lenteja levadura macarron maicena maiz mermelada miel noodle nuez pasa pasta pinon pistacho quinoa sal sesamo semilla tahini tallarin te tofu bulgur', 'judias blancas, judias pintas, leche de coco, leche condensada, tomate frito, tomate triturado, tomate en conserva, tomate concentrado'],
  'Especias y salsas': ['azafran canela clavo colorante comino curcuma curry especia guindilla ketchup laurel mayonesa miso mostaza oregano pesto pimenton pimienta romero salsa soja tabasco tomillo vainilla vinagre cayena', 'nuez moscada, ajo en polvo, cebolla en polvo, jengibre en polvo'],
  Congelados: ['congelado guisante helado hielo', ''],
  Bebidas: ['agua brandy cava cerveza cola gaseosa refresco ron sidra tonica vino zumo', ''],
  Casa: ['bayeta champu detergente estropajo film gel jabon lavavajillas lejia papel servilleta suavizante', 'bolsa de basura, pasta de dientes'],
};

const INDICE = new Map();
for (const [pasillo, [palabras, expresiones]] of Object.entries(PISTAS)) {
  for (const p of [...palabras.split(' '), ...expresiones.split(',')]) {
    if (p.trim()) INDICE.set(clave(p), pasillo);
  }
}

/** Pasillo probable: manda lo que aparece antes en el nombre («caldo de pollo» → caldo). */
export function adivinarPasillo(nombre) {
  const palabras = clave(nombre).split(' ');
  for (let i = 0; i < palabras.length; i++) {
    for (let n = Math.min(4, palabras.length - i); n > 0; n--) {
      const p = INDICE.get(palabras.slice(i, i + n).join(' '));
      if (p) return p;
    }
  }
  return 'Otros';
}

// ---- Nevera ----

// Empiezan igual y van en el mismo pasillo, pero no sirve uno por otro.
const DISTINTOS = new Set(['pan rallado']);

/**
 * ¿Sirve uno por otro? «pollo» vale para «muslos de pollo» y «queso» para «queso parmesano»,
 * pero «tomate» no vale para «tomate frito» ni «leche» para «leche de coco» (otro pasillo).
 */
export function mismoProducto(a, b) {
  const ka = clave(a), kb = clave(b);
  if (ka === kb) return true;
  const [corto, largo] = ka.length < kb.length ? [ka, kb] : [kb, ka];
  if (DISTINTOS.has(largo)) return false;
  if (!`${largo} `.startsWith(`${corto} `) && !largo.endsWith(` de ${corto}`)) return false;
  return adivinarPasillo(a) === adivinarPasillo(b);
}

/**
 * Compara una receta con lo que hay. `nevera` es [{ nombre, pronto }], `enCasa` una lista de nombres
 * que se dan por hechos (sal, aceite…) y no cuentan ni a favor ni en contra.
 * Devuelve { usa: [producto de la nevera], falta: [nombre] }.
 */
export function evaluar(texto, nevera, enCasa) {
  const usa = new Set(), falta = [];
  for (const i of agrupar([{ texto: sinOpcionales(texto) }])) {
    const tengo = nevera.find((p) => clave(p.nombre) === i.clave) || nevera.find((p) => mismoProducto(p.nombre, i.nombre));
    if (tengo) usa.add(tengo);
    else if (!enCasa.some((n) => mismoProducto(n, i.nombre))) falta.push(i.nombre);
  }
  return { usa: [...usa], falta };
}
const sinOpcionales = (texto) => (texto || '').split('\n').filter((l) => !/\bopcional\b/i.test(l)).join('\n');

/** Lo que queda tras gastar: null si no se puede saber (unidades distintas o sin cantidad). */
export function restar(tengo, gasto) {
  if (!tengo?.length || !gasto?.length) return null;
  if (!gasto.every((g) => tengo.some((t) => t.unidad === g.unidad))) return null;
  return tengo.map((t) => ({ ...t, cantidad: t.cantidad - (gasto.find((g) => g.unidad === t.unidad)?.cantidad || 0) }))
    .filter((t) => t.cantidad > 0.01);
}
