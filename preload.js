const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("api", {
    send: (request) => ipcRenderer.invoke("request:send", request),
    cancel: () => ipcRenderer.invoke("request:cancel"),
    sidebarVisible: () => ipcRenderer.invoke("sidebar:visible"),
    onSidebarChanged: (callback) => {
        const listener = (_event, visible) => callback(visible);
        ipcRenderer.on("sidebar:changed", listener);
        return () => ipcRenderer.removeListener("sidebar:changed", listener);
    },
});
