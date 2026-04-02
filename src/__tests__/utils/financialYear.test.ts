import { getCurrentFinancialYear, parseFinancialYear, getRecentFinancialYears, isValidDateRange } from "../../utils/financialYear";

describe("financialYear utilities", () => {
    describe("getCurrentFinancialYear", () => {
        it("starts a new FY when date is in April (month=3)", () => {
            const date = new Date(2024, 3, 10); // April 10, 2024
            const result = getCurrentFinancialYear(date);
            expect(result.startDate).toBe("2024-04-01");
            expect(result.endDate).toBe("2025-03-31");
            expect(result.label).toBe("FY 2024-25");
        });

        it("stays in previous FY when date is in January (month=0)", () => {
            const date = new Date(2024, 0, 10); // January 10, 2024
            const result = getCurrentFinancialYear(date);
            expect(result.startDate).toBe("2023-04-01");
            expect(result.endDate).toBe("2024-03-31");
            expect(result.label).toBe("FY 2023-24");
        });

        it("stays in previous FY when date is in March (month=2)", () => {
            const date = new Date(2024, 2, 10); // March 10, 2024
            const result = getCurrentFinancialYear(date);
            expect(result.startDate).toBe("2023-04-01");
            expect(result.endDate).toBe("2024-03-31");
            expect(result.label).toBe("FY 2023-24");
        });

        it("uses current date when called with no arguments", () => {
            const result = getCurrentFinancialYear();
            expect(result.startDate).toMatch(/^\d{4}-04-01$/);
            expect(result.endDate).toMatch(/^\d{4}-03-31$/);
            expect(result.label).toMatch(/^FY \d{4}-\d{2}$/);
        });
    });

    describe("parseFinancialYear", () => {
        it("parses '2024-25'", () => {
            const result = parseFinancialYear("2024-25");
            expect(result.startDate).toBe("2024-04-01");
            expect(result.endDate).toBe("2025-03-31");
            expect(result.label).toBe("FY 2024-25");
        });

        it("parses 'FY 2024-25' correctly by stripping prefix", () => {
            const result = parseFinancialYear("FY 2024-25");
            expect(result.startDate).toBe("2024-04-01");
            expect(result.label).toBe("FY 2024-25");
        });

        it("is case-insensitive for 'fy 2024-25'", () => {
            const result = parseFinancialYear("fy 2024-25");
            expect(result.label).toBe("FY 2024-25");
        });

        it("handles 4-digit end year like '2024-2025'", () => {
            const result = parseFinancialYear("2024-2025");
            expect(result.startDate).toBe("2024-04-01");
            expect(result.endDate).toBe("2025-03-31");
            expect(result.label).toBe("FY 2024-25");
        });

        it("throws when end year is not startYear + 1 ('2024-26')", () => {
            expect(() => parseFinancialYear("2024-26")).toThrow("Invalid financial year. End year must be start year + 1");
        });

        it("throws on invalid string ('not-valid')", () => {
            expect(() => parseFinancialYear("not-valid")).toThrow("Invalid financial year. End year must be start year + 1");
        });

        it("throws when only 1 part is provided ('2024')", () => {
            expect(() => parseFinancialYear("2024")).toThrow("Invalid financial year format.");
        });

        it("throws when 3 parts are provided ('2024-25-extra')", () => {
            expect(() => parseFinancialYear("2024-25-extra")).toThrow("Invalid financial year format.");
        });
    });

    describe("getRecentFinancialYears", () => {
        it("returns 5 years by default, most recent first", () => {
            const result = getRecentFinancialYears();
            expect(result).toHaveLength(5);
            const current = getCurrentFinancialYear();
            expect(result[0].label).toBe(current.label);
        });

        it("returns exactly 3 years strictly when count=3", () => {
            const result = getRecentFinancialYears(3);
            expect(result).toHaveLength(3);
        });

        it("includes the next financial year first when includeNext=true", () => {
            const result = getRecentFinancialYears(5, true);
            const current = getCurrentFinancialYear();
            const currentStartYear = parseInt(current.startDate.split("-")[0], 10);
            
            expect(result).toHaveLength(5);
            expect(result[0].startDate).toBe(`${currentStartYear + 1}-04-01`);
            expect(result[1].label).toBe(current.label);
        });
    });

    describe("isValidDateRange", () => {
        it("returns true for valid chronologically ordered range", () => {
            expect(isValidDateRange("2024-04-01", "2025-03-31")).toBe(true);
        });

        it("returns false if end is before start", () => {
            expect(isValidDateRange("2025-03-31", "2024-04-01")).toBe(false);
        });

        it("returns true if dates are exactly equal", () => {
            expect(isValidDateRange("2024-04-01", "2024-04-01")).toBe(true);
        });

        it("returns false for invalid string 'not-a-date'", () => {
            expect(isValidDateRange("not-a-date", "2025-03-31")).toBe(false);
        });

        it("returns false for empty date string", () => {
            expect(isValidDateRange("", "")).toBe(false);
        });
    });
});
