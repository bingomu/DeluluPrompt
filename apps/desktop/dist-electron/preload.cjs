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
    hide: () => electron_1.ipcRenderer.send('delulu:hide'),
};
electron_1.contextBridge.exposeInMainWorld('deluluDesktop', api);
