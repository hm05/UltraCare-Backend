# Complete Setup Guide: Supabase Storage + Vision AI for Radiology

## 🔍 Important Note About Vision AI

**Groq Limitation:** Groq currently only supports text models (Llama 3.1), **NOT vision/image analysis**.

For radiology image analysis, you need a **vision-capable model**. Here are your FREE options:

---

## 🤖 Best FREE Vision AI for Medical Images

### Option 1: Google Gemini 1.5 Flash (Recommended) ⭐

**Why Best for You:**
- ✅ **FREE** - 15 requests/minute free tier
- ✅ **Vision capable** - Analyzes images directly
- ✅ **Large context** - Can handle multiple images + text
- ✅ **Fast** - Similar to Groq speed
- ✅ **Good at medical** - Trained on medical literature

**Free Tier Limits:**
- 15 requests/minute
- 1 million tokens/day
- **Perfect for 200-250 reports/day**

**Setup Guide Below** ⬇️

---

### Option 2: Groq (Text) + Gemini (Vision) Hybrid

**Best of both worlds:**
- Use Gemini for image analysis
- Use Groq for text-only analysis
- Cheaper and faster overall

---

## 📸 Part 1: Supabase Storage Setup

### Step 1: Create Storage Bucket

1. **Go to Supabase Dashboard**
   - Open https://supabase.com
   - Select your UltraCare project

2. **Navigate to Storage**
   - Click **Storage** in left sidebar
   - Click **"Create a new bucket"**

3. **Create Bucket**
   - Name: `report-images`
   - Public bucket: **NO** (keep private for HIPAA)
   - File size limit: 5 MB
   - Allowed MIME types: `image/jpeg, image/png, image/jpg`
   - Click **Create bucket**

### Step 2: Set Up Storage Policies

1. **Click on `report-images` bucket**

2. **Go to Policies tab**

3. **Add Upload Policy**
   - Click **"New Policy"**
   - Select **"Upload"**
   - Name: `Allow authenticated uploads`
   - Policy definition:
   
   ```sql
   -- Allow authenticated users to upload
   (bucket_id = 'report-images'::text)
   AND (auth.role() = 'authenticated')
   ```

4. **Add Download Policy**
   - Click **"New Policy"**
   - Select **"Download"**
   - Name: `Allow authenticated downloads`
   - Policy definition:
   
   ```sql
   -- Allow authenticated users to download
   (bucket_id = 'report-images'::text)
   AND (auth.role() = 'authenticated')
   ```

5. **Click Save**

### Step 3: Backend Upload Implementation

Install Supabase client (if not already):
```bash
npm install @supabase/supabase-js
```

Create upload controller:

```typescript
// src/controllers/uploadController.ts
import { AppContext } from '../types';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // Use service role for server-side
);

export const uploadReportImage = async (c: AppContext) => {
  try {
    const user = c.get('user');
    
    // Only doctors can upload
    if (user.role !== 'doctor') {
      return c.json({ error: 'Forbidden' }, 403);
    }

    // Get file from form data
    const formData = await c.req.formData();
    const file = formData.get('image') as File;
    
    if (!file) {
      return c.json({ error: 'No image provided' }, 400);
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      return c.json({ 
        error: 'Invalid file type. Use JPG or PNG only' 
      }, 400);
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      return c.json({ 
        error: `File too large. Max size is 5MB` 
      }, 400);
    }

    // Generate unique filename
    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const filename = `${user.organizationId}/${timestamp}-${sanitizedName}`;

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from('report-images')
      .upload(filename, buffer, {
        contentType: file.type,
        upsert: false, // Don't overwrite existing files
        cacheControl: '3600' // Cache for 1 hour
      });

    if (error) {
      console.error('Supabase upload error:', error);
      return c.json({ error: 'Upload failed: ' + error.message }, 500);
    }

    // Get public URL (or signed URL for private buckets)
    const { data: urlData } = supabase.storage
      .from('report-images')
      .getPublicUrl(filename);

    return c.json({
      success: true,
      url: urlData.publicUrl,
      filename: data.path
    });

  } catch (err: any) {
    console.error('Error uploading:', err);
    return c.json({ error: 'Internal Server Error' }, 500);
  }
};

// Delete image
export const deleteReportImage = async (c: AppContext) => {
  try {
    const user = c.get('user');
    const { filename } = c.req.param();
    
    if (user.role !== 'doctor') {
      return c.json({ error: 'Forbidden' }, 403);
    }

    const { error } = await supabase.storage
      .from('report-images')
      .remove([filename]);

    if (error) {
      return c.json({ error: 'Delete failed' }, 500);
    }

    return c.json({ success: true });
  } catch (err) {
    return c.json({ error: 'Internal Server Error' }, 500);
  }
};
```

Add routes:

```typescript
// src/routes/upload.ts
import { Hono } from 'hono';
import { authMiddleware, doctorOnly } from '../middleware/auth';
import { uploadReportImage, deleteReportImage } from '../controllers/uploadController';

const uploadRoutes = new Hono();

uploadRoutes.post('/image', authMiddleware, doctorOnly, uploadReportImage);
uploadRoutes.delete('/image/:filename', authMiddleware, doctorOnly, deleteReportImage);

export default uploadRoutes;
```

Register in main router:

```typescript
// src/routes/index.ts
import uploadRoutes from './upload';

// ... other routes
app.route('/upload', uploadRoutes);
```

### Step 4: Frontend Implementation

```javascript
// utils/uploadImage.js
import apiClient from '../api/client';

export const uploadReportImage = async (file, onProgress) => {
  // Validate on client side first
  const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Invalid file type. Use JPG or PNG only');
  }

  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    throw new Error('File too large. Max size is 5MB');
  }

  // Create form data
  const formData = new FormData();
  formData.append('image', file);

  // Upload with progress
  const { data } = await apiClient.post('/upload/image', formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    onUploadProgress: (progressEvent) => {
      const percentCompleted = Math.round(
        (progressEvent.loaded * 100) / progressEvent.total
      );
      onProgress?.(percentCompleted);
    }
  });

  return data.url;
};
```

React component:

```javascript
// components/ImageUpload.jsx
import { useState } from 'react';
import { uploadReportImage } from '../utils/uploadImage';

export const ImageUpload = ({ onImageUploaded }) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState(null);

  const handleFileSelect = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Show preview
    setPreview(URL.createObjectURL(file));

    try {
      setUploading(true);
      setProgress(0);

      // Upload to Supabase
      const url = await uploadReportImage(file, setProgress);

      // Notify parent
      onImageUploaded(url);

      alert('Image uploaded successfully!');
    } catch (error) {
      alert('Upload failed: ' + error.message);
      setPreview(null);
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  return (
    <div className="image-upload">
      <input
        type="file"
        accept="image/jpeg,image/png,image/jpg"
        onChange={handleFileSelect}
        disabled={uploading}
      />

      {preview && (
        <div className="preview">
          <img src={preview} alt="Preview" style={{ maxWidth: '300px' }} />
        </div>
      )}

      {uploading && (
        <div className="progress">
          <div className="progress-bar" style={{ width: `${progress}%` }}>
            {progress}%
          </div>
        </div>
      )}
    </div>
  );
};
```

---

## 🤖 Part 2: Google Gemini Vision AI Setup

### Step 1: Get API Key

1. **Go to Google AI Studio**
   - Visit https://aistudio.google.com/app/apikey

2. **Create API Key**
   - Click **"Get API key"**
   - Click **"Create API key in new project"**
   - Copy the API key

3. **Add to .env**
   ```bash
   GOOGLE_AI_API_KEY=your_key_here
   ```

### Step 2: Install Google AI SDK

```bash
npm install @google/generative-ai
```

### Step 3: Create Vision AI Service

```typescript
// src/services/visionAIService.ts
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY!);

export const analyzeRadiologyImage = async (
  imageUrl: string,
  reportText: string,
  patientData: any
) => {
  try {
    // Use Gemini 1.5 Flash for vision
    const model = genAI.getGenerativeModel({ 
      model: "gemini-1.5-flash" 
    });

    // Fetch image from URL
    const imageResponse = await fetch(imageUrl);
    const imageBuffer = await imageResponse.arrayBuffer();
    const imageBase64 = Buffer.from(imageBuffer).toString('base64');

    // Create prompt
    const prompt = `
You are an expert radiologist AI assistant. Analyze this medical image and report.

Patient Information:
- Name: ${patientData.name}
- Age: ${patientData.age} years
- Gender: ${patientData.gender}

Report Findings:
${reportText}

Based on the image and report, provide:

1. KEY VISUAL FINDINGS
   - List main observations from the image
   - Highlight any abnormalities visible

2. CLINICAL SIGNIFICANCE
   - What these findings might indicate
   - Priority level (Low/Medium/High)

3. RECOMMENDED FOLLOW-UP
   - Additional imaging if needed
   - Specialist consultation recommendations
   - Timeline for follow-up

4. STRUCTURED ASSESSMENT
   - Normal/Abnormal classification
   - Confidence level (Low/Medium/High)
   - Critical findings (if any)

Be concise, professional, and actionable. Focus on clinically relevant information.
    `;

    // Generate analysis with image
    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: imageBase64
        }
      },
      { text: prompt }
    ]);

    const response = await result.response;
    const analysis = response.text();

    // Extract priority
    let priority = 'low';
    const lowerAnalysis = analysis.toLowerCase();
    if (lowerAnalysis.includes('high priority') || 
        lowerAnalysis.includes('critical') ||
        lowerAnalysis.includes('urgent')) {
      priority = 'high';
    } else if (lowerAnalysis.includes('medium priority') || 
               lowerAnalysis.includes('moderate')) {
      priority = 'medium';
    }

    return {
      analysis,
      priority,
      model: 'gemini-1.5-flash',
      hasVision: true,
      timestamp: new Date().toISOString()
    };

  } catch (error: any) {
    console.error('Vision AI error:', error);
    throw new Error('AI analysis failed: ' + error.message);
  }
};
```

### Step 4: Create AI Analysis Controller

```typescript
// src/controllers/aiController.ts
import { AppContext } from '../types';
import { analyzeRadiologyImage } from '../services/visionAIService';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const analyzeReportWithImage = async (c: AppContext) => {
  try {
    const user = c.get('user');
    
    // Only doctors can access AI
    if (user.role !== 'doctor') {
      return c.json({ error: 'Forbidden - Doctor only' }, 403);
    }

    const { reportId } = c.req.param();

    // Get report with patient data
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

    // Check if image exists
    if (!report.image_url) {
      return c.json({ 
        error: 'No image available for this report' 
      }, 400);
    }

    // Check if analysis already exists
    const { data: existing } = await supabase
      .from('ai_analyses')
      .select('*')
      .eq('report_id', reportId)
      .maybeSingle();

    if (existing) {
      return c.json({ 
        analysis: existing,
        cached: true 
      });
    }

    // Extract patient data
    const patientData = Array.isArray(report.case.patient)
      ? report.case.patient[0]
      : report.case.patient;

    // Generate AI analysis with vision
    const analysis = await analyzeRadiologyImage(
      report.image_url,
      report.content,
      patientData
    );

    // Save to database
    const { data: saved, error: saveError } = await supabase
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

    if (saveError) {
      console.error('Error saving analysis:', saveError);
    }

    return c.json({ 
      analysis: saved || analysis,
      cached: false 
    });

  } catch (err: any) {
    console.error('AI analysis error:', err);
    return c.json({ 
      error: 'AI analysis failed',
      details: err.message 
    }, 500);
  }
};
```

### Step 5: Add AI Routes

```typescript
// src/routes/ai.ts
import { Hono } from 'hono';
import { authMiddleware, doctorOnly } from '../middleware/auth';
import { analyzeReportWithImage } from '../controllers/aiController';

const aiRoutes = new Hono();

aiRoutes.post(
  '/reports/:reportId/analyze',
  authMiddleware,
  doctorOnly,
  analyzeReportWithImage
);

export default aiRoutes;
```

Register in main router:

```typescript
// src/routes/index.ts
import aiRoutes from './ai';

app.route('/ai', aiRoutes);
```

### Step 6: Create AI Analyses Table

Add this to your migration:

```sql
-- Create ai_analyses table
CREATE TABLE IF NOT EXISTS ai_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES case_reports(id) ON DELETE CASCADE,
  analysis_text TEXT NOT NULL,
  priority VARCHAR(10) CHECK (priority IN ('low', 'medium', 'high')),
  model_used VARCHAR(50),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast lookup
CREATE INDEX idx_ai_analyses_report ON ai_analyses(report_id);
CREATE INDEX idx_ai_analyses_priority ON ai_analyses(priority);

-- Ensure one analysis per report
CREATE UNIQUE INDEX idx_ai_analyses_unique ON ai_analyses(report_id);
```

### Step 7: Frontend Integration

```javascript
// components/ReportView.jsx
import { useState } from 'react';
import apiClient from '../api/client';

export const ReportView = ({ report, patient }) => {
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const { isDoctor } = useAuth();

  const handleAnalyze = async () => {
    try {
      setAnalyzing(true);
      
      const { data } = await apiClient.post(
        `/ai/reports/${report.id}/analyze`
      );
      
      setAiAnalysis(data.analysis);
      
      if (data.cached) {
        console.log('Loaded cached analysis');
      }
    } catch (error) {
      alert('AI analysis failed: ' + error.response?.data?.error);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="report-view">
      {/* Report content */}
      <div className="report-content">
        <h2>Report for {patient.name}</h2>
        
        {report.image_url && (
          <div className="report-image">
            <img src={report.image_url} alt="Medical scan" />
          </div>
        )}
        
        <div className="report-text">
          <h3>Findings:</h3>
          <p>{report.content}</p>
        </div>
      </div>

      {/* AI Analysis Section (Doctor Only) */}
      {isDoctor && report.image_url && (
        <div className="ai-section">
          <button 
            onClick={handleAnalyze}
            disabled={analyzing}
            className="btn-analyze"
          >
            {analyzing ? '🤖 Analyzing...' : '🤖 AI Analysis'}
          </button>

          {aiAnalysis && (
            <div className={`ai-result priority-${aiAnalysis.priority}`}>
              <div className="priority-badge">
                Priority: {aiAnalysis.priority.toUpperCase()}
              </div>
              
              <div className="analysis-content">
                <pre>{aiAnalysis.analysis_text}</pre>
              </div>
              
              <div className="analysis-meta">
                <small>
                  Generated by {aiAnalysis.model_used} • 
                  {new Date(aiAnalysis.created_at).toLocaleString()}
                </small>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
```

CSS for hiding AI on print:

```css
/* Hide AI from prints and staff */
@media print {
  .ai-section,
  .btn-analyze {
    display: none !important;
  }
}

.ai-result {
  margin-top: 20px;
  padding: 20px;
  border-radius: 8px;
  background: #f5f5f5;
}

.ai-result.priority-high {
  border-left: 4px solid #dc3545;
  background: #fff5f5;
}

.ai-result.priority-medium {
  border-left: 4px solid #ffc107;
  background: #fffdf5;
}

.ai-result.priority-low {
  border-left: 4px solid #28a745;
  background: #f5fff5;
}

.priority-badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 4px;
  font-weight: bold;
  margin-bottom: 10px;
}

.analysis-content {
  white-space: pre-wrap;
  line-height: 1.6;
}
```

---

## 🧪 Testing Guide

### Test Image Upload

```bash
# Create a test image
curl -X POST http://localhost:3000/upload/image \
  -H "Authorization: Bearer DOCTOR_TOKEN" \
  -F "image=@/path/to/xray.jpg"
```

Expected response:
```json
{
  "success": true,
  "url": "https://your-project.supabase.co/storage/v1/object/public/report-images/org-id/12345-xray.jpg",
  "filename": "org-id/12345-xray.jpg"
}
```

### Test AI Analysis

```bash
# Analyze report with image
curl -X POST http://localhost:3000/ai/reports/REPORT_ID/analyze \
  -H "Authorization: Bearer DOCTOR_TOKEN"
```

Expected response:
```json
{
  "analysis": {
    "id": "...",
    "report_id": "...",
    "analysis_text": "KEY VISUAL FINDINGS:\n- Normal chest anatomy\n...",
    "priority": "low",
    "model_used": "gemini-1.5-flash",
    "created_at": "..."
  },
  "cached": false
}
```

---

## 💰 Cost Analysis

### Free Tier Limits (Gemini 1.5 Flash)

- **15 requests per minute**
- **1 million tokens per day**
- **1,500 requests per day**

### Your Usage (250 reports/day)

- 250 reports × 1 analysis = **250 requests/day**
- Well within free tier! ✅

---

## 🚀 Complete Checklist

### Supabase Storage
- [ ] Create `report-images` bucket
- [ ] Set bucket to private
- [ ] Configure upload policy
- [ ] Configure download policy
- [ ] Add upload controller
- [ ] Add upload route
- [ ] Test image upload

### Gemini Vision AI
- [ ] Get Google AI API key
- [ ] Add to .env file
- [ ] Install @google/generative-ai
- [ ] Create vision AI service
- [ ] Create AI controller
- [ ] Add AI routes
- [ ] Create ai_analyses table
- [ ] Test AI analysis

### Frontend
- [ ] Create ImageUpload component
- [ ] Add to report creation form
- [ ] Create AI analysis button
- [ ] Display analysis results
- [ ] Add CSS to hide from print
- [ ] Test end-to-end workflow

---

## 📊 Complete Workflow

1. **Doctor uploads X-ray image**
   - Frontend → `/upload/image` → Supabase Storage
   - Returns image URL

2. **Doctor updates report with image**
   - PATCH `/cases/:id/reports/:id/image`
   - Saves URL to `case_reports.image_url`

3. **Doctor requests AI analysis**
   - POST `/ai/reports/:id/analyze`
   - Gemini analyzes image + text
   - Saves to `ai_analyses` table

4. **AI insights shown on dashboard**
   - GET `/dashboard/doctor`
   - Returns high-priority analyses
   - Doctor sees critical cases first

---

## 🔒 Security Notes

- ✅ Images stored in private Supabase bucket
- ✅ Only authenticated users can upload/download
- ✅ AI analysis only accessible to doctors
- ✅ AI results not included in printed reports
- ✅ All API calls require JWT authentication

---

## Need Help?

If you get stuck:
1. Check Supabase logs (Dashboard → Logs)
2. Check browser console for errors
3. Verify API keys are correct
4. Test with curl first before frontend

Ready to implement? Let me know! 🚀
