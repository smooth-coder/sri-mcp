import { describe, test, expect, afterEach } from "bun:test";
import { loadSriCredentials } from "./config.ts";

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
