
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boysacu', {
    getSettings: () => ipcRenderer.invoke('get-settings'),

    saveSettings: (settings) =>
        ipcRenderer.invoke('save-settings', settings),

    selectFolder: () =>
        ipcRenderer.invoke('select-folder'),

    selectJava: () =>
        ipcRenderer.invoke('select-java'),

    selectAnyFile: () =>
        ipcRenderer.invoke('select-any-file'),

    selectBackgroundImage: () =>
        ipcRenderer.invoke('select-background-image'),

    detectJava: () =>
        ipcRenderer.invoke('detect-java'),

    checkJava: (javaPath) =>
        ipcRenderer.invoke('check-java', javaPath),

    getCompatibleJava: (version) =>
        ipcRenderer.invoke('get-compatible-java', version),

    getVersionManifest: () =>
        ipcRenderer.invoke('get-version-manifest'),

    getLoaderVersions: (gameVersion, loader) =>
        ipcRenderer.invoke('get-loader-versions', {
            gameVersion,
            loader
        }),

    installMinecraft: (options) =>
        ipcRenderer.invoke('install-minecraft', options),

    launchMinecraft: () =>
        ipcRenderer.invoke('launch-minecraft'),

    onInstallProgress: (callback) => {
        if (typeof callback !== 'function') return;

        const listener = (event, data) => callback(data);

        ipcRenderer.on('install-progress', listener);

        return () => {
            ipcRenderer.removeListener('install-progress', listener);
        };
    }
});
