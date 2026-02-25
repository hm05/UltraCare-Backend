# UltraCare Frontend Integration Guide

Complete guide for frontend developers to integrate with the UltraCare backend API.

## Project Overview

**UltraCare** is a radiology diagnostic center management system with:
- Patient and case management
- Report generation and printing
- Collection tracking and reporting
- Referral doctor management
- Role-based dashboards (Doctor vs Staff)

## Base Configuration

```javascript
// config.js
export const API_CONFIG = {
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:3000',
  timeout: 30000,
};
```

## Authentication Flow

### 1. Register User
```javascript
POST /register
Body: {
  email: string,
  password: string,
  firstName: string,
  lastName: string
}
Response: {
  user: { id, email, firstName, lastName, role },
  token: string
}
```

### 2. Login
```javascript
POST /login
Body: { email: string, password: string }
Response: {
  user: { id, email, firstName, lastName, role },
  token: string
}
```

### 3. Store Token
```javascript
// Store JWT token in localStorage or secure storage
localStorage.setItem('ultracare_token', token);

// Include in all subsequent requests
headers: {
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json'
}
```

### 4. Get Current User
```javascript
GET /me
Headers: { Authorization: Bearer TOKEN }
Response: { user: { id, email, firstName, lastName, role, organizationId }}
```

## API Endpoints by Feature

### Dashboard

#### Doctor Dashboard
```javascript
GET /dashboard/doctor
// Returns today's collections and case overview
Response: {
  date: "2024-01-15",
  totalCollection: 45000,
  collectionByService: [
    { serviceType: "ct_scan", count: 5, amount: 25000 },
    { serviceType: "mri", count: 3, amount: 20000 }
  ],
  totalCases: 8,
  caseOverview: [
    {
      caseNumber: "uuid",
      patientName: "John Doe",
      patientAge: 45,
      patientPhone: "9876543210",
      serviceType: "ct_scan",
      amount: 5000,
      paymentMode: "cash",
      createdAt: "2024-01-15T10:30:00Z"
    }
  ]
}
```

#### Staff Dashboard
```javascript
GET /dashboard/staff
// Returns today's collection metrics
Response: {
  date: "2024-01-15",
  totalCollection: 45000,
  totalCases: 8,
  paymentModeBreakdown: [
    { paymentMode: "cash", count: 5, amount: 25000 },
    { paymentMode: "upi", count: 3, amount: 20000 }
  ]
}
```

### Patient Management

#### Create Patient
```javascript
POST /patients
Body: {
  name: string,
  age: number,
  gender: "male" | "female" | "other",
  phone: string,
  address?: string,
  guardianName?: string
}
```

#### List Patients
```javascript
GET /patients
Response: {
  patients: [{
    id, name, age, gender, phone, address, guardianName, createdAt
  }]
}
```

### Case Management

#### Create Case
```javascript
POST /cases
Body: {
  patientId: string,
  serviceType: "xray" | "ct_scan" | "mri" | "ultrasound" | "other",
  amount: number,
  paymentMode: "cash" | "card" | "upi" | "insurance",
  referredBy?: string  // Referring doctor name
}
```

#### List Cases
```javascript
GET /cases
Response: {
  cases: [{
    id, patientId, serviceType, amount, paymentMode,
    referredBy, status, createdAt, updatedAt,
    patient: { name, age, phone }
  }]
}
```

### Report Management

#### Create Report
```javascript
POST /cases/:caseId/reports
Body: {
  type: string,
  content: string,  // Main findings
  description?: string,  // Additional notes
  imageUrl?: string  // URL to report image
}
```

#### Print Patient Report
```javascript
GET /cases/:caseId/reports/:reportId/print
// Returns HTML ready for browser print
// Open in new window and call window.print()
```

#### Update Report Image (Doctor Only)
```javascript
PATCH /cases/:caseId/reports/:reportId/image
Body: { imageUrl: string }
```

#### Update Report Description (Doctor Only)
```javascript
PATCH /cases/:caseId/reports/:reportId/description
Body: { description: string }
```

### Referral Management

#### Register Referral Doctor
```javascript
POST /referral/doctors
Body: {
  doctorName: string,
  hospitalName: string,
  designation: string,
  referralPercentage: number  // 0-100
}
```

#### List Referral Doctors
```javascript
GET /referral/doctors
// Sorted by patient count (desc)
Response: {
  doctors: [{
    id, doctorName, hospitalName, designation,
    referralPercentage, patientCount, createdAt, updatedAt
  }]
}
```

#### Get Referral Report
```javascript
GET /referral/doctors/:doctorId/report?startDate=2024-01-01&endDate=2024-12-31
Response: {
  doctor: { id, name, hospitalName, designation, referralPercentage },
  dateRange: { startDate, endDate },
  patients: [
    { patientName, serviceType, amount }
  ],
  totalAmount: number,
  referralAmount: number,  // Commission
  patientCount: number
}
```

#### Export Referral Dashboard
```javascript
GET /referral/dashboard/export?format=pdf&startDate=2024-01-01&endDate=2024-12-31
// format: "pdf" | "xlsx"
// Returns file for download
```

### Collection Reporting

#### Get Collection Info
```javascript
GET /collection?startDate=2024-01-01&endDate=2024-12-31
// If no dates provided, defaults to current FY (April 1 - March 31)
Response: {
  dateRange: { startDate, endDate, label: "FY 2024-25" },
  totalCollection: number,
  totalCases: number,
  serviceBreakdown: [
    { serviceType, count, amount }
  ],
  paymentBreakdown: [
    { paymentMode, count, amount }
  ],
  cases: [
    { caseNumber, date, patientName, serviceType, paymentMode, amount }
  ]
}
```

#### Export Collection Report
```javascript
GET /collection/export/pdf?startDate=2024-01-01&endDate=2024-12-31
GET /collection/export/xlsx?startDate=2024-01-01&endDate=2024-12-31
GET /collection/export/md?startDate=2024-01-01&endDate=2024-12-31
// Returns file for download
```

#### Modified Collection Export
```javascript
POST /collection/export/modified
Body: {
  percentage: number,  // Deduction % for cash transactions
  format: "pdf" | "xlsx" | "md",
  startDate?: string,
  endDate?: string
}
// Returns modified report with cash amounts reduced
```

## React Integration Examples

### Setup Axios Instance

```javascript
// api/client.js
import axios from 'axios';
import { API_CONFIG } from './config';

const apiClient = axios.create({
  baseURL: API_CONFIG.baseURL,
  timeout: API_CONFIG.timeout,
});

// Request interceptor - add token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ultracare_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('ultracare_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default apiClient;
```

### Authentication Hook

```javascript
// hooks/useAuth.js
import { useState, useEffect } from 'react';
import apiClient from '../api/client';

export const useAuth = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const token = localStorage.getItem('ultracare_token');
        if (token) {
          const { data } = await apiClient.get('/me');
          setUser(data.user);
        }
      } catch (error) {
        console.error('Auth error:', error);
        localStorage.removeItem('ultracare_token');
      } finally {
        setLoading(false);
      }
    };
    fetchUser();
  }, []);

  const login = async (email, password) => {
    const { data } = await apiClient.post('/login', { email, password });
    localStorage.setItem('ultracare_token', data.token);
    setUser(data.user);
    return data;
  };

  const logout = () => {
    localStorage.removeItem('ultracare_token');
    setUser(null);
    window.location.href = '/login';
  };

  return { user, loading, login, logout, isDoctor: user?.role === 'doctor', isStaff: user?.role === 'staff' };
};
```

### Dashboard Component

```javascript
// components/DoctorDashboard.js
import { useState, useEffect } from 'react';
import apiClient from '../api/client';

export const DoctorDashboard = () => {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const { data } = await apiClient.get('/dashboard/doctor');
        setDashboard(data);
      } catch (error) {
        console.error('Dashboard error:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <h1>Doctor Dashboard - {dashboard.date}</h1>
      
      <div className="metrics">
        <div className="card">
          <h3>Total Collection</h3>
          <p>₹{dashboard.totalCollection.toLocaleString()}</p>
        </div>
        <div className="card">
          <h3>Total Cases</h3>
          <p>{dashboard.totalCases}</p>
        </div>
      </div>

      <div className="service-breakdown">
        <h2>Collection by Service</h2>
        <table>
          <thead>
            <tr>
              <th>Service</th>
              <th>Count</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {dashboard.collectionByService.map((item) => (
              <tr key={item.serviceType}>
                <td>{item.serviceType}</td>
                <td>{item.count}</td>
                <td>₹{item.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cases">
        <h2>Today's Cases</h2>
        {dashboard.caseOverview.map((c) => (
          <div key={c.caseNumber} className="case-card">
            <h4>{c.patientName} ({c.patientAge})</h4>
            <p>Service: {c.serviceType}</p>
            <p>Amount: ₹{c.amount} ({c.paymentMode})</p>
            <p>Phone: {c.patientPhone}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
```

### Collection Report Component

```javascript
// components/CollectionReport.js
import { useState } from 'react';
import apiClient from '../api/client';

export const CollectionReport = () => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState(null);

  const fetchReport = async () => {
    try {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      
      const { data } = await apiClient.get(`/collection?${params}`);
      setData(data);
    } catch (error) {
      console.error('Report error:', error);
    }
  };

  const downloadPDF = async () => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    
    const response = await apiClient.get(`/collection/export/pdf?${params}`, {
      responseType: 'blob'
    });
    
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'collection-report.html');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div>
      <h1>Collection Report</h1>
      
      <div className="filters">
        <input 
          type="date" 
          value={startDate} 
          onChange={(e) => setStartDate(e.target.value)} 
        />
        <input 
          type="date" 
          value={endDate} 
          onChange={(e) => setEndDate(e.target.value)} 
        />
        <button onClick={fetchReport}>View Report</button>
        <button onClick={downloadPDF}>Download PDF</button>
      </div>

      {data && (
        <div>
          <h2>Period: {data.dateRange.startDate} to {data.dateRange.endDate}</h2>
          <p>Total: ₹{data.totalCollection} | Cases: {data.totalCases}</p>
          
          {/* Display breakdowns and cases */}
        </div>
      )}
    </div>
  );
};
```

### Print Report Function

```javascript
// utils/printReport.js
export const printPatientReport = async (caseId, reportId) => {
  const token = localStorage.getItem('ultracare_token');
  const url = `${API_CONFIG.baseURL}/cases/${caseId}/reports/${reportId}/print`;
  
  // Open in new window
  const printWindow = window.open(url, '_blank');
  
  // Wait for content to load, then print
  printWindow.onload = () => {
    printWindow.print();
  };
};
```

## Role-Based UI

```javascript
// components/ProtectedRoute.js
import { useAuth } from '../hooks/useAuth';
import { Navigate } from 'react-router-dom';

export const DoctorOnly = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) return <div>Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'doctor') return <Navigate to="/unauthorized" />;
  
  return children;
};

export const StaffOnly = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) return <div>Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'staff') return <Navigate to="/unauthorized" />;
  
  return children;
};
```

## Error Handling

```javascript
// utils/errorHandler.js
export const handleApiError = (error) => {
  if (error.response) {
    // Server responded with error
    const { status, data } = error.response;
    
    switch (status) {
      case 400:
        return data.error || 'Invalid request';
      case 401:
        return 'Please login to continue';
      case 403:
        return 'You do not have permission for this action';
      case 404:
        return 'Resource not found';
      case 500:
        return 'Server error. Please try again later';
      default:
        return data.error || 'Something went wrong';
    }
  } else if (error.request) {
    // No response received
    return 'Cannot connect to server. Please check your internet connection';
  } else {
    return error.message || 'An error occurred';
  }
};
```

## Date Formatting

```javascript
// utils/dateUtils.js

// Format for API (YYYY-MM-DD)
export const formatDateForAPI = (date) => {
  return new Date(date).toISOString().split('T')[0];
};

// Get current financial year (April 1 - March 31)
export const getCurrentFinancialYear = () => {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth(); // 0-indexed
  
  if (currentMonth < 3) {
    // Jan, Feb, Mar - previous FY
    return {
      startDate: `${currentYear - 1}-04-01`,
      endDate: `${currentYear}-03-31`,
      label: `FY ${currentYear - 1}-${currentYear.toString().slice(2)}`
    };
  } else {
    // Apr-Dec - current FY
    return {
      startDate: `${currentYear}-04-01`,
      endDate: `${currentYear + 1}-03-31`,
      label: `FY ${currentYear}-${(currentYear + 1).toString().slice(2)}`
    };
  }
};

// Format for display
export const formatDateForDisplay = (dateString) => {
  return new Date(dateString).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};
```

## Environment Variables

```bash
# .env
REACT_APP_API_URL=http://localhost:3000
REACT_APP_ENV=development
```

## Testing Checklist

- [ ] User can register and login
- [ ] Dashboard shows correct data for doctor/staff roles
- [ ] Can create patients and cases
- [ ] Can generate and print reports
- [ ] Reports export in all formats (PDF, Excel, MD)
- [ ] Referral system works correctly
- [ ] Collection reports calculate correctly
- [ ] Role-based access prevents unauthorized actions
- [ ] Error messages display properly
- [ ] Token refresh works correctly

## Common Issues

### CORS Errors
Make sure backend has CORS enabled for your frontend domain.

### Token Expiry
Implement token refresh or prompt user to login again.

### File Download Not Working
Use `responseType: 'blob'` for file downloads.

### Date Format Mismatch
Always use YYYY-MM-DD format for API calls.

## Performance Tips

1. **Debounce Search**: Use debouncing for search inputs
2. **Pagination**: Implement pagination for large lists
3. **Caching**: Cache dashboard data for 5 minutes
4. **Lazy Loading**: Load reports only when needed
5. **Optimistic Updates**: Update UI before server confirms

## Support

For frontend integration issues:
- Check browser console for errors
- Verify API request format matches documentation
- Test endpoints with curl first
- Check network tab in browser DevTools
