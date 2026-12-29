(() => {
  'use strict';
  const S = globalThis.SpecLensSettings;
  const COPY = {
    es: {
      show: 'Mostrar guardados en', feed: 'Inicio, perfiles y posts abiertos', analytics: 'Columna y buscador en Contenido',
      tone: 'Tono de las cifras', native: 'Nativo', accent: 'Acento',
      nativeNote: 'Usa el mismo color que las cifras de X.', accentNote: 'Destaca los guardados en verde menta.',
      lang: 'Idioma', auto: 'Auto', local: 'Ajustes solo en este navegador',
      paused: 'En pausa. SpecLens no lee ni muestra cifras.',
      enabled: 'Activado. Si ves guiones, recarga la pestaña de X.',
      error: 'No se ha podido guardar el ajuste. Inténtalo de nuevo.',
    },
    en: {
      show: 'Show bookmarks in', feed: 'Home, profiles and open posts', analytics: 'Column and finder in Content',
      tone: 'Number tone', native: 'Native', accent: 'Accent',
      nativeNote: 'Matches the colour of X’s own numbers.', accentNote: 'Highlights bookmarks in mint green.',
      lang: 'Language', auto: 'Auto', local: 'Settings stay in this browser',
      paused: 'Paused. SpecLens is not reading or showing numbers.',
      enabled: 'On. If you see dashes, reload your X tab.',
      error: 'The setting could not be saved. Try again.',
    },
  };
  const $ = id => document.getElementById(id);
  let settings, message = '', saving = 0;

  function render() {
    const lang = S.language(settings.lang), t = COPY[lang];
    document.documentElement.lang = lang;
    for (const el of document.querySelectorAll('[data-t]')) el.textContent = t[el.dataset.t];
    $('feed').checked = settings.feed;
    $('analytics').checked = settings.analytics;
    for (const name of ['tone', 'lang'])
      for (const radio of document.getElementsByName(name)) radio.checked = radio.value === settings[name];
    $('tone-note').textContent = t[settings.tone + 'Note'];
    const key = message || (!settings.feed && !settings.analytics ? 'paused' : '');
    $('status').textContent = key ? t[key] : '';
    $('status').classList.toggle('error', key === 'error');
  }

  async function change(patch) {
    const previous = settings, next = {...settings, ...patch};
    settings = next;
    message = patch.feed || patch.analytics ? 'enabled' : '';
    render();
    saving++;
    try { await S.save(next); }
    catch {
      if (settings === next) settings = previous;
      message = 'error';
      render();
    } finally { saving--; }
  }

  $('version').textContent = chrome.runtime.getManifest().version;
  document.addEventListener('change', ({target}) => {
    if (target.type === 'checkbox') change({[target.id]: target.checked});
    else if (target.type === 'radio') change({[target.name]: target.value});
  });
  // Otra ventana puede cambiar los ajustes con este popup abierto.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings || !settings || saving) return;
    settings = S.normalize(changes.settings.newValue);
    render();
  });
  S.load().catch(() => { message = 'error'; return S.normalize(); }).then(loaded => {
    settings = loaded;
    render();
    document.body.classList.add('ready');
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('animate')));
  });
})();
