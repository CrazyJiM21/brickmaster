import type { Scheme, Tier, Tool, Result } from './types';
import { byId } from './dom.ts';
import { CFG, PALETTE, SCHEMES } from './data.ts';
import { Pieces } from './engine.ts';
import { I18n } from './i18n.ts';
import { Sfx } from './sfx.ts';
import { Store } from './store.ts';
import { Stage } from './stage.ts';
import { Tray } from './tray.ts';
import { Booklet } from './booklet.ts';
import { FreeBuild } from './freebuild.ts';
import { Puzzle } from './puzzle.ts';

/*
 * UI: the HTML around the 3D view - top bar, free-build controls, library of sets,
 * cover card and results card. Game logic lives in Puzzle and FreeBuild; this file only
 * shows things and forwards clicks.
 */
export const UI = (() => {
    const TIERS: Tier[] = ['easy', 'medium', 'hard'];
    const { t } = I18n;
    let cover: { scheme: Scheme; count: number } | null = null;
    let tab: Tier = 'easy';
    let lastResult: Result | null = null;

    function init() {
        byId('theme-btn').addEventListener('click', () => setTheme(!Store.data.settings.dark, true));
        byId('sound-btn').addEventListener('click', () => setSound(!Store.data.settings.sound, true));
        byId('library-btn').addEventListener('click', () => toggleLibrary(true));
        byId('library-close').addEventListener('click', () => toggleLibrary(false));
        byId('library-backdrop').addEventListener('click', () => toggleLibrary(false));
        byId('reset-btn').addEventListener('click', () => FreeBuild.reset());
        byId('tool-build').addEventListener('click', () => setTool('build'));
        byId('tool-delete').addEventListener('click', () => setTool('delete'));
        byId('rotate-btn').addEventListener('click', () => FreeBuild.rotate());
        byId('cover-start').addEventListener('click', () => Puzzle.endCover());
        byId('cover-cancel').addEventListener('click', () => Puzzle.exit());
        byId('res-replay').addEventListener('click', () => { if (lastResult) Puzzle.start(lastResult.tier, lastResult.id); });
        byId('res-library').addEventListener('click', () => toggleLibrary(true));
        byId('res-free').addEventListener('click', () => Puzzle.exit());
        byId('res-copy').addEventListener('click', () => Puzzle.editCopy());
        TIERS.forEach(tier => byId('tab-' + tier).addEventListener('click', () => { tab = tier; renderLibrary(); }));
        document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleLibrary(false); });
        // Browsers only allow sound after a user gesture.
        document.addEventListener('pointerdown', () => Sfx.unlock(), { once: true });

        byId('language-btn').addEventListener('click', () => {
            Store.data.settings.language = I18n.language() === 'en' ? 'ru' : 'en';
            Store.save();
            refreshLanguage();
        });
        initBuilds();
        buildPalette();
        setTheme(Store.data.settings.dark, false);
        setSound(Store.data.settings.sound, false);
        updateStars();
        refreshLanguage();
    }

    function refreshLanguage() {
        document.documentElement.lang = I18n.language();
        I18n.translate();
        I18n.translate(byId('build-row').content);
        updateSettingsLabels();
        Tray.updateLabel();
        Booklet.refresh();
        if (cover) showCover(cover.scheme, cover.count);
        if (lastResult && !byId('results').hidden) renderResultText(lastResult);
        if (!byId('library').hidden) renderLibrary();
        if (byId('builds').open) renderBuilds();
        layoutView();
    }

    function initBuilds() {
        const dialog = byId('builds');
        byId('builds-btn').addEventListener('click', () => {
            renderBuilds();
            dialog.showModal();
            byId('build-list').querySelector('.current')?.scrollIntoView({ block: 'nearest' });
        });
        byId('builds-close').addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', e => {
            if (e.target !== dialog) return;
            const rect = dialog.getBoundingClientRect();
            if (e.clientX < rect.left || e.clientX > rect.right ||
                e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
        });
        byId('build-new').addEventListener('click', () => {
            Store.createBuild();
            dialog.close();
            FreeBuild.enter();
        });
    }

    function renderBuilds() {
        const list = byId('build-list');
        list.replaceChildren();
        for (const build of Store.data.builds) {
            const row = byId('build-row').content.firstElementChild!.cloneNode(true) as HTMLElement;
            const current = build.id === Store.data.activeBuildId;
            row.classList.toggle('current', current);
            const name = row.querySelector('strong')!;
            name.textContent = I18n.buildName(build);
            row.querySelector('small')!.textContent = t('count', { n: build.pieces.length });
            const open = row.querySelector<HTMLButtonElement>('.build-open')!;
            if (current) {
                open.textContent = t('current');
                open.disabled = true;
            }
            open.addEventListener('click', () => {
                Store.openBuild(build.id);
                byId('builds').close();
                FreeBuild.enter();
            });
            row.querySelector('.build-rename')!.addEventListener('click', () => {
                Store.renameBuild(build.id, prompt(t('buildName'), I18n.buildName(build)));
                name.textContent = I18n.buildName(build);
            });
            list.appendChild(row);
        }
    }

    // 'free' or 'puzzle'; the stylesheet shows and hides panels by body[data-mode].
    function setMode(mode: 'free'|'puzzle') {
        document.body.dataset.mode = mode;
    }

    // Tells the stage which window edges are covered by panels, so the model is centred in the
    // free area. Call after anything that shows, hides or moves the tray or the booklet.
    function layoutView() {
        const insets = { left: 0, top: 0, ...Tray.viewInsets() };
        insets.top = byId('top-bar').getBoundingClientRect().bottom;
        const booklet = byId('booklet');
        if (!booklet.hidden) {
            const box = booklet.getBoundingClientRect();
            if (box.width > window.innerWidth * 0.6) insets.top = box.bottom;    // a strip across the top
            else insets.left = box.right;                                         // a column on the left
        }
        Stage.setInsets(insets);
    }

    // ---- Settings ----

    function updateSettingsLabels() {
        const { dark, sound } = Store.data.settings;
        byId('theme-btn').title = byId('theme-text').textContent = t(dark ? 'light' : 'dark');
        byId('sound-btn').title = t(sound ? 'soundOn' : 'soundOff');
    }

    function setTheme(dark: boolean, persist: boolean) {
        document.body.classList.toggle('light-theme', !dark);
        byId('theme-icon').textContent = dark ? '☀️' : '🌙';
        Stage.setTheme(dark);
        Tray.setTheme(dark);
        Booklet.setTheme(dark);
        if (persist) { Store.data.settings.dark = dark; Store.save(); updateSettingsLabels(); }
    }

    function setSound(on: boolean, persist: boolean) {
        Sfx.setEnabled(on);
        byId('sound-btn').textContent = on ? '🔊' : '🔇';
        if (persist) { Store.data.settings.sound = on; Store.save(); updateSettingsLabels(); }
    }

    function updateStars() {
        byId('star-total').textContent = String(Store.totalStars());
    }

    // ---- Free-build controls ----

    function buildPalette() {
        const palette = byId('palette');
        PALETTE.forEach(c => {
            const swatch = document.createElement('button');
            swatch.className = 'color-btn' + (c === FreeBuild.color() ? ' active' : '');
            swatch.style.backgroundColor = c;
            swatch.title = c;
            swatch.addEventListener('click', () => {
                palette.querySelectorAll('.color-btn').forEach(b => b.classList.toggle('active', b === swatch));
                FreeBuild.setColor(c);
            });
            palette.appendChild(swatch);
        });
    }

    function setTool(tool: Tool) {
        FreeBuild.setTool(tool);
        byId('tool-build').classList.toggle('is-build', tool === 'build');
        byId('tool-delete').classList.toggle('is-delete', tool === 'delete');
        document.body.classList.toggle('deleting', tool === 'delete');
    }

    // ---- Library ----

    function toggleLibrary(open: boolean) {
        byId('library').hidden = !open;
        byId('library-backdrop').hidden = !open;
        if (open) renderLibrary();
    }

    function renderLibrary() {
        const total = Store.totalStars();
        TIERS.forEach(tier => {
            const button = byId('tab-' + tier);
            button.classList.toggle('active', tier === tab);
            button.textContent = (total < CFG.UNLOCK_STARS[tier] ? '🔒 ' : '') + t(tier);
        });
        const missing = CFG.UNLOCK_STARS[tab] - total;
        const locked = missing > 0;
        const note = byId('library-lock');
        note.hidden = !locked;
        note.textContent = t('locked', { n: missing, tier: t(tab) });

        const grid = byId('library-grid');
        grid.innerHTML = '';
        SCHEMES[tab].forEach(scheme => {
            const stars = Store.starsFor(scheme.id);
            const card = document.createElement('button');
            card.className = 'bp-card' + (locked ? ' locked' : '');
            card.disabled = locked;
            card.innerHTML =
                `<span class="bp-icon">${scheme.icon}</span>` +
                `<span class="bp-name">${t(scheme.id)}</span>` +
                `<span class="bp-count">${t('count', { n: Pieces.countFor(scheme) })}</span>` +
                `<span class="bp-stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></span>`;
            card.addEventListener('click', () => {
                toggleLibrary(false);
                Puzzle.start(tab, scheme.id);
            });
            grid.appendChild(card);
        });
    }

    // ---- Cover card ----

    function showCover(scheme: Scheme, pieceCount: number) {
        cover = { scheme, count: pieceCount };
        byId('cover-icon').textContent = scheme.icon;
        byId('cover-name').textContent = t(scheme.id);
        byId('cover-count').textContent = t('count', { n: pieceCount });
        byId('cover').hidden = false;
    }

    function hideCover() {
        cover = null;
        byId('cover').hidden = true;
    }

    // ---- Results card ----

    function showResults(result: Result) {
        lastResult = result;
        renderResultText(result);
        const stars = byId('res-stars').children;
        for (let i = 0; i < stars.length; i++) {
            stars[i].classList.remove('on');
            if (i < result.stars) setTimeout(() => stars[i].classList.add('on'), 250 + i * 260);
        }
        byId('results').hidden = false;
        updateStars();
    }

    function renderResultText(result: Result) {
        byId('res-title').textContent = t('complete', { name: t(result.id) });
        const row = (ok: boolean, text: string, detail: string) =>
            `<li class="${ok ? 'ok' : ''}"><b>${ok ? '★' : '☆'}</b><span>${text}</span><em>${detail}</em></li>`;
        const missText = t('misses', { n: result.misses });
        byId('res-list').innerHTML =
            row(true, t('built'), '') +
            row(result.clean, t('clean', { n: CFG.MAX_MISSES_FOR_STAR }),
                result.hintUsed ? t('hintUsed', { misses: missText }) : missText) +
            row(result.fast, t('fast', { time: Booklet.formatTime(result.par) }), Booklet.formatTime(result.time));
        const unlock = byId('res-unlock');
        unlock.hidden = !result.unlocked;
        if (result.unlocked) unlock.textContent = t('unlocked', { tier: t(result.unlocked) });
    }

    function hideResults() {
        byId('results').hidden = true;
    }

    return { init, setMode, layoutView, setTool, showCover, hideCover, showResults, hideResults };
})();
