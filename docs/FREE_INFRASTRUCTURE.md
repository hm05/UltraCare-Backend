# Free Image Storage & AI Infrastructure Guide

## ✅ Migration Status: SUCCESS!

**"No rows returned" is CORRECT!** ✅

This means:
- ✅ `referral_doctors` table created successfully (but empty - no data yet)
- ✅ Columns added to `case_reports` (if table exists)
- ✅ Migration ran without errors

The table exists and is ready to use - it's just empty right now!

---

## 📸 Free Image Storage Solutions

### Option 1: Supabase Storage (Recommended) ⭐

**Why**: You're already using Supabase for database!

**Free Tier:**
- 1 GB storage
- 2 GB bandwidth/month
- Perfect for medical images (compressed)

**Setup:**

1. **Enable Storage in Supabase Dashboard**
   - Go to Storage section
   - Create a bucket: `report-images`
   - Set as Public or Private (recommend Private for HIPAA)

2. **Backend Upload Endpoint**

```typescript
// src/controllers/uploadController.ts
import { AppContext } from '../types';
import { getSupabase } from '../config/supabase';

export const uploadReportImage = async (c: AppContext) => {
  try {
    const user = c.get('user');
    
    // Only doctors can upload
    if (user.role !== 'doctor') {
      return c.json({ error: 'Forbidden' }, 403);
    }

    const formData = await c.req.formData();
    const file = formData.get('image') as File;
    
    if (!file) {
      return c.json({ error: 'No image provided' }, 400);
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      return c.json({ error: 'Invalid file type. Use JPG or PNG' }, 400);
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return c.json({ error: 'File too large. Max 5MB' }, 400);
    }

    const supabase = getSupabase(c.env);
    
    // Generate unique filename
    const timestamp = Date.now();
    const filename = `${user.organizationId}/${timestamp}-${file.name}`;

    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from('report-images')
      .upload(filename, await file.arrayBuffer(), {
        contentType: file.type,
        upsert: false
      });

    if (error) {
      console.error('Upload error:', error);
      return c.json({ error: 'Upload failed' }, 500);
    }

    // Get public URL
    const { data: publicUrlData } = supabase.storage
      .from('report-images')
      .getPublicUrl(filename);

    return c.json({
      url: publicUrlData.publicUrl,
      filename: filename
    });

  } catch (err) {
    console.error('Error uploading:', err);
    return c.json({ error: 'Internal Server Error' }, 500);
  }
};
```

3. **Add Route**

```typescript
// src/routes/upload.ts
import { Hono } from 'hono';
import { authMiddleware, doctorOnly } from '../middleware/auth';
import { uploadReportImage } from '../controllers/uploadController';

const uploadRoutes = new Hono();

uploadRoutes.post('/image', authMiddleware, doctorOnly, uploadReportImage);

export default uploadRoutes;
```

4. **Frontend Upload**

```javascript
// Upload image to Supabase
const uploadImage = async (file) => {
  const formData = new FormData();
  formData.append('image', file);

  const response = await apiClient.post('/upload/image', formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });

  return response.data.url;
};

// Use in component
const handleImageUpload = async (event) => {
  const file = event.target.files[0];
  const imageUrl = await uploadImage(file);
  
  // Update report with image URL
  await apiClient.patch(`/cases/${caseId}/reports/${reportId}/image`, {
    imageUrl
  });
};
```

**Cost:** FREE (1GB storage)

---

### Option 2: Cloudinary (Alternative)

**Free Tier:**
- 25 GB storage
- 25 GB bandwidth/month
- Image optimization & transformations

**Setup:**

```bash
npm install cloudinary
```

```typescript
// src/config/cloudinary.ts
import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

export default cloudinary;
```

```typescript
// Upload endpoint
export const uploadToCloudinary = async (c: AppContext) => {
  const formData = await c.req.formData();
  const file = formData.get('image') as File;
  
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      { folder: 'ultracare-reports' },
      (error, result) => {
        if (error) reject(error);
        else resolve(result.secure_url);
      }
    ).end(buffer);
  });
};
```

**Cost:** FREE (25GB)

---

### Option 3: ImgBB (Simple Alternative)

**Free Tier:**
- Unlimited storage
- Direct image hosting
- Simple API

**Usage:**

```javascript
// Frontend direct upload
const uploadToImgBB = async (file) => {
  const formData = new FormData();
  formData.append('image', file);

  const response = await fetch(
    `https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`,
    {
      method: 'POST',
      body: formData
    }
  );

  const data = await response.json();
  return data.data.url;
};
```

**Cost:** FREE (unlimited)

---

## 🤖 Free AI Infrastructure

### Recommended: Groq API ⭐

**Perfect for your use case (200-250 reports/day)**

**Free Tier:**
- 30 requests/minute
- 6,000 tokens/minute
- Llama 3.1 70B (very capable for medical analysis)
- **Fast**: 300 tokens/second

**Why Groq:**
- ✅ Completely free
- ✅ More than enough for 250 reports/day
- ✅ Very fast inference
- ✅ Good model (Llama 3.1 70B)
- ✅ Easy to use
- ✅ Reliable

**Setup:**

1. **Get API Key**
   - Visit https://console.groq.com
   - Sign up (free)
   - Create API key

2. **Backend Implementation**

```bash
npm install groq-sdk
```

```typescript
// src/services/aiAnalysisService.ts
import Groq from 'groq-sdk';

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

export const analyzeReport = async (reportData: any, patientData: any) => {
  try {
    const completion = await groq.chat.completions.create({
      model: "llama-3.1-70b-versatile",
      messages: [
        {
          role: "system",
          content: "You are a radiology AI assistant. Analyze medical reports and provide concise insights for doctors."
        },
        {
          role: "user",
          content: `
Analyze this radiology report:

Patient: ${patientData.name}, ${patientData.age} years old, ${patientData.gender}
Service: ${reportData.type}
Findings: ${reportData.content}

Provide:
1. Key Findings (bullet points)
2. Critical Abnormalities (if any)
3. Recommended Follow-up
4. Priority Level (Low/Medium/High)

Be concise and actionable.
          `
        }
      ],
      temperature: 0.3,
      max_tokens: 500
    });

    const analysis = completion.choices[0].message.content;
    
    // Extract priority
    let priority = 'low';
    if (analysis.toLowerCase().includes('high priority') || 
        analysis.toLowerCase().includes('critical')) {
      priority = 'high';
    } else if (analysis.toLowerCase().includes('medium priority')) {
      priority = 'medium';
    }

    return {
      analysis,
      priority,
      model: 'llama-3.1-70b',
      timestamp: new Date().toISOString()
    };

  } catch (error) {
    console.error('AI analysis error:', error);
    throw error;
  }
};
```

3. **Controller**

```typescript
// src/controllers/aiController.ts
import { AppContext } from '../types';
import { analyzeReport } from '../services/aiAnalysisService';
import { getSupabase } from '../config/supabase';

export const generateAIAnalysis = async (c: AppContext) => {
  try {
    const user = c.get('user');
    
    // Only doctors can access AI
    if (user.role !== 'doctor') {
      return c.json({ error: 'Forbidden' }, 403);
    }

    const { reportId } = c.req.param();
    const supabase = getSupabase(c.env);

    // Get report and patient data
    const { data: report, error } = await supabase
      .from('case_reports')
      .select(`
        *,
        case:cases (
          patient:patients (*)
        )
      `)
      .eq('id', reportId)
      .single();

    if (error || !report) {
      return c.json({ error: 'Report not found' }, 404);
    }

    // Generate AI analysis
    const patientData = Array.isArray(report.case.patient) 
      ? report.case.patient[0] 
      : report.case.patient;

    const analysis = await analyzeReport(report, patientData);

    // Save to database (optional)
    const { data: saved } = await supabase
      .from('ai_analyses')
      .insert({
        report_id: reportId,
        analysis_text: analysis.analysis,
        priority: analysis.priority,
        model_used: analysis.model,
        created_by: user.id
      })
      .select()
      .single();

    return c.json({ analysis: saved || analysis });

  } catch (err) {
    console.error('AI error:', err);
    
    // Graceful degradation if AI fails
    return c.json({ 
      error: 'AI analysis unavailable',
      fallback: 'Manual review required'
    }, 503);
  }
};
```

4. **Add Route**

```typescript
// src/routes/ai.ts
import { Hono } from 'hono';
import { authMiddleware, doctorOnly } from '../middleware/auth';
import { generateAIAnalysis } from '../controllers/aiController';

const aiRoutes = new Hono();

aiRoutes.post(
  '/reports/:reportId/analyze',
  authMiddleware,
  doctorOnly,
  generateAIAnalysis
);

export default aiRoutes;
```

5. **Frontend**

```javascript
// Generate AI analysis
const analyzeReport = async (reportId) => {
  try {
    const { data } = await apiClient.post(`/ai/reports/${reportId}/analyze`);
    return data.analysis;
  } catch (error) {
    if (error.response?.status === 503) {
      // AI unavailable, show graceful message
      return null;
    }
    throw error;
  }
};

// Component
const ReportView = ({ reportId }) => {
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const { isDoctor } = useAuth();

  const handleAnalyze = async () => {
    const analysis = await analyzeReport(reportId);
    setAiAnalysis(analysis);
  };

  return (
    <div>
      {/* Report content */}
      
      {isDoctor && (
        <div className="ai-section">
          <button onClick={handleAnalyze}>
            🤖 Generate AI Analysis
          </button>
          
          {aiAnalysis && (
            <div className={`ai-result priority-${aiAnalysis.priority}`}>
              <h3>AI Analysis</h3>
              <pre>{aiAnalysis.analysis_text}</pre>
              <small>Generated by {aiAnalysis.model_used}</small>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
```

**Rate Limits Calculation:**

For 250 reports/day:
- 250 reports ÷ 24 hours = ~10 reports/hour
- 10 reports/hour = 1 report every 6 minutes
- Groq limit: 30 requests/minute

**Result:** ✅ You'll use only ~0.15% of your free limit!

**Cost:** $0/month

---

## Infrastructure Summary

### What You Need:

```
┌─────────────────────────────────────────────┐
│           Your Infrastructure                │
├─────────────────────────────────────────────┤
│                                              │
│  Frontend (React PWA)                        │
│  ├─ Vercel/Netlify          [FREE]         │
│  └─ Offline-first with IndexedDB            │
│                                              │
│  Backend (Hono API)                          │
│  ├─ Fly.io/Railway          [FREE]         │
│  └─ Handles all requests                     │
│                                              │
│  Database                                    │
│  ├─ Supabase PostgreSQL     [FREE]         │
│  └─ Multi-tenant (org_id)                   │
│                                              │
│  Image Storage                               │
│  ├─ Supabase Storage        [FREE - 1GB]   │
│  └─ Or Cloudinary           [FREE - 25GB]  │
│                                              │
│  AI Analysis                                 │
│  ├─ Groq API                [FREE]         │
│  ├─ Llama 3.1 70B                           │
│  └─ 30 req/min limit                        │
│                                              │
└─────────────────────────────────────────────┘

Total Monthly Cost: $0 🎉
```

### Architecture Diagram:

```
Hospital Staff
      ↓
 [React PWA]
      ↓
  IndexedDB ←─────┐
      ↓           │ Offline
  [API Server]    │ Storage
      ↓           │
      ├───→ [Supabase DB] ←──── Patient/Case Data
      │
      ├───→ [Supabase Storage] ── Medical Images
      │
      └───→ [Groq API] ─────────── AI Analysis
                                   (Doctor Only)
```

---

## Complete Setup Checklist

### 1. Image Storage (Supabase)
- [ ] Enable Storage in Supabase Dashboard
- [ ] Create bucket: `report-images`
- [ ] Set bucket to Private
- [ ] Add upload controller
- [ ] Add upload route
- [ ] Test image upload from frontend

### 2. AI Analysis (Groq)
- [ ] Sign up at https://console.groq.com
- [ ] Get API key
- [ ] Add to .env: `GROQ_API_KEY=your_key`
- [ ] Install groq-sdk: `npm install groq-sdk`
- [ ] Create AI analysis service
- [ ] Add AI controller (doctor-only)
- [ ] Add AI routes
- [ ] Test analysis generation

### 3. Environment Variables

```bash
# .env
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_key
JWT_SECRET=your_jwt_secret
GROQ_API_KEY=your_groq_key
```

---

## Cost Comparison

| Service | Free Tier | Paid Alternative | Savings |
|---------|-----------|------------------|---------|
| Database | Supabase (500MB) | AWS RDS ($15/mo) | $15/mo |
| Storage | Supabase (1GB) | AWS S3 ($10/mo) | $10/mo |
| AI | Groq (30rpm) | OpenAI ($50/mo) | $50/mo |
| Hosting | Vercel/Railway | VPS ($20/mo) | $20/mo |
| **Total** | **$0/month** | **$95/month** | **$95/mo** |

---

## When to Upgrade

**You'll need to pay only when:**

- Image storage > 1GB (upgrade Supabase to $25/mo for 100GB)
- Database > 500MB (upgrade Supabase)
- AI requests > 30/minute (upgrade to OpenRouter/OpenAI)
- Traffic > free tier limits

**For 250 reports/day, you'll stay free for ~6-12 months!**

---

## Next Steps

1. ✅ Migration successful
2. [ ] Set up Supabase Storage
3. [ ] Get Groq API key
4. [ ] Implement image upload
5. [ ] Implement AI analysis
6. [ ] Test everything
7. [ ] Deploy!

Need help implementing any of these? Just let me know! 🚀
