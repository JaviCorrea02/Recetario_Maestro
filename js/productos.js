// Lo común a la lista de la compra y la nevera: dos listas de productos con cantidad y pasillo.
import * as almacen from './almacen.js';
import { interpretar, clave, sumar, adivinarPasillo, mayuscula } from './ingredientes.js';

/** tipo: 'compra' o 'nevera' */
export const productos = (tipo) => almacen.todos(tipo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
export const pasilloDe = (nombre) => almacen.obtener(`pasillo:${clave(nombre)}`)?.pasillo || adivinarPasillo(nombre);
export const siempreEnCasa = () => almacen.ajustes().enCasa.split('\n').map((x) => x.trim()).filter(Boolean);

/** «pan, 2 l de leche, 1,5 kg de patatas» -> [{ nombre, cantidades }] */
export const leerEntrada = (texto) => texto.split(/\n|,(?!\d)/).map(interpretar).filter((i) => i?.nombre)
  .map((i) => ({ nombre: i.nombre, cantidades: sumar([], i.cantidad, i.unidad) }));

/** Añade productos sumando con lo que ya hay. Devuelve cómo deshacerlo. */
export function anadir(tipo, nuevos) {
  const porClave = new Map(productos(tipo).filter((p) => !p.comprado).map((p) => [clave(p.nombre), p]));
  const guardar = new Map(), previos = [], creados = [];
  for (const n of nuevos) {
    const k = clave(n.nombre);
    let p = porClave.get(k);
    if (p && !guardar.has(p.id)) previos.push({ ...p, tipo });
    if (!p) {
      p = { id: almacen.nuevoId(), nombre: mayuscula(n.nombre), cantidades: [], pasillo: n.pasillo || pasilloDe(n.nombre) };
      if (tipo === 'compra') p.comprado = false;
      creados.push(p.id);
    }
    p = { ...p, cantidades: (n.cantidades || []).reduce((cs, c) => sumar(cs, c.cantidad, c.unidad), p.cantidades || []) };
    porClave.set(k, p);
    guardar.set(p.id, { ...p, tipo });
  }
  almacen.guardarVarios([...guardar.values()]);
  return () => { almacen.borrar(...creados); almacen.guardarVarios(previos); };
}

export function recordarPasillo(nombre, pasillo) {
  if (pasillo !== pasilloDe(nombre)) almacen.guardar('pasillo', { id: `pasillo:${clave(nombre)}`, pasillo });
}
