import {
  serviceTypeEnum,
  paymentModeEnum,
  createCaseSchema,
  logVisitSchema,
  createDocumentSchema,
  patientSearchQuerySchema,
  dailyCasesQuerySchema,
} from "../../schemas/case";

describe("case schemas", () => {
  describe("serviceTypeEnum", () => {
    it("accepts valid values", () => {
      expect(serviceTypeEnum.safeParse("Sonography").success).toBe(true);
      expect(serviceTypeEnum.safeParse("Obs. Sonography").success).toBe(true);
      expect(serviceTypeEnum.safeParse("C.T.").success).toBe(true);
      expect(serviceTypeEnum.safeParse("M.R.I.").success).toBe(true);
      expect(serviceTypeEnum.safeParse("X-Ray").success).toBe(true);
      expect(serviceTypeEnum.safeParse("N.A.").success).toBe(true);
    });

    it("rejects invalid values", () => {
      expect(serviceTypeEnum.safeParse("MRI").success).toBe(false);
      expect(serviceTypeEnum.safeParse("CT").success).toBe(false);
      expect(serviceTypeEnum.safeParse("xray").success).toBe(false);
    });
  });

  describe("paymentModeEnum", () => {
    it("accepts valid values", () => {
      expect(paymentModeEnum.safeParse("Cash").success).toBe(true);
      expect(paymentModeEnum.safeParse("UPI").success).toBe(true);
      expect(paymentModeEnum.safeParse("Card").success).toBe(true);
      expect(paymentModeEnum.safeParse("Cheque").success).toBe(true);
      expect(paymentModeEnum.safeParse("NEFT").success).toBe(true);
      expect(paymentModeEnum.safeParse("Other").success).toBe(true);
    });
  });

  describe("createCaseSchema", () => {
    it("passes with patientId + serviceType + paymentMode", () => {
      const result = createCaseSchema.safeParse({
        patientId: "123e4567-e89b-12d3-a456-426614174000",
        serviceType: "Sonography",
        paymentMode: "Cash",
      });

      expect(result.success).toBe(true);
    });

    it("passes with patient object instead of patientId", () => {
      const result = createCaseSchema.safeParse({
        patient: {
          name: "Jane Doe",
          sex: "Female",
          addressLine1: "Address Line 1",
          guardianName: "John Doe",
          phone: "9876543210",
        },
        serviceType: "X-Ray",
        paymentMode: "UPI",
      });

      expect(result.success).toBe(true);
    });

    it("fails when both patientId and patient are omitted", () => {
      const result = createCaseSchema.safeParse({
        serviceType: "C.T.",
        paymentMode: "Card",
      });

      expect(result.success).toBe(false);
    });

    it("amount is optional", () => {
      const result = createCaseSchema.safeParse({
        patientId: "123e4567-e89b-12d3-a456-426614174000",
        serviceType: "M.R.I.",
        paymentMode: "Cheque",
      });

      expect(result.success).toBe(true);
    });

    it("caseDate is optional", () => {
      const result = createCaseSchema.safeParse({
        patientId: "123e4567-e89b-12d3-a456-426614174000",
        serviceType: "N.A.",
        paymentMode: "NEFT",
      });

      expect(result.success).toBe(true);
    });
  });

  describe("logVisitSchema", () => {
    it("all fields are optional", () => {
      const result = logVisitSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("fails when notes exceed 2000 characters", () => {
      const result = logVisitSchema.safeParse({
        notes: "a".repeat(2001),
      });

      expect(result.success).toBe(false);
    });
  });

  describe("createDocumentSchema", () => {
    it("passes with valid fileUrl and fileName", () => {
      const result = createDocumentSchema.safeParse({
        fileUrl: "https://example.com/report.pdf",
        fileName: "report.pdf",
      });

      expect(result.success).toBe(true);
    });

    it("fails with invalid URL in fileUrl", () => {
      const result = createDocumentSchema.safeParse({
        fileUrl: "not-a-url",
        fileName: "report.pdf",
      });

      expect(result.success).toBe(false);
    });

    it("fails when fileName is empty", () => {
      const result = createDocumentSchema.safeParse({
        fileUrl: "https://example.com/report.pdf",
        fileName: "",
      });

      expect(result.success).toBe(false);
    });
  });

  describe("patientSearchQuerySchema", () => {
    it("passes with q only", () => {
      const result = patientSearchQuerySchema.safeParse({ q: "Jane" });
      expect(result.success).toBe(true);
    });

    it("passes with phone only", () => {
      const result = patientSearchQuerySchema.safeParse({ phone: "9876543210" });
      expect(result.success).toBe(true);
    });

    it("passes with caseNumber only", () => {
      const result = patientSearchQuerySchema.safeParse({ caseNumber: "CASE-001" });
      expect(result.success).toBe(true);
    });

    it("fails when q, phone, and caseNumber are all omitted", () => {
      const result = patientSearchQuerySchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe("dailyCasesQuerySchema", () => {
    it("passes with YYYY-MM-DD date", () => {
      const result = dailyCasesQuerySchema.safeParse({ date: "2024-03-15" });
      expect(result.success).toBe(true);
    });

    it("fails with DD-MM-YYYY date", () => {
      const result = dailyCasesQuerySchema.safeParse({ date: "15-03-2024" });
      expect(result.success).toBe(false);
    });

    it("passes with no date", () => {
      const result = dailyCasesQuerySchema.safeParse({});
      expect(result.success).toBe(true);
    });
  });
});
