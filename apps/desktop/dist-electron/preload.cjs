"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const api = {
    onCapturedText: (callback) => {
        const handler = (_event, text) => {
            callback(text);
        };
        electron_1.ipcRenderer.on('delulu:captured', handler);
        return () => electron_1.ipcRenderer.removeListener('delulu:captured', handler);
    },
    onPanelShown: (callback) => {
        const handler = (_event, payload) => {
            callback(payload);
        };
        electron_1.ipcRenderer.on('delulu:panelShown', handler);
        return () => electron_1.ipcRenderer.removeListener('delulu:panelShown', handler);
    },
    onPhaseChange: (callback) => {
        const handler = (_event, phase) => {
            callback(phase);
        };
        electron_1.ipcRenderer.on('delulu:phase', handler);
        return () => electron_1.ipcRenderer.removeListener('delulu:phase', handler);
    },
    getPhase: () => electron_1.ipcRenderer.invoke('delulu:getPhase'),
    setPhase: (phase) => electron_1.ipcRenderer.invoke('delulu:setPhase', phase),
    moveHorizontal: (screenX) => electron_1.ipcRenderer.send('delulu:moveHorizontal', screenX),
    commitHorizontal: () => electron_1.ipcRenderer.invoke('delulu:commitHorizontal'),
    resetHorizontal: () => electron_1.ipcRenderer.invoke('delulu:resetHorizontal'),
    openWebsite: (subPath) => electron_1.ipcRenderer.invoke('delulu:openWebsite', subPath),
    checkForUpdates: () => electron_1.ipcRenderer.invoke('delulu:checkForUpdates'),
    openUpdateDownload: (url) => electron_1.ipcRenderer.invoke('delulu:openUpdateDownload', url),
    onUpdateAvailable: (callback) => {
        const handler = (_event, info) => {
            callback(info);
        };
        electron_1.ipcRenderer.on('delulu:updateAvailable', handler);
        return () => electron_1.ipcRenderer.removeListener('delulu:updateAvailable', handler);
    },
    getAccessibilityTrusted: () => electron_1.ipcRenderer.invoke('delulu:getAccessibilityTrusted'),
    openAccessibilitySettings: () => electron_1.ipcRenderer.invoke('delulu:openAccessibilitySettings'),
    activateLicense: (licenseKey) => electron_1.ipcRenderer.invoke('delulu:activateLicense', licenseKey),
    readClipboard: () => electron_1.ipcRenderer.invoke('delulu:readClipboard'),
    copyOnly: (text) => electron_1.ipcRenderer.invoke('delulu:copy', text),
    pasteBack: (text) => electron_1.ipcRenderer.invoke('delulu:pasteBack', text),
    getSettings: () => electron_1.ipcRenderer.invoke('delulu:getSettings'),
    saveSettings: (patch) => electron_1.ipcRenderer.invoke('delulu:saveSettings', patch),
    discoverBlindspots: (params) => electron_1.ipcRenderer.invoke('delulu:discoverBlindspots', params),
    llmRewrite: (params) => electron_1.ipcRenderer.invoke('delulu:llmRewrite', params),
    getPin: () => electron_1.ipcRenderer.invoke('delulu:getPin'),
    setPin: (pinned) => electron_1.ipcRenderer.invoke('delulu:setPin', pinned),
    getAutoLaunch: () => electron_1.ipcRenderer.invoke('delulu:getAutoLaunch'),
    setAutoLaunch: (enabled) => electron_1.ipcRenderer.invoke('delulu:setAutoLaunch', enabled),
    getShowTopIsland: () => electron_1.ipcRenderer.invoke('delulu:getShowTopIsland'),
    setShowTopIsland: (visible) => electron_1.ipcRenderer.invoke('delulu:setShowTopIsland', visible),
    onShowTopIslandChange: (callback) => {
        const handler = (_event, visible) => {
            callback(visible);
        };
        electron_1.ipcRenderer.on('delulu:showTopIsland', handler);
        return () => electron_1.ipcRenderer.removeListener('delulu:showTopIsland', handler);
    },
    hide: () => electron_1.ipcRenderer.send('delulu:hide'),
};
electron_1.contextBridge.exposeInMainWorld('deluluDesktop', api);
