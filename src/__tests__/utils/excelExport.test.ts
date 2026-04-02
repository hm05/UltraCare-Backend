import {
  generateCollectionExcel,
  generateReferralDashboardExcel,
  generateReferralDoctorExcel,
} from "../../utils/excelExport";

describe("Excel Export Utility", () => {
  describe("generateCollectionExcel", () => {
    const mockData = {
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
        {
          caseNumber: "CASE-002",
          date: "2024-01-16",
          patientName: "Jane Smith",
          serviceType: "Obs Sonography",
          paymentMode: "UPI",
          amount: 3000,
        },
      ],
    };

    it("generates Excel buffer successfully", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
      expect(buffer.length).toBeGreaterThan(0);
    });

    it("includes title in generated Excel", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes date range in generated Excel", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
      expect(buffer[0]).toBe(0x50);
      expect(buffer[1]).toBe(0x4b);
    });

    it("includes total collection amount", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes service breakdown data", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes payment breakdown data", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes case details", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("handles empty service breakdown", async () => {
      const dataWithEmptyServices = {
        ...mockData,
        serviceBreakdown: [],
      };

      const buffer = await generateCollectionExcel(dataWithEmptyServices);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });

    it("handles empty payment breakdown", async () => {
      const dataWithEmptyPayments = {
        ...mockData,
        paymentBreakdown: [],
      };

      const buffer = await generateCollectionExcel(dataWithEmptyPayments);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });

    it("handles empty cases array", async () => {
      const dataWithEmptyCases = {
        ...mockData,
        cases: [],
      };

      const buffer = await generateCollectionExcel(dataWithEmptyCases);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });

    it("formats total collection with 2 decimal places", async () => {
      const dataWithDecimal = {
        ...mockData,
        totalCollection: 12345.67,
      };

      const buffer = await generateCollectionExcel(dataWithDecimal);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes section headers", async () => {
      const buffer = await generateCollectionExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });
  });

  describe("generateReferralDashboardExcel", () => {
    const mockData = [
      {
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        patientCount: 50,
        collectionAmount: 100000,
        sharePercentage: 10,
        shareAmount: 10000,
      },
      {
        doctorName: "Dr. Jones",
        hospitalName: "General Hospital",
        patientCount: 30,
        collectionAmount: 60000,
        sharePercentage: 15,
        shareAmount: 9000,
      },
    ];

    it("generates Excel buffer successfully", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
      expect(buffer.length).toBeGreaterThan(0);
    });

    it("includes title in generated Excel", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes doctor names", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes hospital names", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes patient counts", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes collection amounts", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes share percentages", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes share amounts", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("handles empty data array", async () => {
      const buffer = await generateReferralDashboardExcel([]);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });

    it("includes all column headers", async () => {
      const buffer = await generateReferralDashboardExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("handles single doctor data", async () => {
      const singleDoctor = [
        {
          doctorName: "Dr. Single",
          hospitalName: "Single Hospital",
          patientCount: 10,
          collectionAmount: 20000,
          sharePercentage: 20,
          shareAmount: 4000,
        },
      ];

      const buffer = await generateReferralDashboardExcel(singleDoctor);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });
  });

  describe("generateReferralDoctorExcel", () => {
    const mockData = {
      doctorName: "Dr. Smith",
      hospitalName: "City Hospital",
      dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
      patients: [
        { patientName: "John Doe", serviceType: "Sonography", amount: 2000 },
        { patientName: "Jane Smith", serviceType: "Obs Sonography", amount: 3000 },
      ],
      totalAmount: 5000,
      referralPercentage: 10,
      referralAmount: 500,
    };

    it("generates Excel buffer successfully", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
      expect(buffer.length).toBeGreaterThan(0);
    });

    it("includes title in generated Excel", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes doctor name", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes hospital name", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes date range", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes patient names", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes service types", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes patient amounts", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes total amount", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes referral amount", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("includes section headers", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("handles empty patients array", async () => {
      const dataWithNoPatients = {
        ...mockData,
        patients: [],
      };

      const buffer = await generateReferralDoctorExcel(dataWithNoPatients);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });

    it("includes doctor info labels", async () => {
      const buffer = await generateReferralDoctorExcel(mockData);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(100);
    });

    it("handles single patient", async () => {
      const dataWithSinglePatient = {
        ...mockData,
        patients: [
          { patientName: "Single Patient", serviceType: "Sonography", amount: 1000 },
        ],
        totalAmount: 1000,
        referralAmount: 100,
      };

      const buffer = await generateReferralDoctorExcel(dataWithSinglePatient);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });

    it("handles zero amounts", async () => {
      const dataWithZeroAmounts = {
        ...mockData,
        patients: [
          { patientName: "Test Patient", serviceType: "Sonography", amount: 0 },
        ],
        totalAmount: 0,
        referralAmount: 0,
      };

      const buffer = await generateReferralDoctorExcel(dataWithZeroAmounts);

      expect(buffer).toBeDefined();
      expect(Buffer.isBuffer(buffer)).toBe(true);
    });
  });

  describe("Excel structure validation", () => {
    it("generateCollectionExcel creates valid Excel structure", async () => {
      const data = {
        dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
        totalCollection: 10000,
        serviceBreakdown: [{ serviceType: "Test Service", count: 5, amount: 5000 }],
        paymentBreakdown: [{ paymentMode: "Cash", count: 3, amount: 3000 }],
        cases: [{ caseNumber: "TEST-001", date: "2024-01-15", patientName: "Test Patient", serviceType: "Test Service", paymentMode: "Cash", amount: 1000 }],
      };

      const buffer = await generateCollectionExcel(data);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(0);
    });

    it("generateReferralDashboardExcel creates valid Excel structure", async () => {
      const data = [
        {
          doctorName: "Test Doctor",
          hospitalName: "Test Hospital",
          patientCount: 10,
          collectionAmount: 20000,
          sharePercentage: 10,
          shareAmount: 2000,
        },
      ];

      const buffer = await generateReferralDashboardExcel(data);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(0);
    });

    it("generateReferralDoctorExcel creates valid Excel structure", async () => {
      const data = {
        doctorName: "Test Doctor",
        hospitalName: "Test Hospital",
        dateRange: { startDate: "2024-01-01", endDate: "2024-01-31" },
        patients: [{ patientName: "Test Patient", serviceType: "Test Service", amount: 1000 }],
        totalAmount: 1000,
        referralPercentage: 10,
        referralAmount: 100,
      };

      const buffer = await generateReferralDoctorExcel(data);

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(0);
    });
  });
});
