/* All workspace state and UI behavior live here; transport is isolated in main.js. */
const $ = (id) => document.getElementById(id);
const fresh = () => ({
    name: "Untitled request",
    method: "GET",
    url: "",
    params: [],
    headers: [],
    form: [],
    bodyType: "none",
    body: "",
    authType: "none",
    authUser: "",
    authPassword: "",
    query: "query {\n  __typename\n}",
    graphqlVars: "{}",
    graphql: false,
});
let workspace;
try {
    workspace = JSON.parse(localStorage.getItem("kavtaut.workspace"));
} catch {
    /* Recover with an empty workspace. */
}
workspace = { folders: [], requests: [], history: [], variables: {}, theme: {}, ...workspace };
let current = fresh(),
    response = null,
    view = "pretty",
    libraryMode = "collections",
    sending = false;
function notice(message) {
    $("notice").textContent = message;
}
function persist() {
    try {
        localStorage.setItem("kavtaut.workspace", JSON.stringify(workspace));
    } catch {
        notice("Storage full. Export your workspace to keep a backup.");
    }
}
function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}
function highlight(code, text, language) {
    code.innerHTML = Prism.highlight(text, Prism.languages[language] || Prism.languages.plain, language);
}
function syncEditors() {
    highlight(
        $("body-highlight"),
        $("body-text").value + "\n",
        ["xml", "html"].includes($("body-type").value) ? "markup" : $("body-type").value === "json" ? "json" : "plain",
    );
    highlight($("query-highlight"), $("query").value + "\n", "graphql");
}
function rows(kind) {
    const root = $(kind + "-rows");
    root.replaceChildren();
    current[kind].forEach((row, index) => {
        const line = element("div", undefined, "kv-row");
        const enabled = element("input");
        enabled.type = "checkbox";
        enabled.checked = row.enabled !== false;
        enabled.ariaLabel = "Include row";
        enabled.onchange = () => (row.enabled = enabled.checked);
        const key = element("input");
        key.placeholder = "Key";
        key.value = row.key;
        key.ariaLabel = "Key";
        key.oninput = () => (row.key = key.value);
        const value = element("input");
        value.placeholder = "Value or {{variable}}";
        value.value = row.value || "";
        value.ariaLabel = "Value";
        value.oninput = () => (row.value = value.value);
        line.append(enabled, key, value);
        if (kind === "form") {
            const file = element("input");
            file.type = "file";
            file.ariaLabel = "Attach file";
            file.onchange = async () => {
                const selected = file.files[0];
                if (selected) {
                    row.file = selected.name;
                    row.bytes = Array.from(new Uint8Array(await selected.arrayBuffer()));
                    rows(kind);
                }
            };
            line.append(file);
            if (row.file) line.append(element("small", row.file));
        }
        const remove = element("button", "×");
        remove.title = "Remove row";
        remove.onclick = () => {
            current[kind].splice(index, 1);
            rows(kind);
        };
        line.append(remove);
        root.append(line);
    });
}
const bindings = {
    method: "method",
    url: "url",
    "body-type": "bodyType",
    "body-text": "body",
    "auth-type": "authType",
    "auth-user": "authUser",
    "auth-password": "authPassword",
    query: "query",
    "graphql-vars": "graphqlVars",
};
function collect() {
    for (const [id, key] of Object.entries(bindings)) current[key] = $(id).value;
    if (current.method === "custom") current.method = $("custom-method").value.trim().toUpperCase();
    return structuredClone(current);
}
function bodyVisibility() {
    $("form-editor").hidden = !["form", "urlencoded"].includes($("body-type").value);
    $("body-editor").hidden = ["none", "form", "urlencoded"].includes($("body-type").value);
    syncEditors();
}
function tab(name) {
    document.querySelectorAll(".pane").forEach((n) => n.classList.toggle("active", n.id === name));
    document.querySelectorAll("[data-tab]").forEach((n) => n.classList.toggle("active", n.dataset.tab === name));
    current.graphql = name === "graphql";
}
let requestSource = "new";
function updateRequestLocation() {
    $("request-location").textContent =
        requestSource === "history"
            ? "History / Request Builder"
            : requestSource === "collections"
              ? `Collections / ${current.folder || "Request Builder"}`
              : "New Request";
}
function load(request, source = request.id ? "collections" : "new") {
    current = { ...fresh(), ...structuredClone(request) };
    requestSource = source;
    updateRequestLocation();
    for (const [id, key] of Object.entries(bindings)) $(id).value = current[key];
    const custom = !Array.from($("method").options).some(
        (option) => option.value !== "custom" && option.value === current.method,
    );
    $("method").value = custom ? "custom" : current.method;
    $("custom-method").value = custom ? current.method : "";
    $("custom-method").hidden = !custom;
    $("heading").textContent = current.name;
    ["params", "headers", "form"].forEach(rows);
    bodyVisibility();
    tab(current.graphql ? "graphql" : "params");
}
function renderLibrary() {
    const root = $("library");
    root.replaceChildren();
    const search = $("search").value.toLowerCase();
    function item(request, history = false) {
        if (!(request.name + request.url).toLowerCase().includes(search)) return;
        const line = element("div", undefined, "library-item");
        const open = element("button");
        open.append(
            element("b", request.graphql ? "GQL" : request.method),
            element("span", request.name || request.url || "Untitled request"),
        );
        open.title = request.url;
        open.onclick = () =>
            load(history ? { ...request, id: undefined } : request, history ? "history" : "collections");
        const remove = element("button", "×");
        remove.title = "Delete request";
        remove.onclick = () => {
            const list = history ? workspace.history : workspace.requests;
            list.splice(list.indexOf(request), 1);
            if (!history && current.id === request.id) {
                current.id = undefined;
                requestSource = "new";
                updateRequestLocation();
            }
            persist();
            renderLibrary();
        };
        line.append(open, remove);
        root.append(line);
    }
    if (libraryMode === "history") {
        workspace.history.forEach((r) => item(r, true));
        return;
    }
    workspace.requests.filter((r) => !r.folder).forEach((r) => item(r));
    workspace.folders.forEach((folder) => {
        const line = element("div", undefined, "folder");
        line.append(element("span", "▾  " + folder));
        const remove = element("button", "×");
        remove.title = "Remove folder and keep requests";
        remove.onclick = () => {
            workspace.folders = workspace.folders.filter((f) => f !== folder);
            workspace.requests.forEach((r) => {
                if (r.folder === folder) r.folder = "";
            });
            if (current.folder === folder) current.folder = "";
            updateRequestLocation();
            persist();
            renderLibrary();
        };
        line.append(remove);
        root.append(line);
        workspace.requests.filter((r) => r.folder === folder).forEach((r) => item(r));
    });
    if (!root.children.length) root.append(element("p", "Your requests will appear here.", "hint"));
}
function modal(title, build) {
    $("settings-title").textContent = title;
    $("settings-content").replaceChildren();
    build($("settings-content"));
    $("settings").showModal();
}
function field(root, title, value, type = "input") {
    const label = element("label", title);
    const input = element(type);
    input.value = value;
    label.append(input);
    root.append(label);
    return input;
}
function action(root, title, callback) {
    const button = element("button", title, "primary");
    button.type = "button";
    button.onclick = callback;
    root.append(button);
}
function saveRequest() {
    collect();
    modal("Save request", (root) => {
        const name = field(root, "Name", current.name);
        const folder = field(root, "Folder", "", "select");
        folder.append(element("option", "No folder"));
        folder.options[0].value = "";
        workspace.folders.forEach((f) => {
            const option = element("option", f);
            option.value = f;
            folder.append(option);
        });
        folder.value = current.folder || "";
        action(root, "Save request", () => {
            current.name = name.value.trim() || "Untitled request";
            current.folder = folder.value;
            current.id ||= crypto.randomUUID();
            const index = workspace.requests.findIndex((r) => r.id === current.id);
            if (index < 0) workspace.requests.push(structuredClone(current));
            else workspace.requests[index] = structuredClone(current);
            persist();
            renderLibrary();
            $("heading").textContent = current.name;
            requestSource = "collections";
            updateRequestLocation();
            $("settings").close();
            notice("Request saved locally");
        });
    });
}
function substitute(text) {
    return String(text).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, key) => {
        if (!(key in workspace.variables)) throw new Error(`Missing variable: ${key}`);
        return String(workspace.variables[key]);
    });
}
async function send() {
    if (sending) {
        await window.api.cancel();
        return;
    }
    try {
        const request = collect();
        const url = new URL(substitute(request.url));
        request.params
            .filter((r) => r.enabled !== false && r.key)
            .forEach((r) => url.searchParams.append(substitute(r.key), substitute(r.value)));
        const headers = {};
        request.headers
            .filter((r) => r.enabled !== false && r.key)
            .forEach((r) => (headers[substitute(r.key)] = substitute(r.value)));
        function header(name, value) {
            if (!Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase())) headers[name] = value;
        }
        if (request.authType === "bearer") header("Authorization", "Bearer " + substitute(request.authUser));
        if (request.authType === "basic")
            header(
                "Authorization",
                "Basic " +
                    btoa(
                        String.fromCharCode(
                            ...new TextEncoder().encode(
                                substitute(request.authUser) + ":" + substitute(request.authPassword),
                            ),
                        ),
                    ),
            );
        let body = request.bodyType === "none" ? "" : substitute(request.body),
            form;
        if (request.graphql) {
            body = JSON.stringify({
                query: substitute(request.query),
                variables: JSON.parse(substitute(request.graphqlVars || "{}")),
            });
            header("Content-Type", "application/json");
        } else if (["form", "urlencoded"].includes(request.bodyType)) {
            const fields = request.form
                .filter((r) => r.enabled !== false && r.key)
                .map((r) => ({ ...r, key: substitute(r.key), value: substitute(r.value || "") }));
            if (request.bodyType === "form") {
                form = fields;
                body = "";
            } else {
                body = new URLSearchParams(fields.map((r) => [r.key, r.value])).toString();
                header("Content-Type", "application/x-www-form-urlencoded");
            }
        } else {
            const types = { json: "application/json", xml: "application/xml", html: "text/html", text: "text/plain" };
            if (types[request.bodyType]) header("Content-Type", types[request.bodyType]);
        }
        const method = request.graphql ? "POST" : request.method.trim().toUpperCase();
        if (!/^[!#$%&'*+.^_`|~0-9A-Z-]+$/.test(method)) throw new Error("Invalid HTTP method");
        if (["GET", "HEAD"].includes(method) && (body || form))
            throw new Error(`${method} body is disabled. Choose another method or select No body.`);
        sending = true;
        $("send").textContent = "Cancel request";
        notice("Sending request…");
        workspace.history.unshift({ ...request, id: crypto.randomUUID(), sentAt: new Date().toISOString() });
        workspace.history = workspace.history.slice(0, 100);
        persist();
        renderLibrary();
        response = await window.api.send({ url: url.href, method, headers, body, form });
        renderResponse();
        notice("Request completed");
    } catch (error) {
        notice(error.message);
        $("response-status").textContent = "Request failed";
    } finally {
        sending = false;
        $("send").textContent = "Send request ↗";
    }
}
function renderResponse() {
    if (!response) return;
    $("empty").hidden = true;
    $("response-pre").hidden = false;
    $("response-status").textContent = `${response.status} ${response.statusText}`;
    $("metrics").textContent = `${response.duration} ms · ${(response.size / 1024).toFixed(1)} KB`;
    let text = response.body,
        language = "plain";
    if (view === "headers") {
        text = JSON.stringify(response.headers, null, 2);
        language = "json";
    } else if (view === "pretty") {
        try {
            text = JSON.stringify(JSON.parse(text), null, 2);
            language = "json";
        } catch {
            if (/xml|html/.test(response.headers["content-type"] || "")) language = "markup";
        }
    }
    highlight($("response-code"), text, language);
}
function download(name, content, type = "application/json") {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = element("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function applyTheme() {
    document.documentElement.removeAttribute("style");
    for (const [key, value] of Object.entries(workspace.theme))
        if (/^--[a-z-]+$/.test(key) && typeof value === "string" && !/[;{}]|url\s*\(/i.test(value))
            document.documentElement.style.setProperty(key, value);
}
$("new").onclick = () => load(fresh());
$("send").onclick = send;
$("save").onclick = saveRequest;
document.querySelectorAll("[data-tab]").forEach((n) => (n.onclick = () => tab(n.dataset.tab)));
document.querySelectorAll("[data-add]").forEach(
    (n) =>
        (n.onclick = () => {
            current[n.dataset.add].push({ enabled: true, key: "", value: "" });
            rows(n.dataset.add);
        }),
);
document.querySelectorAll("[data-view]").forEach(
    (n) =>
        (n.onclick = () => {
            view = n.dataset.view;
            document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b === n));
            renderResponse();
        }),
);
$("body-type").onchange = bodyVisibility;
$("method").onchange = () => {
    $("custom-method").hidden = $("method").value !== "custom";
    if (!$("custom-method").hidden) $("custom-method").focus();
};
["body-text", "query"].forEach((id) => {
    $(id).oninput = syncEditors;
    $(id).onscroll = () => {
        const pre = $(id).previousElementSibling;
        pre.scrollTop = $(id).scrollTop;
        pre.scrollLeft = $(id).scrollLeft;
    };
});
$("format").onclick = () => {
    try {
        $("body-text").value = JSON.stringify(JSON.parse($("body-text").value), null, 2);
        syncEditors();
    } catch {
        notice("Body is not valid JSON");
    }
};
$("search").oninput = renderLibrary;
["collections", "history"].forEach(
    (mode) =>
        ($(mode + "-tab").onclick = () => {
            libraryMode = mode;
            ["collections", "history"].forEach((m) => $(m + "-tab").classList.toggle("active", mode === m));
            renderLibrary();
        }),
);
$("folder-add").onclick = () =>
    modal("New folder", (root) => {
        const name = field(root, "Folder name", "");
        action(root, "Create folder", () => {
            if (!name.value.trim()) return;
            if (!workspace.folders.includes(name.value.trim())) workspace.folders.push(name.value.trim());
            persist();
            renderLibrary();
            $("settings").close();
        });
    });
$("variables-open").onclick = () =>
    modal("Workspace variables", (root) => {
        root.append(
            element(
                "p",
                "Use {{name}} in URLs, headers, auth, and bodies. Variables and credentials are stored locally in plain text.",
                "hint",
            ),
        );
        const editor = field(root, "Variables (JSON object)", JSON.stringify(workspace.variables, null, 2), "textarea");
        action(root, "Save variables", () => {
            try {
                const values = JSON.parse(editor.value);
                if (
                    !values ||
                    Array.isArray(values) ||
                    typeof values !== "object" ||
                    Object.values(values).some((v) => !["string", "number", "boolean"].includes(typeof v))
                )
                    throw new Error("Use an object with string, number, or boolean values");
                workspace.variables = values;
                persist();
                $("settings").close();
            } catch (e) {
                notice(e.message);
            }
        });
    });
$("theme-open").onclick = () =>
    modal("Editor theme", (root) => {
        root.append(
            element(
                "p",
                "Customize the entire UI and syntax colors with CSS theme tokens. Changes are saved locally.",
                "hint",
            ),
        );
        const editor = field(
            root,
            "Theme (JSON)",
            JSON.stringify(
                {
                    "--bg": "#111318",
                    "--panel": "#181b22",
                    "--text": "#e0e4ec",
                    "--muted": "#9099ab",
                    "--border": "#2b303c",
                    "--accent": "#b3ee80",
                    "--syntax-string": "#b3ee80",
                    "--syntax-key": "#90baff",
                    "--syntax-number": "#e9b883",
                    "--font-size": "13px",
                    ...workspace.theme,
                },
                null,
                2,
            ),
            "textarea",
        );
        action(root, "Apply theme", () => {
            try {
                const theme = JSON.parse(editor.value);
                if (!theme || typeof theme !== "object" || Array.isArray(theme))
                    throw new Error("Theme must be an object");
                workspace.theme = theme;
                applyTheme();
                persist();
                $("settings").close();
            } catch (e) {
                notice(e.message);
            }
        });
    });
$("export").onclick = () => {
    download("kavtaut-workspace.json", JSON.stringify({ version: 1, ...workspace, history: [] }, null, 2));
    notice("Export includes saved auth values and variables");
};
$("import").onclick = () => $("import-file").click();
$("import-file").onchange = async () => {
    try {
        const file = $("import-file").files[0];
        if (!file) return;
        if (file.size > 20 * 1024 * 1024) throw new Error("Import exceeds 20 MB");
        const data = JSON.parse(await file.text());
        if (
            !Array.isArray(data.requests) ||
            !Array.isArray(data.folders) ||
            !data.folders.every((f) => typeof f === "string") ||
            !data.requests.every(
                (r) =>
                    r &&
                    typeof r.url === "string" &&
                    typeof r.method === "string" &&
                    ["params", "headers", "form"].every(
                        (k) =>
                            Array.isArray(r[k]) &&
                            r[k].every((v) => v && typeof v.key === "string" && typeof v.value === "string"),
                    ),
            )
        )
            throw new Error("Invalid Kavtaut workspace");
        workspace.requests.push(...data.requests.map((r) => ({ ...fresh(), ...r, id: crypto.randomUUID() })));
        workspace.folders = [...new Set([...workspace.folders, ...data.folders])];
        if (data.variables && typeof data.variables === "object" && !Array.isArray(data.variables))
            workspace.variables = { ...workspace.variables, ...data.variables };
        persist();
        renderLibrary();
        notice("Workspace imported (merged)");
    } catch (e) {
        notice(e.message);
    } finally {
        $("import-file").value = "";
    }
};
$("response-copy").onclick = async () => {
    if (response) {
        try {
            await navigator.clipboard.writeText($("response-code").textContent);
            notice("Response copied");
        } catch {
            notice("Could not access clipboard");
        }
    }
};
$("response-download").onclick = () => {
    if (response) download("response.txt", response.body, "text/plain");
};
document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey) {
        if (e.key === "Enter") {
            e.preventDefault();
            send();
        }
        if (e.key.toLowerCase() === "s") {
            e.preventDefault();
            saveRequest();
        }
    }
});
applyTheme();
load(current);
renderLibrary();
function setSidebarVisible(visible) {
    document.querySelector("aside").hidden = !visible;
}
window.api.onSidebarChanged(setSidebarVisible);
window.api
    .sidebarVisible()
    .then(setSidebarVisible)
    .catch(() => notice("Could not load sidebar preference"));
