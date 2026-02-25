/**
 * Financial year utilities for UltraCare
 * Indian financial year: April 1 - March 31
 */

export interface FinancialYearPeriod {
    startDate: string; // YYYY-MM-DD
    endDate: string;   // YYYY-MM-DD
    label: string;     // e.g., "FY 2024-25"
}

/**
 * Get the current financial year period
 * @param referenceDate Optional reference date, defaults to today
 * @returns Financial year period with start date, end date, and label
 */
export function getCurrentFinancialYear(referenceDate?: Date): FinancialYearPeriod {
    const now = referenceDate ?? new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-indexed (0 = January)

    // If current month is January-March (0-2), FY started last calendar year
    // If current month is April-December (3-11), FY started this calendar year
    const fyStartYear = currentMonth < 3 ? currentYear - 1 : currentYear;
    const fyEndYear = fyStartYear + 1;

    const startDate = `${fyStartYear}-04-01`;
    const endDate = `${fyEndYear}-03-31`;
    const label = `FY ${fyStartYear}-${String(fyEndYear).slice(-2)}`;

    return { startDate, endDate, label };
}

/**
 * Parse a financial year string like "2024-25" or "FY 2024-25"
 * @param fyString Financial year string
 * @returns Financial year period
 */
export function parseFinancialYear(fyString: string): FinancialYearPeriod {
    // Remove "FY" prefix if present and trim
    const cleaned = fyString.replace(/^FY\s*/i, "").trim();

    // Expected format: "2024-25" or "2024-2025"
    const parts = cleaned.split("-");

    if (parts.length !== 2) {
        throw new Error("Invalid financial year format. Expected: '2024-25' or 'FY 2024-25'");
    }

    const startYear = parseInt(parts[0], 10);
    const endYearPart = parts[1];

    // If second part is 2 digits, assume it's a short year
    const endYear = endYearPart.length === 2
        ? parseInt(`${String(startYear).slice(0, 2)}${endYearPart}`, 10)
        : parseInt(endYearPart, 10);

    if (isNaN(startYear) || isNaN(endYear) || endYear !== startYear + 1) {
        throw new Error("Invalid financial year. End year must be start year + 1");
    }

    const startDate = `${startYear}-04-01`;
    const endDate = `${endYear}-03-31`;
    const label = `FY ${startYear}-${String(endYear).slice(-2)}`;

    return { startDate, endDate, label };
}

/**
 * Get a list of recent financial years
 * @param count Number of years to return, defaults to 5
 * @param includeNext Whether to include the next financial year, defaults to false
 * @returns Array of financial year periods
 */
export function getRecentFinancialYears(count: number = 5, includeNext: boolean = false): FinancialYearPeriod[] {
    const current = getCurrentFinancialYear();
    const currentStartYear = parseInt(current.startDate.split("-")[0], 10);

    const years: FinancialYearPeriod[] = [];
    const startOffset = includeNext ? 1 : 0;
    const endOffset = includeNext ? count - 1 : count;

    for (let i = startOffset; i >= -endOffset; i--) {
        const fyStartYear = currentStartYear + i;
        const fyEndYear = fyStartYear + 1;

        years.push({
            startDate: `${fyStartYear}-04-01`,
            endDate: `${fyEndYear}-03-31`,
            label: `FY ${fyStartYear}-${String(fyEndYear).slice(-2)}`,
        });
    }

    return years;
}

/**
 * Validate if a date range is valid
 * @param startDate Start date in YYYY-MM-DD format
 * @param endDate End date in YYYY-MM-DD format
 * @returns true if valid, false otherwise
 */
export function isValidDateRange(startDate: string, endDate: string): boolean {
    const start = new Date(startDate);
    const end = new Date(endDate);

    return !isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= end;
}
