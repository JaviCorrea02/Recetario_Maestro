"""Pruebas en un Edge real. Necesita: pip install playwright

    python pruebas/navegador.py [unidad|uso|nevera|preguntas|sync|offline] [carpeta de capturas]
"""
import re, sys, time
from datetime import datetime, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from servidor import arrancar

parte = sys.argv[1] if len(sys.argv) > 1 else 'todo'
capturas = Path(sys.argv[2]) if len(sys.argv) > 2 else None
MOVIL = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='es-ES')
PC = dict(viewport={'width': 1360, 'height': 850}, locale='es-ES')
expect.set_options(timeout=6000)


def abrir(nav, srv, opciones, con_sync=False, **extra):
    c = nav.new_context(**{**opciones, **extra}, service_workers=extra.get('service_workers', 'block'))
    # Nunca se usa el proyecto real de config.js.
    url, clave = (f'http://127.0.0.1:{srv.server_port}', 'clave-de-prueba') if con_sync else ('', '')
    cfg = f"export const SUPABASE_URL='{url}';export const SUPABASE_CLAVE='{clave}';"
    c.route('**/config.js', lambda r: r.fulfill(body=cfg, content_type='text/javascript'))
    p = c.new_page()
    p.errores = []
    p.on('pageerror', lambda e: p.errores.append(str(e)))
    p.on('console', lambda m: p.errores.append(m.text) if m.type == 'error' and 'Failed to load' not in m.text else None)
    p.goto(f'http://127.0.0.1:{srv.server_port}/')
    return p


def foto(p, nombre, **k):
    if capturas:
        p.wait_for_timeout(350)
        p.screenshot(path=capturas / f'{nombre}.png', **k)


def ir(p, texto):
    p.locator('#nav a', has_text=texto).click()


def sin_desborde(p, donde):
    ancho = p.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    assert ancho <= 0, f'{donde}: se sale {ancho}px a lo ancho'


def unidad(nav):
    srv = arrancar(); c = nav.new_context(); p = c.new_page()
    p.goto(f'http://127.0.0.1:{srv.server_port}/pruebas/ingredientes.html')
    expect(p.locator('#salida')).not_to_contain_text('Ejecutando')
    t = p.locator('#salida').inner_text(); print(t)
    assert t.startswith('OK')


def uso(nav):
    srv = arrancar(); p = abrir(nav, srv, MOVIL)
    expect(p.get_by_text('por estrenar')).to_be_visible(); foto(p, '01-vacio')
    p.get_by_role('button', name='Probar con ejemplos').click()
    expect(p.locator('.tarjeta')).to_have_count(4); foto(p, '02-recetas'); sin_desborde(p, 'recetas')
    p.get_by_label('Buscar recetas').fill('calabacin')
    expect(p.locator('.tarjeta')).to_have_count(1)
    p.get_by_label('Buscar recetas').fill('')

    # Crear pegando texto
    p.get_by_role('link', name='Nueva receta').click()
    p.get_by_role('button', name='Pegar receta entera').click()
    p.get_by_label('Texto de la receta').fill('Arroz con ajo <b>rico</b>\nIngredientes para 2 personas\n200 g de arroz\n2 dientes de ajo\nsal al gusto\nPreparación\n1. Pica el ajo.\n2. Añade el arroz.')
    foto(p, '03-pegar')
    p.get_by_role('button', name='Rellenar la receta').click()
    expect(p.get_by_label('Nombre', exact=True)).to_have_value('Arroz con ajo <b>rico</b>')
    foto(p, '04-editor'); sin_desborde(p, 'editor')
    # El borrador sobrevive a una recarga
    p.reload(); expect(p.get_by_label('Nombre', exact=True)).to_have_value('Arroz con ajo <b>rico</b>')
    p.get_by_label('Nombre', exact=True).fill('Arroz con ajo')
    p.get_by_role('button', name='Guardar receta').click()
    expect(p.get_by_role('heading', name='Arroz con ajo')).to_be_visible()
    expect(p.locator('.pasos li')).to_have_count(2)
    expect(p.locator('.ingredientes')).to_contain_text('200 g arroz')
    p.get_by_role('button', name='Más raciones').click(); p.get_by_role('button', name='Más raciones').click()
    expect(p.locator('.ingredientes')).to_contain_text('400 g arroz')
    foto(p, '05-receta'); sin_desborde(p, 'receta')

    # Planificar desde la receta (4 raciones) y desde el menú
    p.get_by_role('button', name='Planificar').click(); foto(p, '06-planificar')
    p.get_by_role('button', name='Añadir al menú').click()
    ir(p, 'Menú')
    expect(p.locator('.dia.hoy .plato')).to_contain_text('4 raciones')
    p.locator('.dia.hoy').get_by_role('button', name=re.compile('Añadir a cena')).click(); foto(p, '07-elegir')
    p.locator('.opcion', has_text='Lentejas').click()
    p.locator('.dia.hoy').get_by_role('button', name=re.compile('Añadir a cena')).click()
    p.get_by_label('Buscar receta o escribir').fill('restos'); p.locator('.opcion', has_text='Apuntar').click()
    expect(p.locator('.dia.hoy .plato')).to_have_count(3)
    foto(p, '08-menu'); sin_desborde(p, 'menu')

    # Compra: arroz 400 g; ajo 4 (arroz) + 1 (lentejas para 2 de 4); sal desmarcada
    p.get_by_role('button', name='Hacer la compra').click()
    h = p.locator('dialog')
    expect(h.locator('li', has_text='Arroz')).to_contain_text('400 g')
    expect(h.locator('li', has_text=re.compile('^Ajo'))).to_contain_text('5 dientes')
    expect(h.locator('li', has_text='Sal').get_by_role('checkbox')).not_to_be_checked()
    chip = h.locator('.chip.doble', has_text='Lentejas')
    assert chip.bounding_box()['y'] + 40 < h.locator('.repaso').bounding_box()['y'], 'platos tapados'
    foto(p, '09-repaso')
    chip.click(); expect(h.locator('li', has_text=re.compile('^Ajo'))).to_contain_text('4 dientes'); chip.click()
    h.get_by_role('button', name=re.compile(r'Añadir \d+')).click()
    ir(p, 'Compra')
    expect(p.locator('.producto', has_text='Arroz')).to_contain_text('400 g')
    expect(p.locator('.producto', has_text=re.compile('^Sal'))).to_have_count(0)
    # A mano, sumando con lo que ya estaba
    campo = p.get_by_label('Añadir a la lista'); campo.fill('1,5 kg de arroz, 2 l de leche'); campo.press('Enter')
    expect(p.locator('.producto', has_text='Arroz')).to_contain_text('1,9 kg')
    expect(p.locator('.pasillo', has_text='Lácteos')).to_contain_text('2 l')
    p.locator('.producto', has_text='Leche').locator('label').click()
    expect(p.locator('.comprados')).to_contain_text('Leche')
    foto(p, '10-compra'); foto(p, '10b-compra-entera', full_page=True); sin_desborde(p, 'compra')
    # Cambiar de pasillo se recuerda
    p.get_by_role('button', name='Editar Arroz').click(); p.get_by_label('Pasillo').select_option('Otros'); foto(p, '11-editar-producto')
    p.locator('dialog').get_by_role('button', name='Guardar').click()
    expect(p.locator('.pasillo', has=p.get_by_role('heading', name='Otros'))).to_contain_text('Arroz')
    # Vaciar y deshacer
    p.get_by_role('button', name='Vaciar').click(); expect(p.locator('.comprados')).to_have_count(0)
    foto(p, '12-aviso')
    p.get_by_role('button', name='Deshacer').click(); expect(p.locator('.comprados')).to_contain_text('Leche')
    # Lo ya añadido no vuelve a ofrecerse
    expect(p.get_by_role('button', name='Añadir lo del menú')).to_have_count(0)

    # Repetir semana
    ir(p, 'Menú'); p.get_by_role('button', name='Semana siguiente').click()
    p.get_by_role('button', name='Repetir la semana anterior').click(); expect(p.locator('.plato')).to_have_count(3)

    # Borrar receta y deshacer; el menú conserva el nombre
    ir(p, 'Recetas'); p.locator('.tarjeta', has_text='Arroz').click(); p.get_by_role('button', name='Borrar receta').click()
    expect(p.locator('.tarjeta')).to_have_count(4); p.get_by_role('button', name='Deshacer').click(); expect(p.locator('.tarjeta')).to_have_count(5)

    # Foto
    p.locator('.tarjeta', has_text='Arroz').click(); p.get_by_role('link', name='Editar receta').click()
    p.locator('#campo-foto').set_input_files(str(Path(__file__).parent.parent / 'iconos' / 'icono-512.png'))
    expect(p.locator('.marco-foto img')).to_be_visible(); p.get_by_role('button', name='Guardar receta').click()
    expect(p.locator('.imagen.grande img')).to_be_visible()

    # Todo sigue ahí al recargar; copia de seguridad ida y vuelta
    p.reload(); ir(p, 'Compra'); expect(p.locator('.producto', has_text='Arroz')).to_contain_text('1,9 kg')
    ir(p, 'Ajustes'); foto(p, '13-ajustes', full_page=True); sin_desborde(p, 'ajustes')
    with p.expect_download() as d:
        p.get_by_role('button', name='Descargar copia').click()
    ruta = d.value.path()
    pc = abrir(nav, srv, PC); ir(pc, 'Ajustes'); pc.locator('#copia').set_input_files(str(ruta))
    pc.get_by_role('button', name='Restaurar', exact=True).click(); ir(pc, 'Recetas'); expect(pc.locator('.tarjeta')).to_have_count(5)
    foto(pc, '20-pc-recetas'); sin_desborde(pc, 'pc recetas')
    pc.locator('.tarjeta', has_text='Lentejas').click(); foto(pc, '21-pc-receta')
    ir(pc, 'Menú'); foto(pc, '22-pc-menu'); sin_desborde(pc, 'pc menu')
    ir(pc, 'Compra'); foto(pc, '23-pc-compra')
    osc = abrir(nav, srv, MOVIL, color_scheme='dark'); ir(osc, 'Ajustes'); osc.locator('#copia').set_input_files(str(ruta))
    osc.get_by_role('button', name='Restaurar', exact=True).click()
    ir(osc, 'Recetas'); foto(osc, '30-oscuro-recetas'); ir(osc, 'Menú'); foto(osc, '31-oscuro-menu'); ir(osc, 'Compra'); foto(osc, '32-oscuro-compra')
    peq = abrir(nav, srv, {**MOVIL, 'viewport': {'width': 320, 'height': 600}})
    for r in ['Recetas', 'Menú', 'Compra', 'Ajustes']:
        ir(peq, r); sin_desborde(peq, f'320px {r}')
    for x in (p, pc, osc, peq): assert not x.errores, x.errores


def entrar(p, clave='secreta'):
    ir(p, 'Ajustes'); p.get_by_label('Correo').fill('yo@example.com'); p.get_by_label('Contraseña').fill(clave)
    p.get_by_role('button', name='Entrar').click()


def ahora(p):
    ir(p, 'Ajustes'); p.get_by_role('button', name='Sincronizar ahora').click(); expect(p.locator('.estado.al-dia')).to_be_visible()


def sync(nav):
    srv = arrancar(); a = abrir(nav, srv, MOVIL, True); b = abrir(nav, srv, PC, True)
    a.get_by_role('button', name='Probar con ejemplos').click()
    entrar(a, 'mala'); expect(a.locator('.error')).to_contain_text('no son correctos'); foto(a, '40-entrar')
    entrar(a); expect(a.locator('.estado.al-dia')).to_be_visible(); foto(a, '41-sync')
    entrar(b); expect(b.locator('.estado.al-dia')).to_be_visible()
    ir(b, 'Recetas'); expect(b.locator('.tarjeta')).to_have_count(4)

    # Alta en el PC -> llega al móvil; se sube sola
    ir(b, 'Compra'); b.get_by_label('Añadir a la lista').fill('pan, leche'); b.get_by_label('Añadir a la lista').press('Enter')
    deadline = time.time() + 6
    while time.time() < deadline and sum(f['tipo'] == 'compra' for f in srv.filas.values()) < 2: b.wait_for_timeout(100)
    ahora(a); ir(a, 'Compra'); expect(a.locator('.producto')).to_have_count(2)

    # Sin conexión se puede trabajar; al volver se sube
    a.context.set_offline(True); a.locator('.producto', has_text='Pan').locator('label').click()
    a.wait_for_timeout(1500); ir(a, 'Ajustes'); expect(a.locator('.estado')).to_contain_text('1 cambio se subirá')
    a.context.set_offline(False); expect(a.locator('.estado.al-dia')).to_be_visible()
    ahora(b); ir(b, 'Compra'); expect(b.locator('.comprados')).to_contain_text('Pan')

    # Borrado en uno, borrado en el otro
    ir(b, 'Recetas'); b.locator('.tarjeta', has_text='Pollo').click(); b.get_by_role('button', name='Borrar receta').click()
    ahora(b); ahora(a); ir(a, 'Recetas'); expect(a.locator('.tarjeta')).to_have_count(3)

    # Conflicto: los dos cambian lo mismo sin conexión; gana el último aunque suba primero
    for x, n in ((a, 'Primera'), (b, 'Segunda')):
        x.context.set_offline(True); ir(x, 'Recetas'); x.locator('.tarjeta', has_text='Tortilla').click()
        x.get_by_role('link', name='Editar receta').click(); x.get_by_label('Nombre', exact=True).fill(f'Tortilla {n}')
        x.get_by_role('button', name='Guardar receta').click(); x.wait_for_timeout(50)
    b.context.set_offline(False); ahora(b); a.context.set_offline(False); ahora(a); ahora(b)
    for x in (a, b):
        ir(x, 'Recetas'); expect(x.locator('.tarjeta', has_text='Tortilla Segunda')).to_have_count(1)

    # Token caducado -> se renueva; refresco inválido -> pide entrar, sin perder datos
    srv.accesos.clear(); ahora(a)
    srv.accesos.clear(); srv.refrescos.clear(); a.get_by_role('button', name='Sincronizar ahora').click()
    expect(a.locator('.error')).to_contain_text('caducado'); ir(a, 'Recetas'); expect(a.locator('.tarjeta')).to_have_count(3)
    entrar(a); expect(a.locator('.estado.al-dia')).to_be_visible()

    # Más de una página de registros (200)
    a.evaluate("""async () => { const m = await import('/js/almacen.js');
      m.guardarVarios(Array.from({length: 450}, (_, i) => ({tipo: 'receta', id: 'masa-' + i, nombre: 'R' + i, ingredientes: '', etiquetas: []}))); }""")
    ahora(a); c = abrir(nav, srv, PC, True); entrar(c); expect(c.locator('.estado.al-dia')).to_be_visible()
    ir(c, 'Recetas'); expect(c.locator('.tarjeta')).to_have_count(453)
    a.get_by_role('button', name='Cerrar sesión').click(); expect(a.get_by_label('Correo')).to_be_visible(); expect(a.locator('.error')).to_be_hidden()
    for x in (a, b, c): assert not x.errores, x.errores


def nevera(nav):
    srv = arrancar(); p = abrir(nav, srv, MOVIL)
    ir(p, 'Nevera'); expect(p.get_by_text('Apunta lo que tengas')).to_be_visible()
    ir(p, 'Recetas'); p.get_by_role('button', name='Probar con ejemplos').click(); ir(p, 'Nevera'); foto(p, '50-nevera-vacia')
    # Tocar una sugerencia la apunta y deja de sugerirse
    p.get_by_role('button', name='Tengo Cebolla').click(); expect(p.locator('.producto', has_text='Cebolla')).to_have_count(1)
    expect(p.get_by_role('button', name='Tengo Cebolla')).to_have_count(0)
    campo = p.get_by_label('Añadir a la nevera'); campo.fill('500 g de espaguetis, 1 calabacín, ajos, limón, 8 huevos, 1 kg patatas'); campo.press('Enter')
    expect(p.locator('.producto')).to_have_count(7)
    p.get_by_role('button', name='Gastar pronto: Calabacín').click(); foto(p, '51-nevera'); sin_desborde(p, 'nevera')
    p.get_by_role('button', name='Qué puedo hacer').click()
    todo = p.locator('.ideas section', has_text='Lo tienes todo'); poco = p.locator('.ideas section', has_text='Te falta poco')
    expect(todo.locator('.idea')).to_have_count(1); expect(todo).to_contain_text('Tortilla')
    expect(poco).to_contain_text('Falta: queso parmesano'); expect(poco).to_contain_text('Aprovecha: calabacín')
    foto(p, '52-ideas'); sin_desborde(p, 'ideas')
    # Comprar solo lo que falta
    p.get_by_role('button', name=re.compile('Comprar lo que falta para Pasta')).click(); h = p.locator('dialog')
    expect(h.locator('li', has_text='Espaguetis')).to_contain_text('tienes 500 g'); foto(p, '53-falta')
    h.get_by_role('button', name='Añadir 1 producto').click()
    ir(p, 'Compra'); expect(p.locator('.producto')).to_have_count(1)
    c = p.get_by_label('Añadir a la lista'); c.fill('lejía'); c.press('Enter')
    for x in ('parmesano', 'Lejía'): p.locator('.producto', has_text=x).locator('label').click()
    foto(p, '54-carro'); sin_desborde(p, 'carro')
    p.get_by_role('button', name='Pasar a la nevera').click(); expect(p.locator('.producto')).to_have_count(0)
    p.get_by_role('button', name='Deshacer').click(); expect(p.locator('.comprados .producto')).to_have_count(2)
    p.get_by_role('button', name='Pasar a la nevera').click()
    ir(p, 'Nevera'); expect(todo.locator('.idea')).to_have_count(2)
    expect(todo.locator('.idea').first).to_contain_text('Pasta')  # primero lo que hay que gastar
    # Cocinar descuenta: 200 de 500 g; el calabacín (1 de 1) se acaba
    todo.locator('.idea', has_text='Pasta').locator('a').click(); p.get_by_role('button', name='Ya la he cocinado').click()
    expect(h.locator('li', has_text='Calabacín').get_by_role('checkbox')).to_be_checked()
    expect(h.locator('li', has_text='Espaguetis')).to_contain_text('quedarán 300 g'); foto(p, '55-cocinada')
    h.get_by_role('button', name='Actualizar la nevera').click()
    ir(p, 'Nevera'); p.get_by_role('button', name='Qué tengo').click()
    expect(p.locator('.producto', has_text='Espaguetis')).to_contain_text('300 g'); expect(p.locator('.producto', has_text='Calabacín')).to_have_count(0)
    expect(p.locator('.producto', has_text='Lejía')).to_have_count(0)
    p.get_by_role('button', name='Deshacer').click(); expect(p.locator('.producto', has_text='Calabacín')).to_have_count(1)
    # Se acabó, comprar
    p.get_by_role('button', name='Editar Huevos').click(); h.get_by_role('button', name='Se acabó, comprar').click()
    expect(p.locator('.producto', has_text='Huevos')).to_have_count(0); ir(p, 'Compra'); expect(p.locator('.producto', has_text='Huevos')).to_have_count(1)
    # La copia de seguridad la incluye; ordenador, oscuro y pantalla pequeña
    ir(p, 'Ajustes')
    with p.expect_download() as d: p.get_by_role('button', name='Descargar copia').click()
    for n, op, ex in (('56-pc', PC, {}), ('57-oscuro', MOVIL, {'color_scheme': 'dark'}), ('58-320', {**MOVIL, 'viewport': {'width': 320, 'height': 600}}, {})):
        q = abrir(nav, srv, op, **ex); ir(q, 'Ajustes'); q.locator('#copia').set_input_files(str(d.value.path()))
        q.get_by_role('button', name='Restaurar', exact=True).click(); ir(q, 'Nevera'); expect(q.locator('.producto')).to_have_count(7)
        if op is PC:
            expect(q.locator('.parte-tengo')).to_be_visible(); expect(q.locator('.ideas')).to_be_visible()
        foto(q, n); sin_desborde(q, n); assert not q.errores, q.errores
    assert not p.errores, p.errores


def preguntas(nav):
    srv = arrancar(); p = abrir(nav, srv, MOVIL); base = datetime.now().replace(hour=12, minute=0)
    def dia(n): p.clock.set_fixed_time(base + timedelta(days=n)); p.reload()
    def planificar(plato):
        ir(p, 'Menú'); p.locator('.dia.hoy').get_by_role('button', name=re.compile('Añadir a cena')).click(); p.locator('.opcion', has_text=plato).click()
    def cantidad(producto, texto):
        ir(p, 'Nevera'); expect(p.locator('.producto', has_text=producto)).to_contain_text(texto)
    duda = p.locator('.duda'); h = p.locator('dialog'); dia(0)
    p.get_by_role('button', name='Probar con ejemplos').click(); ir(p, 'Nevera')
    c = p.get_by_label('Añadir a la nevera'); c.fill('500 g de lentejas, 1 calabacín'); c.press('Enter')
    planificar('Lentejas'); planificar('Tortilla')
    expect(duda).to_have_count(0)  # hoy todavía no se pregunta
    dia(1); ir(p, 'Menú'); expect(duda).to_have_count(1)  # la tortilla no gasta nada de la nevera
    expect(duda).to_contain_text('Ayer, cena'); foto(p, '60-duda-menu'); sin_desborde(p, 'duda menú')
    ir(p, 'Nevera'); foto(p, '61-duda-nevera')
    # Cerrar sin confirmar no cuenta como respuesta
    duda.get_by_role('button', name='Sí').click(); expect(h).to_contain_text('quedarán 340 g')
    h.get_by_role('button', name='Cerrar').click(); expect(duda).to_have_count(1); cantidad('Lentejas', '500 g')
    duda.get_by_role('button', name='Sí').click(); h.get_by_role('button', name='Actualizar la nevera').click()
    expect(duda).to_have_count(0); cantidad('Lentejas', '340 g')
    p.get_by_role('button', name='Deshacer').click(); expect(duda).to_have_count(1); cantidad('Lentejas', '500 g')
    duda.get_by_role('button', name='No').click(); expect(duda).to_have_count(0); cantidad('Lentejas', '500 g')
    p.reload(); expect(p.locator('.producto')).to_have_count(2); expect(duda).to_have_count(0)
    # La semana repetida vuelve a preguntar; lo cocinado desde la receta, no
    dia(7); ir(p, 'Menú'); p.get_by_role('button', name='Repetir la semana anterior').click(); planificar('Pasta')
    ir(p, 'Recetas'); p.locator('.tarjeta', has_text='Pasta').click(); p.get_by_role('button', name='Ya la he cocinado').click()
    h.get_by_role('checkbox').uncheck(); h.get_by_role('button', name='Actualizar la nevera').click()
    dia(8); ir(p, 'Nevera'); expect(duda).to_have_count(1); expect(duda).to_contain_text('Lentejas')
    # Al volver a la app otro día sin recargarla también aparece, y lo muy antiguo ya no se pregunta
    dia(30); ir(p, 'Nevera'); expect(p.locator('.producto')).to_have_count(2); expect(duda).to_have_count(0)
    planificar('Lentejas'); ir(p, 'Nevera'); expect(duda).to_have_count(0)
    p.clock.set_fixed_time(base + timedelta(days=31)); p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(duda).to_have_count(1)
    p.set_viewport_size({'width': 320, 'height': 600}); sin_desborde(p, 'duda 320'); foto(p, '62-duda-320')
    assert not p.errores, p.errores


def offline(nav):
    # Con otro nombre de host se prueba el service worker tal como irá publicado.
    srv = arrancar(); o = f'http://recetario.prueba:{srv.server_port}'
    n = nav.browser_type.launch(channel='msedge', args=[f'--host-resolver-rules=MAP recetario.prueba 127.0.0.1', f'--unsafely-treat-insecure-origin-as-secure={o}'])
    c = n.new_context(**MOVIL); p = c.new_page(); errores = []; p.on('pageerror', lambda e: errores.append(str(e)))
    o += '/Recetario_Maestro'; p.goto(o + '/'); p.evaluate('navigator.serviceWorker.ready.then(() => true)')
    p.get_by_role('button', name='Probar con ejemplos').click(); expect(p.locator('.tarjeta')).to_have_count(4)
    p.wait_for_timeout(300); srv.shutdown(); srv.server_close(); c.set_offline(True)
    p.goto(o + '/#/compra'); p.reload()
    p.get_by_label('Añadir a la lista').fill('pan'); p.get_by_label('Añadir a la lista').press('Enter')
    p.reload(); expect(p.locator('.producto')).to_have_count(1)
    ir(p, 'Recetas'); expect(p.locator('.tarjeta')).to_have_count(4)
    assert p.evaluate("document.fonts.check('16px \"Bricolage Grotesque\"')")
    assert not errores, errores; n.close()


with sync_playwright() as pw:
    nav = pw.chromium.launch(channel='msedge')
    for f in (unidad, uso, nevera, preguntas, sync, offline):
        if parte in ('todo', f.__name__):
            t = time.time(); f(nav); print(f'{f.__name__}: OK ({time.time() - t:.1f} s)')
    nav.close()
