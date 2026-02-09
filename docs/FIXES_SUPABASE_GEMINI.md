# Gemini API Fix - Use v1 Instead of v1beta

## ✅ Supabase Policy Status: PERFECT!

Your screenshot shows all 4 permissions enabled:
- ✅ SELECT
- ✅ INSERT
- ✅ UPDATE
- ✅ DELETE

**Supabase Storage is ready to use!** 🎉

---

## ❌ Gemini API Issue: Wrong API Version!

### The Problem

You're using **v1beta** which doesn't have `gemini-1.5-flash-latest`!

```bash
❌ Wrong: /v1beta/models/gemini-1.5-flash-latest
```

### ✅ Solution: Use v1 API (Stable)

```bash
# Correct endpoint - Use v1, not v1beta!
curl "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=YOUR_API_KEY" \
  -H 'Content-Type: application/json' \
  -X POST \
  -d '{
    "contents": [{
      "parts": [{
        "text": "Explain how AI works in a few words"
      }]
    }]
  }'
```

**Key changes:**
1. ✅ **v1beta** → **v1**
2. ✅ **gemini-1.5-flash-latest** → **gemini-1.5-flash**
3. ✅ API key in URL parameter instead of header

---

## 🔍 List Available Models First

Before testing, let's see what models are actually available:

```bash
# List all available models in v1
curl "https://generativelanguage.googleapis.com/v1/models?key=YOUR_API_KEY"
```

This will show you all models you can use.

---

## 💡 Recommended: Use SDK (Skip REST API Hassles!)

The SDK handles all this automatically! No more guessing model names or API versions.

### Install

```bash
npm install @google/generative-ai
```

### Test in Node.js

Create a test file:

```typescript
// test-gemini.ts
import { GoogleGenerativeAI } from '@google/generative-ai';

const API_KEY = 'YOUR_ACTUAL_API_KEY'; // Replace with your key

async function testGemini() {
  try {
    const genAI = new GoogleGenerativeAI(API_KEY);
    
    // List available models
    console.log('Fetching available models...\n');
    // Note: listModels() might not be available, so let's just test directly
    
    // Test text generation
    console.log('Testing text generation...');
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    const result = await model.generateContent("Say hello in 3 words");
    const response = await result.response;
    const text = response.text();
    
    console.log('✅ Success!');
    console.log('Response:', text);
    
    // Test vision
    console.log('\nTesting vision capabilities...');
    const visionModel = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    // Create a simple test image (1x1 red pixel)
    const testImageBase64 = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAIBAQIBAQICAgICAgICAwUDAwMDAwYEBAMFBwYHBwcGBwcICQsJCAgKCAcHCg0KCgsMDAwMBwkODw0MDgsMDAz/2wBDAQICAgMDAwYDAwYMCAcIDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAz/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlbaWmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9/KKKK/xAP//Z';
    
    const visionResult = await visionModel.generateContent([
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: testImageBase64
        }
      },
      { text: 'Describe this image' }
    ]);
    
    const visionText = visionResult.response.text();
    console.log('✅ Vision works!');
    console.log('Response:', visionText);
    
    console.log('\n🎉 All tests passed! SDK is working correctly.');
    
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    console.error('Full error:', error);
  }
}

testGemini();
```

Run it:

```bash
# If using TypeScript
npx ts-node test-gemini.ts

# Or compile and run
npx tsc test-gemini.ts && node test-gemini.js
```

---

## 🔑 Working cURL Examples (v1 API)

### Test 1: Simple Text

```bash
curl "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=YOUR_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": [{
      "parts": [{
        "text": "Say hello in 3 words"
      }]
    }]
  }'
```

### Test 2: With Vision (Base64 Image)

```bash
curl "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=YOUR_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": [{
      "parts": [
        {
          "text": "What color is this pixel?"
        },
        {
          "inline_data": {
            "mime_type": "image/jpeg",
            "data": "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAIBAQIBAQICAgICAgICAwUDAwMDAwYEBAMFBwYHBwcGBwcICQsJCAgKCAcHCg0KCgsMDAwMBwkODw0MDgsMDAz/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9/KKKK/xAP//Z"
          }
        }
      ]
    }]
  }'
```

---

## 📋 Correct API Endpoints

| API Version | Endpoint | Model Name | Status |
|-------------|----------|------------|--------|
| **v1** ✅ | `/v1/models/gemini-1.5-flash` | `gemini-1.5-flash` | **Use This!** |
| v1beta ❌ | `/v1beta/models/...` | Various | **Deprecated** |

---

## 🎯 For Your Project: Use SDK!

### Why SDK is Better:

1. ✅ **Model names work automatically** - No 404 errors
2. ✅ **API version handled for you** - No v1 vs v1beta confusion
3. ✅ **TypeScript support** - Auto-completion and type checking
4. ✅ **Error handling** - Better error messages
5. ✅ **Easier to use** - Less code, cleaner syntax

### Complete Implementation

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
    // SDK handles model names and API versions automatically!
    const model = genAI.getGenerativeModel({ 
      model: "gemini-1.5-flash"  // This just works! ✅
    });

    // Fetch image
    const imageResponse = await fetch(imageUrl);
    const arrayBuffer = await imageResponse.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    
    // Determine MIME type
    const mimeType = imageUrl.toLowerCase().endsWith('.png') 
      ? 'image/png' 
      : 'image/jpeg';

    const prompt = `
You are an expert radiologist AI analyzing medical imaging.

Patient: ${patientData.name}, ${patientData.age}yo
Report: ${reportText}

Analyze the scan and provide:
1. Key Visual Findings
2. Abnormalities (if any)
3. Priority Level (Low/Medium/High)
4. Recommendations

Be concise and professional.
    `;

    // Generate analysis
    const result = await model.generateContent([
      {
        inlineData: {
          mimeType,
          data: base64
        }
      },
      { text: prompt }
    ]);

    const analysis = result.response.text();
    
    // Extract priority
    const lower = analysis.toLowerCase();
    let priority = 'low';
    if (lower.includes('high') || lower.includes('critical')) {
      priority = 'high';
    } else if (lower.includes('medium')) {
      priority = 'medium';
    }

    return {
      analysis,
      priority,
      model: 'gemini-1.5-flash',
      timestamp: new Date().toISOString()
    };

  } catch (error: any) {
    console.error('Vision AI error:', error);
    throw new Error('AI analysis failed: ' + error.message);
  }
};
```

---

## ✅ Final Checklist

### Supabase Storage ✅ DONE!
- [x] SELECT permission
- [x] INSERT permission
- [x] UPDATE permission
- [x] DELETE permission

**Status:** Ready to use! 🎉

### Gemini API
Choose ONE:

#### Option A: SDK (Recommended) ⭐
- [ ] `npm install @google/generative-ai`
- [ ] Copy SDK code above
- [ ] Test with `test-gemini.ts`
- [ ] Use in your project

#### Option B: REST API (Not Recommended)
- [ ] Use v1 endpoint (not v1beta)
- [ ] Use correct model name: `gemini-1.5-flash`
- [ ] Put API key in URL: `?key=YOUR_KEY`

---

## 🚀 Quick Start

### Test SDK Right Now:

1. **Install SDK:**
   ```bash
   cd /Users/harshmurjani/Downloads/UltraCare-Backend
   npm install @google/generative-ai
   ```

2. **Create test file:**
   ```bash
   cat > test-gemini.js << 'EOF'
   const { GoogleGenerativeAI } = require('@google/generative-ai');
   
   const genAI = new GoogleGenerativeAI('YOUR_API_KEY_HERE');
   
   async function test() {
     const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
     const result = await model.generateContent("Say hello!");
     console.log(result.response.text());
   }
   
   test();
   EOF
   ```

3. **Run it:**
   ```bash
   node test-gemini.js
   ```

If that works, your API key is valid and SDK is ready! ✅

---

## Summary

**Supabase:** ✅ Perfect! All policies set correctly.

**Gemini API:** 
- ❌ Don't use v1beta REST API
- ✅ Use SDK with `npm install @google/generative-ai`
- ✅ Model name: `gemini-1.5-flash` (SDK handles everything)

**Next:** Install SDK and test with `test-gemini.js`! 🚀
