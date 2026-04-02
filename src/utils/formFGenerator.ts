/**
 * Form F Generator - Overlays patient data on Form F image
 *
 * This generates Form F by taking the blank form image and overlaying
 * patient data at specific coordinates, mimicking filling a physical form.
 * Supports organization-specific form image and configurable which fields to auto-fill.
 */

/** Which organisation/doctor fields to auto-fill on Form F (default all true) */
export interface FormFConfig {
  fillOrgName?: boolean;
  fillOrgAddress?: boolean;
  fillRegistrationNo?: boolean;
  fillDoctorName?: boolean;
  default_doctor_id?: string;
}

interface FormFData {
  // Organization (Section A: 1. Name & address, 2. Registration No.)
  organizationName: string;
  organizationFullLine: string; // Name, address, city, Ph: ...
  registrationNumber: string;
  organizationAddress: string;

  // Patient
  patientName: string;
  numberOfBoys?: number;
  numberOfGirls?: number;
  guardianName: string;
  patientAddress: string;
  patientPhone: string;

  // Referral
  referralDoctorName: string;

  // Pregnancy
  lmp?: string;
  pregnancyWeeks?: number;
  pregnancyDays?: number;

  // Service
  serviceType: string;
  caseDate: string;

  // Doctor (Section B: 9. Name of Doctor)
  doctorName: string;
  doctorRegistration: string;
}

interface TextOverlay {
  text: string;
  x: number;
  y: number;
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  maxWidth?: number;
}

// Base canvas used for converting absolute positions → responsive percentages.
// A4 at ~96dpi is ~794x1123px. We use this only for percent conversion so mapping stays stable.
const BASE_W = 794;
const BASE_H = 1123;

function pxToPctX(x: number) {
  return (x / BASE_W) * 100;
}
function pxToPctY(y: number) {
  return (y / BASE_H) * 100;
}
function pxToPctW(w: number) {
  return (w / BASE_W) * 100;
}

/**
 * Generate Form F HTML with image and text overlays
 * This creates an HTML page with the form image and absolutely positioned text
 */
export function generateFormFHTML(data: FormFData): string {
  // Text field positions (in pixels, relative to A4 at 96 DPI)
  // These coordinates need to be adjusted based on actual Form F image
  const overlays: TextOverlay[] = [
    // Section A - Line 1: Organization Name
    { text: data.organizationName, x: 350, y: 145 },
    
    // Section A - Line 2: Registration Number
    { text: data.registrationNumber, x: 250, y: 170, fontSize: 11, color: "#000" },
    
    // Section A - Line 3: Patient Name
    { text: data.patientName, x: 220, y: 195, fontSize: 11 },
    
    // Section A - Line 4: Number of children
    { 
      text: `${data.numberOfBoys || '___'} Sons, ${data.numberOfGirls || '___'} Daughters`, 
      x: 320, y: 220, fontSize: 11 
    },
    
    // Section A - Line 5: Guardian Name
    { text: data.guardianName, x: 380, y: 245, fontSize: 11 },
    
    // Section A - Line 6: Address with phone
    { 
      text: `${data.patientAddress} | Ph: ${data.patientPhone}`, 
      x: 380, y: 270, fontSize: 10, maxWidth: 400 
    },
    
    // Section A - Line 7: Referral Doctor
    { text: data.referralDoctorName, x: 450, y: 320, fontSize: 11 },
    
    // Section A - Line 8: LMP / Pregnancy
    { 
      text: data.lmp 
        ? `LMP: ${data.lmp} | ${data.pregnancyWeeks || ''}w ${data.pregnancyDays || ''}d`
        : '___________________', 
      x: 380, y: 395, fontSize: 11 
    },
    
    // Section B - Line 13: Date of procedure
    { text: data.caseDate, x: 320, y: 680, fontSize: 11 },
    
    // Bottom - Patient signature section
    { text: data.patientName, x: 150, y: 920, fontSize: 10 },
    { text: data.caseDate, x: 150, y: 940, fontSize: 9 },
    
    // Bottom - Doctor signature section
    { text: `Dr. ${data.doctorName}`, x: 550, y: 920, fontSize: 10 },
    { text: 'M.D. (RADIODIAGNOSIS)', x: 550, y: 940, fontSize: 9 },
    { text: `Reg. No.: ${data.doctorRegistration}`, x: 550, y: 955, fontSize: 9 },
    
    // Declaration section
    { text: data.doctorName, x: 100, y: 1020, fontSize: 10 },
    { text: data.patientName, x: 400, y: 1020, fontSize: 10 },
    { text: data.doctorRegistration, x: 150, y: 1055, fontSize: 9 },
    { text: data.caseDate, x: 150, y: 1070, fontSize: 9 },
    { text: `Dr. ${data.doctorName}`, x: 550, y: 1070, fontSize: 10 },
  ];

  // Check service type for checkbox
  const isSonography = data.serviceType.toLowerCase().includes('sonography');
  const isObsSonography = data.serviceType.toLowerCase().includes('obs');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Form F - ${data.patientName}</title>
  <style>
    @page {
      size: A4;
      margin: 0;
    }
    
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, sans-serif;
      background: #fff;
    }
    
    .form-container {
      position: relative;
      width: ${BASE_W}px;
      max-width: 100%;
      aspect-ratio: ${BASE_W} / ${BASE_H};
      margin: 0 auto;
      background: #fff;
    }
    
    .form-image {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
    }
    
    .text-overlay {
      position: absolute;
      font-family: Arial, sans-serif;
      color: #000;
      white-space: pre-wrap;
      pointer-events: none;
      line-height: 1.15;
    }
    
    .checkbox {
      position: absolute;
      width: 15px;
      height: 15px;
      border: 2px solid #000;
      background: #fff;
    }
    
    .checkbox.checked::after {
      content: '✓';
      position: absolute;
      top: -3px;
      left: 2px;
      font-size: 16px;
      font-weight: bold;
      color: #000;
    }
    
    .print-button {
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 24px;
      background: #007bff;
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      z-index: 1000;
    }
    
    .print-button:hover {
      background: #0056b3;
    }
    
    @media print {
      .print-button {
        display: none;
      }
      
      .form-container {
        page-break-after: avoid;
      }
    }
  </style>
</head>
<body>
  <button class="print-button" onclick="window.print()">🖨️ Print Form F</button>
  
  <div class="form-container">
    <!-- Form F Background Image -->
    <img src="https://objectstorage.ap-mumbai-1.oraclecloud.com/n/bmuzdalqtcix/b/UltraCare-assets/o/formg2020.jpg" alt="Form F" class="form-image" />
    
    <!-- Text Overlays -->
    ${overlays.map(overlay => `
      <div class="text-overlay" style="
        left: ${pxToPctX(overlay.x)}%;
        top: ${pxToPctY(overlay.y)}%;
        font-size: ${overlay.fontSize || 11}px;
        ${overlay.maxWidth ? `max-width: ${pxToPctW(overlay.maxWidth)}%;` : ''}
        ${overlay.color ? `color: ${overlay.color};` : ''}
      ">${overlay.text}</div>
    `).join('')}
    
    <!-- Checkboxes for service type (Section B, Line 11) -->
    <div class="checkbox ${isSonography && !isObsSonography ? 'checked' : ''}" 
         style="left: ${pxToPctX(180)}%; top: ${pxToPctY(640)}%;"></div>
    <div class="checkbox ${isObsSonography ? 'checked' : ''}" 
         style="left: ${pxToPctX(180)}%; top: ${pxToPctY(660)}%;"></div>
  </div>
</body>
</html>`;
}

/**
 * Build full "Name & Complete address" line for clinic (Form F Section A item 1)
 */
function buildOrgFullLine(organizationData: any): string {
  const name = organizationData.name || "";
  const address = [
    organizationData.address,
    organizationData.city,
  ]
    .filter(Boolean)
    .join(", ");
  const phone = organizationData.phone ? ` Ph: ${organizationData.phone}` : "";
  if (!name && !address && !phone) return "___________";
  return [name, address].filter(Boolean).join(" ") + phone;
}

/**
 * Generate Form F from case data with signed URL for form image
 */
export async function generateFormFFromCase(
  caseData: any,
  patientData: any,
  organizationData: any,
  doctorData: any,
  formImageSignedUrl: string,
  formFConfig?: FormFConfig
): Promise<string> {
  const regNo =
    organizationData?.registration_number ||
    organizationData?.registration_no ||
    "___________";

  const formData: FormFData = {
    organizationName: organizationData?.name || "___________",
    organizationFullLine: buildOrgFullLine(organizationData || {}),
    registrationNumber: regNo,
    organizationAddress: [
      organizationData?.address,
      organizationData?.city,
    ]
      .filter(Boolean)
      .join(", ") || "___________",

    patientName: patientData?.name || "___________",
    numberOfBoys: patientData?.number_of_boys,
    numberOfGirls: patientData?.number_of_girls,
    guardianName: patientData?.guardian_name || "___________",
    patientAddress: [
      patientData?.address_line_1,
      patientData?.area,
      patientData?.city,
      patientData?.pincode,
    ]
      .filter(Boolean)
      .join(", ") || "___________",
    patientPhone: patientData?.phone || "___________",

    referralDoctorName: caseData?.referred_by || "Self",

    lmp: patientData?.lmp,
    pregnancyWeeks: patientData?.pregnancy_weeks,
    pregnancyDays: patientData?.pregnancy_days,

    serviceType: caseData?.service_type || "Sonography",
    caseDate: new Date(caseData?.created_at || Date.now()).toLocaleDateString(
      "en-IN",
      { day: "2-digit", month: "2-digit", year: "numeric" }
    ),

    doctorName: `${doctorData?.first_name || ""} ${doctorData?.last_name || ""}`.trim() || "Doctor",
    doctorRegistration: regNo,
  };

  return generateFormFHTMLWithSignedUrl(formData, formImageSignedUrl, formFConfig);
}

/**
 * Default: all organisation/doctor fields are filled by system.
 * Be defensive: JSONB can sometimes round-trip booleans as strings via clients.
 */
function shouldFill(config: FormFConfig | undefined, key: keyof FormFConfig): boolean {
  if (!config) return true;

  const raw: any = (config as any)[key];
  if (raw === false || raw === 0 || raw === "0" || raw === "false") return false;
  if (raw === true || raw === 1 || raw === "1" || raw === "true") return true;

  // If key is missing/unknown, keep backward compatible default behavior
  return true;
}

/**
 * Generate Form F HTML with signed URL for form image.
 * formFConfig controls which organisation/doctor fields are auto-filled; patient/case fields are always filled.
 */
export function generateFormFHTMLWithSignedUrl(
  data: FormFData,
  formImageSignedUrl: string,
  formFConfig?: FormFConfig
): string {
  const fillOrg = shouldFill(formFConfig, "fillOrgName") || shouldFill(formFConfig, "fillOrgAddress");
  const fillRegNo = shouldFill(formFConfig, "fillRegistrationNo");
  const fillDoctor = shouldFill(formFConfig, "fillDoctorName");

  // Text field positions (in pixels, relative to A4 at 96 DPI) – tune to match your Form F image
  const overlays: TextOverlay[] = [
    // Section A - 1. Name & Complete address of the Genetic Clinic/Ultrasound Clinic/Imaging Centre
    ...(fillOrg ? [{ text: data.organizationFullLine, x: 130, y: 150, fontSize: 10, maxWidth: 380 }] : []),
    // Section A - 2. Registration No.
    ...(fillRegNo ? [{ text: data.registrationNumber, x: 145, y: 205 }] : []),

    // Section A - 3. Patient's Name
    { text: data.patientName, x: 135, y: 228, fontSize: 11, maxWidth: 260, color: "#000" },
    // Section A - 4. Total No of living Children
    {
      text: `${data.numberOfBoys ?? "___"} Sons, ${data.numberOfGirls ?? "___"} Daughters`,
      x: 330,
      y: 255,
      fontSize: 11,
    },
    // Section A - 5. Husband's/wife's/Father's/Mother's Name (Guardian)
    { text: data.guardianName, x: 165, y: 350, fontSize: 11, maxWidth: 260 },
    // Section A - 6. Full Postal Address of the patient with Contact no.
    {
      text: `${data.patientAddress}${data.patientPhone ? ` | Ph: ${data.patientPhone}` : ""}`,
      x: 460,
      y: 155,
      fontSize: 10,
      maxWidth: 300,
    },
    // Section A - 7(a). Referred by (Full name and address of Doctor(s)/Genetic Counseling Centre)
    { text: data.referralDoctorName, x: 460, y: 285, fontSize: 11, maxWidth: 300 },
    // Section A - 8. Last Menstrual Period or weeks of pregnancy
    {
      text: data.lmp
        ? `LMP: ${data.lmp} | ${data.pregnancyWeeks ?? ""}w ${data.pregnancyDays ?? ""}d`
        : "___________________",
      x: 460,
      y: 415,
      fontSize: 11,
    },

    // Section B - 9. Name of the Doctor performing the procedures
    ...(fillDoctor ? [{ text: `Dr. ${data.doctorName}`, x: 155, y: 455, fontSize: 11, maxWidth: 260 }] : []),
    // Section B - 13. Date on which Procedures carried out
    { text: data.caseDate, x: 155, y: 605, fontSize: 11 },

    // Bottom – Patient signature section
    { text: data.patientName, x: 120, y: 800, fontSize: 10 },
    { text: data.caseDate, x: 120, y: 820, fontSize: 9 },

    // Bottom – Doctor signature section (only if fillDoctorName)
    ...(fillDoctor
      ? [
          { text: `Dr. ${data.doctorName}`, x: 520, y: 800, fontSize: 10, maxWidth: 250 },
          { text: "M.D. (RADIODIAGNOSIS)", x: 520, y: 820, fontSize: 9 },
          { text: `Reg. No.: ${data.doctorRegistration}`, x: 520, y: 835, fontSize: 9 },
        ]
      : []),

    // Declaration section
    { text: data.patientName, x: 330, y: 935, fontSize: 10, maxWidth: 260 },
    ...(fillDoctor ? [{ text: data.doctorName, x: 90, y: 935, fontSize: 10, maxWidth: 220 }] : []),
    ...(fillRegNo ? [{ text: data.doctorRegistration, x: 130, y: 970, fontSize: 9 }] : []),
    { text: data.caseDate, x: 100, y: 1035, fontSize: 9 },
    ...(fillDoctor ? [{ text: `Dr. ${data.doctorName}`, x: 520, y: 1035, fontSize: 10, maxWidth: 250 }] : []),
  ].flat();

  // Check service type for checkbox
  const isSonography = data.serviceType.toLowerCase().includes('sonography');
  const isObsSonography = data.serviceType.toLowerCase().includes('obs');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Form F - ${data.patientName}</title>
  <style>
    @page {
      size: A4;
      margin: 0;
    }
    
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, sans-serif;
      background: #fff;
    }
    
    .form-container {
      position: relative;
      width: ${BASE_W}px;
      max-width: 100%;
      aspect-ratio: ${BASE_W} / ${BASE_H};
      margin: 0 auto;
      background: #fff;
    }
    
    .form-image {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
    }
    
    .text-overlay {
      position: absolute;
      font-family: Arial, sans-serif;
      color: #000;
      white-space: pre-wrap;
      pointer-events: none;
      line-height: 1.15;
    }
    
    .checkbox {
      position: absolute;
      width: 15px;
      height: 15px;
      border: 2px solid #000;
      background: #fff;
    }
    
    .checkbox.checked::after {
      content: '✓';
      position: absolute;
      top: -3px;
      left: 2px;
      font-size: 16px;
      font-weight: bold;
      color: #000;
    }
    
    .print-button {
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 24px;
      background: #007bff;
      color: #fff;
      border: none;
      border-radius: 6px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      z-index: 1000;
    }
    
    .print-button:hover {
      background: #0056b3;
    }
    
    @media print {
      .print-button {
        display: none;
      }
      
      .form-container {
        page-break-after: avoid;
      }
    }
  </style>
</head>
<body>
  <button class="print-button" onclick="window.print()">🖨️ Print Form F</button>
  
  <div class="form-container">
    <!-- Form F Background Image -->
    <img src="${formImageSignedUrl}" alt="Form F" class="form-image" />
    
    <!-- Text Overlays -->
    ${overlays.map(overlay => `
      <div class="text-overlay" style="
        left: ${pxToPctX(overlay.x)}%;
        top: ${pxToPctY(overlay.y)}%;
        font-size: ${overlay.fontSize || 11}px;
        ${overlay.maxWidth ? `max-width: ${pxToPctW(overlay.maxWidth)}%;` : ''}
        ${overlay.color ? `color: ${overlay.color};` : ''}
      ">${overlay.text}</div>
    `).join('')}
    
    <!-- Checkboxes for service type (Section B, Line 11) -->
    <div class="checkbox ${isSonography && !isObsSonography ? 'checked' : ''}" 
         style="left: ${pxToPctX(180)}%; top: ${pxToPctY(520)}%;"></div>
    <div class="checkbox ${isObsSonography ? 'checked' : ''}" 
         style="left: ${pxToPctX(180)}%; top: ${pxToPctY(540)}%;"></div>
  </div>
</body>
</html>`;
}
