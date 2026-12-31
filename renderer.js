document.addEventListener('DOMContentLoaded', async () => {
    const $ = id => document.getElementById(id);

    let settings = {};
    let allVersions = [];
    let latestVersions = {};
    let selectedVersion = null;
    let loaderRequestId = 0;

    const playButton = $('playButton');
    const versionSelect = $('homeVersion');
    const loaderSelect = $('loaderType');
    const loaderVersionSelect = $('loaderVersion');
    const loaderVersionWrap = $('loaderVersionWrap');
    const status = $('status');
    const versionList = $('versionList');

    // ==========================================
    // 🌌 COSMIC BACKGROUND
    // ==========================================

    const canvas = $('spaceCanvas');
    const ctx = canvas?.getContext('2d');

    let stars = [];
    let animationFrame = null;
    let canvasWidth = 0;
    let canvasHeight = 0;

    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches;

    function resizeCanvas() {
        if (!canvas || !ctx) return;

        const ratio = Math.min(window.devicePixelRatio || 1, 2);

        canvasWidth = window.innerWidth;
        canvasHeight = window.innerHeight;

        canvas.width = canvasWidth * ratio;
        canvas.height = canvasHeight * ratio;

        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        createStars();
    }

    function createStars() {
        stars = [];

        const count = Math.min(
            110,
            Math.max(45, Math.floor(canvasWidth * canvasHeight / 14000))
        );

        for (let i = 0; i < count; i++) {
            stars.push({
                x: Math.random() * canvasWidth,
                y: Math.random() * canvasHeight,
                radius: Math.random() * 1.5 + 0.3,
                alpha: Math.random() * 0.65 + 0.2,
                speed: Math.random() * 0.25 + 0.04,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    function drawStars() {
        if (!ctx || !canvas) return;

        ctx.clearRect(0, 0, canvasWidth, canvasHeight);

        stars.forEach(star => {
            star.phase += 0.018;

            const alpha = star.alpha *
                (0.65 + Math.sin(star.phase) * 0.35);

            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);

            ctx.fillStyle = `rgba(150, 190, 255, ${alpha})`;
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#8b5cf6';
            ctx.fill();

            star.y -= star.speed;

            if (star.y < -5) {
                star.y = canvasHeight + 5;
                star.x = Math.random() * canvasWidth;
            }
        });

        ctx.shadowBlur = 0;
        animationFrame = requestAnimationFrame(drawStars);
    }

    function startSpace() {
        if (!canvas || !ctx || reducedMotion) return;

        if (settings.backgroundEffect === false) {
            stopSpace();
            return;
        }

        if (animationFrame !== null) return;

        resizeCanvas();
        drawStars();
    }

    function stopSpace() {
        if (animationFrame !== null) {
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        if (ctx) {
            ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        }
    }

    window.addEventListener('resize', resizeCanvas);

    // ==========================================
    // 🌀 3D TILT
    // ==========================================

    function setupTilt() {
        if (reducedMotion) return;

        if (window.matchMedia('(pointer: coarse)').matches) {
            return;
        }

        document.querySelectorAll('.tilt-card, .hero').forEach(card => {
            card.addEventListener('pointermove', event => {
                if (settings.backgroundEffect === false) return;

                const rect = card.getBoundingClientRect();

                const x = (event.clientX - rect.left) / rect.width;
                const y = (event.clientY - rect.top) / rect.height;

                const rotateY = (x - 0.5) * 8;
                const rotateX = (0.5 - y) * 8;

                card.style.transform =
                    `perspective(1100px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(5px)`;
            });

            card.addEventListener('pointerleave', () => {
                card.style.transform = '';
            });
        });
    }

    setupTilt();

    // ==========================================
    // GENERAL
    // ==========================================

    function showStatus(message) {
        if (status) status.textContent = message;
    }

    function getUsername() {
        return (
            $('profileNick')?.value?.trim() ||
            $('username')?.value?.trim() ||
            settings.username ||
            ''
        );
    }

    function getLoader() {
        return (loaderSelect?.value || 'vanilla').toLowerCase();
    }

    function getLoaderVersion() {
        return loaderVersionSelect?.value || '';
    }

    function isInstalled() {
        const loader = getLoader();

        return Boolean(
            versionSelect?.value &&
            settings.lastVersion === versionSelect.value &&
            (settings.lastLoader || 'vanilla') === loader &&
            (
                loader === 'vanilla' ||
                settings.lastLoaderVersion === getLoaderVersion()
            )
        );
    }

    function updatePlayButton() {
        if (!playButton) return;

        if (isInstalled()) {
            playButton.textContent = '▶ ИГРАТЬ';
            playButton.title = 'Запустить установленный Minecraft';
        } else {
            playButton.textContent = '▶ УСТАНОВИТЬ MINECRAFT';
            playButton.title = 'Установить выбранную версию Minecraft';
        }
    }

    function updateDashboard() {
        if ($('dashboardNick')) {
            $('dashboardNick').textContent =
                settings.username || 'PLAYER';
        }

        if ($('dashboardRam')) {
            $('dashboardRam').textContent =
                `${Math.round((Number(settings.ram) || 4096) / 1024 * 10) / 10} GB`;
        }

        if ($('dashboardVersion')) {
            $('dashboardVersion').textContent =
                versionSelect?.value || 'Не выбрана';
        }
    }

    function updateJavaInfo() {
        if ($('javaInfo')) {
            $('javaInfo').textContent =
                settings.javaPath || 'Автоматический подбор';
        }
    }

    // ==========================================
    // 🖼️ CUSTOM BACKGROUND AND FILE PICKER
    // ==========================================

    function applyBackgroundImage() {
        const image = settings.backgroundImage || '';

        // Фоновая фотография устанавливается именно
        // на космический слой, а не на body.
        const spaceBackground = document.querySelector('.space-background');

        const backgroundElement = spaceBackground || document.body;

        if (image) {
            backgroundElement.style.backgroundImage =
                `linear-gradient(rgba(5, 5, 18, 0.55), rgba(5, 5, 18, 0.7)), url("${image}")`;

            backgroundElement.style.backgroundSize = 'cover';
            backgroundElement.style.backgroundPosition = 'center';
            backgroundElement.style.backgroundAttachment = 'fixed';
        } else {
            backgroundElement.style.backgroundImage = '';
            backgroundElement.style.backgroundSize = '';
            backgroundElement.style.backgroundPosition = '';
            backgroundElement.style.backgroundAttachment = '';
        }

        const preview = $('backgroundPreview');

        if (preview) {
            preview.classList.toggle('has-image', Boolean(image));

            preview.style.backgroundImage = image
                ? `url("${image}")`
                : '';

            preview.style.backgroundSize = 'cover';
            preview.style.backgroundPosition = 'center';

            const previewText = preview.querySelector('span');

            if (previewText) {
                previewText.textContent = image
                    ? 'Собственный фон установлен'
                    : 'ТВОЯ ФОТОГРАФИЯ ПОЯВИТСЯ ЗДЕСЬ';
            }
        }

        if ($('backgroundImagePath')) {
            $('backgroundImagePath').textContent = image
                ? 'Собственное изображение установлено'
                : 'Собственный фон ещё не выбран';
        }
    }

    $('selectAnyFile')?.addEventListener('click', async () => {
        try {
            const filePath = await window.boysacu.selectAnyFile();

            if (!filePath) return;

            if ($('selectedFilePath')) {
                $('selectedFilePath').textContent = filePath;
            }

            showStatus('Файл выбран.');
        } catch (error) {
            console.error(error);
            showStatus('Не удалось выбрать файл: ' + error.message);
        }
    });

    $('selectBackgroundImage')?.addEventListener('click', async () => {
        try {
            const image = await window.boysacu.selectBackgroundImage();

            if (!image) return;

            settings.backgroundImage = image;

            const saved = await window.boysacu.saveSettings(settings);

            if (saved === false) {
                throw new Error('Не удалось сохранить фон.');
            }

            applyBackgroundImage();

            showStatus('Новое фоновое изображение установлено!');
        } catch (error) {
            console.error(error);
            showStatus('Ошибка установки фона: ' + error.message);
        }
    });

    $('removeBackgroundImage')?.addEventListener('click', async () => {
        try {
            const previousImage = settings.backgroundImage;

            settings.backgroundImage = '';

            const saved = await window.boysacu.saveSettings(settings);

            if (saved === false) {
                settings.backgroundImage = previousImage;
                throw new Error('Не удалось сохранить настройки.');
            }

            applyBackgroundImage();

            showStatus('Стандартный фон восстановлен.');
        } catch (error) {
            console.error(error);
            showStatus('Не удалось убрать изображение: ' + error.message);
        }
    });

    // ==========================================
    // ⚙ SETTINGS
    // ==========================================

    async function loadSettings() {
        try {
            settings = await window.boysacu.getSettings() || {};

            if ($('username')) {
                $('username').value = settings.username || '';
            }

            if ($('profileNick')) {
                $('profileNick').value = settings.username || '';
            }

            if ($('ram')) {
                $('ram').value = settings.ram || 4096;
            }

            if ($('themeSelect')) {
                $('themeSelect').value = settings.theme || 'cyber';
            }

            if ($('glowEffect')) {
                $('glowEffect').checked = settings.glowEffect !== false;
            }

            if ($('backgroundEffect')) {
                $('backgroundEffect').checked = settings.backgroundEffect !== false;
            }

            if ($('launcherLanguage')) {
                $('launcherLanguage').value = settings.language || 'ru';
            }

            if ($('autoUpdate')) {
                $('autoUpdate').checked = settings.autoUpdate !== false;
            }

            if ($('gameFolder')) {
                $('gameFolder').textContent =
                    settings.gameDirectory || 'Выбрать папку';
            }

            updateJavaInfo();
            applyBackgroundImage();
            updateDashboard();
            updatePlayButton();
            startSpace();

            document.body.classList.toggle(
                'no-glow',
                settings.glowEffect === false
            );

        } catch (error) {
            console.error(error);
            showStatus('Не удалось загрузить настройки.');
        }
    }

    async function saveSettings() {
        settings = {
            ...settings,
            username: getUsername(),
            ram: Number($('ram')?.value || 4096),
            theme: $('themeSelect')?.value || 'cyber',
            glowEffect: $('glowEffect')?.checked ?? true,
            backgroundEffect: $('backgroundEffect')?.checked ?? true,
            language: $('launcherLanguage')?.value || 'ru',
            autoUpdate: $('autoUpdate')?.checked ?? true
        };

        if (settings.ram < 1024 || settings.ram > 32768) {
            showStatus('Укажи RAM от 1024 до 32768 MB.');
            return false;
        }

        try {
            const result = await window.boysacu.saveSettings(settings);

            if (result === false) {
                throw new Error('Не удалось записать настройки.');
            }

            updateDashboard();
            updatePlayButton();

            if ($('settingsStatus')) {
                $('settingsStatus').textContent =
                    'Настройки успешно сохранены!';
            }

            document.body.classList.toggle(
                'no-glow',
                settings.glowEffect === false
            );

            if (settings.backgroundEffect) {
                startSpace();
            } else {
                stopSpace();
            }

            showStatus('Настройки сохранены.');
            return true;

        } catch (error) {
            console.error(error);
            showStatus('Ошибка сохранения настроек.');
            return false;
        }
    }

    // ==========================================
    // ☕ JAVA
    // ==========================================

    async function chooseJavaForVersion(version, silent = false) {
        if (!version) return null;

        const javaStatus = $('javaStatus');

        try {
            if (!silent) {
                showStatus(`Подбираем Java для Minecraft ${version}...`);

                if (javaStatus) {
                    javaStatus.textContent = 'Ищем подходящую Java...';
                }
            }

            const result = await window.boysacu.getCompatibleJava(version);

            if (!result || !result.success) {
                if (javaStatus) {
                    javaStatus.textContent =
                        result?.message || 'Подходящая Java не найдена.';
                }

                if (!silent) {
                    showStatus(
                        result?.message || 'Подходящая Java не найдена.'
                    );
                }

                return null;
            }

            settings.javaPath = result.path;

            const saved = await window.boysacu.saveSettings(settings);

            if (saved === false) {
                throw new Error('Не удалось сохранить выбранную Java.');
            }

            updateJavaInfo();

            if (javaStatus) {
                javaStatus.textContent =
                    `✓ Автоматически выбрана Java ${result.major} (${result.version})`;
            }

            if (!silent) {
                showStatus(
                    `Для Minecraft ${version} выбрана Java ${result.major}.`
                );
            }

            return result.path;

        } catch (error) {
            console.error(error);

            if (javaStatus) {
                javaStatus.textContent =
                    'Ошибка подбора Java: ' + error.message;
            }

            if (!silent) {
                showStatus('Не удалось подобрать Java: ' + error.message);
            }

            return null;
        }
    }

    // ==========================================
    // 🎮 VERSION LIBRARY
    // ==========================================

    function getVersionTypeName(type) {
        const names = {
            release: 'СТАБИЛЬНЫЙ РЕЛИЗ',
            snapshot: 'SNAPSHOT',
            old_beta: 'СТАРАЯ BETA',
            old_alpha: 'СТАРАЯ ALPHA'
        };

        return names[type] || type.toUpperCase();
    }

    function getVersionDescription(type) {
        const descriptions = {
            release: 'Официальная стабильная версия Minecraft',
            snapshot: 'Тестовая версия с новыми функциями',
            old_beta: 'Классическая бета-версия Minecraft',
            old_alpha: 'Ранняя альфа-версия Minecraft'
        };

        return descriptions[type] || 'Версия Minecraft';
    }

    function selectVersionCard(version) {
        if (!version) return;

        selectedVersion = version;

        document.querySelectorAll('.version-card').forEach(card => {
            const active = card.dataset.version === version.id;

            card.classList.toggle('selected', active);
            card.setAttribute('aria-selected', String(active));
        });

        if ($('selectedVersionName')) {
            $('selectedVersionName').textContent = version.id;
        }

        if ($('selectedVersionType')) {
            $('selectedVersionType').textContent =
                getVersionTypeName(version.type) + ' · ' +
                getVersionDescription(version.type);
        }

        if ($('selectedVersionJava')) {
            $('selectedVersionJava').textContent =
                'Java будет автоматически подобрана при выборе версии.';
        }

        const chooseButton = $('chooseVersionBtn');

        if (chooseButton) {
            chooseButton.disabled = false;
            chooseButton.textContent = 'ВЫБРАТЬ ' + version.id;
        }
    }

    function createVersionCard(version) {
        const card = document.createElement('button');

        card.type = 'button';
        card.className = 'version-card';
        card.dataset.version = version.id;
        card.setAttribute('role', 'option');
        card.setAttribute('aria-selected', 'false');

        if (selectedVersion?.id === version.id) {
            card.classList.add('selected');
            card.setAttribute('aria-selected', 'true');
        }

        const icon = document.createElement('span');
        icon.className = 'version-card-icon';
        icon.textContent =
            version.type === 'release' ? '✦' :
            version.type === 'snapshot' ? '⚡' : '◈';

        const badge = document.createElement('span');
        badge.className = 'version-card-badge';
        badge.textContent = getVersionTypeName(version.type);

        const name = document.createElement('strong');
        name.className = 'version-card-name';
        name.textContent = version.id;

        const description = document.createElement('small');
        description.className = 'version-card-description';
        description.textContent = getVersionDescription(version.type);

        const arrow = document.createElement('span');
        arrow.className = 'version-card-arrow';
        arrow.textContent = '↗';

        card.appendChild(icon);
        card.appendChild(badge);
        card.appendChild(name);
        card.appendChild(description);
        card.appendChild(arrow);

        card.addEventListener('click', () => {
            selectVersionCard(version);
        });

        return card;
    }

    function renderVersions() {
        if (!versionList) return;

        const search = (
            $('versionSearch')?.value || ''
        ).trim().toLowerCase();

        const filter = $('versionFilter')?.value || 'all';

        const versions = allVersions.filter(version => {
            const matchesSearch =
                version.id.toLowerCase().includes(search);

            const matchesFilter =
                filter === 'all' || version.type === filter;

            return matchesSearch && matchesFilter;
        });

        versionList.innerHTML = '';

        if (!versions.length) {
            const empty = document.createElement('div');
            empty.className = 'version-loading';

            const icon = document.createElement('span');
            icon.className = 'version-loading-icon';
            icon.textContent = '⌕';

            const title = document.createElement('strong');
            title.textContent = 'Версии не найдены';

            const description = document.createElement('small');
            description.textContent =
                'Попробуй изменить поисковый запрос или фильтр.';

            empty.appendChild(icon);
            empty.appendChild(title);
            empty.appendChild(description);

            versionList.appendChild(empty);

        } else {
            versions.slice(0, 300).forEach(version => {
                versionList.appendChild(createVersionCard(version));
            });
        }

        if ($('versionInfo')) {
            $('versionInfo').textContent =
                `Найдено версий: ${versions.length}`;
        }
    }

    async function loadVersions() {
        try {
            const manifest = await window.boysacu.getVersionManifest();

            allVersions = manifest.versions || [];
            latestVersions = manifest.latest || {};

            if (versionSelect) {
                versionSelect.innerHTML = '';

                allVersions
                    .filter(version => version.type === 'release')
                    .forEach(version => {
                        const option = document.createElement('option');
                        option.value = version.id;
                        option.textContent = version.id;
                        versionSelect.appendChild(option);
                    });

                if (settings.lastVersion &&
                    [...versionSelect.options].some(
                        option => option.value === settings.lastVersion
                    )) {
                    versionSelect.value = settings.lastVersion;

                } else if (latestVersions.release) {
                    versionSelect.value = latestVersions.release;
                }
            }

            renderVersions();
            updateDashboard();
            updatePlayButton();

            const current = allVersions.find(
                version => version.id === versionSelect?.value
            );

            if (current) {
                selectVersionCard(current);
            }

        } catch (error) {
            console.error(error);
            showStatus('Не удалось загрузить список версий.');

            if (versionList) {
                versionList.innerHTML = '';

                const message = document.createElement('div');
                message.className = 'version-loading';
                message.textContent = 'Ошибка загрузки версий Minecraft.';

                versionList.appendChild(message);
            }
        }
    }

    function applyVersion(version) {
        if (!version || !versionSelect) return;

        let option = [...versionSelect.options].find(
            item => item.value === version.id
        );

        if (!option) {
            option = document.createElement('option');
            option.value = version.id;
            option.textContent = version.id;
            versionSelect.appendChild(option);
        }

        versionSelect.value = version.id;

        updateDashboard();
        updatePlayButton();
        selectVersionCard(version);

        if ($('loaderInfo')) {
            $('loaderInfo').textContent =
                `Загрузчик: ${getLoader()} · Версия: ${version.id}`;
        }

        showStatus(`Выбрана версия Minecraft ${version.id}.`);

        loadLoaderVersions();
        chooseJavaForVersion(version.id);
    }

    // ==========================================
    // 🧩 LOADER VERSION SELECTOR
    // ==========================================

    function setLoaderMessage(message) {
        if (!loaderVersionSelect) return;

        loaderVersionSelect.innerHTML = '';

        const option = document.createElement('option');
        option.value = '';
        option.textContent = message;

        loaderVersionSelect.appendChild(option);
        loaderVersionSelect.disabled = true;
    }

    async function loadLoaderVersions() {
        const loader = getLoader();
        const gameVersion = versionSelect?.value;

        const requestId = ++loaderRequestId;

        if (!loaderVersionWrap || !loaderVersionSelect) {
            updatePlayButton();
            return;
        }

        if (loader === 'vanilla') {
            loaderVersionWrap.style.display = 'none';
            loaderVersionSelect.disabled = true;
            loaderVersionSelect.innerHTML = '';
            updatePlayButton();
            return;
        }

        loaderVersionWrap.style.display = '';

        if (!gameVersion) {
            setLoaderMessage('Сначала выбери Minecraft');
            updatePlayButton();
            return;
        }

        setLoaderMessage('Загружаем версии...');
        showStatus(`Получаем версии ${loader} для Minecraft ${gameVersion}...`);

        try {
            if (typeof window.boysacu.getLoaderVersions !== 'function') {
                throw new Error('Не найден API получения версий загрузчика. Проверь preload.js.');
            }

            const versions = await window.boysacu.getLoaderVersions(
                gameVersion,
                loader
            );

            if (requestId !== loaderRequestId) return;

            if (!Array.isArray(versions) || versions.length === 0) {
                setLoaderMessage('Совместимые версии не найдены');
                showStatus(`Для ${loader} и Minecraft ${gameVersion} версии не найдены.`);
                updatePlayButton();
                return;
            }

            loaderVersionSelect.innerHTML = '';

            const savedVersion =
                settings.lastVersion === gameVersion &&
                settings.lastLoader === loader
                    ? settings.lastLoaderVersion
                    : '';

            versions.forEach(item => {
                const version = typeof item === 'string'
                    ? item
                    : item.version;

                if (!version) return;

                const option = document.createElement('option');
                option.value = version;

                option.textContent =
                    item.label || version;

                loaderVersionSelect.appendChild(option);
            });

            if (!loaderVersionSelect.options.length) {
                setLoaderMessage('Совместимые версии не найдены');
                updatePlayButton();
                return;
            }

            if (savedVersion &&
                [...loaderVersionSelect.options].some(
                    option => option.value === savedVersion
                )) {
                loaderVersionSelect.value = savedVersion;
            } else {
                loaderVersionSelect.selectedIndex = 0;
            }

            loaderVersionSelect.disabled = false;

            showStatus(
                `Найдено версий ${loader}: ${loaderVersionSelect.options.length}.`
            );

            updatePlayButton();

        } catch (error) {
            if (requestId !== loaderRequestId) return;

            console.error('Ошибка загрузки версий загрузчика:', error);

            setLoaderMessage('Ошибка загрузки версий');

            showStatus(
                `Не удалось получить версии ${loader}: ${error.message}`
            );

            updatePlayButton();
        }
    }

    // ==========================================
    // VERSION EVENTS
    // ==========================================

    $('versionSearch')?.addEventListener('input', renderVersions);
    $('versionFilter')?.addEventListener('change', renderVersions);

    $('chooseVersionBtn')?.addEventListener('click', () => {
        if (!selectedVersion) return;

        applyVersion(selectedVersion);

        document.querySelectorAll('.menu-item').forEach(item => {
            item.classList.toggle(
                'active',
                item.dataset.page === 'home'
            );
        });

        document.querySelectorAll('.page').forEach(page => {
            page.classList.remove('active');
        });

        $('home')?.classList.add('active');
    });

    $('latestReleaseBtn')?.addEventListener('click', () => {
        const version = allVersions.find(
            item => item.id === latestVersions.release
        );

        if (version) {
            selectVersionCard(version);
            applyVersion(version);
        }
    });

    $('latestSnapshotBtn')?.addEventListener('click', () => {
        const version = allVersions.find(
            item => item.id === latestVersions.snapshot
        );

        if (version) {
            selectVersionCard(version);
            applyVersion(version);
        }
    });

    versionSelect?.addEventListener('change', () => {
        updateDashboard();
        updatePlayButton();

        const version = allVersions.find(
            item => item.id === versionSelect.value
        );

        if (version) {
            selectVersionCard(version);
        }

        loadLoaderVersions();
        chooseJavaForVersion(versionSelect.value);
    });

    // ==========================================
    // NAVIGATION
    // ==========================================

    document.querySelectorAll('.menu-item').forEach(button => {
        button.addEventListener('click', () => {
            const page = button.dataset.page;

            document.querySelectorAll('.menu-item').forEach(item => {
                item.classList.remove('active');
            });

            button.classList.add('active');

            document.querySelectorAll('.page').forEach(section => {
                section.classList.remove('active');
            });

            $(page)?.classList.add('active');
        });
    });

    // ==========================================
    // LOADER
    // ==========================================

    loaderSelect?.addEventListener('change', () => {
        loadLoaderVersions();
        updatePlayButton();

        if ($('loaderInfo')) {
            $('loaderInfo').textContent =
                `Выбран загрузчик: ${loaderSelect.value}`;
        }
    });

    loaderVersionSelect?.addEventListener('change', () => {
        updatePlayButton();

        if ($('loaderInfo')) {
            $('loaderInfo').textContent =
                `Загрузчик: ${getLoader()} · Версия: ${getLoaderVersion()}`;
        }
    });

    // ==========================================
    // GAME DIRECTORY
    // ==========================================

    $('gameFolder')?.addEventListener('click', async () => {
        try {
            const folder = await window.boysacu.selectFolder();
            if (!folder) return;

            settings.gameDirectory = folder;

            const saved = await window.boysacu.saveSettings(settings);

            if (saved === false) {
                throw new Error('Не удалось сохранить папку.');
            }

            $('gameFolder').textContent = folder;
            showStatus('Папка Minecraft сохранена.');

        } catch (error) {
            console.error(error);
            showStatus('Ошибка выбора папки Minecraft.');
        }
    });

    // ==========================================
    // JAVA SETTINGS
    // ==========================================

    $('selectJava')?.addEventListener('click', async () => {
        try {
            const javaPath = await window.boysacu.selectJava();
            if (!javaPath) return;

            settings.javaPath = javaPath;

            const saved = await window.boysacu.saveSettings(settings);

            if (saved === false) {
                throw new Error('Не удалось сохранить Java.');
            }

            updateJavaInfo();

            if ($('javaStatus')) {
                $('javaStatus').textContent =
                    'Путь сохранён. Теперь нажми «Проверить Java».';
            }

        } catch (error) {
            console.error(error);

            if ($('javaStatus')) {
                $('javaStatus').textContent =
                    'Ошибка выбора Java: ' + error.message;
            }
        }
    });

    $('checkJava')?.addEventListener('click', async () => {
        const javaStatus = $('javaStatus');
        const checkButton = $('checkJava');

        try {
            if (javaStatus) {
                javaStatus.textContent = 'Проверяем запуск Java...';
            }

            if (checkButton) checkButton.disabled = true;

            let javaPath = settings.javaPath;

            if (!javaPath) {
                javaPath = await window.boysacu.detectJava();
            }

            if (!javaPath) {
                throw new Error(
                    'Java не найдена. Выбери javaw.exe вручную.'
                );
            }

            const result = await window.boysacu.checkJava(javaPath);

            if (!result || !result.success) {
                throw new Error(
                    result?.message || 'Проверка Java не пройдена.'
                );
            }

            settings.javaPath = result.path || javaPath;

            const saved = await window.boysacu.saveSettings(settings);

            if (saved === false) {
                throw new Error('Не удалось сохранить настройки Java.');
            }

            updateJavaInfo();

            if (javaStatus) {
                javaStatus.textContent =
                    `✓ ${result.message} Версия: ${result.version || 'определена'}`;
            }

        } catch (error) {
            console.error(error);

            if (javaStatus) {
                javaStatus.textContent = '✕ ' + error.message;
            }

        } finally {
            if (checkButton) checkButton.disabled = false;
        }
    });

    // ==========================================
    // SAVE SETTINGS
    // ==========================================

    $('saveSettings')?.addEventListener('click', saveSettings);

    $('resetSettings')?.addEventListener('click', async () => {
        if (!confirm('Сбросить настройки лаунчера?')) return;

        try {
            settings = {};

            await window.boysacu.saveSettings(settings);
            await loadSettings();

            if ($('settingsStatus')) {
                $('settingsStatus').textContent = 'Настройки сброшены.';
            }

        } catch (error) {
            console.error(error);
            showStatus('Не удалось сбросить настройки.');
        }
    });

    $('saveProfile')?.addEventListener('click', async () => {
        const saved = await saveSettings();

        if (saved && $('profileStatus')) {
            $('profileStatus').textContent = 'Профиль сохранён!';
        }
    });

    $('ram')?.addEventListener('input', () => {
        if ($('dashboardRam')) {
            const ram = Number($('ram').value) || 4096;

            $('dashboardRam').textContent =
                `${Math.round(ram / 1024 * 10) / 10} GB`;
        }
    });

    // ==========================================
    // INSTALL PROGRESS
    // ==========================================

    if (window.boysacu.onInstallProgress) {
        window.boysacu.onInstallProgress(data => {
            if (!data) return;

            if (
                data.step === 'progress' &&
                data.message &&
                typeof data.message === 'object'
            ) {
                const info = data.message;

                const percent = info.total > 0
                    ? Math.round(info.done / info.total * 100)
                    : 0;

                showStatus(`Установка Minecraft: ${percent}%`);

            } else if (typeof data.message === 'string') {
                showStatus(data.message);
            }
        });
    }

    // ==========================================
    // 🚀 INSTALL / PLAY
    // ==========================================

    playButton?.addEventListener('click', async () => {
        const version = versionSelect?.value;
        const loader = getLoader();
        const loaderVersion = getLoaderVersion();

        if (!version) {
            showStatus('Сначала выбери версию Minecraft.');
            return;
        }

        if (loader !== 'vanilla' && !loaderVersion) {
            showStatus('Сначала выбери версию загрузчика.');
            return;
        }

        try {
            playButton.disabled = true;

            if (isInstalled()) {
                settings.username = getUsername();

                if (!settings.username) {
                    showStatus('Сначала укажи игровой ник.');
                    return;
                }

                const javaPath = await chooseJavaForVersion(version);

                if (!javaPath) {
                    showStatus(
                        'Не удалось подобрать Java для этой версии.'
                    );
                    return;
                }

                await window.boysacu.saveSettings(settings);

                showStatus(`Запускаем Minecraft ${version}...`);

                const result = await window.boysacu.launchMinecraft();

                if (result?.success) {
                    showStatus(
                        result.message || 'Minecraft запускается!'
                    );
                } else {
                    showStatus(
                        'Ошибка запуска: ' +
                        (result?.message || 'Неизвестная ошибка')
                    );
                }

                return;
            }

            const javaPath = await chooseJavaForVersion(version);

            if (!javaPath) {
                showStatus(
                    'Не удалось подобрать подходящую Java. Проверь настройки.'
                );
                return;
            }

            settings.username = getUsername();

            if (!settings.username) {
                showStatus('Сначала укажи игровой ник.');
                return;
            }

            await window.boysacu.saveSettings(settings);

            showStatus('Подготовка установки Minecraft...');

            const result = await window.boysacu.installMinecraft({
                version,
                loader,
                loaderVersion,
                javaPath,
                username: settings.username
            });

            if (result?.success) {
                settings.lastVersion = version;
                settings.lastLoader = loader;
                settings.lastLoaderVersion = loaderVersion;

                await window.boysacu.saveSettings(settings);

                updatePlayButton();

                showStatus(
                    'Minecraft установлен! Теперь нажми «ИГРАТЬ».'
                );

            } else {
                showStatus(
                    'Ошибка установки: ' +
                    (result?.message || 'Неизвестная ошибка')
                );
            }

        } catch (error) {
            console.error(error);
            showStatus('Ошибка: ' + error.message);

        } finally {
            playButton.disabled = false;
            updatePlayButton();
        }
    });

    // ==========================================
    // 🚀 START
    // ==========================================

    await loadSettings();
    await loadVersions();
    await loadLoaderVersions();

    if (versionSelect?.value) {
        await chooseJavaForVersion(versionSelect.value, true);
    }

    updatePlayButton();
});