# UltraCare API Testing Guide

Complete curl commands for testing all endpoints. Replace `TOKEN` with actual JWT token from login response.

## Base URL
```bash
BASE_URL=http://127.0.0.1:3000
```

## 1. Health Check & Authentication

### Health Check
```bash
curl http://127.0.0.1:3000/health
```

### Register Doctor
```bash
curl -X POST http://127.0.0.1:3000/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "doctor@ultracare.com",
    "password": "StrongPass123",
    "firstName": "Dr. John",
    "lastName": "Smith"
  }'
```

### Register Staff
```bash
curl -X POST http://127.0.0.1:3000/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "staff@ultracare.com",
    "password": "StrongPass123",
    "firstName": "Jane",
    "lastName": "Doe"
  }'
```

### Login (Save the token from response)
```bash
curl -X POST http://127.0.0.1:3000/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "doctor@ultracare.com",
    "password": "StrongPass123"
  }'
```

### Get Current User
```bash
curl http://127.0.0.1:3000/me \
  -H "Authorization: Bearer TOKEN"
```

### Staff Forgot Password
```bash
curl -X POST http://127.0.0.1:3000/staff/forgot-password \
  -H "Content-Type: application/json" \
  -d '{
    "email": "staff@ultracare.com"
  }'
```

### Admin Reset Password
```bash
curl -X POST http://127.0.0.1:3000/admin/reset-password \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "userId": "user-uuid-here",
    "newPassword": "NewStrongPass123",
    "confirmPassword": "NewStrongPass123"
  }'
```

## 2. Dashboard Endpoints

### Get Doctor Dashboard
```bash
curl http://127.0.0.1:3000/dashboard/doctor \
  -H "Authorization: Bearer DOCTOR_TOKEN"
```

### Get Staff Dashboard
```bash
curl http://127.0.0.1:3000/dashboard/staff \
  -H "Authorization: Bearer STAFF_TOKEN"
```

## 3. Referral System

### Register Referral Doctor
```bash
curl -X POST http://127.0.0.1:3000/referral/doctors \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "doctorName": "Dr. Robert Johnson",
    "hospitalName": "City General Hospital",
    "designation": "Senior Radiologist",
    "referralPercentage": 15
  }'
```

### List All Referral Doctors (sorted by referral count)
```bash
curl http://127.0.0.1:3000/referral/doctors \
  -H "Authorization: Bearer TOKEN"
```

### Get Referral Doctor Report (with date range)
```bash
curl "http://127.0.0.1:3000/referral/doctors/DOCTOR_ID/report?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN"
```

### Export Individual Doctor Referral Report (PDF/HTML)
```bash
curl "http://127.0.0.1:3000/referral/doctors/DOCTOR_ID/export/pdf?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN" \
  -o referral-doctor-report.html
```

### Export Referral Dashboard (PDF)
```bash
curl "http://127.0.0.1:3000/referral/dashboard/export?format=pdf&startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN" \
  -o referral-dashboard.html
```

### Export Referral Dashboard (Excel)
```bash
curl "http://127.0.0.1:3000/referral/dashboard/export?format=xlsx&startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN" \
  -o referral-dashboard.xlsx
```

## 4. Collection Reporting

### Get Collection Information (defaults to current FY)
```bash
curl http://127.0.0.1:3000/collection \
  -H "Authorization: Bearer TOKEN"
```

### Get Collection with Date Range
```bash
curl "http://127.0.0.1:3000/collection?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN"
```

### Export Collection Report as PDF
```bash
curl "http://127.0.0.1:3000/collection/export/pdf?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN" \
  -o collection-report.html
```

### Export Collection Report as Excel
```bash
curl "http://127.0.0.1:3000/collection/export/xlsx?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN" \
  -o collection-report.xlsx
```

### Export Collection Report as Markdown
```bash
curl "http://127.0.0.1:3000/collection/export/md?startDate=2024-01-01&endDate=2024-12-31" \
  -H "Authorization: Bearer TOKEN" \
  -o collection-report.md
```

### Export Modified Collection (with cash deduction)
```bash
curl -X POST http://127.0.0.1:3000/collection/export/modified \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "percentage": 10,
    "format": "pdf",
    "startDate": "2024-01-01",
    "endDate": "2024-12-31"
  }' \
  -o collection-modified.html
```

### Export Modified Collection as Excel
```bash
curl -X POST http://127.0.0.1:3000/collection/export/modified \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "percentage": 10,
    "format": "xlsx",
    "startDate": "2024-01-01",
    "endDate": "2024-12-31"
  }' \
  -o collection-modified.xlsx
```

## 5. Patient Management

### Create Patient
```bash
curl -X POST http://127.0.0.1:3000/patients \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "name": "John Patient",
    "age": 45,
    "gender": "male",
    "phone": "+919876543210",
    "address": "123 Main St, Mumbai",
    "guardianName": "Jane Patient"
  }'
```

### Get Patient by ID
```bash
curl http://127.0.0.1:3000/patients/PATIENT_ID \
  -H "Authorization: Bearer TOKEN"
```

### List Patients
```bash
curl http://127.0.0.1:3000/patients \
  -H "Authorization: Bearer TOKEN"
```

## 6. Case Management

### Create Case
```bash
curl -X POST http://127.0.0.1:3000/cases \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "patientId": "patient-uuid-here",
    "serviceType": "ct_scan",
    "amount": 5000,
    "paymentMode": "cash",
    "referredBy": "Dr. Robert Johnson"
  }'
```

### Get Case by ID
```bash
curl http://127.0.0.1:3000/cases/CASE_ID \
  -H "Authorization: Bearer TOKEN"
```

### List Cases
```bash
curl http://127.0.0.1:3000/cases \
  -H "Authorization: Bearer TOKEN"
```

### Update Case
```bash
curl -X PATCH http://127.0.0.1:3000/cases/CASE_ID \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "status": "completed",
    "amount": 5500
  }'
```

## 7. Patient Report Management

### Create Report for Case
```bash
curl -X POST http://127.0.0.1:3000/cases/CASE_ID/reports \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "type": "ct_report",
    "content": "CT Scan findings: Normal brain anatomy. No acute abnormalities detected.",
    "description": "Routine CT scan of the head",
    "imageUrl": "https://storage.example.com/reports/ct-123.jpg"
  }'
```

### Get Report
```bash
curl http://127.0.0.1:3000/cases/CASE_ID/reports/REPORT_ID \
  -H "Authorization: Bearer TOKEN"
```

### Print Patient Report (Browser-ready HTML)
```bash
curl http://127.0.0.1:3000/cases/CASE_ID/reports/REPORT_ID/print \
  -H "Authorization: Bearer TOKEN" \
  -o patient-report.html
```

### Export Report as HTML
```bash
curl http://127.0.0.1:3000/cases/CASE_ID/reports/REPORT_ID/export/html \
  -H "Authorization: Bearer TOKEN" \
  -o report-export.html
```

### Export Report as Markdown
```bash
curl http://127.0.0.1:3000/cases/CASE_ID/reports/REPORT_ID/export/md \
  -H "Authorization: Bearer TOKEN" \
  -o report-export.md
```

### Update Report Image (Doctor only)
```bash
curl -X PATCH http://127.0.0.1:3000/cases/CASE_ID/reports/REPORT_ID/image \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer DOCTOR_TOKEN" \
  -d '{
    "imageUrl": "https://storage.example.com/reports/updated-ct-123.jpg"
  }'
```

### Update Report Description (Doctor only)
```bash
curl -X PATCH http://127.0.0.1:3000/cases/CASE_ID/reports/REPORT_ID/description \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer DOCTOR_TOKEN" \
  -d '{
    "description": "Updated: CT scan shows minor calcification in left temporal lobe"
  }'
```

## 8. Organization Management

### Create Organization
```bash
curl -X POST http://127.0.0.1:3000/organizations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer TOKEN" \
  -d '{
    "name": "UltraCare Diagnostics",
    "address": "456 Medical Plaza, Mumbai",
    "phone": "+912212345678"
  }'
```

### Get Organization
```bash
curl http://127.0.0.1:3000/organizations/ORG_ID \
  -H "Authorization: Bearer TOKEN"
```

## Testing Workflow Example

1. **Setup**
```bash
# Register and login
curl -X POST http://127.0.0.1:3000/register \
  -H "Content-Type: application/json" \
  -d '{"email":"doctor@test.com","password":"Test123","firstName":"Test","lastName":"Doctor"}'

TOKEN=$(curl -X POST http://127.0.0.1:3000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"doctor@test.com","password":"Test123"}' | jq -r '.token')
```

2. **Create Test Data**
```bash
# Create patient
PATIENT_ID=$(curl -X POST http://127.0.0.1:3000/patients \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"Test Patient","age":30,"phone":"9876543210"}' | jq -r '.patient.id')

# Create case
CASE_ID=$(curl -X POST http://127.0.0.1:3000/cases \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"patientId\":\"$PATIENT_ID\",\"serviceType\":\"xray\",\"amount\":1000,\"paymentMode\":\"cash\"}" | jq -r '.case.id')
```

3. **Test Dashboards**
```bash
# View doctor dashboard
curl http://127.0.0.1:3000/dashboard/doctor \
  -H "Authorization: Bearer $TOKEN"
```

4. **Test Reports**
```bash
# View collection
curl http://127.0.0.1:3000/collection \
  -H "Authorization: Bearer $TOKEN"
```

## Notes

- Replace `TOKEN` with actual JWT token from login response
- Replace UUIDs (`PATIENT_ID`, `CASE_ID`, etc.) with actual IDs from create responses
- All date parameters use format: `YYYY-MM-DD`
- Default date range is current financial year (April 1 - March 31)
- PDF exports are actually HTML files that can be printed to PDF
- Excel exports are `.xlsx` files
- Staff cannot access doctor-only endpoints (will return 403)
