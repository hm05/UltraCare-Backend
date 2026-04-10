import {
  generateHtml,
  currency,
  formatDate,
  formatDateTime,
  uppercase,
} from "../../utils/pdfExport";

// Mock data at root scope for all test blocks
const mockCollectionData = {
  dateRange: { startDate: "2024-01-01", endDate: "2024-01-31", label: "January 2024" },
  totalCollection: 50000,
  serviceBreakdown: [
    { serviceType: "Sonography", count: 10, amount: 20000 },
    { serviceType: "Obs Sonography", count: 5, amount: 15000 },
  ],
  paymentBreakdown: [
    { paymentMode: "Cash", count: 8, amount: 15000 },
    { paymentMode: "UPI", count: 7, amount: 20000 },
  ],
  cases: [
    {
      caseNumber: "CASE-001",
      date: "2024-01-15",
      patientName: "John Doe",
      serviceType: "Sonography",
      paymentMode: "Cash",
      amount: 2000,
    },
  ],
};

const mockReferralDoctorData = {
  doctorName: "Dr. Smith",
  hospitalName: "City Hospital",
  designation: "Senior Radiologist",
  referralPercentage: 10,
  dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
  patients: [
    {
      index: 1,
      caseNumber: "CASE-001",
      patientName: "John Doe",
      serviceType: "Sonography",
      date: "2024-01-15",
      amount: 2000,
    },
  ],
  totalAmount: 2000,
  referralAmount: 200,
};

const mockReferralDashboardData = {
  doctors: [
    {
      doctorName: "Dr. Smith",
      hospitalName: "City Hospital",
      patientCount: 10,
      collectionAmount: 20000,
      sharePercentage: 10,
      shareAmount: 2000,
    },
  ],
  dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
  totals: {
    totalPatients: 10,
    totalCollection: 20000,
    totalShare: 2000,
  },
};

const mockPatientReportData = {
  patient: {
    name: "John Doe",
    age: "45",
    address: "123 Main St, Mumbai",
    guardian_name: "Jane Doe",
    phone: "9876543210",
  },
  case: {
    id: "CASE-001",
    service_type: "Sonography",
  },
  report: {
    type: "Ultrasound Report",
    content: "Normal findings observed",
    description: "Routine checkup",
    image_url: "https://example.com/image.jpg",
    created_at: "2024-01-15T10:30:00Z",
  },
  allReports: [
    {
      type: "Previous Report",
      content: "Previous findings",
      description: "Follow-up",
      created_at: "2024-01-10T10:30:00Z",
    },
  ],
  documents: [
    {
      file_name: "document1.pdf",
      notes: "Important document",
      created_at: "2024-01-15T10:30:00Z",
    },
  ],
  doctor: {
    name: "Dr. Smith",
    email: "dr.smith@example.com",
  },
  organizationName: "UltraCare Diagnostics",
  generatedAt: "2024-01-15T11:00:00Z",
};

describe("PDF Export Utility", () => {
  describe("Helper Functions", () => {
    describe("currency", () => {
      it("formats amount with rupee symbol and 2 decimal places", () => {
        expect(currency(100)).toBe("₹100.00");
        expect(currency(100.5)).toBe("₹100.50");
        expect(currency(1234.567)).toBe("₹1234.57");
      });

      it("handles zero amount", () => {
        expect(currency(0)).toBe("₹0.00");
      });

      it("handles negative amounts", () => {
        expect(currency(-50)).toBe("₹-50.00");
      });
    });

    describe("formatDate", () => {
      it("formats ISO date string to Indian locale", () => {
        expect(formatDate("2024-01-15")).toContain("2024");
        expect(formatDate("2024-01-15T12:00:00Z")).toContain("2024");
      });

      it("handles invalid date strings gracefully", () => {
        expect(formatDate("invalid-date")).toBe("Invalid Date");
      });
    });

    describe("formatDateTime", () => {
      it("formats ISO datetime string with time", () => {
        const result = formatDateTime("2024-01-15T14:30:00Z");
        expect(result).toContain("2024");
        expect(result).toMatch(/\d{1,2}:\d{2}/);
      });

      it("handles invalid datetime strings", () => {
        expect(formatDateTime("invalid")).toBe("Invalid Date");
      });
    });

    describe("uppercase", () => {
      it("converts text to uppercase", () => {
        expect(uppercase("hello")).toBe("HELLO");
        expect(uppercase("Hello World")).toBe("HELLO WORLD");
      });

      it("handles empty string", () => {
        expect(uppercase("")).toBe("");
      });

      it("returns empty string for null/undefined", () => {
        expect(uppercase(null as any)).toBe("");
        expect(uppercase(undefined as any)).toBe("");
      });
    });
  });

  describe("generateHtml", () => {

    it("generates collection report HTML", () => {
      const html = generateHtml("collection-report.hbs", mockCollectionData);
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Collection Report");
      expect(html).toContain("₹50000.00");
      expect(html).toContain("SONOGRAPHY");
      expect(html).toContain("CASH");
      expect(html).toContain("CASE-001");
      expect(html).toContain("John Doe");
    });

    it("generates collection report modified HTML", () => {
      const html = generateHtml("collection-report-modified.hbs", mockCollectionData);
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Collection Report");
    });

    it("generates referral doctor report HTML", () => {
      const html = generateHtml("referral-doctor-report.hbs", mockReferralDoctorData);
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Referral Doctor Report");
      expect(html).toContain("Dr. Smith");
      expect(html).toContain("City Hospital");
      expect(html).toContain("10%");
    });

    it("generates referral dashboard HTML", () => {
      const html = generateHtml("referral-dashboard.hbs", mockReferralDashboardData);
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Referral Dashboard");
      expect(html).toContain("Dr. Smith");
      expect(html).toContain("20000");
    });

    it("generates patient report print HTML", () => {
      const html = generateHtml("patient-report-print.hbs", mockPatientReportData);
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Patient Diagnostic Report");
      expect(html).toContain("John Doe");
      expect(html).toContain("Sonography");
      expect(html).toContain("Dr. Smith");
    });

    it("throws error for unsupported template", () => {
      expect(() => {
        generateHtml("unsupported-template.hbs", {});
      }).toThrow("Template 'unsupported-template.hbs' is not supported.");
    });

    it("handles empty service breakdown in collection report", () => {
      const data = {
        ...mockCollectionData,
        serviceBreakdown: [],
      };
      const html = generateHtml("collection-report.hbs", data);
      expect(html).toContain("Service Type Breakdown");
      expect(html).toContain("₹50000.00");
    });

    it("handles empty payment breakdown in collection report", () => {
      const data = {
        ...mockCollectionData,
        paymentBreakdown: [],
      };
      const html = generateHtml("collection-report.hbs", data);
      expect(html).toContain("Payment Mode Breakdown");
    });

    it("handles empty cases in collection report", () => {
      const data = {
        ...mockCollectionData,
        cases: [],
      };
      const html = generateHtml("collection-report.hbs", data);
      expect(html).toContain("Detailed Case List");
    });

    it("handles empty patients in referral doctor report", () => {
      const data = {
        ...mockReferralDoctorData,
        patients: [],
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("No patients found for this period");
    });

    it("handles missing dateRange in referral doctor report", () => {
      const data = {
        ...mockReferralDoctorData,
        dateRange: null,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("Referral Doctor Report");
    });

    it("handles missing optional fields in referral doctor report", () => {
      const data = {
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        patients: [],
        totalAmount: 0,
        referralAmount: 0,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("Dr. Smith");
    });

    it("handles empty doctors in referral dashboard", () => {
      const data = {
        ...mockReferralDashboardData,
        doctors: [],
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("No referral doctors found");
    });

    it("handles missing totals in referral dashboard", () => {
      const data = {
        ...mockReferralDashboardData,
        totals: null,
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("Referral Dashboard");
    });

    it("handles missing dateRange in referral dashboard", () => {
      const data = {
        ...mockReferralDashboardData,
        dateRange: null,
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("Referral Dashboard");
    });

    it("handles missing optional fields in patient report", () => {
      const data = {
        patient: {
          name: "John Doe",
          age: "45",
          address: "123 Main St",
          guardian_name: "",
          phone: "",
        },
        case: {
          id: "CASE-001",
          service_type: "Sonography",
        },
        report: {
          type: "Ultrasound",
          content: "Normal",
          description: "",
          image_url: "",
          created_at: "2024-01-15T10:30:00Z",
        },
        allReports: [],
        documents: [],
        doctor: null,
        organizationName: "",
        generatedAt: "2024-01-15T11:00:00Z",
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("John Doe");
      expect(html).toContain("Normal");
    });

    it("handles missing allReports in patient report", () => {
      const data = {
        ...mockPatientReportData,
        allReports: null,
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("John Doe");
      expect(html).not.toContain("Additional Reports");
    });

    it("handles missing documents in patient report", () => {
      const data = {
        ...mockPatientReportData,
        documents: null,
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("John Doe");
      expect(html).not.toContain("Attached Documents");
    });

    it("handles missing doctor in patient report", () => {
      const data = {
        ...mockPatientReportData,
        doctor: null,
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("John Doe");
      expect(html).not.toContain("dr.smith@example.com");
    });

    it("escapes HTML to prevent XSS in collection report", () => {
      const maliciousData = {
        ...mockCollectionData,
        cases: [
          {
            ...mockCollectionData.cases[0],
            patientName: '<script>alert("xss")</script>',
          },
        ],
      };
      const html = generateHtml("collection-report.hbs", maliciousData);
      expect(html).not.toContain("<script>");
      expect(html).toContain("&lt;script&gt;");
    });

    it("escapes HTML in referral doctor report", () => {
      const maliciousData = {
        ...mockReferralDoctorData,
        doctorName: '<img src=x onerror=alert(1)>',
      };
      const html = generateHtml("referral-doctor-report.hbs", maliciousData);
      expect(html).not.toContain("<img src=x");
      expect(html).toContain("&lt;img");
    });

    it("escapes HTML in patient report", () => {
      const maliciousData = {
        ...mockPatientReportData,
        patient: {
          ...mockPatientReportData.patient,
          name: '<script>alert("xss")</script>',
        },
      };
      const html = generateHtml("patient-report-print.hbs", maliciousData);
      expect(html).not.toContain("<script>");
      expect(html).toContain("&lt;script&gt;");
    });

    it("handles very long text in collection report", () => {
      const longName = "A".repeat(1000);
      const data = {
        ...mockCollectionData,
        cases: [
          {
            ...mockCollectionData.cases[0],
            patientName: longName,
          },
        ],
      };
      const html = generateHtml("collection-report.hbs", data);
      expect(html).toContain(longName);
    });

    it("handles special characters in patient report", () => {
      const data = {
        ...mockPatientReportData,
        patient: {
          ...mockPatientReportData.patient,
          name: "John & Jane Doe <Test>",
          address: '123 "Main" St',
        },
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("John &amp; Jane Doe");
      expect(html).toContain('&quot;Main&quot;');
    });
  });

  describe("HTML structure validation", () => {
    it("collection report has valid HTML structure", () => {
      const html = generateHtml("collection-report.hbs", mockCollectionData);
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("<html lang=\"en\">");
      expect(html).toContain("<head>");
      expect(html).toContain("<title>");
      expect(html).toContain("<body>");
      expect(html).toContain("</html>");
    });

    it("patient report has print styles", () => {
      const html = generateHtml("patient-report-print.hbs", mockPatientReportData);
      expect(html).toContain("@media print");
      expect(html).toContain("font-family:");
    });

    it("referral dashboard has responsive design", () => {
      const html = generateHtml("referral-dashboard.hbs", mockReferralDashboardData);
      expect(html).toContain("border-collapse: collapse");
      expect(html).toContain("text-align: right");
    });
  });

  describe("Totals and calculations", () => {
    it("collection report displays correct total", () => {
      const data = {
        ...mockCollectionData,
        totalCollection: 123456.78,
      };
      const html = generateHtml("collection-report.hbs", data);
      expect(html).toContain("₹123456.78");
    });

    it("referral dashboard displays correct totals", () => {
      const data = {
        ...mockReferralDashboardData,
        totals: {
          totalPatients: 25,
          totalCollection: 50000,
          totalShare: 5000,
        },
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("25");
      expect(html).toContain("50000");
      expect(html).toContain("5000");
    });

    it("referral doctor report shows correct patient count", () => {
      const data = {
        ...mockReferralDoctorData,
        patients: [
          { index: 1, caseNumber: "CASE-001", patientName: "Patient 1", serviceType: "Sonography", date: "2024-01-15", amount: 1000 },
          { index: 2, caseNumber: "CASE-002", patientName: "Patient 2", serviceType: "Obs Sonography", date: "2024-01-16", amount: 1500 },
          { index: 3, caseNumber: "CASE-003", patientName: "Patient 3", serviceType: "Sonography", date: "2024-01-17", amount: 2000 },
        ],
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("Total Patients:</span> 3");
    });

    it("covers truthy branches for referral doctor report fields", () => {
      const data = {
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        designation: "Senior Radiologist",
        referralPercentage: 15,
        dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
        patients: [
          {
            index: 1,
            caseNumber: "CASE-001",
            patientName: "John Doe",
            serviceType: "Sonography",
            date: "2024-01-15",
            amount: 2000,
          },
        ],
        totalAmount: 2000,
        referralAmount: 300,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("Dr. Smith");
      expect(html).toContain("City Hospital");
      expect(html).toContain("Senior Radiologist");
      expect(html).toContain("15%");
    });

    it("covers truthy branches for referral dashboard totals", () => {
      const data = {
        doctors: [
          {
            doctorName: "Dr. Smith",
            hospitalName: "City Hospital",
            patientCount: 10,
            collectionAmount: 20000,
            sharePercentage: 10,
            shareAmount: 2000,
          },
        ],
        dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
        totals: {
          totalPatients: 10,
          totalCollection: 20000,
          totalShare: 2000,
        },
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("Total Patients:");
      expect(html).toContain("10");
      expect(html).toContain("20000");
      expect(html).toContain("2000");
    });

    it("covers truthy branches for patient report additional report description", () => {
      const data = {
        ...mockPatientReportData,
        allReports: [
          {
            type: "Previous Report",
            content: "Previous findings",
            description: "Follow-up notes",
            created_at: "2024-01-10T10:30:00Z",
          },
        ],
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("Follow-up notes");
    });

    it("covers truthy branches for patient report report description and image", () => {
      const data = {
        ...mockPatientReportData,
        report: {
          ...mockPatientReportData.report,
          description: "Important notes",
          image_url: "https://example.com/report.jpg",
        },
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("Important notes");
      expect(html).toContain("report.jpg");
    });

    it("covers fallback branches for referral doctor report with undefined fields", () => {
      const data = {
        doctorName: undefined,
        hospitalName: undefined,
        designation: undefined,
        referralPercentage: undefined,
        patients: [],
        totalAmount: undefined,
        referralAmount: undefined,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("Referral Doctor Report");
    });

    it("covers fallback branches for referral dashboard with undefined totals", () => {
      const data = {
        doctors: [],
        dateRange: undefined,
        totals: undefined,
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("Referral Dashboard");
      expect(html).toContain("No referral doctors found");
    });

    it("covers fallback branches for referral dashboard doctor fields", () => {
      const data = {
        doctors: [
          {
            doctorName: undefined,
            hospitalName: undefined,
            patientCount: undefined,
            collectionAmount: undefined,
            sharePercentage: undefined,
            shareAmount: undefined,
          },
        ],
        totals: {
          totalPatients: undefined,
          totalCollection: undefined,
          totalShare: undefined,
        },
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("Referral Dashboard");
    });

    it("covers fallback branches for patient report with empty optional fields", () => {
      const data = {
        patient: {
          name: "Test Patient",
          age: "30",
          address: "Test Address",
          guardian_name: "",
          phone: "",
        },
        case: {
          id: "CASE-TEST",
          service_type: "Sonography",
        },
        report: {
          type: "Test Report",
          content: "Test content",
          description: "",
          image_url: "",
          created_at: "2024-01-15T10:30:00Z",
        },
        allReports: [],
        documents: [],
        doctor: null,
        organizationName: "",
        generatedAt: "2024-01-15T11:00:00Z",
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("Test Patient");
      expect(html).toContain("Test Report");
    });

    it("covers fallback branches for patient report additional report without description", () => {
      const data = {
        ...mockPatientReportData,
        allReports: [
          {
            type: "Previous Report",
            content: "Previous findings",
            created_at: "2024-01-10T10:30:00Z",
          },
        ],
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("Previous Report");
    });

    it("covers fallback branches for patient report document without notes", () => {
      const data = {
        ...mockPatientReportData,
        documents: [
          {
            file_name: "test.pdf",
            notes: "",
            created_at: "2024-01-15T10:30:00Z",
          },
        ],
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("test.pdf");
    });

    it("covers patients default array branch when patients property is missing", () => {
      const data = {
        doctorName: "Dr. Test",
        hospitalName: "Test Hospital",
        totalAmount: 0,
        referralAmount: 0,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("No patients found for this period");
    });

    it("covers patient field fallback branches with empty string fields", () => {
      const data = {
        doctorName: "Dr. Test",
        hospitalName: "Test Hospital",
        patients: [
          {
            index: "",
            caseNumber: "",
            patientName: "",
            serviceType: "",
            date: "2024-01-15",
            amount: 0,
          },
        ],
        totalAmount: 0,
        referralAmount: 0,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("<td></td>");
      expect(html).toContain("₹0.00");
    });

    it("covers patient field fallback branches with undefined fields", () => {
      const data = {
        doctorName: "Dr. Test",
        hospitalName: "Test Hospital",
        patients: [
          {
            index: undefined,
            caseNumber: undefined,
            patientName: undefined,
            serviceType: undefined,
            date: "2024-01-15",
            amount: undefined,
          },
        ],
        totalAmount: undefined,
        referralAmount: undefined,
      };
      const html = generateHtml("referral-doctor-report.hbs", data);
      expect(html).toContain("<td></td>");
      expect(html).toContain("₹0.00");
    });

    it("covers dashboard doctor field fallback branches with undefined fields", () => {
      const data = {
        doctors: [
          {
            doctorName: undefined,
            hospitalName: undefined,
            patientCount: undefined,
            collectionAmount: undefined,
            sharePercentage: undefined,
            shareAmount: undefined,
          },
        ],
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("<td></td>");
      expect(html).toContain("₹0.00");
    });

    it("covers doctors default array branch when doctors property is missing", () => {
      const data = {
        dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
        totals: { totalPatients: 0, totalCollection: 0, totalShare: 0 },
      };
      const html = generateHtml("referral-dashboard.hbs", data);
      expect(html).toContain("No referral doctors found");
    });

    it("covers patient report document field fallback branches with empty string fields", () => {
      const data = {
        ...mockPatientReportData,
        documents: [
          {
            file_name: "",
            notes: "",
            created_at: "2024-01-15T10:30:00Z",
          },
        ],
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("Attached Documents");
    });

    it("covers patient report additional report field fallback branches with empty string fields", () => {
      const data = {
        ...mockPatientReportData,
        allReports: [
          {
            type: "",
            content: "",
            description: "",
            created_at: "2024-01-10T10:30:00Z",
          },
        ],
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("Additional Reports");
    });

    it("covers escapeHtml with null and undefined via patient report", () => {
      const data = {
        ...mockPatientReportData,
        patient: {
          ...mockPatientReportData.patient,
          name: null as any,
          guardian_name: undefined as any,
        },
        report: {
          ...mockPatientReportData.report,
          content: null as any,
        }
      };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).toContain("<div class=\"info-value\"></div>"); // Name is null
      expect(html).toContain("<div class=\"report-content\"></div>"); // Content is null
    });

    it("covers branch where organizationName is missing in patient report", () => {
      const data = { ...mockPatientReportData, organizationName: null };
      const html = generateHtml("patient-report-print.hbs", data);
      expect(html).not.toContain("<div class=\"org-name\">");
    });
  });
});
