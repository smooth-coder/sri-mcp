import { describe, test, expect } from "bun:test";
import { expandPeriod } from "./dateRange.ts";
import { ValidationError } from "../errors.ts";

describe("expandPeriod", () => {
  describe("year + month", () => {
    test("returns a single SearchPeriod with full-month dateFrom/dateTo", () => {
      const result = expandPeriod(2026, 3);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2026,
        month: 3,
        dateFrom: "01/03/2026",
        dateTo: "31/03/2026",
      });
    });

    test("does not set day when day is absent", () => {
      const result = expandPeriod(2026, 3);
      expect(result[0]?.day).toBeUndefined();
    });

    test("computes correct dateTo for a 30-day month", () => {
      const result = expandPeriod(2026, 4);
      expect(result[0]?.dateFrom).toBe("01/04/2026");
      expect(result[0]?.dateTo).toBe("30/04/2026");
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

    test("first period is January full-month", () => {
      const result = expandPeriod(2026);
      expect(result[0]).toEqual({
        year: 2026,
        month: 1,
        dateFrom: "01/01/2026",
        dateTo: "31/01/2026",
      });
    });

    test("last period is December full-month", () => {
      const result = expandPeriod(2026);
      expect(result[11]).toEqual({
        year: 2026,
        month: 12,
        dateFrom: "01/12/2026",
        dateTo: "31/12/2026",
      });
    });

    test("February dateTo is 28 for a non-leap year", () => {
      const result = expandPeriod(2026);
      expect(result[1]?.dateFrom).toBe("01/02/2026");
      expect(result[1]?.dateTo).toBe("28/02/2026");
    });

    test("all periods share the same year", () => {
      const result = expandPeriod(2026);
      expect(result.every((p) => p.year === 2026)).toBe(true);
    });
  });

  describe("year + month + day", () => {
    test("returns a single SearchPeriod with day set and dateFrom == dateTo", () => {
      const result = expandPeriod(2026, 3, 15);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2026,
        month: 3,
        day: 15,
        dateFrom: "15/03/2026",
        dateTo: "15/03/2026",
      });
    });
  });

  describe("leap-year handling", () => {
    test("February has 29 days in a leap year (full month)", () => {
      const result = expandPeriod(2024, 2);
      expect(result[0]?.dateTo).toBe("29/02/2024");
    });

    test("February 29 is valid in a leap year", () => {
      const result = expandPeriod(2024, 2, 29);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        year: 2024,
        month: 2,
        day: 29,
        dateFrom: "29/02/2024",
        dateTo: "29/02/2024",
      });
    });

    test("February 29 is invalid in a non-leap year", () => {
      expect(() => expandPeriod(2026, 2, 29)).toThrow(ValidationError);
    });

    test("century year not divisible by 400 is NOT a leap year (2100)", () => {
      const result = expandPeriod(2100, 2);
      expect(result[0]?.dateTo).toBe("28/02/2100");
    });

    test("century year divisible by 400 IS a leap year (2000)", () => {
      const result = expandPeriod(2000, 2);
      expect(result[0]?.dateTo).toBe("29/02/2000");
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
