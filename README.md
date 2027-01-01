# Recetario Maestro

Recetas, menú de la semana y lista de la compra, en el móvil y en el ordenador. Es una web instalable que funciona sin conexión y no necesita compilarse.

- **Recetas**: escríbelas o pega el texto entero de una web o un mensaje. Las cantidades se recalculan al cambiar las raciones. Se busca por nombre o por ingrediente.
- **Menú**: planifica cada día con tus recetas o con texto libre («restos», «cena fuera») y repite la semana anterior.
- **Nevera**: apunta lo que tienes y mira qué recetas puedes hacer, qué te falta para cada una y cuáles aprovechan lo que hay que gastar pronto. Cuando pasa un plato del menú te pregunta si lo cocinaste, para descontar lo gastado.
- **Compra**: añade de golpe los ingredientes del menú, sumados y ordenados por pasillo, sin lo que siempre tienes en casa. También puedes escribir «2 l de leche, pan».

## Probarla en el ordenador

```
python pruebas/servidor.py
```

Abre <http://localhost:8000>. No sirve abrir `index.html` con doble clic.

## Publicarla para usarla en el móvil (GitHub Pages)

1. Sube los cambios a GitHub.
2. En el repositorio: **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**. Con una cuenta gratuita, el repositorio tiene que ser público.
3. En un par de minutos estará en `https://TU-USUARIO.github.io/Recetario_Maestro/`.
4. Ábrela en el móvil e instálala. En Android: menú ⋮ de Chrome → «Añadir a pantalla de inicio». En iPhone: Compartir → «Añadir a pantalla de inicio».

El código queda a la vista de cualquiera; tus recetas no, porque nunca están en el repositorio.

## Sincronizar entre dispositivos (Supabase)

Solo hay que hacerlo una vez. Los nombres de los menús pueden variar un poco.

1. Crea una cuenta y un proyecto gratuitos en <https://supabase.com>. Elige una región europea.
2. **SQL Editor**: pega el contenido de [supabase/esquema.sql](supabase/esquema.sql) y pulsa **Run**.
3. **Authentication → Users → Add user → Create new user**: pon tu correo y una contraseña larga, y marca **Auto Confirm User**.
4. **Authentication → Sign In / Providers**: desactiva **Allow new users to sign up**, para que nadie más pueda registrarse.
5. Copia la **Project URL** (botón **Connect**) y la clave **publishable** (**Project Settings → API Keys**) en [config.js](config.js). Esa clave puede ser pública. La clave `secret` no debe salir nunca de Supabase.
6. Sube `config.js` a GitHub y, en cada dispositivo, entra desde **Ajustes** con ese correo y contraseña.

Lo que ya tuvieras apuntado en cada dispositivo se junta al entrar. Si cambias lo mismo en dos sitios sin conexión, se queda el cambio más reciente.

Supabase pausa los proyectos gratuitos que pasan alrededor de una semana sin uso. No se pierde nada: se reactivan desde su panel, y mientras tanto la aplicación sigue funcionando en cada dispositivo.

## Copia de seguridad

**Ajustes → Descargar copia** guarda todo en un archivo, fotos incluidas. Hazlo de vez en cuando, sobre todo si no usas la sincronización: borrar los datos del navegador borra las recetas.

## Para modificarla

| Archivo | Qué hace |
| --- | --- |
| `js/ingredientes.js` | Entiende «1/2 kg de patatas», suma cantidades y asigna pasillos |
| `js/almacen.js` | Guarda los datos en el dispositivo |
| `js/sync.js` | Sincroniza con Supabase |
| `js/vistas/` | Las pantallas |
| `sw.js` | Permite abrirla sin conexión |

**Al cambiar cualquier archivo, sube `VERSION` en `sw.js`**; si no, los dispositivos seguirán con la versión anterior. `config.js` es la excepción.

Pruebas, en un Edge real: `pip install playwright` y `python pruebas/navegador.py`.

La tipografía Bricolage Grotesque se distribuye con licencia OFL ([fuentes/OFL.txt](fuentes/OFL.txt)).
