import { describe, expect, test } from "bun:test";
import { hasCaptchaIncorrectMessage, hasNoResultsMessage } from "./search.ts";

describe("hasCaptchaIncorrectMessage", () => {
  test("returns true when the portal reports captcha incorrecto", () => {
    expect(hasCaptchaIncorrectMessage("Error: captcha incorrecto")).toBe(true);
  });

  test("is case-insensitive", () => {
    expect(hasCaptchaIncorrectMessage("CAPTCHA INCORRECTO")).toBe(true);
  });

  test("returns false for unrelated messages", () => {
    expect(
      hasCaptchaIncorrectMessage(
        "No existen datos para los parámetros ingresados",
      ),
    ).toBe(false);
  });
});

describe("hasNoResultsMessage", () => {
  test("returns true for the portal's no-results message", () => {
    expect(
      hasNoResultsMessage("No existen datos para los parámetros ingresados"),
    ).toBe(true);
  });

  test("is case-insensitive", () => {
    expect(
      hasNoResultsMessage("NO EXISTEN DATOS PARA LOS PARÁMETROS INGRESADOS"),
    ).toBe(true);
  });

  test("returns false for unrelated messages", () => {
    expect(hasNoResultsMessage("captcha incorrecto")).toBe(false);
  });
});
