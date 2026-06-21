import { describe, expect, test } from "bun:test";
import { decodeDownloadChunks } from "./report.ts";

describe("decodeDownloadChunks", () => {
  test("reassembles chunked UTF-8 text in order", () => {
    const encoder = new TextEncoder();
    const first = encoder.encode("hola ");
    const second = encoder.encode("mundo");

    expect(decodeDownloadChunks([first, second])).toBe("hola mundo");
  });

  test("returns an empty string for empty downloads", () => {
    expect(decodeDownloadChunks([])).toBe("");
  });
});
