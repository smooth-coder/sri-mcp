# mcp-sri

An MCP (Model Context Protocol) server for retrieving Ecuadorian SRI received documents and authorized document XML.

## Prerequisites

- [Bun](https://bun.sh) 1.3+
- Playwright Chromium browser (installed via the command below)

## Environment variables

| Variable          | Required | Used by                     | Description                                                                                               |
| ----------------- | -------- | --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `SRI_USER`        | yes\*    | `list_received_documents`   | SRI portal user (cédula, RUC, or pasaporte). Required only to use `list_received_documents`.             |
| `SRI_PASSWORD`    | yes\*    | `list_received_documents`   | SRI portal password. Required only to use `list_received_documents`.                                     |
| `SRI_WS_ENDPOINT` | no       | `get_received_document_xml` | Overrides the SOAP endpoint for `get_received_document_xml` (defaults to the SRI production URL).        |

\* Required only for `list_received_documents`. The server starts without them
and `get_received_document_xml` works regardless. If `list_received_documents`
is called without both set, it returns an error result instead of attempting a login.

## Install

```bash
bun install
bunx playwright install firefox
```

## Run

Starts the MCP server over stdio:

```bash
bun run dev
```

## Typecheck

```bash
bun run typecheck
```

## Test

```bash
bun run test
```

## Tools

### `list_received_documents`

Lists received documents from the SRI portal for a given RUC and date range.

**Inputs**

| Field     | Type   | Required | Notes                                            |
| --------- | ------ | -------- | ------------------------------------------------ |
| `year`    | number | yes      | Integer, 2000-2100                               |
| `month`    | number   | no       | Integer, 1-12. Omit to query all 12 months       |
| `day`      | number   | no       | Integer, 1-31. With `month`, scopes within that month; without `month`, scopes that day-of-month across all 12 months (e.g. `{ year: 2026, day: 15 }` queries the 15th of every month in 2026) |

**What it does**

1. Expands the date range into one or more monthly periods (12 periods when only `year` is given).
2. Launches a headed Firefox browser via Playwright (Firefox avoids the SRI portal's Chromium-automation captcha detection).
3. Logs into the SRI recibidos portal with the configured SRI credentials.
4. For each period: searches by date range, downloads the "Descargar reporte" TXT, and parses it into document records.
5. Returns a merged list of `DocumentRecord` objects, each containing a 49-digit `claveAcceso`.

**CAPTCHA_DETECTED behavior:** If the SRI portal presents a captcha during login or search, the tool returns an error result with the captcha message (the tool never attempts to solve captchas).

**No persistence:** The browser is always closed in a `finally` block. No documents, reports, or credentials are stored anywhere.

### `get_received_document_xml`

Retrieves the authorized XML for a single received document.

**Input**

| Field         | Type   | Required | Notes                                  |
| ------------- | ------ | -------- | -------------------------------------- |
| `claveAcceso` | string | yes      | 49-digit document access key            |

**What it does**

1. Calls the SRI `AutorizacionComprobantesOffline` SOAP web service.
2. Returns the `AUTORIZADO` comprobante XML plus a filename (`{claveAcceso}.xml`).

**Endpoint:** Defaults to the SRI production URL
`https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline`.
Override with the `SRI_WS_ENDPOINT` environment variable.

**Errors:** A `WEBSERVICE_ERROR` result includes the SRI `estado` and `mensajes`. An invalid (non-49-digit) `claveAcceso` is rejected by input validation before the service is called.

## Manual verification checklist

1. **Start the server and connect.** Run `bun run dev` and connect with
   [`@modelcontextprotocol/inspector`](https://github.com/modelcontextprotocol/inspector)
   (or any MCP client).
2. **List documents.** Ensure `SRI_USER` and `SRI_PASSWORD` are set in your
   environment, then call `list_received_documents` with a year. Confirm the
   response contains rows with 49-digit `claveAcceso` values.
3. **Get document XML.** Take a `claveAcceso` from step 2 and call
   `get_received_document_xml`. Confirm the response is valid `AUTORIZADO` XML.
4. **Error cases.** Test the captcha scenario (expect a `CAPTCHA_DETECTED`
   error) and call `get_received_document_xml` with an invalid clave (expect a
   web service error).

## Notes

- **Stateless:** No document or credential persistence. Every call starts fresh
  and cleans up after itself.
- **Credentials are never logged.** Error messages never include the RUC,
  username, or password.
