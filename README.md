# Kavtaut

> API Client for Experimentalist!

Kavtaut is a desktop HTTP and GraphQL client built with Electron and plain JavaScript. Compose requests, inspect responses, and keep reusable requests organized in a local workspace. There is no account setup or build step.

![Kavtaut desktop API client with request editing, collections, and response inspection](screen.jpg)

## Getting started

Install Node.js and npm, then run these commands from the repository directory:

```sh
npm install
npm start
```

This launches the Electron desktop app from source.

### Send your first request

1. Click **＋ New request**.
2. Select an HTTP method and enter a complete URL, such as `https://example.com`.
3. Add query parameters, headers, or authorization in their respective tabs.
4. For a request with a body, choose **Body**, select a format, and enter the data.
5. Click **Send request** or press **Ctrl+Enter** (**Cmd+Enter** on macOS).

The response panel shows the HTTP status, elapsed time, and response size. Use **Pretty**, **Raw**, and **Headers** to inspect the result, or **Copy** and **Download** to keep it. While a request is running, the send button becomes **Cancel request**.

## Request features

| Feature                      | Support                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| HTTP methods                 | GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, TRACE, PROPFIND, REPORT, and a **Custom…** method field      |
| Query parameters and headers | Editable key/value rows with checkboxes to include or exclude each row                                     |
| Authorization                | No auth, Bearer token, and Basic auth; other schemes can use manually entered headers                      |
| Body formats                 | JSON, XML, HTML, plain text, raw content, URL encoded forms, and multipart form data with file attachments |
| Syntax highlighting          | JSON, XML/HTML, and GraphQL request editors; JSON and XML/HTML response viewing                            |
| GraphQL                      | Query editor and JSON variables, sent as a JSON POST request                                               |
| Workspace                    | Named requests, folders, the last 100 request attempts, and native JSON import/export                      |
| Customization                | Workspace variables, editable theme tokens, and a sidebar visibility preference                            |

For raw request bodies, set your own `Content-Type` in **Headers**. **Format JSON** formats valid JSON in the body editor. GET and HEAD request bodies are disabled.

### GraphQL

Open **GraphQL**, enter a query, and provide variables as a JSON object. For example:

```graphql
query GetUser($id: ID!) {
    user(id: $id) {
        id
        name
    }
}
```

```json
{
    "id": "123"
}
```

The selected endpoint must support the query and schema. The GraphQL tab enables GraphQL mode and sends a POST regardless of the HTTP method dropdown. Switching to another request tab returns to HTTP mode.

## Save and organize requests

1. Create a folder with the **＋** next to **YOUR WORKSPACE** in the sidebar.
2. Configure a new request, or open an existing request from **Collections** or **History**.
3. Click **Save request** or press **Ctrl+S** (**Cmd+S** on macOS).
4. Enter a name, choose a folder (or **No folder**), and click **Save request** in the dialog.

To move a saved request, open it and save it again with a different folder selected. Sending a request adds an entry to **History** automatically; save a history entry to keep it in Collections. Search filters requests in the selected sidebar tab.

The label above the request name reflects its location: **New Request**, **Collections / folder name**, or **History / Request Builder**. Saved requests without a folder show **Collections / Request Builder**.

Removing a folder keeps its requests and moves them out of the folder. The **×** beside a request removes that collection or history entry.

### Import and export

Use **Export** at the bottom of the sidebar to download a Kavtaut workspace JSON file. It contains saved requests, folders, variables, and theme settings; history is omitted.

Use **Import** to merge requests, folders, and variables from a Kavtaut export into the current workspace. Imported requests receive new IDs, so importing the same file again creates additional copies. Existing variables with matching names are replaced by imported values. Import does not apply the exported theme.

Postman collections and OpenAPI documents are not supported. Import files are limited to 20 MB.

## Workspace variables

Open **Variables** and save a JSON object:

```json
{
    "baseUrl": "https://api.example.com",
    "token": "your-token",
    "userId": 123
}
```

Reference variables with double braces:

- URL: `{{baseUrl}}/users/{{userId}}`
- Bearer token: `{{token}}`
- Header value or request body: `{{variableName}}`

Variables work in URLs, query parameter keys and values, headers, authorization, form fields, and request bodies, including GraphQL queries and variables. Values may be strings, numbers, or booleans. An undefined variable stops the request and displays an error in the status bar.

## Customize the interface

Open **Theme** to edit the UI and syntax colors as JSON. For example:

```json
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
    "--font-size": "13px"
}
```

Click **Apply theme** to apply and save the changes locally. Theme tokens are defined in `style.css` and can be extended there.

Toggle the sidebar using **View → Show Sidebar** or the shortcut below. Its visibility is remembered across application restarts.

| Action               | Windows / Linux | macOS     |
| -------------------- | --------------- | --------- |
| Send request         | Ctrl+Enter      | Cmd+Enter |
| Save request         | Ctrl+S          | Cmd+S     |
| Show or hide sidebar | Ctrl+B          | Cmd+B     |

## Local data and current limits

Workspace data is stored in Electron's localStorage, including saved credentials, history, file attachments, variables, and themes. Sidebar visibility is stored separately in `ui-preferences.json` in Electron's user data directory.

**Credentials and variables are stored without encryption, and exports include saved credentials and variables.** Review exports before sharing them. Large attachments can exceed localStorage capacity; the status bar displays a warning if saving fails.

Requests run in Electron's main process, without browser CORS restrictions, with TLS certificate verification enabled.

- Redirects are displayed as responses rather than followed automatically.
- Requests time out after 30 seconds. Responses are capped at 20 MB.
- Responses are decoded as UTF-8 text; downloads save that decoded text. Binary previews and byte-preserving downloads are not implemented.
- CONNECT tunnels, protocol upgrades, streaming, cookie management, and OAuth flows are not implemented.

## Development

The app uses plain JavaScript, Electron, and Prism for highlighting. There is no frontend framework or compilation step.

| File          | Purpose                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| `main.js`     | Electron lifecycle, native menus, sidebar preferences, and HTTP(S) transport |
| `preload.js`  | Context-isolated IPC bridge between the UI and main process                  |
| `renderer.js` | Request editing, serialization, collections, persistence, and themes         |
| `index.html`  | Application interface                                                        |
| `style.css`   | Layout, editor styling, and theme tokens                                     |

Node integration is disabled in the renderer. Remote navigation and new windows are blocked.

```sh
npm run format:check
npm run format
```

The first command checks formatting; the second formats the project with Prettier.

## About the name

Kavtaut (કવટાઉત) is named after Jesaji (જેસાજી) of the famous Jesaji-Vejaji (જેસાજી-વેજાજી) duo, as referenced in Gujarati folk traditions, including Duha and Charani literature. Jesaji is traditionally referred to as Kavtaut, meaning the son of Kavtautji (કવટાઉતજીના પુત્ર).

## License

[GNU General Public License v3.0 only](LICENSE).
