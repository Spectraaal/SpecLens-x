<p align="center"><img src="assets/social-banner-es.png" alt="SpecLens: el contador de guardados junto al marcador de X y una columna en Analytics" width="840"></p>

# SpecLens

[English](README.md) · **Español**

SpecLens es una extensión de navegador que enseña cuántas veces se ha guardado un post de X. El número aparece junto al icono del marcador, y X Analytics gana una columna de guardados.

Beta 0.5.0, para Brave y Chrome en escritorio. Hecha por [@spectraaldev](https://x.com/spectraaldev).

[Instalar](#instalar) · [Cómo se usa](#cómo-se-usa) · [Ajustes](#ajustes) · [Límites](#límites) · [Privacidad](#privacidad) · [Notas de la beta](docs/BETA-0.5.0.md#español) · [Licencia](#licencia)

## Qué añade

- **En los posts:** el número de guardados, junto al icono del marcador.
- **En Analytics > Contenido:** una columna Guardados, a la derecha de Reposts.
- **Un panel para explorar tus posts:** pulsa la cabecera de la columna para buscar, poner un mínimo de guardados, ordenar por tasa o quedarte solo con los posts que tienen más guardados que likes.

La tasa divide los guardados entre las impresiones. SpecLens está en español y en inglés.

## Instalar

Esta beta se carga a mano.

1. Descarga `SpecLens-0.5.0.zip` desde [Releases](../../releases) y descomprímelo en una carpeta que vayas a conservar.
2. Abre `brave://extensions` o `chrome://extensions`.
3. Activa el **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`.
5. Recarga las pestañas de X que ya tuvieras abiertas.

Si tienes la versión anterior, llamada `Guardados · X`, desactívala antes. Las dos no funcionan a la vez en la misma pestaña.

Necesitas un navegador basado en Chromium 111 o posterior. La extensión solo funciona en `x.com`.

**Para actualizar:** sustituye los archivos de esa carpeta, recarga SpecLens en la página de extensiones y después recarga X.

**Para desinstalar:** quita SpecLens en la página de extensiones y borra la carpeta.

## Cómo se usa

1. Navega por X como siempre. Los contadores aparecen junto al marcador.
2. Abre Analytics > Contenido en X y baja hasta que se carguen los posts que te interesan.
3. Pulsa **Guardados** en la cabecera de la columna para abrir el panel. Se cierra con Escape.

Para ver los posts con más guardados que likes, elige el filtro **Más que me gusta**.

## Ajustes

Pulsa el icono de SpecLens en la barra del navegador para:

- activar o desactivar por separado el contador del feed y la columna de Analytics
- ver las cifras con el color de X o en verde menta
- elegir idioma: automático, español o inglés

## Límites

- SpecLens solo conoce los posts que X ya ha cargado en esa pestaña. No descarga el resto de tu historial.
- Un guion (`—`) indica que falta la cifra de ese post. No significa cero.
- Los totales y el orden se calculan con los posts cargados, no con toda tu cuenta.
- Algunas filas de Analytics se emparejan por su texto. Si la coincidencia no está clara, verás un guion.
- X cambia su web a menudo, y un cambio puede romper el contador o la columna.
- Enseña cuántos guardados tiene un post. No puede decirte quién lo ha guardado.

## Privacidad

SpecLens lee los datos de posts que X ya ha enviado a tu pestaña y los muestra en la página. No le pide nada más a X, no envía nada a ningún servidor y no almacena tus posts.

Usa un solo permiso, `storage`, para guardar tus ajustes en este navegador.

## Avisar de un fallo

Abre un issue en este repositorio con:

- tu navegador y su versión
- la página: feed, post suelto o Analytics > Contenido
- qué esperabas y qué has visto
- una captura, con lo privado tapado

## Licencia

Puedes descargar, instalar y usar SpecLens gratis. El código está en [`extension/`](extension) para que puedas leerlo, pero SpecLens no es de código abierto: para modificarla o redistribuirla necesitas permiso previo por escrito. Los términos completos, en inglés, están en [LICENSE](LICENSE). El material de terceros mantiene sus propias licencias.

## Créditos

Inspirada en [ViewKeeper](https://github.com/sergimcc/X-views-keeper), de Sergi, y [Tweet Views Back](https://github.com/markyy8/tweet-views-back), de markyy8. Consulta [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

SpecLens es un proyecto independiente. No está afiliado a X, Brave ni Google.
