# Better Storage Solutions for DICOM Files

## ⚠️ Critical Issue

- **DICOM file size**: 25-100MB each
- **Supabase free tier**: 1GB total
- **Problem**: 1GB ÷ 100MB = **Only 10 reports maximum!**

You need a better solution for production use with hundreds of hospitals!

---

## 🎯 Best FREE Storage Solutions for DICOM Files

### Option 1: Cloudflare R2 (Recommended) ⭐⭐⭐

**Why Best:**
- ✅ **10 GB free storage**
- ✅ **No egress fees** (downloading is FREE!)
- ✅ **S3-compatible API** (easy to use)
- ✅ **100 reports = 10GB** (still manageable with free tier)

**Free Tier:**
- 10 GB storage
- 10 million reads/month
- 1 million writes/month
- **Zero egress fees** (Supabase charges for downloads!)

**Pricing After Free:**
- $0.015/GB/month (~$1.50 for 100GB)
- Still NO egress fees!

**Setup:**
```bash
npm install @aws-sdk/client-s3
```

```typescript
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

// Upload DICOM file
const upload = new PutObjectCommand({
  Bucket: 'ultracare-dicom',
  Key: `${orgId}/${timestamp}-${filename}`,
  Body: buffer,
  ContentType: 'application/dicom'
});

await r2.send(upload);
```

**Cost for 100 reports/month:**
- Storage: 10GB = **FREE**
- Downloads (patients viewing): **FREE** (no egress!)
- **Total monthly cost: $0**

---

### Option 2: Backblaze B2 (Most Generous) ⭐⭐⭐⭐⭐

**Why Even Better:**
- ✅ **10 GB free storage** (same as R2)
- ✅ **1 GB free egress per day** (~30GB/month)
- ✅ **S3-compatible API**
- ✅ **Very cheap after free tier**

**Free Tier:**
- 10 GB storage (FREE forever)
- First 1 GB download/day FREE
- ~100 reports at 100MB each

**Pricing After Free:**
- $0.005/GB/month (50¢ for 100GB!)
- $0.01/GB download (after 1GB/day free)

**Setup:**
```bash
npm install @aws-sdk/client-s3
```

```typescript
import { S3Client } from '@aws-sdk/client-s3';

const b2 = new S3Client({
  region: 'us-west-004',
  endpoint: 'https://s3.us-west-004.backblazeb2.com',
  credentials: {
    accessKeyId: process.env.B2_APP_KEY_ID!,
    secretAccessKey: process.env.B2_APP_KEY!,
  },
});

// Same S3 API as Cloudflare R2
```

**Cost for 1000 reports (100GB):**
- Storage: $0.50/month
- Downloads (5GB/day average): $15/month
- **Total: ~$15.50/month** for unlimited hospitals!

---

### Option 3: Wasabi (Unlimited Egress) ⭐⭐⭐⭐

**Why Good:**
- ✅ **1 TB minimum** (but charged for full TB)
- ✅ **Unlimited downloads** (no egress fees)
- ✅ **S3-compatible**

**Pricing:**
- $6.99/month for 1TB (minimum)
- No egress fees
- **Good value if you have many hospitals**

**When to Use:**
- When you exceed 10GB
- When you have heavy download usage
- Better than Supabase paid tier ($25 for 100GB)

---

### Option 4: MinIO Self-Hosted (Free Forever) ⭐⭐⭐

**Why Interesting:**
- ✅ **Unlimited storage** (your own server)
- ✅ **S3-compatible API**
- ✅ **Complete control**

**Setup:**
- Install on any server (VPS, AWS EC2, etc.)
- $5/month VPS = 50GB-100GB storage
- You own your data

**When to Use:**
- When you outgrow free tiers
- For complete HIPAA compliance
- Want data in India/specific region

---

## 📊 Comparison for YOUR Use Case

**Scenario: 250 reports/day, 50MB average, 100 hospitals**

| Solution | Storage/Month | Cost/Month | Notes |
|----------|---------------|------------|-------|
| Supabase | 12GB | $25 (100GB plan) | ❌ Expensive |
| Cloudflare R2 | 12GB | **$0** (FREE) | ✅ Best for starting |
| Backblaze B2 | 12GB | **$0.06** | ✅ Best value |
| Wasabi | 1TB minimum | $6.99 | ✅ Best for scale |
| MinIO | Unlimited | $5 (VPS) | ✅ Best for control |

---

## 🚀 Recommended Strategy

### Phase 1: Start Small (Now)
**Use Cloudflare R2 or Backblaze B2**
- FREE for first 10GB
- Easy S3-compatible API
- **Cost: $0/month**

### Phase 2: Growth (10-100 hospitals)
**Stick with Backblaze B2**
- Cheapest after free tier
- $0.50 per 100GB/month
- **Cost: ~$5-15/month**

### Phase 3: Scale (100+ hospitals)
**Switch to Wasabi or MinIO**
- Wasabi: $6.99 for 1TB (good for cloud)
- MinIO: $10-20/month (your own server, HIPAA compliant)

---

## 💡 Implementation Guide

### Step 1: Choose Backblaze B2 (Recommended)

1. **Sign up:** https://www.backblaze.com/b2/sign-up.html
2. **Create bucket:** `ultracare-dicom`
3. **Get credentials:**
   - Application Key ID
   - Application Key

### Step 2: Install SDK

```bash
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```

### Step 3: Update Upload Controller

```typescript
// src/config/storage.ts
import { S3Client } from '@aws-sdk/client-s3';

export const storageClient = new S3Client({
  region: 'us-west-004', // Backblaze region
  endpoint: 'https://s3.us-west-004.backblazeb2.com',
  credentials: {
    accessKeyId: process.env.B2_APP_KEY_ID!,
    secretAccessKey: process.env.B2_APP_KEY!,
  },
});

export const STORAGE_BUCKET = process.env.STORAGE_BUCKET || 'ultracare-dicom';
```

```typescript
// src/controllers/uploadController.ts
import { PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { storageClient, STORAGE_BUCKET } from '../config/storage';

export const uploadReportFile = async (c: AppContext) => {
  try {
    const user = c.get('user');
    const formData = await c.req.formData();
    const file = formData.get('file') as File;
    
    // ... validation ...
    
    const filename = `${user.organizationId}/${Date.now()}-${file.name}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    
    // Upload to B2/R2 (S3-compatible)
    const command = new PutObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: filename,
      Body: buffer,
      ContentType: file.type,
      Metadata: {
        originalName: file.name,
        uploadedBy: user.id,
        organizationId: user.organizationId
      }
    });
    
    await storageClient.send(command);
    
    // Generate signed URL (valid for 7 days)
    const getCommand = new GetObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: filename
    });
    
    const signedUrl = await getSignedUrl(storageClient, getCommand, {
      expiresIn: 7 * 24 * 60 * 60 // 7 days
    });
    
    return c.json({
      success: true,
      url: signedUrl,
      filename,
      size: file.size
    });
    
  } catch (err: any) {
    console.error('Upload error:', err);
    return c.json({ error: 'Upload failed' }, 500);
  }
};
```

### Step 4: Environment Variables

```bash
# .env
# Storage (Backblaze B2)
B2_APP_KEY_ID=your_key_id
B2_APP_KEY=your_secret_key
STORAGE_BUCKET=ultracare-dicom

# Or Cloudflare R2
R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_key_id
R2_SECRET_ACCESS_KEY=your_secret_key
```

---

## 🔒 HIPAA Compliance

All recommended solutions support:
- ✅ **Encryption at rest** (AES-256)
- ✅ **Encryption in transit** (TLS/HTTPS)
- ✅ **Access logging**
- ✅ **BAA available** (Business Associate Agreement)

**For maximum compliance:** Use MinIO on your own server in India.

---

## 💰 Cost Projection

### Year 1 (100 hospitals, 25,000 reports)
- Storage needed: ~1.25 TB
- **Backblaze B2:** $6.25/month
- **Wasabi:** $6.99/month
- **Supabase:** $400+/month ❌

### Year 3 (500 hospitals, 100,000 reports)
- Storage needed: ~5 TB
- **Backblaze B2:** $25/month
- **Wasabi:** $35/month (5TB)
- **MinIO (self-hosted):** $20/month (your server)
- **Supabase:** $1,500+/month ❌

---

## ✅ Decision Matrix

| Your Needs | Best Solution |
|------------|---------------|
| Just starting, < 10GB | **Cloudflare R2** (free) |
| Growth, 10-100GB | **Backblaze B2** ($0.50-5/month) |
| Scale, 100GB-1TB | **Wasabi** ($6.99/month) |
| Maximum control, HIPAA | **MinIO** ($10-20/month) |
| Already using Supabase | Use for DB only, not storage ❌ |

---

## 🎯 My Recommendation

**Start with Backblaze B2:**
1. ✅ 10GB FREE (100 reports)
2. ✅ Cheapest after free tier
3. ✅ S3-compatible (easy to migrate later)
4. ✅ HIPAA compliant
5. ✅ Can handle 1000s of hospitals

**Cost:**
- First 100 reports: **FREE**
- Next 900 reports (100GB): **$0.50/month**
- Year 1 with 500 hospitals: **~$10/month**

vs Supabase: $400+/month ❌

---

## 📝 Implementation Checklist

- [ ] Sign up for Backblaze B2
- [ ] Create bucket: `ultracare-dicom`
- [ ] Get credentials (App Key ID + App Key)
- [ ] Install `@aws-sdk/client-s3`
- [ ] Update upload controller to use B2
- [ ] Test DICOM file upload
- [ ] Migrate from Supabase Storage (if needed)

---

## Next Steps

1. **Choose storage provider** (Recommended: Backblaze B2)
2. **Update upload controller** with S3-compatible code
3. **Test with 100MB DICOM file**
4. **Deploy and monitor costs**

Would you like me to implement Backblaze B2 integration now? 🚀
