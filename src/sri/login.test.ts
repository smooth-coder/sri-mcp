import { describe, expect, test } from "bun:test";
import { CaptchaDetectedError, LoginError } from "../errors.ts";
import { shouldRetryLogin } from "./login.ts";

describe("shouldRetryLogin", () => {
  test("returns false for captcha and terminal login errors", () => {
    expect(shouldRetryLogin(new CaptchaDetectedError())).toBe(false);
    expect(shouldRetryLogin(new LoginError("fatal"))).toBe(false);
  });

  test("returns true for transient errors", () => {
    expect(shouldRetryLogin(new Error("timeout"))).toBe(true);
    expect(shouldRetryLogin("network hiccup")).toBe(true);
  });
});
