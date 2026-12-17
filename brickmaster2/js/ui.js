/*
 * UI: the HTML around the 3D view - top bar, free-build controls, library of sets,
 * cover card and results card. Game logic lives in Puzzle and FreeBuild; this file only
 * shows things and forwards clicks.
 */
const UI = (() => {
    const TIERS = ['easy', 'medium', 'hard'];
    const TIER_LABEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
    const byId = id => document.getElementById(id);
    let tab = 'easy';
    let lastResult = null;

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
        TIERS.forEach(t => byId('tab-' + t).addEventListener('click', () => { tab = t; renderLibrary(); }));
        document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleLibrary(false); });
        // Browsers only allow sound after a user gesture.
        document.addEventListener('pointerdown', () => Sfx.unlock(), { once: true });

        initBuilds();
        buildPalette();
        setTheme(Store.data.settings.dark, false);
        setSound(Store.data.settings.sound, false);
        updateStars();
    }

    function initBuilds() {
        const dialog = byId('builds');
        byId('builds-btn').addEventListener('click', () => {
            renderBuilds();
            dialog.showModal();
            byId('build-list').querySelector('.current').scrollIntoView({ block: 'nearest' });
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
            const row = byId('build-row').content.firstElementChild.cloneNode(true);
            const current = build.id === Store.data.activeBuildId;
            row.classList.toggle('current', current);
            const name = row.querySelector('strong');
            name.textContent = build.name;
            row.querySelector('small').textContent = 'Деталей: ' + build.pieces.length;
            const open = row.querySelector('.build-open');
            if (current) {
                open.textContent = 'Открыта';
                open.disabled = true;
            }
            open.addEventListener('click', () => {
                Store.openBuild(build.id);
                byId('builds').close();
                FreeBuild.enter();
            });
            row.querySelector('.build-rename').addEventListener('click', () => {
                Store.renameBuild(build.id, prompt('Название сборки', build.name));
                name.textContent = build.name;
            });
            list.appendChild(row);
        }
    }

    // 'free' or 'puzzle'; the stylesheet shows and hides panels by body[data-mode].
    function setMode(mode) {
        document.body.dataset.mode = mode;
    }

    // Tells the stage which window edges are covered by panels, so the model is centred in the
    // free area. Call after anything that shows, hides or moves the tray or the booklet.
    function layoutView() {
        const insets = Tray.viewInsets();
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

    function setTheme(dark, persist) {
        document.body.classList.toggle('light-theme', !dark);
        byId('theme-icon').textContent = dark ? '☀️' : '🌙';
        byId('theme-text').textContent = dark ? 'Light' : 'Dark';
        Stage.setTheme(dark);
        Tray.setTheme(dark);
        Booklet.setTheme(dark);
        if (persist) { Store.data.settings.dark = dark; Store.save(); }
    }

    function setSound(on, persist) {
        Sfx.setEnabled(on);
        byId('sound-btn').textContent = on ? '🔊' : '🔇';
        byId('sound-btn').title = on ? 'Sound on' : 'Sound off';
        if (persist) { Store.data.settings.sound = on; Store.save(); }
    }

    function updateStars() {
        byId('star-total').textContent = Store.totalStars();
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

    function setTool(tool) {
        FreeBuild.setTool(tool);
        byId('tool-build').classList.toggle('is-build', tool === 'build');
        byId('tool-delete').classList.toggle('is-delete', tool === 'delete');
        document.body.classList.toggle('deleting', tool === 'delete');
    }

    // ---- Library ----

    function toggleLibrary(open) {
        byId('library').hidden = !open;
        byId('library-backdrop').hidden = !open;
        if (open) renderLibrary();
    }

    function renderLibrary() {
        const total = Store.totalStars();
        TIERS.forEach(t => {
            const button = byId('tab-' + t);
            button.classList.toggle('active', t === tab);
            button.textContent = (total < CFG.UNLOCK_STARS[t] ? '🔒 ' : '') + TIER_LABEL[t];
        });
        const missing = CFG.UNLOCK_STARS[tab] - total;
        const locked = missing > 0;
        const note = byId('library-lock');
        note.hidden = !locked;
        note.textContent = `🔒 Earn ${missing} more ★ to unlock ${TIER_LABEL[tab]} sets`;

        const grid = byId('library-grid');
        grid.innerHTML = '';
        SCHEMES[tab].forEach(scheme => {
            const stars = Store.starsFor(scheme.id);
            const card = document.createElement('button');
            card.className = 'bp-card' + (locked ? ' locked' : '');
            card.disabled = locked;
            card.innerHTML =
                `<span class="bp-icon">${scheme.icon}</span>` +
                `<span class="bp-name">${scheme.name}</span>` +
                `<span class="bp-count">${Pieces.countFor(scheme)} pieces</span>` +
                `<span class="bp-stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></span>`;
            card.addEventListener('click', () => {
                toggleLibrary(false);
                Puzzle.start(tab, scheme.id);
            });
            grid.appendChild(card);
        });
    }

    // ---- Cover card ----

    function showCover(scheme, pieceCount) {
        byId('cover-icon').textContent = scheme.icon;
        byId('cover-name').textContent = scheme.name;
        byId('cover-count').textContent = pieceCount + ' pieces';
        byId('cover').hidden = false;
    }

    function hideCover() {
        byId('cover').hidden = true;
    }

    // ---- Results card ----

    function showResults(result) {
        lastResult = result;
        byId('res-title').textContent = result.name + ' complete!';
        const stars = byId('res-stars').children;
        for (let i = 0; i < stars.length; i++) {
            stars[i].classList.remove('on');
            if (i < result.stars) setTimeout(() => stars[i].classList.add('on'), 250 + i * 260);
        }
        const row = (ok, text, detail) =>
            `<li class="${ok ? 'ok' : ''}"><b>${ok ? '★' : '☆'}</b><span>${text}</span><em>${detail}</em></li>`;
        const missText = result.misses === 1 ? '1 miss' : result.misses + ' misses';
        byId('res-list').innerHTML =
            row(true, 'Set built', '') +
            row(result.clean, `No hints, at most ${CFG.MAX_MISSES_FOR_STAR} misses`,
                missText + (result.hintUsed ? ', hint used' : '')) +
            row(result.fast, `Under ${Booklet.formatTime(result.par)}`, Booklet.formatTime(result.time));
        const unlock = byId('res-unlock');
        unlock.hidden = !result.unlocked;
        if (result.unlocked) unlock.textContent = `🔓 ${TIER_LABEL[result.unlocked]} sets unlocked!`;
        byId('results').hidden = false;
        updateStars();
    }

    function hideResults() {
        byId('results').hidden = true;
    }

    return { init, setMode, layoutView, setTool, showCover, hideCover, showResults, hideResults };
})();
