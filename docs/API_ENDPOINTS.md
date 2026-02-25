# UltraCare Backend - API Endpoints

## Dashboard Endpoints

### Doctor Dashboard
```
GET /dashboard/doctor
Authorization: Bearer <token>
Role: doctor or admin
```
Returns:
- Today's total collection
- Collection breakdown by service type (xray, ct, mri, ultrasound)
- Total cases count
- Case overview (case number, patient name/age/phone, service type, amount, payment mode)

### Staff Dashboard
```
GET /dashboard/staff
Authorization: Bearer <token>
Role: staff
```
Returns:
- Today's total collection
- Total cases count
- Payment mode breakdown

## Referral System Endpoints

### Register/Update Referral Doctor
```
POST /referral/doctors
Authorization: Bearer <token>
Role: doctor or admin

Body:
{
  "doctorName": "Dr. X",
  "hospitalName": "PQR Hospital",
  "designation": "Gynecologist" (optional),
  "referralPercentage": 10
}
```

### List Referral Doctors
```
GET /referral/doctors
Authorization: Bearer <token>
Role: doctor or admin
```
Returns list sorted by patient count (descending)

### Get Referral Report
```
GET /referral/doctors/:doctorId/report?startDate=2024-01-01&endDate=2024-12-31
Authorization: Bearer <token>
Role: doctor or admin

Query params:
- startDate (optional): YYYY-MM-DD format
- endDate (optional): YYYY-MM-DD format
```

### Export Referral Doctor PDF
```
GET /referral/doctors/:doctorId/export/pdf?startDate=2024-01-01&endDate=2024-12-31
Authorization: Bearer <token>
Role: doctor or admin
```
Downloads HTML file (can be printed as PDF from browser)

### Export Referral Dashboard
```
GET /referral/dashboard/export?format=pdf&startDate=2024-01-01&endDate=2024-12-31
Authorization: Bearer <token>
Role: doctor or admin

Query params:
- format: "pdf" or "xlsx"
- startDate (optional): YYYY-MM-DD format
- endDate (optional): YYYY-MM-DD format
```

## Collection Reporting Endpoints

### Get Collection Information
```
GET /collection?startDate=2024-04-01&endDate=2025-03-31
Authorization: Bearer <token>

Query params:
- startDate (optional): YYYY-MM-DD format, defaults to current FY start
- endDate (optional): YYYY-MM-DD format, defaults to current FY end
```
Returns:
- Date range info
- Total collection
- Service breakdown
- Payment mode breakdown
- Detailed case list

### Export Collection PDF
```
GET /collection/export/pdf?startDate=2024-04-01&endDate=2025-03-31
Authorization: Bearer <token>
```

### Export Collection Excel
```
GET /collection/export/xlsx?startDate=2024-04-01&endDate=2025-03-31
Authorization: Bearer <token>
```

### Export Collection Markdown
```
GET /collection/export/md?startDate=2024-04-01&endDate=2025-03-31
Authorization: Bearer <token>
```

### Export Modified Collection
```
POST /collection/export/modified
Authorization: Bearer <token>

Body:
{
  "percentage": 15,
  "format": "pdf",  // "pdf", "xlsx", or "md"
  "startDate": "2024-04-01" (optional),
  "endDate": "2025-03-31" (optional)
}
```
Reduces cash transaction amounts by the specified percentage for external reporting.

## Patient Report Management

### Print Patient Report
```
GET /cases/:caseId/reports/:reportId/print
Authorization: Bearer <token>
```
Returns HTML page with print button

### Update Report Image
```
PATCH /cases/:caseId/reports/:reportId/image
Authorization: Bearer <token>
Role: doctor or admin

Body:
{
  "imageUrl": "https://example.com/image.jpg"
}
```

### Update Report Description
```
PATCH /cases/:caseId/reports/:reportId/description
Authorization: Bearer <token>
Role: doctor or admin

Body:
{
  "description": "Updated report description with additional findings..."
}
```

## Notes

- All endpoints require authentication via Bearer token
- Date formats must be YYYY-MM-DD
- Financial year defaults to April 1 - March 31 (Indian FY)
- PDF exports are HTML files that can be printed as PDF from browser
- Excel exports use .xlsx format
- Markdown exports are plain text .md files
