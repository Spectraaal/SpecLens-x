// Ajustes compartidos por el popup y el puente. Se guardan solo en chrome.storage.local.
globalThis.SpecLensSettings = (() => {
  'use strict';
  const DEFAULTS = Object.freeze({feed: true, analytics: true, tone: 'native', lang: 'auto'});
  function normalize(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      feed: typeof s.feed === 'boolean' ? s.feed : DEFAULTS.feed,
      analytics: typeof s.analytics === 'boolean' ? s.analytics : DEFAULTS.analytics,
      tone: ['native', 'accent'].includes(s.tone) ? s.tone : DEFAULTS.tone,
      lang: ['auto', 'es', 'en'].includes(s.lang) ? s.lang : DEFAULTS.lang,
    };
  }
  const language = lang => lang !== 'auto' ? lang : /^es\b/i.test(navigator.language) ? 'es' : 'en';
  const load = async () => normalize((await chrome.storage.local.get('settings')).settings);
  const save = settings => chrome.storage.local.set({settings: normalize(settings)});
  return {DEFAULTS, normalize, language, load, save};
})();
