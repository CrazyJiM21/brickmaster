import { LANG_EN, LANG_RU } from './data.js';
import { Store } from './store.js';

export const I18n = (() => {
    const language = () => Store.data.settings.language === 'ru' ? 'ru' : 'en';

    function t(key, params = {}) {
        const strings = language() === 'ru' ? LANG_RU : LANG_EN;
        const text = strings[key] ?? LANG_EN[key] ?? key;
        return text.replace(/\{(\w+)\}/g, (_, name) => params[name]);
    }

    function translate(root = document) {
        root.querySelectorAll('[data-text]').forEach(el => { el.textContent = t(el.dataset.text); });
        root.querySelectorAll('[data-title]').forEach(el => { el.title = t(el.dataset.title); });
        root.querySelectorAll('[data-aria-label]').forEach(el => {
            el.setAttribute('aria-label', t(el.dataset.ariaLabel));
        });
    }

    // Only generated labels follow the language. Player-entered names stay verbatim.
    function buildName(build) {
        if (build.name) return build.name;
        if (build.sourceId) return t('copyName', { name: t(build.sourceId) });
        return t('defaultName', { id: build.id });
    }

    return { language, t, translate, buildName };
})();
