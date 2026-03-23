// Simple template functions for PDF/HTML exports (Cloudflare Workers compatible)

/**
 * Generate HTML from template and data
 */
export function generateHtml(templateName: string, data: any): string {
    switch (templateName) {
        case "patient-report-print.hbs":
            return generatePatientReportPrintHtml(data);
        case "collection-report.hbs":
            return generateCollectionReportHtml(data);
        case "collection-report-modified.hbs":
            return generateCollectionReportModifiedHtml(data);
        case "referral-doctor-report.hbs":
            return generateReferralDoctorReportHtml(data);
        case "referral-dashboard.hbs":
            return generateReferralDashboardHtml(data);
        default:
            throw new Error(`Template '${templateName}' is not supported.`);
    }
}

/**
 * Helper to format currency
 */
export function currency(amount: number): string {
    return `₹${amount.toFixed(2)}`;
}

/**
 * Helper to format date
 */
export function formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

/**
 * Helper to format datetime
 */
export function formatDateTime(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

/**
 * Helper to uppercase text
 */
export function uppercase(text: string): string {
    return text ? text.toUpperCase() : "";
}

/**
 * Generate collection report HTML
 */
function generateCollectionReportHtml(data: any): string {
    const escapeHtml = (text: string) => {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const { dateRange, totalCollection, serviceBreakdown, paymentBreakdown, cases } = data;

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <title>Collection Report</title>
    <style>
        body {
            font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
                sans-serif;
            margin: 24px;
            color: #111827;
        }

        h1,
        h2 {
            margin: 0 0 12px;
        }

        .header {
            text-align: center;
            margin-bottom: 32px;
            padding-bottom: 16px;
            border-bottom: 2px solid #e5e7eb;
        }

        .period {
            font-size: 14px;
            color: #6b7280;
            margin: 8px 0;
        }

        .total-collection {
            font-size: 24px;
            font-weight: 700;
            color: #059669;
            margin: 16px 0;
        }

        .section {
            margin: 32px 0;
        }

        .breakdown-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 24px;
            margin: 20px 0;
        }

        .breakdown-card {
            border: 1px solid #e5e7eb;
            padding: 16px;
            border-radius: 8px;
        }

        .breakdown-card h3 {
            margin: 0 0 12px;
            font-size: 16px;
            color: #374151;
        }

        .breakdown-item {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #f3f4f6;
        }

        .breakdown-item:last-child {
            border-bottom: none;
        }

        table {
            border-collapse: collapse;
            width: 100%;
            margin: 20px 0;
            font-size: 14px;
        }

        th {
            background-color: #f3f4f6;
            padding: 10px;
            text-align: left;
            font-weight: 600;
            border: 1px solid #d1d5db;
        }

        td {
            padding: 8px 10px;
            border: 1px solid #e5e7eb;
        }

        .number {
            text-align: right;
        }
    </style>
</head>

<body>
    <div class="header">
        <h1>Collection Report</h1>
        <div class="period">
            Period: ${escapeHtml(formatDate(dateRange.startDate))} to ${escapeHtml(formatDate(dateRange.endDate))}
        </div>
        <div class="total-collection">
            Total Collection: ${escapeHtml(currency(totalCollection))}
        </div>
    </div>

    <div class="section">
        <h2>Summary</h2>
        <div class="breakdown-grid">
            <div class="breakdown-card">
                <h3>Service Type Breakdown</h3>
                ${serviceBreakdown.map((item: any) => `
                <div class="breakdown-item">
                    <span>${escapeHtml(uppercase(item.serviceType))} (${item.count})</span>
                    <span>${escapeHtml(currency(item.amount))}</span>
                </div>
                `).join('')}
            </div>

            <div class="breakdown-card">
                <h3>Payment Mode Breakdown</h3>
                ${paymentBreakdown.map((item: any) => `
                <div class="breakdown-item">
                    <span>${escapeHtml(uppercase(item.paymentMode))} (${item.count})</span>
                    <span>${escapeHtml(currency(item.amount))}</span>
                </div>
                `).join('')}
            </div>
        </div>
    </div>

    <div class="section">
        <h2>Detailed Case List</h2>
        <table>
            <thead>
                <tr>
                    <th>Case Number</th>
                    <th>Date</th>
                    <th>Patient Name</th>
                    <th>Service</th>
                    <th>Payment Mode</th>
                    <th class="number">Amount</th>
                </tr>
            </thead>
            <tbody>
                ${cases.map((caseItem: any) => `
                <tr>
                    <td>${escapeHtml(caseItem.caseNumber)}</td>
                    <td>${escapeHtml(formatDate(caseItem.date))}</td>
                    <td>${escapeHtml(caseItem.patientName)}</td>
                    <td>${escapeHtml(uppercase(caseItem.serviceType))}</td>
                    <td>${escapeHtml(uppercase(caseItem.paymentMode))}</td>
                    <td class="number">${escapeHtml(currency(caseItem.amount))}</td>
                </tr>
                `).join('')}
            </tbody>
        </table>
    </div>
    <div
        style="margin-top:32px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        <strong>Powered by UltraCare</strong>
    </div>
</body>

</html>`;
}

/**
 * Generate collection report modified HTML (stub implementation)
 */
function generateCollectionReportModifiedHtml(data: any): string {
    // For now, reuse the regular collection report template
    return generateCollectionReportHtml(data);
}

/**
 * Generate referral doctor report HTML (stub implementation)
 */
function generateReferralDoctorReportHtml(data: any): string {
    const escapeHtml = (text: string) => {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const { doctorName, hospitalName, designation, referralPercentage, dateRange, patients = [], totalAmount, referralAmount } = data;

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <title>Referral Doctor Report</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 24px; }
        h1 { text-align: center; margin-bottom: 32px; }
        .doctor-info { margin: 20px 0; padding: 15px; background: #f9f9f9; border-radius: 5px; }
        .info-row { margin: 8px 0; }
        .label { font-weight: bold; display: inline-block; width: 120px; }
        .summary { margin: 20px 0; padding: 15px; background: #e8f5e8; border-radius: 5px; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        th, td { padding: 10px; border: 1px solid #ddd; text-align: left; }
        th { background-color: #f5f5f5; }
        .number { text-align: right; }
        .date-range { text-align: center; color: #666; margin-bottom: 20px; }
    </style>
</head>
<body>
    <h1>Referral Doctor Report</h1>
    
    ${dateRange ? `<div class="date-range">Period: ${escapeHtml(formatDate(dateRange.startDate))} to ${escapeHtml(formatDate(dateRange.endDate))}</div>` : ''}
    
    <div class="doctor-info">
        <div class="info-row">
            <span class="label">Doctor Name:</span> ${escapeHtml(doctorName || '')}
        </div>
        <div class="info-row">
            <span class="label">Hospital:</span> ${escapeHtml(hospitalName || '')}
        </div>
        <div class="info-row">
            <span class="label">Designation:</span> ${escapeHtml(designation || '')}
        </div>
        <div class="info-row">
            <span class="label">Referral %:</span> ${referralPercentage || 0}%
        </div>
    </div>
    
    <div class="summary">
        <div class="info-row">
            <span class="label">Total Patients:</span> ${patients.length}
        </div>
        <div class="info-row">
            <span class="label">Total Amount:</span> ${escapeHtml(currency(totalAmount || 0))}
        </div>
        <div class="info-row">
            <span class="label">Referral Amount:</span> ${escapeHtml(currency(referralAmount || 0))}
        </div>
    </div>
    
    <table>
        <thead>
            <tr>
                <th>#</th>
                <th>Case Number</th>
                <th>Patient Name</th>
                <th>Service Type</th>
                <th>Date</th>
                <th class="number">Amount</th>
            </tr>
        </thead>
        <tbody>
            ${patients.length > 0 ? patients.map((patient: any) => `
                <tr>
                    <td>${patient.index || ''}</td>
                    <td>${escapeHtml(patient.caseNumber || '')}</td>
                    <td>${escapeHtml(patient.patientName || '')}</td>
                    <td>${escapeHtml(patient.serviceType || '')}</td>
                    <td>${escapeHtml(formatDate(patient.date))}</td>
                    <td class="number">${escapeHtml(currency(patient.amount || 0))}</td>
                </tr>
            `).join('') : `
                <tr>
                    <td colspan="6" style="text-align: center; color: #666;">No patients found for this period</td>
                </tr>
            `}
        </tbody>
    </table>
    
    <div style="margin-top: 30px; text-align: center; color: #666; font-size: 12px;">
        Generated on ${escapeHtml(formatDateTime(new Date().toISOString()))} | Powered by UltraCare
    </div>
</body>
</html>`;
}

/**
 * Generate referral dashboard HTML (stub implementation)
 */
function generateReferralDashboardHtml(data: any): string {
    const escapeHtml = (text: string) => {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const { doctors = [], dateRange, totals } = data;

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <title>Referral Dashboard</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 24px; }
        h1 { text-align: center; margin-bottom: 32px; }
        .date-range { text-align: center; color: #666; margin-bottom: 20px; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        th, td { padding: 12px; border: 1px solid #ddd; text-align: left; }
        th { background-color: #f5f5f5; }
        .number { text-align: right; }
        .summary { margin: 20px 0; padding: 15px; background: #f9f9f9; border-radius: 5px; }
        .summary-item { display: inline-block; margin: 10px 20px 10px 0; }
        .summary-label { font-weight: bold; }
    </style>
</head>
<body>
    <h1>Referral Dashboard</h1>
    ${dateRange ? `<div class="date-range">Period: ${escapeHtml(formatDate(dateRange.startDate))} to ${escapeHtml(formatDate(dateRange.endDate))}</div>` : ''}
    
    ${totals ? `
        <div class="summary">
            <div class="summary-item">
                <span class="summary-label">Total Patients:</span> ${totals.totalPatients || 0}
            </div>
            <div class="summary-item">
                <span class="summary-label">Total Collection:</span> ${escapeHtml(currency(totals.totalCollection || 0))}
            </div>
            <div class="summary-item">
                <span class="summary-label">Total Share:</span> ${escapeHtml(currency(totals.totalShare || 0))}
            </div>
        </div>
    ` : ''}
    
    <table>
        <thead>
            <tr>
                <th>Doctor Name</th>
                <th>Hospital</th>
                <th>Patients</th>
                <th>Collection</th>
                <th>Share %</th>
                <th>Share Amount</th>
            </tr>
        </thead>
        <tbody>
            ${doctors.length > 0 ? doctors.map((doctor: any) => `
                <tr>
                    <td>${escapeHtml(doctor.doctorName || '')}</td>
                    <td>${escapeHtml(doctor.hospitalName || '')}</td>
                    <td class="number">${doctor.patientCount || 0}</td>
                    <td class="number">${escapeHtml(currency(doctor.collectionAmount || 0))}</td>
                    <td class="number">${doctor.sharePercentage || 0}%</td>
                    <td class="number">${escapeHtml(currency(doctor.shareAmount || 0))}</td>
                </tr>
            `).join('') : `
                <tr>
                    <td colspan="6" style="text-align: center; color: #666;">No referral doctors found</td>
                </tr>
            `}
        </tbody>
    </table>
    
    <div style="margin-top: 30px; text-align: center; color: #666; font-size: 12px;">
        Generated on ${escapeHtml(formatDateTime(new Date().toISOString()))} | Powered by UltraCare
    </div>
</body>
</html>`;
}

/**
 * Generate patient report print HTML
 */
function generatePatientReportPrintHtml(data: any): string {
    const escapeHtml = (text: string) => {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const { patient, case: caseData, report, allReports, documents, doctor, organizationName, generatedAt } = data;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Patient Report — ${escapeHtml(patient.name)}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 20px;
      color: #000;
      line-height: 1.5;
      background: #fff;
    }
    .header {
      text-align: center;
      margin-bottom: 30px;
      border-bottom: 2px solid #000;
      padding-bottom: 20px;
    }
    .org-name {
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 8px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 24px;
      font-weight: 700;
      color: #000;
    }
    .meta {
      font-size: 14px;
      color: #666;
      margin: 4px 0;
    }
    .section {
      margin: 30px 0;
    }
    h2 {
      margin: 20px 0 12px;
      font-size: 18px;
      color: #000;
      border-bottom: 1px solid #000;
      padding-bottom: 6px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 20px;
    }
    .info-block {
      border: 1px solid #000;
      padding: 15px;
    }
    .info-label {
      font-weight: 700;
      margin-bottom: 4px;
      font-size: 14px;
    }
    .info-value {
      font-size: 15px;
    }
    .report-content {
      border: 1px solid #000;
      padding: 20px;
      margin: 20px 0;
      white-space: pre-wrap;
      font-family: 'Courier New', monospace;
      background: #f9f9f9;
    }
    .report-image {
      max-width: 100%;
      height: auto;
      margin: 15px 0;
      border: 1px solid #ddd;
    }
    .footer {
      margin-top: 50px;
      padding-top: 20px;
      border-top: 1px dashed #000;
      text-align: right;
    }
    @media print {
      body { margin: 0; padding: 15px; }
      .info-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="header">
    ${organizationName ? `<div class="org-name">${escapeHtml(organizationName)}</div>` : ''}
    <h1>Patient Diagnostic Report</h1>
    <div class="meta">Generated: ${escapeHtml(generatedAt)}</div>
    <div class="meta">Case ID: ${escapeHtml(caseData.id)}</div>
  </div>

  <div class="section">
    <h2>Patient Information</h2>
    <div class="info-grid">
      <div class="info-block">
        <div class="info-label">Name</div>
        <div class="info-value">${escapeHtml(patient.name)}</div>
      </div>
      <div class="info-block">
        <div class="info-label">Age</div>
        <div class="info-value">${escapeHtml(patient.age)}</div>
      </div>
      <div class="info-block">
        <div class="info-label">Address</div>
        <div class="info-value">${escapeHtml(patient.address)}</div>
      </div>
      <div class="info-block">
        <div class="info-label">Guardian</div>
        <div class="info-value">${escapeHtml(patient.guardian_name)}</div>
      </div>
      <div class="info-block">
        <div class="info-label">Phone</div>
        <div class="info-value">${escapeHtml(patient.phone)}</div>
      </div>
      <div class="info-block">
        <div class="info-label">Service Type</div>
        <div class="info-value">${escapeHtml(caseData.service_type)}</div>
      </div>
    </div>
  </div>

  <div class="section">
    <h2>Primary Report - ${escapeHtml(report.type)}</h2>
    <div class="report-content">${escapeHtml(report.content)}</div>
    ${report.description ? `<p><strong>Notes:</strong> ${escapeHtml(report.description)}</p>` : ''}
    ${report.image_url ? `<img src="${escapeHtml(report.image_url)}" alt="Report Image" class="report-image" />` : ''}
    <div class="meta">Report Date: ${escapeHtml(report.created_at)}</div>
  </div>

  ${allReports && allReports.length > 0 ? `
    <div class="section">
      <h2>Additional Reports</h2>
      ${allReports.map((r: any) => `
        <div style="margin-bottom: 25px; border: 1px solid #000; padding: 15px;">
          <h3>${escapeHtml(r.type)}</h3>
          <div class="report-content">${escapeHtml(r.content)}</div>
          ${r.description ? `<p><strong>Notes:</strong> ${escapeHtml(r.description)}</p>` : ''}
          <div class="meta">Report Date: ${escapeHtml(r.created_at)}</div>
        </div>
      `).join('')}
    </div>
  ` : ''}

  ${documents && documents.length > 0 ? `
    <div class="section">
      <h2>Attached Documents</h2>
      ${documents.map((doc: any) => `
        <div style="margin-bottom: 10px; padding: 8px; border-bottom: 1px solid #eee;">
          <strong>${escapeHtml(doc.file_name)}</strong> - ${escapeHtml(doc.notes)} 
          <span class="meta">(${escapeHtml(doc.created_at)})</span>
        </div>
      `).join('')}
    </div>
  ` : ''}

  ${doctor ? `
    <div class="footer">
      <div><strong>${escapeHtml(doctor.name)}</strong></div>
      <div class="meta">${escapeHtml(doctor.email)}</div>
    </div>
  ` : ''}
</body>
</html>`;
}
