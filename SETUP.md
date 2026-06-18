# Setup

## Install dependencies

```bash
bun install
```

## Install Playwright browser (chromium)

Tool 1 (`list_received_invoices`) drives the SRI portal with Playwright headless.
Install the Chromium browser binary once after installing dependencies:

```bash
bun run playwright:install
# or: bunx playwright install chromium
```

## Typecheck / test / run

```bash
bun run typecheck   # tsc --noEmit
bun test            # bun test runner
bun run dev         # bun run src/index.ts (MCP stdio server)
```

## Environment

- `SRI_WS_ENDPOINT` (optional): SOAP endpoint for tool 2. Defaults to the SRI
  production endpoint (`cel.sri.gob.ec`); set to the certification endpoint
  (`celcer.sri.gob.ec`) for tests.

## Runtime note

Playwright is expected to run under Bun. If driver friction appears, run the
Playwright module under Node as a fallback (documented if it happens).
