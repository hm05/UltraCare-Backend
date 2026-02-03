# RAG Implementation Strategy for UltraCare

## Overview

Implement a Retrieval-Augmented Generation (RAG) system to analyze patient reports and provide AI-powered insights visible **only to doctors** on their dashboard.

## Use Case

**What**: AI analyzes patient reports and highlights abnormalities, trends, and important findings

**Where**: Doctor dashboard only - NOT visible on printed reports or staff dashboard

**Volume**: 200-250 reports per day

**Requirement**: Free and reliable solution for live production

## Architecture Options

### Option 1: Ollama + Local Embedding (Recommended for Intranet/Offline)

**Best for**: Phase 1 offline/intranet deployment

**Components**:
- **Ollama**: Run LLMs locally (free, open-source)
- **Llama 3.1 8B**: Fast, capable medical analysis
- **ChromaDB**: Vector database (runs locally)
- **sentence-transformers**: Free embeddings

**Pros**:
✅ Completely free
✅ Works offline (perfect for intranet)
✅ No API rate limits
✅ Patient data stays local (HIPAA compliant)
✅ Fast after initial setup

**Cons**:
❌ Requires server with GPU (8GB VRAM minimum)
❌ Initial setup complexity
❌ Needs maintenance

**Setup**:
```bash
# Install Ollama
curl -fsSL https://ollama.com/install.sh | sh

# Pull medical-optimized model
ollama pull llama3.1:8b

# Install Python dependencies
pip install chromadb sentence-transformers ollama
```

**Implementation**:
```python
# rag/analyzer.py
import ollama
import chromadb
from sentence_transformers import SentenceTransformer

class MedicalRAG:
    def __init__(self):
        self.client = chromadb.Client()
        self.collection = self.client.create_collection("patient_reports")
        self.embedder = SentenceTransformer('all-MiniLM-L6-v2')
    
    def add_report(self, report_id, patient_data, report_content):
        """Store report in vector DB"""
        # Combine patient history + current report
        full_context = f"""
        Patient: {patient_data['name']}, Age: {patient_data['age']}
        Previous Reports: {patient_data.get('history', [])}
        Current Report: {report_content}
        """
        
        embedding = self.embedder.encode(full_context)
        self.collection.add(
            ids=[report_id],
            embeddings=[embedding.tolist()],
            documents=[full_context],
            metadatas=[{"patient_id": patient_data['id']}]
        )
    
    def analyze_report(self, report_id):
        """Generate AI analysis for doctor"""
        # Retrieve report
        results = self.collection.get(ids=[report_id])
        report_text = results['documents'][0]
        
        # Query similar past cases
        embedding = self.embedder.encode(report_text)
        similar = self.collection.query(
            query_embeddings=[embedding.tolist()],
            n_results=3
        )
        
        # Build prompt
        prompt = f"""
        You are a radiology assistant AI. Analyze this medical report and provide:
        
        1. KEY FINDINGS: Summarize main observations
        2. ABNORMALITIES: Highlight any abnormal findings
        3. RECOMMENDATIONS: Suggest follow-up actions
        4. COMPARISON: Compare with patient's history if available
        
        Report:
        {report_text}
        
        Similar Past Cases:
        {similar['documents']}
        
        Provide concise, actionable insights for the doctor.
        """
        
        # Generate analysis
        response = ollama.chat(model='llama3.1:8b', messages=[
            {'role': 'system', 'content': 'You are a medical AI assistant.'},
            {'role': 'user', 'content': prompt}
        ])
        
        return {
            "analysis": response['message']['content'],
            "model": "llama3.1:8b",
            "timestamp": "2024-01-15T10:30:00Z"
        }
```

**Cost**: $0 (requires GPU server)

---

### Option 2: Groq API (Recommended for Cloud/Online)

**Best for**: Fast, free cloud inference

**Components**:
- **Groq API**: Free tier with fast inference
- **Llama 3.1 70B**: Powerful model
- **Supabase pgvector**: Vector storage in your existing DB

**Pros**:
✅ Completely free (generous limits)
✅ Very fast (300 tokens/sec)
✅ No setup needed
✅ Scales automatically

**Cons**:
❌ Requires internet
❌ Rate limits (30 req/min on free tier)
❌ Patient data leaves your server

**Setup**:
```bash
# Get free API key from https://console.groq.com
# Free tier: 30 requests/min, 6000 tokens/min

pip install groq supabase
```

**Implementation**:
```python
# rag/groq_analyzer.py
from groq import Groq
import os

class GroqRAG:
    def __init__(self):
        self.client = Groq(api_key=os.getenv("GROQ_API_KEY"))
    
    def analyze_report(self, patient_data, report_content):
        """Analyze report using Groq"""
        prompt = f"""
        Analyze this radiology report for a doctor's dashboard:
        
        Patient: {patient_data['name']}, {patient_data['age']}yo, {patient_data['gender']}
        Service: {report_content['type']}
        Findings: {report_content['content']}
        
        Provide:
        1. Critical Findings (if any)
        2. Abnormalities to Highlight
        3. Recommended Follow-up
        4. Priority Level (Low/Medium/High)
        
        Be concise and actionable.
        """
        
        completion = self.client.chat.completions.create(
            model="llama-3.1-70b-versatile",
            messages=[
                {"role": "system", "content": "You are a radiology AI assistant."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,
            max_tokens=500
        )
        
        return {
            "analysis": completion.choices[0].message.content,
            "priority": self.extract_priority(completion.choices[0].message.content),
            "model": "llama-3.1-70b"
        }
    
    def extract_priority(self, analysis):
        """Extract priority from analysis"""
        analysis_lower = analysis.lower()
        if "high" in analysis_lower or "critical" in analysis_lower:
            return "high"
        elif "medium" in analysis_lower:
            return "medium"
        return "low"
```

**Free Tier Limits**:
- 30 requests/minute
- 6,000 tokens/minute
- Enough for 200-250 reports/day

**Cost**: $0 (free tier)

---

### Option 3: OpenRouter (Recommended for Best Models)

**Best for**: Access to multiple models, pay-as-you-go

**Components**:
- **OpenRouter**: Gateway to multiple LLMs
- **Claude 3 Haiku**: Fast, cheap, good quality
- **Gemini 1.5 Flash**: Free tier available

**Pros**:
✅ Access to best models (GPT-4, Claude, Gemini)
✅ Extremely cheap ($0.25 per 1M tokens)
✅ Reliable
✅ No setup

**Cons**:
❌ Requires internet
❌ Costs money (but very cheap)
❌ Rate limits

**Setup**:
```bash
# Get API key from https://openrouter.ai
# Many models have free tier

pip install openai  # OpenRouter is OpenAI-compatible
```

**Implementation**:
```python
# rag/openrouter_analyzer.py
from openai import OpenAI

class OpenRouterRAG:
    def __init__(self):
        self.client = OpenAI(
            base_url="https://openrouter.ai/api/v1",
            api_key=os.getenv("OPENROUTER_API_KEY")
        )
    
    def analyze_report(self, patient_data, report_content):
        """Analyze using OpenRouter"""
        completion = self.client.chat.completions.create(
            model="google/gemini-flash-1.5",  # Free tier
            messages=[
                {"role": "system", "content": "You are a radiology AI assistant."},
                {"role": "user", "content": self.build_prompt(patient_data, report_content)}
            ]
        )
        
        return {
            "analysis": completion.choices[0].message.content,
            "model": "gemini-flash-1.5"
        }
```

**Cost**: $0 - $20/month (for 200-250 reports/day)

---

## Recommended Solution for Your Use Case

### Phase 1: Offline/Intranet → **Ollama + ChromaDB**

**Why**: 
- Works without internet (intranet only)
- Free forever
- Patient data never leaves hospital
- Perfect for hospitals with data privacy concerns

**Hardware Needed**:
- Small server with GPU (NVIDIA GTX 1660 or better)
- 16GB RAM
- 500GB storage

**Cost**: 
- Hardware: One-time $500-1000
- Running: $0/month

### Phase 2: Cloud/Online → **Groq API**

**Why**:
- Free tier sufficient for 200-250 reports/day
- Very fast (300 tokens/sec)
- Easy to implement
- Good model quality

**Cost**: $0/month (within free tier)

---

## Database Schema for RAG

```sql
-- Add to migration file
CREATE TABLE ai_analyses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID REFERENCES case_reports(id),
  analysis_text TEXT NOT NULL,
  priority VARCHAR(10) CHECK (priority IN ('low', 'medium', 'high')),
  key_findings TEXT[],
  abnormalities TEXT[],
  recommendations TEXT[],
  model_used VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id)
);

-- Index for fast lookup
CREATE INDEX idx_ai_analyses_report ON ai_analyses(report_id);
CREATE INDEX idx_ai_analyses_priority ON ai_analyses(priority);
```

---

## API Integration

### 1. New Endpoint for AI Analysis

```typescript
// src/controllers/aiAnalysisController.ts
import { GroqRAG } from '../rag/groq_analyzer';

export const generateAIAnalysis = async (c: AppContext) => {
  try {
    const { reportId } = c.req.param();
    const user = c.get('user');
    
    // Only doctors can access
    if (user.role !== 'doctor') {
      return c.json({ error: 'Forbidden' }, 403);
    }
    
    const supabase = getSupabase(c.env);
    
    // Get report data
    const { data: report, error } = await supabase
      .from('case_reports')
      .select(`
        *,
        case:cases (
          patient:patients (
            id, name, age, gender, phone
          )
        )
      `)
      .eq('id', reportId)
      .single();
    
    if (error || !report) {
      return c.json({ error: 'Report not found' }, 404);
    }
    
    // Check if analysis already exists
    const { data: existing } = await supabase
      .from('ai_analyses')
      .select('*')
      .eq('report_id', reportId)
      .maybeSingle();
    
    if (existing) {
      return c.json({ analysis: existing });
    }
    
    // Generate new analysis
    const rag = new GroqRAG();
    const analysis = await rag.analyze_report(
      report.case.patient,
      report
    );
    
    // Store analysis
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
      return c.json({ error: 'Failed to save analysis' }, 500);
    }
    
    return c.json({ analysis: saved });
  } catch (err) {
    console.error('AI analysis error:', err);
    return c.json({ error: 'Internal Server Error' }, 500);
  }
};
```

### 2. Add to Routes

```typescript
// src/routes/ai.ts
import { Hono } from 'hono';
import { authMiddleware, doctorOnly } from '../middleware/auth';
import { generateAIAnalysis } from '../controllers/aiAnalysisController';

const aiRoutes = new Hono();

aiRoutes.post(
  '/reports/:reportId/analyze',
  authMiddleware,
  doctorOnly,
  generateAIAnalysis
);

export default aiRoutes;
```

### 3. Update Doctor Dashboard

```typescript
// Modify dashboardController.ts to include AI summaries
export const getDoctorDashboard = async (c: AppContext) => {
  // ... existing code ...
  
  // Get AI analyses for today's reports
  const { data: aiAnalyses } = await supabase
    .from('ai_analyses')
    .select('*')
    .gte('created_at', startOfDay)
    .lte('created_at', endOfDay)
    .eq('priority', 'high'); // Only high priority
  
  return c.json({
    // ... existing data ...
    aiHighlights: aiAnalyses || []
  });
};
```

---

## Frontend Integration

```javascript
// components/DoctorDashboard.js
const DoctorDashboard = () => {
  const [aiHighlights, setAiHighlights] = useState([]);
  
  useEffect(() => {
    const fetchDashboard = async () => {
      const { data } = await apiClient.get('/dashboard/doctor');
      setAiHighlights(data.aiHighlights || []);
    };
    fetchDashboard();
  }, []);
  
  return (
    <div>
      {/* Existing dashboard content */}
      
      {aiHighlights.length > 0 && (
        <div className="ai-highlights">
          <h2>🤖 AI-Detected Highlights</h2>
          <div className="alert alert-warning">
            <p>The following reports require your attention:</p>
            {aiHighlights.map((highlight) => (
              <div key={highlight.id} className="highlight-card">
                <span className="priority-badge high">High Priority</span>
                <p>{highlight.analysis_text}</p>
                <button onClick={() => viewReport(highlight.report_id)}>
                  View Report
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// Individual report view
const ReportView = ({ reportId }) => {
  const [aiAnalysis, setAiAnalysis] = useState(null);
  
  const generateAnalysis = async () => {
    const { data } = await apiClient.post(`/reports/${reportId}/analyze`);
    setAiAnalysis(data.analysis);
  };
  
  return (
    <div>
      {/* Report content */}
      
      <div className="ai-section doctor-only">
        <button onClick={generateAnalysis}>Generate AI Analysis</button>
        
        {aiAnalysis && (
          <div className="ai-analysis">
            <h3>AI Analysis <span className="badge">{aiAnalysis.priority}</span></h3>
            <div className="analysis-content">
              {aiAnalysis.analysis_text}
            </div>
            <small>Generated by {aiAnalysis.model_used}</small>
          </div>
        )}
      </div>
    </div>
  );
};
```

---

## Hiding AI from Reports/Staff

### 1. CSS - Hide on Print

```css
/* Hide AI sections when printing */
@media print {
  .ai-section,
  .ai-highlights,
  .doctor-only {
    display: none !important;
  }
}
```

### 2. Role-Based Rendering

```javascript
const { isDoctor } = useAuth();

{isDoctor && (
  <div className="ai-section">
    {/* AI content only visible to doctors */}
  </div>
)}
```

### 3. Server-Side Filtering

```typescript
// Ensure AI data never sent to staff
if (user.role === 'staff') {
  // Remove AI fields from response
  delete response.aiHighlights;
  delete response.aiAnalysis;
}
```

---

## Offline/Intranet Deployment (Phase 1)

### Architecture

```
[Hospital Intranet]
├── Backend Server (Hono API)
├── Database Server (Supabase/PostgreSQL)
├── AI Server (Ollama + ChromaDB)
└── Frontend (React) served via nginx
```

### Setup Steps

1. **Set up internal network**
```bash
# All servers on same LAN
Backend: 192.168.1.10:3000
Database: 192.168.1.11:5432
AI Server: 192.168.1.12:11434 (Ollama)
Frontend: 192.168.1.13:80
```

2. **Configure Ollama server**
```bash
# On AI server (needs GPU)
curl -fsSL https://ollama.com/install.sh | sh
ollama serve
ollama pull llama3.1:8b-instruct-q5_K_M  # Medical optimized
```

3. **Backend connects to Ollama**
```typescript
// config.ts
export const AI_CONFIG = {
  ollamaUrl: process.env.OLLAMA_URL || 'http://192.168.1.12:11434',
  model: 'llama3.1:8b-instruct-q5_K_M'
};
```

4. **No internet required**
- All services run locally
- Frontend served from internal server
- Database replication for backup
- Works during internet outages

---

## Cost Comparison (200-250 reports/day)

| Solution | Setup Cost | Monthly Cost | Requires Internet | Data Privacy |
|----------|------------|--------------|-------------------|--------------|
| **Ollama (Local)** | $500-1000 | $0 | ❌ No | ✅ Best |
| **Groq API** | $0 | $0 | ✅ Yes | ⚠️ Data leaves server |
| **OpenRouter** | $0 | $10-20 | ✅ Yes | ⚠️ Data leaves server |
| **OpenAI GPT-4** | $0 | $150-200 | ✅ Yes | ⚠️ Data leaves server |

---

## Final Recommendation

### For Phase 1 (Offline/Intranet): **Ollama + ChromaDB**

**Setup**:
1. Buy small GPU server (~$800)
2. Install Ollama + Llama 3.1 8B
3. Install ChromaDB for embeddings
4. Deploy on hospital LAN
5. Configure backend to call Ollama API

**Benefits**:
- Works offline (perfect for intranet)
- Free forever
- Patient data never leaves hospital
- HIPAA compliant
- 200-250 reports/day easily handled

### For Phase 2 (Cloud/Online): **Groq API**

**Setup**:
1. Get free Groq API key
2. Add environment variable
3. Deploy backend to cloud
4. Done!

**Benefits**:
- Zero cost (free tier)
- Fast inference
- Easy to implement
- Scales automatically

---

## Next Steps

1. Choose solution based on deployment (intranet vs cloud)
2. Add `ai_analyses` table to migration
3. Implement RAG controller
4. Add routes with doctor-only access
5. Update doctor dashboard to show AI highlights
6. Add CSS to hide AI on prints
7. Test with sample reports

Want me to implement any of these solutions?
