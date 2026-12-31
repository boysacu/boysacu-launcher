
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const https = require('https');
const { execSync, spawnSync } = require('child_process');

let mainWindow;
let launcher;

async function getLauncher() {
    if (!launcher) launcher = await import('node-launcher-kit');
    return launcher;
}

function getErrorDetails(error, depth = 0) {
    if (!error) return 'Неизвестная ошибка';
    if (depth > 5) return 'Слишком глубокая цепочка ошибок';
    if (typeof error === 'string') return error;

    let result = `Сообщение: ${error.message || 'Нет сообщения'}\n`;

    if (error.name) result += `Тип: ${error.name}\n`;
    if (error.code) result += `Код: ${error.code}\n`;
    if (error.stack) result += `Stack:\n${error.stack}\n`;

    if (error.cause) {
        result += '\nПричина:\n';
        result += getErrorDetails(error.cause, depth + 1);
    }

    if (error.errors && Array.isArray(error.errors)) {
        result += '\nВложенные ошибки:\n';
        for (const item of error.errors) {
            result += getErrorDetails(item, depth + 1) + '\n';
        }
    }

    return result;
}

function saveErrorLog(title, error) {
    const details = getErrorDetails(error);

    const output =
        `\n========================================\n` +
        `${new Date().toISOString()}\n` +
        `${title}\n${details}\n`;

    console.error(output);

    try {
        fs.appendFileSync(
            path.join(__dirname, 'fabric-error.log'),
            output,
            'utf8'
        );
    } catch (writeError) {
        console.error('Не удалось записать лог:', writeError);
    }

    return details;
}

function getJavaShortPath(javaPath) {
    if (process.platform !== 'win32') return javaPath;

    try {
        const result = execSync(
            `for %I in ("${javaPath}") do @echo %~sI`,
            { encoding: 'utf8', windowsHide: true }
        ).trim();

        if (result && fs.existsSync(result)) return result;
    } catch (error) {
        console.error('Ошибка короткого пути Java:', error);
    }

    return javaPath;
}

function getSettingsPath() {
    return path.join(app.getPath('userData'), 'settings.json');
}

function defaultSettings() {
    return {
        gameDirectory: path.join(app.getPath('userData'), 'minecraft'),
        javaPath: '',
        ram: 4096,
        username: '',
        backgroundImage: ''
    };
}

function readSettings() {
    try {
        const file = getSettingsPath();

        if (fs.existsSync(file)) {
            return {
                ...defaultSettings(),
                ...JSON.parse(fs.readFileSync(file, 'utf8'))
            };
        }
    } catch (error) {
        saveErrorLog('Ошибка чтения настроек', error);
    }

    return defaultSettings();
}

function saveSettings(settings) {
    try {
        const updated = {
            ...defaultSettings(),
            ...settings
        };

        fs.writeFileSync(
            getSettingsPath(),
            JSON.stringify(updated, null, 2),
            'utf8'
        );

        return true;
    } catch (error) {
        saveErrorLog('Ошибка сохранения настроек', error);
        return false;
    }
}

function sendProgress(step, message) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('install-progress', {
            step,
            message
        });
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 760,
        minWidth: 950,
        minHeight: 650,
        backgroundColor: '#080811',
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile('index.html');
}

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

function getJson(url, redirects = 5) {
    return new Promise((resolve, reject) => {
        https.get(url, response => {
            if ([301, 302, 307, 308].includes(response.statusCode)) {
                const location = response.headers.location;
                response.resume();

                if (!location || redirects <= 0) {
                    reject(new Error('Слишком много перенаправлений'));
                    return;
                }

                getJson(new URL(location, url).toString(), redirects - 1)
                    .then(resolve)
                    .catch(reject);
                return;
            }

            if (response.statusCode !== 200) {
                response.resume();
                reject(new Error(`Ошибка загрузки: HTTP ${response.statusCode}`));
                return;
            }

            let data = '';
            response.setEncoding('utf8');
            response.on('data', chunk => data += chunk);

            response.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (error) {
                    reject(error);
                }
            });

            response.on('error', reject);
        }).on('error', reject);
    });
}

function getText(url, redirects = 5) {
    return new Promise((resolve, reject) => {
        https.get(url, response => {
            if ([301, 302, 307, 308].includes(response.statusCode)) {
                const location = response.headers.location;
                response.resume();

                if (!location || redirects <= 0) {
                    reject(new Error('Слишком много перенаправлений'));
                    return;
                }

                getText(new URL(location, url).toString(), redirects - 1)
                    .then(resolve)
                    .catch(reject);
                return;
            }

            if (response.statusCode !== 200) {
                response.resume();
                reject(new Error(`HTTP ${response.statusCode}`));
                return;
            }

            let data = '';
            response.setEncoding('utf8');
            response.on('data', chunk => data += chunk);
            response.on('end', () => resolve(data));
            response.on('error', reject);
        }).on('error', reject);
    });
}

// Настройки
ipcMain.handle('get-settings', () => readSettings());

ipcMain.handle('save-settings', (event, settings) => {
    return saveSettings(settings);
});

// Выбор папки Minecraft
ipcMain.handle('select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory', 'createDirectory']
    });

    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
});

// Выбор Java
ipcMain.handle('select-java', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: [{ name: 'Java', extensions: ['exe'] }]
    });

    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
});

// Выбор любого файла
ipcMain.handle('select-any-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile']
    });

    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
});

// Выбор фотографии для фона
ipcMain.handle('select-background-image', async () => {
    try {
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openFile'],
            filters: [{
                name: 'Изображения',
                extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif']
            }]
        });

        if (result.canceled || !result.filePaths.length) return null;

        const source = result.filePaths[0];
        const extension = path.extname(source).toLowerCase();
        const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];

        if (!allowed.includes(extension)) {
            throw new Error('Неподдерживаемый формат изображения.');
        }

        const folder = path.join(
            app.getPath('userData'),
            'backgrounds'
        );

        fs.mkdirSync(folder, { recursive: true });

        const destination = path.join(
            folder,
            `launcher-background${extension}`
        );

        fs.copyFileSync(source, destination);

        return pathToFileURL(destination).href;
    } catch (error) {
        saveErrorLog('Ошибка выбора фонового изображения', error);
        throw error;
    }
});

// Поиск установленных Java
function findJavaCandidates() {
    const candidates = new Set();

    function addJava(filePath) {
        if (!filePath) return;

        let normalized = String(filePath).trim().replace(/^"|"$/g, '');
        if (!normalized || !fs.existsSync(normalized)) return;

        if (path.basename(normalized).toLowerCase() === 'java.exe') {
            const javaw = path.join(path.dirname(normalized), 'javaw.exe');
            if (fs.existsSync(javaw)) normalized = javaw;
        }

        if (path.basename(normalized).toLowerCase() === 'javaw.exe') {
            candidates.add(path.resolve(normalized));
        }
    }

    const settings = readSettings();
    addJava(settings.javaPath);

    if (process.env.JAVA_HOME) {
        addJava(path.join(process.env.JAVA_HOME, 'bin', 'javaw.exe'));
    }

    const roots = [
        'C:\\Program Files',
        'C:\\Program Files (x86)'
    ];

    const vendors = [
        'Java',
        'Eclipse Adoptium',
        'Microsoft',
        'Zulu',
        'Amazon Corretto',
        'BellSoft'
    ];

    for (const root of roots) {
        for (const vendor of vendors) {
            const vendorPath = path.join(root, vendor);
            if (!fs.existsSync(vendorPath)) continue;

            try {
                const entries = fs.readdirSync(vendorPath, {
                    withFileTypes: true
                });

                for (const entry of entries) {
                    if (!entry.isDirectory()) continue;

                    addJava(path.join(
                        vendorPath,
                        entry.name,
                        'bin',
                        'javaw.exe'
                    ));
                }

                addJava(path.join(vendorPath, 'bin', 'javaw.exe'));
            } catch (error) {
                saveErrorLog('Ошибка поиска Java', error);
            }
        }
    }

    if (process.platform === 'win32') {
        try {
            const paths = execSync('where.exe java.exe', {
                encoding: 'utf8',
                windowsHide: true
            }).split(/\r?\n/);

            for (const item of paths) addJava(item);
        } catch (error) {
            // Java может отсутствовать в PATH
        }
    }

    return [...candidates];
}

function getJavaVersion(javaPath) {
    try {
        if (!javaPath || !fs.existsSync(javaPath)) return null;

        const javaExe = path.basename(javaPath).toLowerCase() === 'javaw.exe'
            ? path.join(path.dirname(javaPath), 'java.exe')
            : javaPath;

        const executable = fs.existsSync(javaExe) ? javaExe : javaPath;

        const result = spawnSync(executable, ['-version'], {
            encoding: 'utf8',
            windowsHide: true,
            timeout: 10000
        });

        const output = [
            result.stdout,
            result.stderr,
            result.error ? result.error.message : ''
        ].filter(Boolean).join('\n');

        const match = output.match(/version\s+"([^"]+)"/i);
        if (!match) return null;

        const version = match[1];
        const majorMatch = version.match(/^(?:1\.)?(\d+)/);
        if (!majorMatch) return null;

        return {
            version,
            major: Number(majorMatch[1])
        };
    } catch (error) {
        saveErrorLog('Ошибка определения версии Java', error);
        return null;
    }
}

function getInstalledJava() {
    return findJavaCandidates()
        .map(javaPath => {
            const info = getJavaVersion(javaPath);
            if (!info) return null;

            return {
                path: javaPath,
                version: info.version,
                major: info.major
            };
        })
        .filter(Boolean);
}

function findJava() {
    const installed = getInstalledJava();
    if (!installed.length) return null;

    installed.sort((a, b) => b.major - a.major);
    return installed[0].path;
}

ipcMain.handle('detect-java', () => findJava());

function getFallbackJavaMajor(version) {
    const parts = String(version).split('.').map(Number);

    if (parts[0] !== 1 || !Number.isFinite(parts[1])) return 21;

    const minor = parts[1];
    const patch = parts[2] || 0;

    if (minor >= 20 && (minor > 20 || patch >= 5)) return 21;
    if (minor >= 18) return 17;
    if (minor === 17) return 16;

    return 8;
}

async function getRequiredJavaMajor(version) {
    try {
        const manifest = await getJson(
            'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
        );

        const entry = manifest.versions.find(item => item.id === version);

        if (entry && entry.url) {
            const versionData = await getJson(entry.url);

            if (
                versionData.javaVersion &&
                Number(versionData.javaVersion.majorVersion)
            ) {
                return Number(versionData.javaVersion.majorVersion);
            }
        }
    } catch (error) {
        saveErrorLog('Не удалось получить требования Java', error);
    }

    return getFallbackJavaMajor(version);
}

ipcMain.handle('get-compatible-java', async (event, version) => {
    try {
        if (!version) {
            return {
                success: false,
                message: 'Сначала выбери версию Minecraft.'
            };
        }

        const requiredMajor = await getRequiredJavaMajor(version);
        const installed = getInstalledJava();

        const compatible = installed.find(
            java => java.major === requiredMajor
        );

        if (!compatible) {
            return {
                success: false,
                requiredMajor,
                installed,
                message: `Для Minecraft ${version} нужна Java ${requiredMajor}. Подходящая Java не найдена.`
            };
        }

        return {
            success: true,
            path: compatible.path,
            version: compatible.version,
            major: compatible.major,
            requiredMajor,
            message: `Выбрана Java ${compatible.major}.`
        };
    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
});

// Проверка Java
ipcMain.handle('check-java', (event, requestedPath) => {
    const settings = readSettings();
    const javaPath = requestedPath || settings.javaPath || findJava();

    if (!javaPath) {
        return {
            success: false,
            message: 'Java не найдена. Установи Java или выбери javaw.exe вручную.'
        };
    }

    if (!fs.existsSync(javaPath)) {
        return {
            success: false,
            message: 'Файл Java не найден по указанному пути.'
        };
    }

    const info = getJavaVersion(javaPath);

    if (!info) {
        return {
            success: false,
            message: 'Java не удалось запустить. Проверь выбранный файл.'
        };
    }

    return {
        success: true,
        path: javaPath,
        version: info.version,
        major: info.major,
        message: `Java ${info.version} успешно обнаружена.`
    };
});

// Список версий Minecraft
ipcMain.handle('get-version-manifest', async () => {
    return getJson(
        'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
    );
});

// Версии Fabric, Forge и NeoForge
ipcMain.handle('get-loader-versions', async (event, options) => {
    try {
        const gameVersion = String(options?.gameVersion || '').trim();
        const loader = String(options?.loader || '').toLowerCase();

        if (!gameVersion) throw new Error('Не выбрана версия Minecraft.');

        if (loader === 'fabric') {
            const data = await getJson(
                `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(gameVersion)}`
            );

            return data
                .filter(item => item.loader?.version)
                .map(item => ({
                    version: item.loader.version,
                    label: item.loader.stable
                        ? `${item.loader.version} — стабильная`
                        : item.loader.version
                }));
        }

        if (loader === 'forge') {
            const data = await getJson(
                'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json'
            );

            const promos = data.promos || {};
            const versions = [];

            const recommended = promos[`${gameVersion}-recommended`];
            const latest = promos[`${gameVersion}-latest`];

            if (recommended) {
                versions.push({
                    version: recommended,
                    label: `${recommended} — рекомендуемая`
                });
            }

            if (latest && latest !== recommended) {
                versions.push({
                    version: latest,
                    label: `${latest} — последняя`
                });
            }

            return versions;
        }

        if (loader === 'neoforge') {
            const xml = await getText(
                'https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml'
            );

            const parts = gameVersion.split('.');
            if (parts[0] !== '1' || !parts[1]) return [];

            const prefix = `${parts[1]}.${parts[2] || '0'}.`;

            const matches = [...xml.matchAll(/<version>([^<]+)<\/version>/g)];

            return matches
                .map(match => match[1].trim())
                .filter(version => version.startsWith(prefix))
                .reverse()
                .map(version => ({
                    version,
                    label: version
                }));
        }

        if (loader === 'vanilla') return [];

        throw new Error('Неизвестный загрузчик.');
    } catch (error) {
        saveErrorLog('Ошибка получения версий загрузчика', error);

        throw new Error(
            `Не удалось получить версии ${options?.loader || 'загрузчика'}: ${error.message}`
        );
    }
});

// Установка Minecraft
ipcMain.handle('install-minecraft', async (event, options) => {
    try {
        const kit = await getLauncher();
        const settings = readSettings();

        const version = String(options.version || '').trim();
        const loader = String(options.loader || 'vanilla').toLowerCase();
        const loaderVersion = String(options.loaderVersion || '').trim();

        const allowedLoaders = [
            'vanilla',
            'forge',
            'fabric',
            'neoforge'
        ];

        if (!version) throw new Error('Не выбрана версия Minecraft.');

        if (!allowedLoaders.includes(loader)) {
            throw new Error('Неизвестный загрузчик.');
        }

        if (loader !== 'vanilla' && !loaderVersion) {
            throw new Error('Не указана версия загрузчика.');
        }

        const gameDirectory = settings.gameDirectory;
        fs.mkdirSync(gameDirectory, { recursive: true });

        let javaPath = options.javaPath || settings.javaPath;

        if (!javaPath) {
            const requiredMajor = await getRequiredJavaMajor(version);
            const compatible = getInstalledJava().find(
                java => java.major === requiredMajor
            );

            if (!compatible) {
                throw new Error(
                    `Для Minecraft ${version} нужна Java ${requiredMajor}. Установи её или выбери вручную.`
                );
            }

            javaPath = compatible.path;
        }

        if (!fs.existsSync(javaPath)) {
            throw new Error('Java не найдена. Проверь настройки Java.');
        }

        const javaInfo = getJavaVersion(javaPath);

        if (!javaInfo) {
            throw new Error('Java не запускается. Выбери исправный файл Java.');
        }

        const requiredMajor = await getRequiredJavaMajor(version);

        if (javaInfo.major !== requiredMajor) {
            throw new Error(
                `Для Minecraft ${version} нужна Java ${requiredMajor}, а выбрана Java ${javaInfo.major}.`
            );
        }

        const compatibleJavaPath = getJavaShortPath(javaPath);

        const username = String(
            options.username || settings.username || ''
        ).trim();

        if (!username) {
            throw new Error('Укажи имя профиля в настройках.');
        }

        const config = {
            version,
            auth: kit.offlineAuth(username),
            paths: {
                root: gameDirectory,
                instance: gameDirectory
            },
            javaExecutable: compatibleJavaPath,
            ram: {
                min: '1024M',
                max: `${Math.max(2048, Number(settings.ram) || 4096)}M`
            }
        };

        if (loader !== 'vanilla') {
            config.modloader = {
                name: loader,
                version: loaderVersion
            };
        }

        console.log('Начало установки:', {
            version,
            loader,
            loaderVersion,
            javaPath: compatibleJavaPath,
            gameDirectory
        });

        sendProgress('start', 'Подготовка установки Minecraft...');

        const instance = new kit.Instance(config);

        instance.on('progress', (
            type,
            done,
            total,
            doneSize,
            totalSize
        ) => {
            sendProgress('progress', {
                type,
                done,
                total,
                doneSize,
                totalSize
            });
        });

        instance.on('log', (step, message) => {
            console.log(`[УСТАНОВКА ${step}]`, message);
            sendProgress(step, String(message));
        });

        await instance.install();

        saveSettings({
            ...settings,
            username,
            javaPath,
            lastVersion: version,
            lastLoader: loader,
            lastLoaderVersion: loaderVersion
        });

        sendProgress('complete', 'Установка Minecraft завершена.');

        return {
            success: true,
            message: 'Minecraft установлен.'
        };

    } catch (error) {
        const details = saveErrorLog(
            'ОШИБКА УСТАНОВКИ MINECRAFT',
            error
        );

        sendProgress('error', details);

        return {
            success: false,
            message: details
        };
    }
});

// Запуск Minecraft
ipcMain.handle('launch-minecraft', async () => {
    try {
        const kit = await getLauncher();
        const settings = readSettings();

        const version = String(settings.lastVersion || '').trim();
        const username = String(settings.username || '').trim();
        const javaPath = String(settings.javaPath || '').trim();

        if (!version) {
            throw new Error('Сначала установи выбранную версию Minecraft.');
        }

        if (!username) {
            throw new Error('Сначала укажи ник игрока в профиле.');
        }

        if (!javaPath || !fs.existsSync(javaPath)) {
            throw new Error('Java не найдена. Проверь путь Java в настройках.');
        }

        const javaInfo = getJavaVersion(javaPath);

        if (!javaInfo) {
            throw new Error('Не удалось запустить Java. Проверь её путь в настройках.');
        }

        const requiredMajor = await getRequiredJavaMajor(version);

        if (javaInfo.major !== requiredMajor) {
            throw new Error(
                `Для Minecraft ${version} нужна Java ${requiredMajor}, а выбрана Java ${javaInfo.major}.`
            );
        }

        const config = {
            version,
            auth: kit.offlineAuth(username),
            paths: {
                root: settings.gameDirectory,
                instance: settings.gameDirectory
            },
            javaExecutable: getJavaShortPath(javaPath),
            ram: {
                min: '1024M',
                max: `${Math.max(2048, Number(settings.ram) || 4096)}M`
            }
        };

        const loader = String(settings.lastLoader || 'vanilla').toLowerCase();
        const loaderVersion = String(settings.lastLoaderVersion || '').trim();

        if (loader !== 'vanilla' && loaderVersion) {
            config.modloader = {
                name: loader,
                version: loaderVersion
            };
        }

        sendProgress('launch', `Запускаем Minecraft ${version}...`);

        const instance = new kit.Instance(config);
        const child = await instance.launch();

        child.stdout?.on('data', data => {
            console.log('[MINECRAFT]', data.toString());
        });

        child.stderr?.on('data', data => {
            console.error('[MINECRAFT ERROR]', data.toString());
        });

        child.on('error', error => {
            saveErrorLog('Ошибка процесса Minecraft', error);
            sendProgress('error', error.message);
        });

        child.on('close', code => {
            sendProgress('closed', `Minecraft завершил работу (код ${code}).`);
        });

        return {
            success: true,
            message: `Minecraft ${version} запускается с ником ${username}.`
        };

    } catch (error) {
        const details = saveErrorLog('ОШИБКА ЗАПУСКА MINECRAFT', error);
        sendProgress('error', details);

        return {
            success: false,
            message: details
        };
    }
});
