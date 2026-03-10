/**
 * Form F Generator - Overlays patient data on Form F image
 * 
 * This generates Form F by taking the blank form image and overlaying
 * patient data at specific coordinates, mimicking filling a physical form.
 */

interface FormFData {
  // Organization
  organizationName: string;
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
  
  // Doctor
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

/**
 * Generate Form F HTML with image and text overlays
 * This creates an HTML page with the form image and absolutely positioned text
 */
export function generateFormFHTML(data: FormFData): string {
  // Text field positions (in pixels, relative to A4 at 96 DPI)
  // These coordinates need to be adjusted based on actual Form F image
  const overlays: TextOverlay[] = [
    // Section A - Line 1: Organization Name
    { text: data.organizationName, x: 350, y: 145, fontSize: 11 },
    
    // Section A - Line 2: Registration Number
    { text: data.registrationNumber, x: 250, y: 170, fontSize: 11 },
    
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
      width: 210mm;
      height: 297mm;
      margin: 0 auto;
      background: #fff;
    }
    
    .form-image {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    
    .text-overlay {
      position: absolute;
      font-family: Arial, sans-serif;
      color: #000;
      white-space: nowrap;
      pointer-events: none;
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
        left: ${overlay.x}px;
        top: ${overlay.y}px;
        font-size: ${overlay.fontSize || 11}px;
        ${overlay.maxWidth ? `max-width: ${overlay.maxWidth}px;` : ''}
        ${overlay.color ? `color: ${overlay.color};` : ''}
      ">${overlay.text}</div>
    `).join('')}
    
    <!-- Checkboxes for service type (Section B, Line 11) -->
    <div class="checkbox ${isSonography && !isObsSonography ? 'checked' : ''}" 
         style="left: 180px; top: 640px;"></div>
    <div class="checkbox ${isObsSonography ? 'checked' : ''}" 
         style="left: 180px; top: 660px;"></div>
  </div>
</body>
</html>`;
}

/**
 * Generate Form F from case data with signed URL for form image
 */
export async function generateFormFFromCase(
  caseData: any,
  patientData: any,
  organizationData: any,
  doctorData: any,
  formImageSignedUrl: string
): Promise<string> {
  const formData: FormFData = {
    // Organization
    organizationName: organizationData.name || 'UltraCare Diagnostics',
    registrationNumber: organizationData.registration_number || '___________',
    organizationAddress: [
      organizationData.address,
      organizationData.city
    ].filter(Boolean).join(', ') || '___________',
    
    // Patient
    patientName: patientData.name || '___________',
    numberOfBoys: patientData.number_of_boys,
    numberOfGirls: patientData.number_of_girls,
    guardianName: patientData.guardian_name || '___________',
    patientAddress: [
      patientData.address_line_1,
      patientData.area,
      patientData.city,
      patientData.pincode
    ].filter(Boolean).join(', ') || '___________',
    patientPhone: patientData.phone || '___________',
    
    // Referral
    referralDoctorName: caseData.referred_by || 'Self',
    
    // Pregnancy
    lmp: patientData.lmp,
    pregnancyWeeks: patientData.pregnancy_weeks,
    pregnancyDays: patientData.pregnancy_days,
    
    // Service
    serviceType: caseData.service_type || 'Sonography',
    caseDate: new Date(caseData.created_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }),
    
    // Doctor
    doctorName: `${doctorData.first_name || ''} ${doctorData.last_name || ''}`.trim() || 'Doctor',
    doctorRegistration: organizationData.registration_number || '___________',
  };
  
  return generateFormFHTMLWithSignedUrl(formData, formImageSignedUrl);
}

/**
 * Generate Form F HTML with signed URL for form image
 */
function generateFormFHTMLWithSignedUrl(data: FormFData, formImageSignedUrl: string): string {
  // Text field positions (in pixels, relative to A4 at 96 DPI)
  // These coordinates need to be adjusted based on actual Form F image
  const overlays: TextOverlay[] = [
    // Section A - Line 1: Organization Name
    { text: data.organizationName, x: 350, y: 145, fontSize: 11 },
    
    // Section A - Line 2: Registration Number
    { text: data.registrationNumber, x: 250, y: 170, fontSize: 11 },
    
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
      width: 210mm;
      height: 297mm;
      margin: 0 auto;
      background: #fff;
    }
    
    .form-image {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    
    .text-overlay {
      position: absolute;
      font-family: Arial, sans-serif;
      color: #000;
      white-space: nowrap;
      pointer-events: none;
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
        left: ${overlay.x}px;
        top: ${overlay.y}px;
        font-size: ${overlay.fontSize || 11}px;
        ${overlay.maxWidth ? `max-width: ${overlay.maxWidth}px;` : ''}
        ${overlay.color ? `color: ${overlay.color};` : ''}
      ">${overlay.text}</div>
    `).join('')}
    
    <!-- Checkboxes for service type (Section B, Line 11) -->
    <div class="checkbox ${isSonography && !isObsSonography ? 'checked' : ''}" 
         style="left: 180px; top: 640px;"></div>
    <div class="checkbox ${isObsSonography ? 'checked' : ''}" 
         style="left: 180px; top: 660px;"></div>
  </div>
</body>
</html>`;
}
