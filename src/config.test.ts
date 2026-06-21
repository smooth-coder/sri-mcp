import { describe, test, expect, afterEach } from "bun:test";
import { loadSriCredentials, loadSriHeadless } from "./config.ts";

describe("loadSriCredentials", () => {
  const prevUser = process.env.SRI_USER;
  const prevPassword = process.env.SRI_PASSWORD;

  afterEach(() => {
    if (prevUser === undefined) delete process.env.SRI_USER;
    else process.env.SRI_USER = prevUser;
    if (prevPassword === undefined) delete process.env.SRI_PASSWORD;
    else process.env.SRI_PASSWORD = prevPassword;
  });

  test("returns { user, password } when both SRI_USER and SRI_PASSWORD are set", () => {
    process.env.SRI_USER = "1713325067001";
    process.env.SRI_PASSWORD = "s3cret";
    expect(loadSriCredentials()).toEqual({
      user: "1713325067001",
      password: "s3cret",
    });
  });

  test("returns undefined when SRI_USER is missing", () => {
    delete process.env.SRI_USER;
    process.env.SRI_PASSWORD = "s3cret";
    expect(loadSriCredentials()).toBeUndefined();
  });

  test("returns undefined when SRI_PASSWORD is missing", () => {
    process.env.SRI_USER = "1713325067001";
    delete process.env.SRI_PASSWORD;
    expect(loadSriCredentials()).toBeUndefined();
  });

  test("returns undefined when both are missing", () => {
    delete process.env.SRI_USER;
    delete process.env.SRI_PASSWORD;
    expect(loadSriCredentials()).toBeUndefined();
  });

  test("returns undefined when SRI_USER is an empty string", () => {
    process.env.SRI_USER = "";
    process.env.SRI_PASSWORD = "s3cret";
    expect(loadSriCredentials()).toBeUndefined();
  });

  test("returns undefined when SRI_PASSWORD is an empty string", () => {
    process.env.SRI_USER = "1713325067001";
    process.env.SRI_PASSWORD = "";
    expect(loadSriCredentials()).toBeUndefined();
  });
});

describe("loadSriHeadless", () => {
  const prevHeadless = process.env.SRI_HEADLESS;

  afterEach(() => {
    if (prevHeadless === undefined) delete process.env.SRI_HEADLESS;
    else process.env.SRI_HEADLESS = prevHeadless;
  });

  test("defaults to false when SRI_HEADLESS is missing", () => {
    delete process.env.SRI_HEADLESS;
    expect(loadSriHeadless()).toBe(false);
  });

  test("defaults to false when SRI_HEADLESS is empty", () => {
    process.env.SRI_HEADLESS = "";
    expect(loadSriHeadless()).toBe(false);
  });

  test("returns true for truthy values", () => {
    for (const value of ["1", "true", "TRUE", " yes ", "on"]) {
      process.env.SRI_HEADLESS = value;
      expect(loadSriHeadless()).toBe(true);
    }
  });

  test("returns false for falsy or unknown values", () => {
    for (const value of ["0", "false", "no", "off", "maybe"]) {
      process.env.SRI_HEADLESS = value;
      expect(loadSriHeadless()).toBe(false);
    }
  });
});
