import { describe, test, expect } from "bun:test";
import { expandPeriod } from "./date-range.ts";
import { ValidationError } from "../errors.ts";

describe("expandPeriod", () => {
  describe("year + month", () => {
    test("returns a single SearchPeriod for the full month", () => {
      const result = expandPeriod(2026, 3);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2026,
        month: 3,
      });
    });

    test("does not set day when day is absent", () => {
      const result = expandPeriod(2026, 3);
      expect(result[0]?.day).toBeUndefined();
    });

    test("April has 30 days", () => {
      const result = expandPeriod(2026, 4, 30);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2026,
        month: 4,
        day: 30,
      });
    });
  });

  describe("year only (no month)", () => {
    test("returns 12 SearchPeriods (Jan..Dec)", () => {
      const result = expandPeriod(2026);
      expect(result).toHaveLength(12);
      expect(result.map((p) => p.month)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      ]);
    });

    test("first period is January", () => {
      const result = expandPeriod(2026);
      expect(result[0]).toEqual({
        year: 2026,
        month: 1,
      });
    });

    test("last period is December", () => {
      const result = expandPeriod(2026);
      expect(result[11]).toEqual({
        year: 2026,
        month: 12,
      });
    });

    test("all periods share the same year", () => {
      const result = expandPeriod(2026);
      expect(result.every((p) => p.year === 2026)).toBe(true);
    });
  });

  describe("year + month + day", () => {
    test("returns a single SearchPeriod with day set", () => {
      const result = expandPeriod(2026, 3, 15);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2026,
        month: 3,
        day: 15,
      });
    });
  });

  describe("leap-year handling", () => {
    test("February has 29 days in a leap year", () => {
      // Feb 29 is valid (covered below); Feb 30 is not, even in a leap year.
      expect(() => expandPeriod(2024, 2, 30)).toThrow(ValidationError);
    });

    test("February 29 is valid in a leap year", () => {
      const result = expandPeriod(2024, 2, 29);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2024,
        month: 2,
        day: 29,
      });
    });

    test("February 29 is invalid in a non-leap year", () => {
      expect(() => expandPeriod(2026, 2, 29)).toThrow(ValidationError);
    });

    test("February has 28 days in a non-leap year", () => {
      const result = expandPeriod(2026, 2, 28);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2026,
        month: 2,
        day: 28,
      });
    });

    test("century year not divisible by 400 is NOT a leap year (2100)", () => {
      expect(() => expandPeriod(2100, 2, 29)).toThrow(ValidationError);
    });

    test("century year divisible by 400 IS a leap year (2000)", () => {
      const result = expandPeriod(2000, 2, 29);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2000,
        month: 2,
        day: 29,
      });
    });
  });

  describe("invalid month", () => {
    test("month < 1 throws ValidationError", () => {
      expect(() => expandPeriod(2026, 0)).toThrow(ValidationError);
    });

    test("month > 12 throws ValidationError", () => {
      expect(() => expandPeriod(2026, 13)).toThrow(ValidationError);
    });

    test("negative month throws ValidationError", () => {
      expect(() => expandPeriod(2026, -1)).toThrow(ValidationError);
    });
  });

  describe("invalid day", () => {
    test("day < 1 throws ValidationError", () => {
      expect(() => expandPeriod(2026, 3, 0)).toThrow(ValidationError);
    });

    test("day > 31 throws ValidationError", () => {
      expect(() => expandPeriod(2026, 3, 32)).toThrow(ValidationError);
    });

    test("day greater than days in month throws ValidationError (April 31)", () => {
      expect(() => expandPeriod(2026, 4, 31)).toThrow(ValidationError);
    });

    test("day 30 in February (non-leap) throws ValidationError", () => {
      expect(() => expandPeriod(2026, 2, 30)).toThrow(ValidationError);
    });

    test("thrown error carries VALIDATION_ERROR code", () => {
      try {
        expandPeriod(2026, 0);
        throw new Error("expected ValidationError");
      } catch (err) {
        expect(err).toBeInstanceOf(ValidationError);
        expect((err as ValidationError).code).toBe("VALIDATION_ERROR");
      }
    });
  });
});
