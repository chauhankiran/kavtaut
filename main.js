const path = require("node:path");
const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const { app, BrowserWindow, ipcMain, Menu } = require("electron");

const appIcon = path.join(__dirname, "assets", "icon.png");

let sidebarVisible = true;
ipcMain.handle("sidebar:visible", () => sidebarVisible);

function createMenu() {
    Menu.setApplicationMenu(
        Menu.buildFromTemplate([
            ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
            { role: "fileMenu" },
            { role: "editMenu" },
            {
                label: "View",
                submenu: [
                    {
                        label: "Show Sidebar",
                        type: "checkbox",
                        checked: sidebarVisible,
                        accelerator: "CommandOrControl+B",
                        click: (item) => {
                            sidebarVisible = item.checked;
                            for (const win of BrowserWindow.getAllWindows()) {
                                win.webContents.send("sidebar:changed", sidebarVisible);
                            }
                            try {
                                fs.writeFileSync(
                                    path.join(app.getPath("userData"), "ui-preferences.json"),
                                    JSON.stringify({ sidebarVisible }),
                                );
                            } catch (error) {
                                console.error("Could not save sidebar preference:", error);
                            }
                        },
                    },
                    { type: "separator" },
                    { role: "reload" },
                    { role: "forceReload" },
                    { role: "toggleDevTools" },
                    { type: "separator" },
                    { role: "resetZoom" },
                    { role: "zoomIn" },
                    { role: "zoomOut" },
                    { type: "separator" },
                    { role: "togglefullscreen" },
                ],
            },
            { role: "windowMenu" },
        ]),
    );
}

const pending = new Map();
ipcMain.handle("request:cancel", (event) => pending.get(event.sender.id)?.destroy(new Error("Request cancelled")));
ipcMain.handle("request:send", async (event, input) => {
    const url = new URL(input.url);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Use an HTTP or HTTPS URL");
    if (pending.has(event.sender.id)) throw new Error("A request is already running");
    const started = Date.now();
    let body = input.body || "";
    const headers = { ...input.headers };
    if (input.form) {
        const form = new FormData();
        for (const field of input.form) {
            if (field.file) form.append(field.key, new Blob([new Uint8Array(field.bytes)]), field.file);
            else form.append(field.key, field.value);
        }
        const encoded = new Response(form);
        body = Buffer.from(await encoded.arrayBuffer());
        for (const name of Object.keys(headers)) if (name.toLowerCase() === "content-type") delete headers[name];
        headers["Content-Type"] = encoded.headers.get("content-type");
    }
    if (body.length) headers["Content-Length"] = Buffer.byteLength(body);
    return new Promise((resolve, reject) => {
        const request = (url.protocol === "https:" ? https : http).request(
            url,
            {
                method: input.method,
                headers,
                timeout: input.timeout || 30000,
            },
            (response) => {
                const chunks = [];
                let size = 0;
                response.on("data", (chunk) => {
                    size += chunk.length;
                    if (size > 20 * 1024 * 1024) request.destroy(new Error("Response exceeds 20 MB limit"));
                    else chunks.push(chunk);
                });
                response.on("error", reject);
                response.on("end", () =>
                    resolve({
                        status: response.statusCode,
                        statusText: response.statusMessage,
                        headers: response.headers,
                        body: Buffer.concat(chunks).toString("utf8"),
                        size,
                        duration: Date.now() - started,
                    }),
                );
            },
        );
        pending.set(event.sender.id, request);
        request.on("timeout", () => request.destroy(new Error("Request timed out")));
        request.on("error", reject);
        request.on("upgrade", (_, socket) => {
            socket.destroy();
            request.destroy(new Error("Protocol upgrades are not supported"));
        });
        request.on("connect", (_, socket) => {
            socket.destroy();
            request.destroy(new Error("CONNECT tunnels are not supported"));
        });
        request.end(body);
    }).finally(() => pending.delete(event.sender.id));
});

function createWindow() {
    const win = new BrowserWindow({
        width: 1440,
        height: 940,
        minWidth: 900,
        minHeight: 650,
        backgroundColor: "#111318",
        icon: appIcon,
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    const senderId = win.webContents.id;
    win.on("closed", () => pending.get(senderId)?.destroy());
    win.loadFile("index.html");
}
app.whenReady().then(() => {
    if (process.platform === "darwin" && !app.isPackaged) app.dock.setIcon(appIcon);
    try {
        const preferences = JSON.parse(
            fs.readFileSync(path.join(app.getPath("userData"), "ui-preferences.json"), "utf8"),
        );
        sidebarVisible = preferences.sidebarVisible !== false;
    } catch {
        /* First launch or unreadable preferences: show the sidebar. */
    }
    createMenu();
    createWindow();
    app.on("activate", () => {
        if (!BrowserWindow.getAllWindows().length) createWindow();
    });
});
app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
