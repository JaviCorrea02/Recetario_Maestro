import * as almacen from '../almacen.js';
import * as sync from '../sync.js';
import { h, icono, boton, hoja, aviso, contador, COMIDAS, hoy, plural } from '../ui.js';

let instalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalar = e; });

export function vistaAjustes(raiz) {
  const zonaSync = h('section.panel');
  const a = almacen.ajustes();

  const comidas = Object.entries(COMIDAS).map(([c, nombre]) => h('label.casilla',
    h('input', {
      type: 'checkbox', checked: a.comidas.includes(c), onchange: (e) => {
        const nuevas = Object.keys(COMIDAS).filter((x) => (x === c ? e.target.checked : almacen.ajustes().comidas.includes(x)));
        if (!nuevas.length) { e.target.checked = true; aviso('Deja al menos una comida'); return; }
        almacen.cambiarAjustes({ comidas: nuevas });
      },
    }), h('span', nombre)));

  raiz.append(
    h('header.cabecera', h('h1', 'Ajustes')),
    zonaSync,
    h('section.panel', h('h2', 'Menú'),
      h('p.suave', 'Comidas que quieres planificar cada día'), h('div.casillas', comidas),
      h('div.fila.separada', h('span', 'Raciones habituales'), contador(a.raciones, (v) => almacen.cambiarAjustes({ raciones: v })))),
    h('section.panel', h('h2', 'Siempre en casa'),
      h('div.campo', h('label', { for: 'en-casa' }, 'Uno por línea. Aparecen desmarcados al hacer la compra.'),
        h('textarea', { id: 'en-casa', rows: 6, value: a.enCasa, onchange: (e) => almacen.cambiarAjustes({ enCasa: e.target.value }) }))),
    h('section.panel', h('h2', 'Copia de seguridad'),
      h('p.suave', 'Un archivo con todas tus recetas, fotos, menús y la lista.'),
      h('div.fila', boton('Descargar copia', descargar, { i: 'copiar' }),
        h('input.oculto', { type: 'file', id: 'copia', accept: '.json,application/json', onchange: restaurar }),
        h('label.boton', { for: 'copia' }, 'Restaurar copia'))),
    h('section.panel', h('h2', 'Instalar en este dispositivo'),
      instalar ? boton('Instalar', async () => { await instalar.prompt(); instalar = null; }, { clase: 'principal' }) : null,
      h('ul.lista-simple',
        h('li', h('b', 'Android: '), 'menú ⋮ de Chrome, «Añadir a pantalla de inicio».'),
        h('li', h('b', 'iPhone: '), 'botón Compartir de Safari, «Añadir a pantalla de inicio».'),
        h('li', h('b', 'Ordenador: '), 'icono de instalar en la barra de direcciones de Chrome o Edge.'))),
  );

  // El formulario de entrada solo se rehace si cambia la situación, para no borrar lo escrito.
  let pintada = null;
  function pintarSync() {
    const e = sync.verEstado();
    if (e.fase === 'sin-sesion' && pintada === `sin-sesion${e.detalle}`) return;
    pintada = e.fase + e.detalle;
    const hijos = [h('h2', 'Sincronización')];
    if (e.fase === 'sin-configurar') {
      hijos.push(h('p', 'Ahora mismo los datos solo están en este dispositivo.'),
        h('p.suave', 'Para verlos también en los demás, sigue los pasos de «Sincronizar» del archivo README.md.'));
    } else if (e.fase === 'sin-sesion') {
      const email = h('input', { type: 'email', id: 'email', autocomplete: 'username', required: true });
      const clave = h('input', { type: 'password', id: 'clave', autocomplete: 'current-password', required: true });
      const error = h('p.error', { role: 'alert' }, e.detalle);
      const enviar = h('button.boton.principal', { type: 'submit' }, 'Entrar');
      hijos.push(h('p.suave', 'Entra con el usuario que creaste en Supabase, el mismo en todos tus dispositivos.'),
        h('form', {
          onsubmit: async (ev) => {
            ev.preventDefault();
            error.textContent = ''; enviar.disabled = true; enviar.textContent = 'Entrando…';
            try { await sync.entrar(email.value.trim(), clave.value); }
            catch (err) { error.textContent = err.message; }
            enviar.disabled = false; enviar.textContent = 'Entrar';
          },
        }, h('div.campo', h('label', { for: 'email' }, 'Correo'), email), h('div.campo', h('label', { for: 'clave' }, 'Contraseña'), clave), error, enviar));
    } else {
      const hora = e.ultima ? new Date(e.ultima).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : null;
      const n = almacen.pendientes().length;
      const texto = {
        'al-dia': hora ? `Todo al día. Última vez a las ${hora}.` : 'Conectado.',
        sincronizando: 'Sincronizando…',
        'sin-conexion': `Sin conexión. ${n ? `${plural(n, 'cambio se subirá', 'cambios se subirán')} al recuperarla.` : 'Se reintentará sola.'}`,
        error: `El servidor ha respondido: ${e.detalle}`,
      }[e.fase];
      hijos.push(h(`p.estado.${e.fase}`, texto), h('p.suave', `Conectado como ${e.email}`),
        h('div.fila', boton('Sincronizar ahora', () => sync.sincronizar()), boton('Cerrar sesión', () => sync.salir())));
    }
    zonaSync.replaceChildren(...hijos);
  }
  pintarSync();
  const dejar = sync.alCambiarEstado(pintarSync);
  return { salir: dejar };
}

function descargar() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(almacen.exportar())], { type: 'application/json' }));
  h('a', { href: url, download: `recetario-${hoy()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function restaurar(ev) {
  const archivo = ev.target.files[0];
  ev.target.value = '';
  if (!archivo) return;
  let registros;
  try { registros = almacen.leerCopia(await archivo.text()); }
  catch { aviso('Ese archivo no es una copia de Recetario Maestro'); return; }
  const n = registros.filter((r) => r.tipo === 'receta').length;
  hoja('Restaurar copia', (cerrar) => ({
    cuerpo: h('p', `La copia tiene ${plural(n, 'receta', 'recetas')}. Lo que ya exista volverá a estar como en la copia; lo que hayas añadido después se conserva.`),
    pie: [boton('Cancelar', cerrar), boton('Restaurar', () => { almacen.restaurar(registros); cerrar(); aviso('Copia restaurada'); }, { clase: 'principal' })],
  }));
}
