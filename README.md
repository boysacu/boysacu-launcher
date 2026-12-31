# BoysACU Launcher

Desktop UI starter for Windows, built with Electron.

## Run
1. Install Node.js (LTS).
2. Open a terminal in this folder.
3. Run `npm install`
4. Run `npm start`

## Build a Windows installer
This starter currently contains the launcher interface only. To package it:
- Add `electron-builder` and configure a Windows target.
- Add a legitimate Minecraft Java launch/authentication backend before enabling the Play button.

## Important
The current Play button validates a local nickname and displays a status message; it does **not** download or launch Minecraft yet. Offline profile support is not a way to bypass Microsoft authentication on servers that require an authenticated account. Use only game files you are entitled to use.
