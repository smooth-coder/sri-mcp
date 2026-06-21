import type { Page } from "playwright";
import { PortalError } from "../errors.ts";
import { SRI_ACTION_TIMEOUT_MS } from "./constants.ts";

export function decodeDownloadChunks(chunks: Uint8Array[]): string {
  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const bytes = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

export async function downloadReport(page: Page): Promise<string> {
  // The TXT report link submits via onclick (mojarra.jsfcljs) instead of a
  // usable href, so the download is captured via Playwright's download event
  // rather than navigation.
  const linkSelector = '[id="frmPrincipal:lnkTxtlistado"]';
  const link = page.locator(linkSelector).first();

  if ((await link.count()) === 0) {
    throw new PortalError(
      "TXT report link (frmPrincipal:lnkTxtlistado) not found on recibidos results page",
    );
  }

  try {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: SRI_ACTION_TIMEOUT_MS }),
      link.click(),
    ]);

    const stream = await download.createReadStream();
    if (!stream) {
      throw new Error("Download stream is null");
    }
    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) {
      chunks.push(new Uint8Array(chunk));
    }
    return decodeDownloadChunks(chunks);
  } catch (err) {
    throw new PortalError(
      `Report download failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
