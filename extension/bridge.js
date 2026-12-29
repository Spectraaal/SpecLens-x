// speclens.js vive en el mundo de la página y no puede leer los ajustes.
// Este puente solo le pasa cuatro valores; no lee nada de la página.
(() => {
  'use strict';
  if (window.top !== window) return;
  const S = globalThis.SpecLensSettings;
  let current;
  function send() {
    if (!current) return;
    const detail = JSON.stringify({...current, lang: S.language(current.lang)});
    document.dispatchEvent(new CustomEvent('speclens:settings', {detail}));
  }
  document.addEventListener('speclens:hello', send);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    current = S.normalize(changes.settings.newValue);
    send();
  });
  S.load().catch(() => S.normalize()).then(loaded => { current ??= loaded; send(); });
})();
