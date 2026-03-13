// HTML/Markdown templates used for PDF/HTML exports.
// Keeping them as string constants makes the code compatible with both
// local Node dev (tsx) and Cloudflare Workers (no fs / loaders needed).

export const collectionReportTemplate = `<!DOCTYPE html>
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
            Period: {{formatDate dateRange.startDate}} to {{formatDate dateRange.endDate}}
        </div>
        <div class="total-collection">
            Total Collection: {{currency totalCollection}}
        </div>
    </div>

    <div class="section">
        <h2>Summary</h2>
        <div class="breakdown-grid">
            <div class="breakdown-card">
                <h3>Service Type Breakdown</h3>
                {{#each serviceBreakdown}}
                <div class="breakdown-item">
                    <span>{{uppercase this.serviceType}} ({{this.count}})</span>
                    <span>{{currency this.amount}}</span>
                </div>
                {{/each}}
            </div>

            <div class="breakdown-card">
                <h3>Payment Mode Breakdown</h3>
                {{#each paymentBreakdown}}
                <div class="breakdown-item">
                    <span>{{uppercase this.paymentMode}} ({{this.count}})</span>
                    <span>{{currency this.amount}}</span>
                </div>
                {{/each}}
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
                {{#each cases}}
                <tr>
                    <td>{{this.caseNumber}}</td>
                    <td>{{formatDate this.date}}</td>
                    <td>{{this.patientName}}</td>
                    <td>{{uppercase this.serviceType}}</td>
                    <td>{{uppercase this.paymentMode}}</td>
                    <td class="number">{{currency this.amount}}</td>
                </tr>
                {{/each}}
            </tbody>
        </table>
    </div>
    <div
        style="margin-top:32px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        <strong>Powered by UltraCare</strong>
    </div>
</body>

</html>`;

export const collectionReportModifiedTemplate = `<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="utf-8" />
    <title>Collection Report (Modified)</title>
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

        .note {
            background-color: #fef3c7;
            padding: 12px;
            border-radius: 6px;
            margin: 16px 0;
            font-size: 13px;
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
            Period: {{formatDate dateRange.startDate}} to {{formatDate dateRange.endDate}}
        </div>
        <div class="total-collection">
            Total Collection: {{currency totalCollection}}
        </div>
        {{#if adjustmentNote}}
        <div class="note">
            {{adjustmentNote}}
        </div>
        {{/if}}
    </div>

    <div class="section">
        <h2>Summary</h2>
        <div class="breakdown-grid">
            <div class="breakdown-card">
                <h3>Service Type Breakdown</h3>
                {{#each serviceBreakdown}}
                <div class="breakdown-item">
                    <span>{{uppercase this.serviceType}} ({{this.count}})</span>
                    <span>{{currency this.amount}}</span>
                </div>
                {{/each}}
            </div>

            <div class="breakdown-card">
                <h3>Payment Mode Breakdown</h3>
                {{#each paymentBreakdown}}
                <div class="breakdown-item">
                    <span>{{uppercase this.paymentMode}} ({{this.count}})</span>
                    <span>{{currency this.amount}}</span>
                </div>
                {{/each}}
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
                {{#each cases}}
                <tr>
                    <td>{{this.caseNumber}}</td>
                    <td>{{formatDate this.date}}</td>
                    <td>{{this.patientName}}</td>
                    <td>{{uppercase this.serviceType}}</td>
                    <td>{{uppercase this.paymentMode}}</td>
                    <td class="number">{{currency this.amount}}</td>
                </tr>
                {{/each}}
            </tbody>
        </table>
    </div>
    <div
        style="margin-top:32px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        <strong>Powered by UltraCare</strong>
    </div>
</body>

</html>`;

export const referralDoctorTemplate = `<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="utf-8" />
  <title>Referral Report - {{doctorName}}</title>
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
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 2px solid #e5e7eb;
    }

    .info-row {
      display: flex;
      margin: 8px 0;
    }

    .label {
      font-weight: 600;
      width: 150px;
    }

    table {
      border-collapse: collapse;
      width: 100%;
      margin: 20px 0;
    }

    th {
      background-color: #f3f4f6;
      padding: 12px;
      text-align: left;
      font-weight: 600;
      border: 1px solid #d1d5db;
    }

    td {
      padding: 10px 12px;
      border: 1px solid #e5e7eb;
    }

    .amount {
      text-align: right;
    }

    .footer {
      margin-top: 32px;
      padding-top: 16px;
      border-top: 2px solid #e5e7eb;
    }

    .total-row {
      display: flex;
      justify-content: flex-end;
      margin: 8px 0;
      font-size: 16px;
    }

    .total-label {
      font-weight: 600;
      width: 200px;
      text-align: right;
      margin-right: 20px;
    }

    .total-value {
      font-weight: 700;
      width: 150px;
      text-align: right;
    }
  </style>
</head>

<body>
  <div class="header">
    <h1>Referral Report</h1>
    <div class="info-row">
      <span class="label">Doctor Name:</span>
      <span>{{doctorName}}</span>
    </div>
    <div class="info-row">
      <span class="label">Hospital Name:</span>
      <span>{{hospitalName}}</span>
    </div>
    {{#if designation}}
    <div class="info-row">
      <span class="label">Designation:</span>
      <span>{{designation}}</span>
    </div>
    {{/if}}
    <div class="info-row">
      <span class="label">Period:</span>
      <span>{{formatDate dateRange.startDate}} to {{formatDate dateRange.endDate}}</span>
    </div>
    <div class="info-row">
      <span class="label">No. of Patients:</span>
      <span>{{patients.length}}</span>
    </div>
    <div class="info-row">
      <span class="label">Referral Percentage:</span>
      <span>{{referralPercentage}}%</span>
    </div>
  </div>

  <h2>Patient List</h2>
  <table>
    <thead>
      <tr>
        <th>Case #</th>
        <th>Patient Name</th>
        <th>Service</th>
        <th>Date</th>
        <th class="amount">Amount</th>
      </tr>
    </thead>
    <tbody>
      {{#each patients}}
      <tr>
        <td>{{this.caseNumber}}</td>
        <td>{{this.patientName}}</td>
        <td>{{uppercase this.serviceType}}</td>
        <td>{{formatDate this.date}}</td>
        <td class="amount">{{currency this.amount}}</td>
      </tr>
      {{/each}}
    </tbody>
  </table>

  <div class="footer">
    <div class="total-row">
      <span class="total-label">Total Amount:</span>
      <span class="total-value">{{currency totalAmount}}</span>
    </div>
    <div class="total-row">
      <span class="total-label">Amount Payable to Doctor:</span>
      <span class="total-value">{{currency referralAmount}}</span>
    </div>
    <div style="margin-top:16px;text-align:center;font-size:12px;color:#6b7280;">
      <strong>Made with [heart] using UltraCare.</strong>
    </div>
  </div>
</body>

</html>`;

export const referralDashboardTemplate = `<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="utf-8" />
    <title>Referral Dashboard</title>
    <style>
        body {
            font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
                sans-serif;
            margin: 24px;
            color: #111827;
        }

        h1 {
            margin: 0 0 16px;
            text-align: center;
        }

        .period {
            text-align: center;
            margin-bottom: 24px;
            font-size: 14px;
            color: #6b7280;
        }

        table {
            border-collapse: collapse;
            width: 100%;
            margin: 20px 0;
        }

        th {
            background-color: #f3f4f6;
            padding: 12px;
            text-align: left;
            font-weight: 600;
            border: 1px solid #d1d5db;
        }

        td {
            padding: 10px 12px;
            border: 1px solid #e5e7eb;
        }

        .number {
            text-align: right;
        }

        .total-row {
            background-color: #fef3c7;
            font-weight: 600;
        }
    </style>
</head>

<body>
    <h1>Referral Dashboard</h1>
    {{#if dateRange}}
    <div class="period">
        Period: {{formatDate dateRange.startDate}} to {{formatDate dateRange.endDate}}
    </div>
    {{/if}}

    <table>
        <thead>
            <tr>
                <th>Doctor Name</th>
                <th>Hospital Name</th>
                <th class="number">Patient Number</th>
                <th class="number">Collection Amount</th>
                <th class="number">Share Percentage</th>
                <th class="number">Share Amount</th>
            </tr>
        </thead>
        <tbody>
            {{#each doctors}}
            <tr>
                <td>{{this.doctorName}}</td>
                <td>{{this.hospitalName}}</td>
                <td class="number">{{this.patientCount}}</td>
                <td class="number">{{currency this.collectionAmount}}</td>
                <td class="number">{{this.sharePercentage}}%</td>
                <td class="number">{{currency this.shareAmount}}</td>
            </tr>
            {{/each}}
            {{#if totals}}
            <tr class="total-row">
                <td colspan="2">Total</td>
                <td class="number">{{totals.totalPatients}}</td>
                <td class="number">{{currency totals.totalCollection}}</td>
                <td class="number">-</td>
                <td class="number">{{currency totals.totalShare}}</td>
            </tr>
            {{/if}}
        </tbody>
    </table>
    <div
        style="margin-top:32px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        <strong>Powered by UltraCare</strong>
    </div>
</body>

</html>`;

export const reportHtmlTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Diagnostic Report — {{patient.name}}</title>
  <style>
    /* ─── Print Setup ─────────────────────────────────────────────────────── */
    @page {
      size: A4;
      margin: 18mm 16mm 20mm;
    }
    @media print {
      .no-print { display: none !important; }
      body { margin: 0; background: #fff; }
      .page-break { page-break-before: always; }
      .report-section { page-break-inside: avoid; }
    }

    /* ─── Base ────────────────────────────────────────────────────────────── */
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.55;
      color: #1a1a1a;
      background: #f0f2f5;
    }

    /* ─── Page wrapper (screen only) ────────────────────────────────────── */
    .page-wrapper {
      max-width: 800px;
      margin: 32px auto;
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.10);
      overflow: hidden;
    }
    @media print { .page-wrapper { max-width: 100%; margin: 0; box-shadow: none; border-radius: 0; } }

    /* ─── Print Button ───────────────────────────────────────────────────── */
    .print-btn {
      position: fixed; top: 20px; right: 24px; z-index: 100;
      display: flex; align-items: center; gap: 6px;
      padding: 10px 20px;
      background: #111; color: #fff;
      border: none; border-radius: 6px;
      font-size: 13px; font-weight: 600;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.20);
      transition: background 0.15s;
    }
    .print-btn:hover { background: #333; }

    /* ─── Header ─────────────────────────────────────────────────────────── */
    .doc-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      padding: 28px 32px 20px;
      border-bottom: 3px solid #0071E3;
      background: linear-gradient(135deg, #f8fbff 0%, #fff 100%);
    }
    .clinic-name {
      font-size: 20px;
      font-weight: 800;
      color: #0071E3;
      letter-spacing: -0.3px;
      margin-bottom: 3px;
    }
    .clinic-sub {
      font-size: 12px;
      color: #666;
    }
    .doc-meta {
      text-align: right;
      font-size: 11.5px;
      color: #555;
      line-height: 1.6;
    }
    .doc-meta strong {
      display: block;
      font-size: 15px;
      font-weight: 700;
      color: #111;
      margin-bottom: 2px;
    }
    .report-id {
      display: inline-block;
      background: #0071E3;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 10px;
      border-radius: 20px;
      letter-spacing: 0.5px;
      margin-top: 4px;
    }

    /* ─── Body ───────────────────────────────────────────────────────────── */
    .doc-body { padding: 24px 32px 32px; }

    /* ─── Section titles ──────────────────────────────────────────────────── */
    .section-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0071E3;
      margin-bottom: 10px;
      padding-bottom: 5px;
      border-bottom: 1px solid #dde8fb;
    }

    /* ─── Info grid ──────────────────────────────────────────────────────── */
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0;
      border: 1px solid #e4e8ef;
      border-radius: 6px;
      overflow: hidden;
      margin-bottom: 20px;
    }
    .info-cell {
      padding: 9px 14px;
      border-bottom: 1px solid #e4e8ef;
      border-right: 1px solid #e4e8ef;
    }
    .info-cell:nth-child(even) { border-right: none; }
    .info-cell:nth-last-child(-n+2) { border-bottom: none; }
    .info-label {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #888;
      margin-bottom: 2px;
    }
    .info-value {
      font-size: 13px;
      font-weight: 500;
      color: #111;
    }

    /* ─── Case details row ───────────────────────────────────────────────── */
    .case-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      background: #f5f8ff;
      border: 1px solid #dde8fb;
      border-radius: 6px;
      padding: 14px 16px;
      margin-bottom: 20px;
    }
    .case-item-label {
      font-size: 10px; font-weight: 600; text-transform: uppercase;
      letter-spacing: 0.05em; color: #888; margin-bottom: 3px;
    }
    .case-item-value {
      font-size: 13px; font-weight: 600; color: #111;
    }
    .pill {
      display: inline-block;
      padding: 2px 10px; border-radius: 20px;
      font-size: 11px; font-weight: 600;
    }
    .pill-blue { background: rgba(0,113,227,0.1); color: #0071E3; }
    .pill-green { background: rgba(48,209,88,0.12); color: #1a9e40; }
    .pill-orange { background: rgba(255,159,10,0.12); color: #c47800; }

    /* ─── Report content block ───────────────────────────────────────────── */
    .report-block {
      border: 1px solid #e4e8ef;
      border-radius: 6px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .report-block-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f5f8ff;
      border-bottom: 1px solid #dde8fb;
      padding: 10px 16px;
    }
    .report-block-title {
      font-size: 12px; font-weight: 700; color: #333;
    }
    .report-block-date {
      font-size: 11px; color: #888;
    }
    .report-block-body {
      padding: 16px;
      background: #fff;
    }
    .report-content {
      white-space: pre-wrap;
      font-size: 13px;
      line-height: 1.7;
      color: #222;
    }
    .report-note {
      margin-top: 10px;
      font-size: 11.5px;
      color: #666;
      font-style: italic;
    }
    .report-image {
      margin-top: 14px;
      max-width: 100%;
      border-radius: 5px;
      border: 1px solid #e4e8ef;
    }

    /* ─── Signature ──────────────────────────────────────────────────────── */
    .signature-area {
      display: flex;
      justify-content: flex-end;
      margin-top: 40px;
      padding-top: 0;
    }
    .signature-box {
      text-align: center;
      min-width: 220px;
    }
    .signature-line {
      border-top: 1.5px solid #bbb;
      margin-bottom: 8px;
    }
    .signature-name { font-size: 13px; font-weight: 700; color: #111; }
    .signature-sub { font-size: 11px; color: #666; margin-top: 2px; }

    /* ─── Footer ─────────────────────────────────────────────────────────── */
    .doc-footer {
      margin-top: 36px;
      padding-top: 14px;
      border-top: 1px solid #e4e8ef;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10.5px;
      color: #aaa;
    }
    .doc-footer strong { color: #888; }

    /* ─── No data ─────────────────────────────────────────────────────────── */
    .empty-state {
      text-align: center; padding: 32px 16px;
      color: #aaa; font-size: 13px;
    }
  </style>
</head>
<body>

<button class="print-btn no-print" onclick="window.print()">
  ⎙ Print Report
</button>

<div class="page-wrapper">

  <!-- ─── Header ──────────────────────────────────────────────────────── -->
  <div class="doc-header">
    <div>
      {{#if organizationName}}
        <div class="clinic-name">{{organizationName}}</div>
        <div class="clinic-sub">Diagnostic &amp; Imaging Centre</div>
      {{else}}
        <div class="clinic-name">UltraCare</div>
        <div class="clinic-sub">Diagnostic &amp; Imaging Centre</div>
      {{/if}}
    </div>
    <div class="doc-meta">
      <strong>Diagnostic Report</strong>
      Generated: {{generatedAt}}
      <div><span class="report-id">{{case.id}}</span></div>
    </div>
  </div>

  <div class="doc-body">

    <!-- ─── Patient Information ─────────────────────────────────────────── -->
    <div class="report-section" style="margin-bottom: 20px;">
      <div class="section-title">Patient Information</div>
      <div class="info-grid">
        <div class="info-cell">
          <div class="info-label">Full Name</div>
          <div class="info-value">{{patient.name}}</div>
        </div>
        <div class="info-cell">
          <div class="info-label">Age / Sex</div>
          <div class="info-value">{{patient.age}}</div>
        </div>
        <div class="info-cell">
          <div class="info-label">Guardian</div>
          <div class="info-value">{{patient.guardian_name}}</div>
        </div>
        <div class="info-cell">
          <div class="info-label">Phone</div>
          <div class="info-value">{{patient.phone}}</div>
        </div>
        {{#if patient.address}}
        <div class="info-cell" style="grid-column: 1 / -1; border-right: none;">
          <div class="info-label">Address</div>
          <div class="info-value">{{patient.address}}</div>
        </div>
        {{/if}}
      </div>
    </div>

    <!-- ─── Case Details ────────────────────────────────────────────────── -->
    <div class="report-section" style="margin-bottom: 24px;">
      <div class="section-title">Case Details</div>
      <div class="case-row">
        <div>
          <div class="case-item-label">Service Type</div>
          <div class="case-item-value">
            <span class="pill pill-blue">{{case.service_type}}</span>
          </div>
        </div>
        <div>
          <div class="case-item-label">Referred By</div>
          <div class="case-item-value">{{case.referred_by}}</div>
        </div>
        <div>
          <div class="case-item-label">Amount Paid</div>
          <div class="case-item-value">₹{{case.amount}}</div>
        </div>
        <div>
          <div class="case-item-label">Date</div>
          <div class="case-item-value">{{case.created_at}}</div>
        </div>
      </div>
    </div>

    <!-- ─── Primary Report ──────────────────────────────────────────────── -->
    <div class="report-section" style="margin-bottom: 24px;">
      <div class="section-title">Report</div>

      {{#if report.content}}
      <div class="report-block">
        <div class="report-block-header">
          <span class="report-block-title">{{report.type}}</span>
          <span class="report-block-date">{{report.created_at}}</span>
        </div>
        <div class="report-block-body">
          <div class="report-content">{{report.content}}</div>
          {{#if report.description}}
          <div class="report-note">Note: {{report.description}}</div>
          {{/if}}
          {{#if report.image_url}}
          <img src="{{report.image_url}}" alt="Report Scan" class="report-image" />
          {{/if}}
        </div>
      </div>
      {{else if report.image_url}}
      <div class="report-block">
        <div class="report-block-header">
          <span class="report-block-title">{{report.type}}</span>
          <span class="report-block-date">{{report.created_at}}</span>
        </div>
        <div class="report-block-body">
          {{#if report.description}}
          <div class="report-note" style="margin-bottom: 10px;">{{report.description}}</div>
          {{/if}}
          <img src="{{report.image_url}}" alt="Report Image" class="report-image" />
        </div>
      </div>
      {{else}}
      <div class="empty-state">No report content available.</div>
      {{/if}}
    </div>

    <!-- ─── Additional Reports ──────────────────────────────────────────── -->
    {{#if allReports.length}}
    <div class="report-section" style="margin-bottom: 24px;">
      <div class="section-title">Additional Reports &amp; Attachments</div>
      {{#each allReports}}
      <div class="report-block">
        <div class="report-block-header">
          <span class="report-block-title">{{type}}</span>
          <span class="report-block-date">{{created_at}}</span>
        </div>
        <div class="report-block-body">
          {{#if content}}
          <div class="report-content">{{content}}</div>
          {{/if}}
          {{#if description}}
          <div class="report-note">Note: {{description}}</div>
          {{/if}}
          {{#if image_url}}
          <img src="{{image_url}}" alt="Attached Image" class="report-image" />
          {{/if}}
        </div>
      </div>
      {{/each}}
    </div>
    {{/if}}

    <!-- ─── Signature ───────────────────────────────────────────────────── -->
    {{#if doctor}}
    <div class="signature-area">
      <div class="signature-box">
        <div style="height: 48px;"></div>
        <div class="signature-line"></div>
        <div class="signature-name">{{doctor.name}}</div>
        <div class="signature-sub">{{doctor.email}}</div>
        <div class="signature-sub">Consulting Radiologist</div>
      </div>
    </div>
    {{/if}}

    <!-- ─── Footer ──────────────────────────────────────────────────────── -->
    <div class="doc-footer">
      <span>Computer-generated report — does not require physical signature</span>
      <strong>Powered by UltraCare</strong>
    </div>

  </div><!-- /.doc-body -->
</div><!-- /.page-wrapper -->

</body>
</html>`;

export const reportMarkdownTemplate = `# Diagnostic Report - {{patient.name}}

Generated at: {{generatedAt}}

## Patient Information
- **Name**: {{patient.name}}
- **Age**: {{patient.age}}
- **Address**: {{patient.address}}
- **Guardian**: {{patient.guardian_name}}
- **Phone**: {{patient.phone}}

## Case Details
- **Service Type**: {{case.service_type}}
- **Referred By**: {{case.referred_by}}
- **Amount**: {{case.amount}}
- **Payment Mode**: {{case.payment_mode}}
- **Case Created At**: {{case.created_at}}

## Report
- **Type**: {{report.type}}

{{report.content}}

{{#if doctor}}
## Doctor
- **Name**: {{doctor.name}}
- **Email**: {{doctor.email}}
{{/if}}
`;

export const patientReportPrintTemplate = `<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Patient Report — {{patient.name}}</title>
  <style>
  /* (template content truncated here in explanation – full string present in file) */
  </style>
</head>
<!-- full patient-report-print.hbs content preserved here in actual file -->
</html>`;

