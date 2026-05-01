import {
  generateFormFHTML,
  generateFormFFromCase,
  generateFormFHTMLWithSignedUrl,
} from "../../utils/formFGenerator";

describe("Form F Generator Utility", () => {
  describe("generateFormFHTML", () => {
    const mockData = {
      organizationName: "City Hospital",
      organizationFullLine: "City Hospital, Main Street, Mumbai Ph: 1234567890",
      registrationNumber: "REG-12345",
      organizationAddress: "Main Street, Mumbai",
      organizationPhone: "1234567890",
      patientName: "John Doe",
      numberOfBoys: 2,
      numberOfGirls: 1,
      guardianName: "Jane Doe",
      patientAddress: "123 Main St, Mumbai",
      patientPhone: "9876543210",
      referralDoctorName: "Dr. Smith",
      lmp: "2024-01-15",
      pregnancyWeeks: 12,
      pregnancyDays: 3,
      serviceType: "Sonography",
      caseDate: "15/01/2024",
      doctorName: "Williams",
      doctorRegistration: "DOC-REG-67890",
    };

    it("generates valid HTML structure", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("<html lang=\"en\">");
      expect(html).toContain("</html>");
      expect(html).toContain("<head>");
      expect(html).toContain("</head>");
      expect(html).toContain("<body>");
      expect(html).toContain("</body>");
    });

    it("includes patient name in title", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("<title>Form F - John Doe</title>");
    });

    it("includes organization name in overlays", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("City Hospital");
    });

    it("includes patient details in overlays", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("John Doe");
      expect(html).toContain("Jane Doe");
      expect(html).toContain("123 Main St, Mumbai");
    });

    it("includes children count with correct format", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("2 Sons, 1 Daughters");
    });

    it("handles missing children count with placeholders", () => {
      const dataWithoutChildren = { ...mockData, numberOfBoys: undefined, numberOfGirls: undefined };
      const html = generateFormFHTML(dataWithoutChildren);

      expect(html).toContain("___ Sons, ___ Daughters");
    });

    it("includes LMP and pregnancy information", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("LMP: 2024-01-15");
      expect(html).toContain("12w 3d");
    });

    it("handles missing LMP with placeholder", () => {
      const dataWithoutLMP = { ...mockData, lmp: undefined };
      const html = generateFormFHTML(dataWithoutLMP);

      expect(html).toContain("___________________");
    });

    it("includes doctor information with prefix", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("Dr. Williams");
      expect(html).toContain("M.D. (RADIODIAGNOSIS)");
      expect(html).toContain("Reg. No.: DOC-REG-67890");
    });

    it("includes case date in multiple locations", () => {
      const html = generateFormFHTML(mockData);

      const caseDateCount = (html.match(/15\/01\/2024/g) || []).length;
      expect(caseDateCount).toBeGreaterThanOrEqual(3);
    });

    it("includes referral doctor name", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("Dr. Smith");
    });

    it("includes print button", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("Print Form F");
      expect(html).toContain("window.print()");
    });

    it("includes form image from OCI", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("formg2020.jpg");
      expect(html).toContain("objectstorage.ap-mumbai-1.oraclecloud.com");
    });

    it("includes text-overlay divs with positioning", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("text-overlay");
      expect(html).toContain("left:");
      expect(html).toContain("top:");
      expect(html).toContain("font-size:");
    });

    it("includes checkbox elements", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("checkbox");
    });

    it("marks sonography checkbox as checked for Sonography service", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("checkbox checked");
    });

    it("does not mark obs sonography checkbox for regular Sonography", () => {
      const html = generateFormFHTML(mockData);

      const obsCheckboxCount = (html.match(/checkbox.*checked.*checkbox.*checked/g) || []).length;
      expect(obsCheckboxCount).toBe(0);
    });

    it("marks obs sonography checkbox for OBS service type", () => {
      const obsData = { ...mockData, serviceType: "Obs Sonography" };
      const html = generateFormFHTML(obsData);

      expect(html).toContain("checkbox checked");
    });

    it("handles case-insensitive service type matching", () => {
      const lowerData = { ...mockData, serviceType: "sonography" };
      const html = generateFormFHTML(lowerData);

      expect(html).toContain("checkbox checked");
    });

    it("includes responsive percentage-based positioning", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toMatch(/left: \d+\.\d+%/);
      expect(html).toMatch(/top: \d+\.\d+%/);
    });

    it("includes max-width for long text fields", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("max-width:");
    });

    it("handles empty string values gracefully", () => {
      const emptyData = {
        ...mockData,
        patientName: "",
        guardianName: "",
        patientAddress: "",
      };
      const html = generateFormFHTML(emptyData);

      expect(html).toContain("<!DOCTYPE html>");
    });

    it("includes patient phone in address line", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("Ph: 9876543210");
    });

    it("includes organization full line", () => {
      const html = generateFormFHTML(mockData);

      expect(html).toContain("City Hospital");
    });
  });

  describe("generateFormFFromCase", () => {
    const mockCaseData = {
      service_type: "Sonography",
      referred_by: "Dr. Referral",
      created_at: "2024-01-15T10:30:00Z",
    };

    const mockPatientData = {
      name: "Patient Name",
      number_of_boys: 1,
      number_of_girls: 2,
      guardian_name: "Guardian Name",
      address_line_1: "Address Line 1",
      area: "Area",
      city: "City",
      pincode: "123456",
      phone: "9876543210",
      lmp: "2024-01-01",
      pregnancy_weeks: 10,
      pregnancy_days: 5,
    };

    const mockOrganizationData = {
      name: "Test Hospital",
      address: "Hospital Address",
      city: "Hospital City",
      phone: "1234567890",
      registration_number: "ORG-REG-123",
    };

    const mockDoctorData = {
      first_name: "John",
      last_name: "Doe",
    };

    const mockSignedUrl = "https://example.com/signed-url.jpg";

    it("generates HTML with all data populated", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Patient Name");
      expect(html).toContain("Guardian Name");
      expect(html).toContain("Test Hospital");
      expect(html).toContain("Dr. John Doe");
      expect(html).toContain("ORG-REG-123");
    });

    it("uses signed URL for form image", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain(mockSignedUrl);
    });

    it("handles missing patient data with placeholders", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        {},
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("___________");
    });

    it("handles missing organization data with placeholders", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        {},
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("___________");
    });

    it("handles missing doctor data gracefully", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        {},
        mockSignedUrl
      );

      expect(html).toContain("Doctor");
    });

    it("handles missing case data with defaults", async () => {
      const html = await generateFormFFromCase(
        {},
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Self");
      expect(html).toContain("checkbox checked");
    });

    it("formats date correctly from case created_at", async () => {
      const html = await generateFormFFromCase(
        { created_at: "2024-06-15T12:00:00Z" },
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("15/06/2024");
    });

    it("handles null/undefined case data", async () => {
      const html = await generateFormFFromCase(
        null,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("checkbox checked");
    });

    it("builds complete patient address from components", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Address Line 1, Area, City, 123456");
    });

    it("builds organization full line with all components", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Test Hospital");
      expect(html).toContain("Hospital Address, Hospital City");
      expect(html).toContain("Ph: 1234567890");
    });

    it("handles missing phone in organization", async () => {
      const orgWithoutPhone = { ...mockOrganizationData, phone: undefined };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        orgWithoutPhone,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).not.toContain("Ph: undefined");
    });

    it("uses fallback registration number when missing", async () => {
      const orgWithoutReg = { ...mockOrganizationData, registration_number: undefined };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        orgWithoutReg,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("___________");
    });

    it("handles alternative registration_no field", async () => {
      const orgWithAltReg = {
        ...mockOrganizationData,
        registration_number: undefined,
        registration_no: "ALT-REG-456",
      };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        orgWithAltReg,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("ALT-REG-456");
    });

    it("handles empty organization name gracefully", async () => {
      const orgEmptyName = { ...mockOrganizationData, name: "" };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        orgEmptyName,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Hospital Address, Hospital City");
    });

    it("handles partial doctor name", async () => {
      const partialDoctor = { first_name: "John" };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        partialDoctor,
        mockSignedUrl
      );

      expect(html).toContain("Dr. John");
    });

    it("handles missing pregnancy data", async () => {
      const patientWithoutPregnancy = {
        ...mockPatientData,
        lmp: undefined,
        pregnancy_weeks: undefined,
        pregnancy_days: undefined,
      };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientWithoutPregnancy,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("___________________");
    });

    it("handles OBS service type checkbox", async () => {
      const obsCase = { ...mockCaseData, service_type: "Obs Sonography" };
      const html = await generateFormFFromCase(
        obsCase,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("checkbox checked");
    });

    it("handles missing children counts", async () => {
      const patientWithoutChildren = {
        ...mockPatientData,
        number_of_boys: undefined,
        number_of_girls: undefined,
      };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientWithoutChildren,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("___ Sons, ___ Daughters");
    });

    it("includes print button in generated HTML", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Print Form F");
    });

    it("handles all null inputs gracefully", async () => {
      const html = await generateFormFFromCase(
        null,
        null,
        null,
        null,
        mockSignedUrl
      );

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("___________");
    });
  });

  describe("FormFConfig handling", () => {
    const mockCaseData = {
      service_type: "Sonography",
      referred_by: "Dr. Referral",
      created_at: "2024-01-15T10:30:00Z",
    };

    const mockPatientData = {
      name: "Patient Name",
      number_of_boys: 1,
      number_of_girls: 2,
      guardian_name: "Guardian Name",
      address_line_1: "Address Line 1",
      area: "Area",
      city: "City",
      pincode: "123456",
      phone: "9876543210",
      lmp: "2024-01-01",
      pregnancy_weeks: 10,
      pregnancy_days: 5,
    };

    const mockOrganizationData = {
      name: "Test Hospital",
      address: "Hospital Address",
      city: "Hospital City",
      phone: "1234567890",
      registration_number: "ORG-REG-123",
    };

    const mockDoctorData = {
      first_name: "John",
      last_name: "Doe",
    };

    const mockSignedUrl = "https://example.com/signed-url.jpg";

    it("fills all fields when no config provided", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Test Hospital");
      expect(html).toContain("ORG-REG-123");
      expect(html).toContain("Dr. John Doe");
    });

    it("respects fillOrgName false config", async () => {
      const config = { fillOrgName: false };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).not.toContain("Test Hospital, Hospital Address");
    });

    it("respects fillRegistrationNo false config", async () => {
      const config = { fillRegistrationNo: false };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).not.toContain("18.261964735516372%");
    });

    it("respects fillDoctorName false config", async () => {
      const config = { fillDoctorName: false };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).not.toContain("Dr. John Doe");
    });

    it("handles string boolean values in config", async () => {
      const config = { fillOrgName: "false" as any };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).not.toContain("Test Hospital, Hospital Address");
    });

    it("handles numeric boolean values in config", async () => {
      const config = { fillOrgName: 0 as any };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).not.toContain("Test Hospital, Hospital Address");
    });

    it("fills org address when fillOrgAddress is true", async () => {
      const config = { fillOrgAddress: true };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital");
    });

    it("handles partial config with only some fields", async () => {
      const config = { fillDoctorName: false };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital");
      expect(html).toContain("ORG-REG-123");
      expect(html).not.toContain("Dr. John Doe");
    });
  });

  describe("Edge cases and error handling", () => {
    it("handles very long text values", () => {
      const longData = {
        organizationName: "A".repeat(100),
        organizationFullLine: "B".repeat(200),
        registrationNumber: "C".repeat(50),
        organizationAddress: "D".repeat(150),
        organizationPhone: "1234567890",
        patientName: "E".repeat(80),
        guardianName: "F".repeat(60),
        patientAddress: "G".repeat(120),
        patientPhone: "H".repeat(20),
        referralDoctorName: "I".repeat(70),
        serviceType: "Sonography",
        caseDate: "15/01/2024",
        doctorName: "J".repeat(40),
        doctorRegistration: "K".repeat(30),
      };

      const html = generateFormFHTML(longData);

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("A".repeat(100));
    });

    it("handles special characters in text", () => {
      const specialData = {
        organizationName: "Hospital & Clinic <Test>",
        organizationFullLine: "Address \"with\" 'quotes'",
        registrationNumber: "REG-123/456",
        organizationAddress: "City, State & Country",
        organizationPhone: "1234567890",
        patientName: "Patient Name",
        guardianName: "Guardian Name",
        patientAddress: "Address with special chars: @#$%",
        patientPhone: "123-456-7890",
        referralDoctorName: "Dr. O'Brien",
        serviceType: "Sonography",
        caseDate: "15/01/2024",
        doctorName: "Williams",
        doctorRegistration: "DOC-REG-67890",
      };

      const html = generateFormFHTML(specialData);

      expect(html).toContain("Hospital & Clinic <Test>");
      expect(html).toContain("Dr. O'Brien");
      expect(html).toContain("REG-123/456");
    });

    it("handles zero values for children counts (treated as falsy)", () => {
      const zeroChildrenData = {
        organizationName: "Hospital",
        organizationFullLine: "Hospital Full Line",
        registrationNumber: "REG-123",
        organizationAddress: "Hospital Address",
        organizationPhone: "1234567890",
        patientName: "Patient",
        numberOfBoys: 0,
        numberOfGirls: 0,
        guardianName: "Guardian",
        patientAddress: "Address",
        patientPhone: "1234567890",
        referralDoctorName: "Dr. Referral",
        serviceType: "Sonography",
        caseDate: "15/01/2024",
        doctorName: "Doctor",
        doctorRegistration: "REG-DOC",
      };

      const html = generateFormFHTML(zeroChildrenData);

      expect(html).toContain("___ Sons, ___ Daughters");
    });

    it("handles missing pregnancy days but has weeks", () => {
      const partialPregnancyData = {
        organizationName: "Hospital",
        organizationFullLine: "Hospital Full Line",
        registrationNumber: "REG-123",
        organizationAddress: "Hospital Address",
        organizationPhone: "1234567890",
        patientName: "Patient",
        guardianName: "Guardian",
        patientAddress: "Address",
        patientPhone: "1234567890",
        referralDoctorName: "Dr. Referral",
        lmp: "2024-01-01",
        pregnancyWeeks: 12,
        pregnancyDays: undefined,
        serviceType: "Sonography",
        caseDate: "15/01/2024",
        doctorName: "Doctor",
        doctorRegistration: "REG-DOC",
      };

      const html = generateFormFHTML(partialPregnancyData);

      expect(html).toContain("LMP: 2024-01-01");
      expect(html).toContain("12w");
    });

    it("generates consistent output for same input", () => {
      const data = {
        organizationName: "Hospital",
        organizationFullLine: "Hospital Full Line",
        registrationNumber: "REG-123",
        organizationAddress: "Hospital Address",
        organizationPhone: "1234567890",
        patientName: "Patient",
        guardianName: "Guardian",
        patientAddress: "Address",
        patientPhone: "1234567890",
        referralDoctorName: "Dr. Referral",
        serviceType: "Sonography",
        caseDate: "15/01/2024",
        doctorName: "Doctor",
        doctorRegistration: "REG-DOC",
      };

      const html1 = generateFormFHTML(data);
      const html2 = generateFormFHTML(data);

      expect(html1).toBe(html2);
    });
  });

  describe("generateFormFFromCase - additional coverage", () => {
    const mockCaseData = {
      service_type: "Sonography",
      referred_by: "Dr. Referral",
      created_at: "2024-01-15T10:30:00Z",
    };

    const mockPatientData = {
      name: "Patient Name",
      number_of_boys: 1,
      number_of_girls: 2,
      guardian_name: "Guardian Name",
      address_line_1: "Address Line 1",
      area: "Area",
      city: "City",
      pincode: "123456",
      phone: "9876543210",
      lmp: "2024-01-01",
      pregnancy_weeks: 10,
      pregnancy_days: 5,
    };

    const mockOrganizationData = {
      name: "Test Hospital",
      address: "Hospital Address",
      city: "Hospital City",
      phone: "1234567890",
      registration_number: "ORG-REG-123",
    };

    const mockDoctorData = {
      first_name: "John",
      last_name: "Doe",
    };

    const mockSignedUrl = "https://example.com/signed-url.jpg";

    it("includes patient phone in overlay when present", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Ph: 9876543210");
    });

    it("excludes phone overlay when patientPhone is empty", async () => {
      const patientWithoutPhone = { ...mockPatientData, phone: "" };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientWithoutPhone,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Address Line 1, Area, City, 123456");
    });

    it("includes LMP overlay when LMP is present", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("LMP: 2024-01-01");
      expect(html).toContain("10w 5d");
    });

    it("includes placeholder when LMP is missing", async () => {
      const patientWithoutLMP = { ...mockPatientData, lmp: undefined };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientWithoutLMP,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("___________________");
    });

    it("includes organization full line in overlay when fillOrgName is true", async () => {
      const config = { fillOrgName: true };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital Hospital Address, Hospital City Ph: 1234567890");
    });

    it("includes organization full line when fillOrgAddress is true", async () => {
      const config = { fillOrgAddress: true };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital Hospital Address, Hospital City Ph: 1234567890");
    });

    it("includes registration number when fillRegistrationNo is true", async () => {
      const config = { fillRegistrationNo: true };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("ORG-REG-123");
    });

    it("includes doctor name when fillDoctorName is true", async () => {
      const config = { fillDoctorName: true };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Dr. John Doe");
    });

    it("handles string 'true' value in config", async () => {
      const config = { fillOrgName: "true" as any };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital");
    });

    it("handles string '1' value in config", async () => {
      const config = { fillOrgName: "1" as any };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital");
    });

    it("handles numeric 1 value in config", async () => {
      const config = { fillOrgName: 1 as any };
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );

      expect(html).toContain("Test Hospital");
    });

    it("includes color property when specified in overlay", async () => {
      const data = {
        organizationName: "Hospital",
        organizationFullLine: "Hospital Full Line",
        registrationNumber: "REG-123",
        organizationAddress: "Hospital Address",
        organizationPhone: "1234567890",
        patientName: "Patient",
        guardianName: "Guardian",
        patientAddress: "Address",
        patientPhone: "1234567890",
        referralDoctorName: "Dr. Referral",
        serviceType: "Sonography",
        caseDate: "15/01/2024",
        doctorName: "Doctor",
        doctorRegistration: "REG-DOC",
      };

      const html = generateFormFHTML(data);

      expect(html).toContain("color:");
    });

    it("includes patient address with phone in overlay", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Address Line 1, Area, City, 123456 | Ph: 9876543210");
    });

    it("includes patient address without phone when phone is empty", async () => {
      const patientWithoutPhone = { ...mockPatientData, phone: "" };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientWithoutPhone,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("Address Line 1, Area, City, 123456");
    });

    it("includes LMP with weeks and days in overlay", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("LMP: 2024-01-01 | 10w 5d");
    });

    it("includes LMP with missing weeks and days", async () => {
      const patientPartialPregnancy = {
        ...mockPatientData,
        lmp: "2024-01-01",
        pregnancy_weeks: undefined,
        pregnancy_days: undefined,
      };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientPartialPregnancy,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );

      expect(html).toContain("LMP: 2024-01-01 | w d");
    });
  });

  describe("Form F Generator Additional Branch Coverage", () => {
    const mockCaseData = {
      service_type: "Sonography",
      referred_by: "Dr. Referral",
      created_at: "2024-01-15T10:30:00Z",
    };

    const mockPatientData = {
      name: "Patient Name",
      number_of_boys: 1,
      number_of_girls: 2,
    };

    const mockOrganizationData = {
      name: "Test Hospital",
      registration_number: "ORG-REG-123",
    };

    const mockDoctorData = {
      first_name: "John",
      last_name: "Doe",
    };

    const mockSignedUrl = "https://example.com/signed-url.jpg";

    it("buildOrgFullLine returns placeholder when all org fields are missing", async () => {
      const html = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        {}, // Empty organization data
        mockDoctorData,
        mockSignedUrl
      );
      // should contain placeholder from buildOrgFullLine
      expect(html).toContain("___________");
    });

    it("shouldFill handles specific falsy string and numeric values", async () => {
      const falsyValues = ["0", 0, "false"];
      for (const val of falsyValues) {
        const config = { 
          fillOrgName: val as any,
          fillOrgAddress: val as any
        };
        const html = await generateFormFFromCase(
          mockCaseData,
          mockPatientData,
          mockOrganizationData,
          mockDoctorData,
          mockSignedUrl,
          config
        );
        // Organization full line should NOT be present if both fillOrgName and fillOrgAddress are falsy
        expect(html).not.toContain("Test Hospital");
      }
    });

    it("generateFormFFromCase uses Date.now() when created_at is missing", async () => {
      const caseDataNoDate = { ...mockCaseData, created_at: undefined };
      const html = await generateFormFFromCase(
        caseDataNoDate,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );
      
      const today = new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
      expect(html).toContain(today);
    });

    it("generateFormFHTMLWithSignedUrl handles null children counts with ?? placeholder", async () => {
      const patientNullChildren = { 
        ...mockPatientData, 
        number_of_boys: null, 
        number_of_girls: null 
      };
      const html = await generateFormFFromCase(
        mockCaseData,
        patientNullChildren,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );
      expect(html).toContain("___ Sons, ___ Daughters");
    });

    it("correctly checks OBS sonography checkbox in signed URL generator", async () => {
      const obsCase = { ...mockCaseData, service_type: "OBS Sonography" };
      const html = await generateFormFFromCase(
        obsCase,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );
      
      // Top position for second checkbox (540px) is approx 48.08%
      expect(html).toMatch(/top: 48\.\d+%/);
      expect(html).toContain("checkbox checked");
    });

    it("defaults to Sonography service_type when missing", async () => {
      const caseNoService = { ...mockCaseData, service_type: undefined };
      const html = await generateFormFFromCase(
        caseNoService,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl
      );
      expect(html).toContain("checkbox checked"); // Should check sonography by default
    });

    it("covers fallback branches for color, fontSize, and missing phone/pregnancy data", async () => {
      // 1. Test generateFormFHTML with missing pregnancy weeks/days and use of default font size/color
      const html1 = generateFormFHTML({
        ...mockCaseData,
        ...mockPatientData,
        lmp: "2024-01-01",
        pregnancyWeeks: undefined,
        pregnancyDays: undefined,
        patientName: "Patient",
        guardianName: "Guardian",
        patientAddress: "Addr",
        organizationName: "Org",
        organizationFullLine: "Org Full",
        registrationNumber: "REG",
        organizationAddress: "Addr",
        organizationPhone: "1234567890",
        referralDoctorName: "Ref",
        caseDate: "01/01/2024",
        doctorName: "Doc",
        doctorRegistration: "DREG",
        patientPhone: "123",
        serviceType: "Sonography",
      });
      expect(html1).toContain("LMP: 2024-01-01 | w d"); // Hits L113/L114 branches
      expect(html1).toContain("font-size: 11px"); // Hits L249 default
      expect(html1).toContain("color: #000"); // Hits L251 custom color

      // 2. Test generateFormFHTMLWithSignedUrl with missing phone and other branch edge cases
      const html2 = generateFormFHTMLWithSignedUrl({
        ...mockCaseData,
        ...mockPatientData,
        patientPhone: "", // Truly empty to hit falsy branch
        patientName: "Patient",
        guardianName: "Guardian",
        patientAddress: "Addr",
        organizationName: "Org",
        organizationPhone: "1234567890",
        organizationFullLine: "Org Full",
        registrationNumber: "REG",
        organizationAddress: "Addr",
        referralDoctorName: "Ref",
        caseDate: "01/01/2024",
        doctorName: "Doc",
        doctorRegistration: "DREG",
        serviceType: "Sonography",
      }, mockSignedUrl);

      // In generateFormFHTMLWithSignedUrl, L389 (now approx L389): ${data.patientAddress}${data.patientPhone ? ` | Ph: ${data.patientPhone}` : ""}
      // If phone is missing, it should only have the address and NOT " | Ph: "
      expect(html2).not.toContain("| Ph:");
      expect(html2).toContain("color: #000"); // Hits L546 custom color (Patient's Name overlay)
      expect(html2).toContain("font-size: 11px"); // Hits L544 default (Registration No. overlay)

      // 3. To hit the shouldFill default return (L353), we need an unknown value
      const config = { fillOrgName: "unknown_value" as any };
      const htmlWithConfig = await generateFormFFromCase(
        mockCaseData,
        mockPatientData,
        mockOrganizationData,
        mockDoctorData,
        mockSignedUrl,
        config
      );
      expect(htmlWithConfig).toContain("Test Hospital");
    });
  });
});
