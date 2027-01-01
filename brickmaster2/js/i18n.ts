import type { Build } from './types';
import { LANG_EN, LANG_RU } from './data.ts';
import { Store } from './store.ts';

export const I18n = (() => {
    const language = () => Store.data.settings.language === 'ru' ? 'ru' : 'en';

    function t(key: string, params: Record<string, string | number> = {}) {
        const strings = language() === 'ru' ? LANG_RU : LANG_EN;
        const text = strings[key] ?? LANG_EN[key] ?? key;
        return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
    }

    function translate(root: ParentNode = document) {
        root.querySelectorAll<HTMLElement>('[data-text]').forEach(el => { el.textContent = t(el.dataset.text!); });
        root.querySelectorAll<HTMLElement>('[data-title]').forEach(el => { el.title = t(el.dataset.title!); });
        root.querySelectorAll<HTMLElement>('[data-aria-label]').forEach(el => {
            el.setAttribute('aria-label', t(el.dataset.ariaLabel!));
        });
    }

    // Only generated labels follow the language. Player-entered names stay verbatim.
    function buildName(build: Build) {
        if (build.name) return build.name;
        if (build.sourceId) return t('copyName', { name: t(build.sourceId) });
        return t('defaultName', { id: build.id });
    }

    return { language, t, translate, buildName };
})();
