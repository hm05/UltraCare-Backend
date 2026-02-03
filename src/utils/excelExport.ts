import ExcelJS from "exceljs";

/**
 * Generate Excel file for collection report
 */
export async function generateCollectionExcel(data: {
    dateRange: { startDate: string; endDate: string; label?: string };
    totalCollection: number;
    serviceBreakdown: Array<{ serviceType: string; count: number; amount: number }>;
    paymentBreakdown: Array<{ paymentMode: string; count: number; amount: number }>;
    cases: Array<{
        caseNumber: string;
        date: string;
        patientName: string;
        serviceType: string;
        paymentMode: string;
        amount: number;
    }>;
}): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Collection Report");

    // Title
    worksheet.mergeCells("A1:F1");
    const titleCell = worksheet.getCell("A1");
    titleCell.value = "Collection Report";
    titleCell.font = { size: 16, bold: true };
    titleCell.alignment = { horizontal: "center" };

    // Date Range
    worksheet.mergeCells("A2:F2");
    const dateCell = worksheet.getCell("A2");
    dateCell.value = `Period: ${data.dateRange.startDate} to ${data.dateRange.endDate}`;
    dateCell.alignment = { horizontal: "center" };

    // Total Collection
    worksheet.mergeCells("A3:F3");
    const totalCell = worksheet.getCell("A3");
    totalCell.value = `Total Collection: ₹${data.totalCollection.toFixed(2)}`;
    totalCell.font = { bold: true, size: 14 };
    totalCell.alignment = { horizontal: "center" };

    // Service Breakdown
    worksheet.addRow([]);
    worksheet.addRow(["Service Breakdown"]).font = { bold: true };
    worksheet.addRow(["Service Type", "Count", "Amount"]);

    data.serviceBreakdown.forEach((item) => {
        worksheet.addRow([item.serviceType, item.count, item.amount]);
    });

    // Payment Breakdown
    worksheet.addRow([]);
    worksheet.addRow(["Payment Breakdown"]).font = { bold: true };
    worksheet.addRow(["Payment Mode", "Count", "Amount"]);

    data.paymentBreakdown.forEach((item) => {
        worksheet.addRow([item.paymentMode, item.count, item.amount]);
    });

    // Case Details
    worksheet.addRow([]);
    worksheet.addRow(["Detailed Case List"]).font = { bold: true };
    const headerRow = worksheet.addRow([
        "Case Number",
        "Date",
        "Patient Name",
        "Service Type",
        "Payment Mode",
        "Amount",
    ]);

    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFD3D3D3" },
        };
    });

    data.cases.forEach((caseItem) => {
        // The original instruction provided an invalid code snippet here.
        // Assuming the intent was to correctly map the caseItem properties to the row.
        // The existing code already does this correctly based on the `data.cases` type definition.
        // If the `data.cases` structure has changed, the type definition for `data`
        // in `generateCollectionExcel` function signature should also be updated.
        worksheet.addRow([
            caseItem.caseNumber,
            caseItem.date,
            caseItem.patientName,
            caseItem.serviceType,
            caseItem.paymentMode,
            caseItem.amount,
        ]);
    });

    // Auto-fit columns
    worksheet.columns.forEach((column) => {
        if (column) {
            column.width = 15;
        }
    });

    return (await workbook.xlsx.writeBuffer()) as any;
}

/**
 * Generate Excel file for referral dashboard
 */
export async function generateReferralDashboardExcel(data: Array<{
    doctorName: string;
    hospitalName: string;
    patientCount: number;
    collectionAmount: number;
    sharePercentage: number;
    shareAmount: number;
}>): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Referral Dashboard");

    // Title
    worksheet.mergeCells("A1:F1");
    const titleCell = worksheet.getCell("A1");
    titleCell.value = "Referral Dashboard";
    titleCell.font = { size: 16, bold: true };
    titleCell.alignment = { horizontal: "center" };

    // Headers
    worksheet.addRow([]);
    const headerRow = worksheet.addRow([
        "Doctor Name",
        "Hospital Name",
        "Patient Number",
        "Collection Amount",
        "Share Percentage",
        "Share Amount",
    ]);

    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFD3D3D3" },
        };
    });

    // Data rows
    data.forEach((item) => {
        worksheet.addRow([
            item.doctorName,
            item.hospitalName,
            item.patientCount,
            item.collectionAmount,
            item.sharePercentage,
            item.shareAmount,
        ]);
    });

    // Auto-fit columns
    worksheet.columns.forEach((column) => {
        if (column) {
            column.width = 18;
        }
    });

    return (await workbook.xlsx.writeBuffer()) as any;
}

/**
 * Generate Excel file for individual referral doctor report
 */
export async function generateReferralDoctorExcel(data: {
    doctorName: string;
    hospitalName: string;
    dateRange: { startDate: string; endDate: string };
    patients: Array<{
        patientName: string;
        serviceType: string;
        amount: number;
    }>;
    totalAmount: number;
    referralPercentage: number;
    referralAmount: number;
}): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Referral Report");

    // Title
    worksheet.mergeCells("A1:C1");
    const titleCell = worksheet.getCell("A1");
    titleCell.value = "Referral Report";
    titleCell.font = { size: 16, bold: true };
    titleCell.alignment = { horizontal: "center" };

    // Doctor Info
    worksheet.addRow([]);
    worksheet.addRow(["Doctor Name:", data.doctorName]);
    worksheet.addRow(["Hospital Name:", data.hospitalName]);
    worksheet.addRow(["Period:", `${data.dateRange.startDate} to ${data.dateRange.endDate}`]);

    // Patient List
    worksheet.addRow([]);
    worksheet.addRow(["Patient List"]).font = { bold: true };
    const headerRow = worksheet.addRow(["Patient Name", "Service", "Amount"]);

    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFD3D3D3" },
        };
    });

    data.patients.forEach((patient) => {
        worksheet.addRow([patient.patientName, patient.serviceType, patient.amount]);
    });

    // Totals
    worksheet.addRow([]);
    worksheet.addRow(["Total Amount:", "", data.totalAmount]).font = { bold: true };
    worksheet.addRow(["Referral Amount:", "", data.referralAmount]).font = { bold: true };

    // Auto-fit columns
    worksheet.columns.forEach((column) => {
        if (column) {
            column.width = 20;
        }
    });

    return (await workbook.xlsx.writeBuffer()) as any;
}
