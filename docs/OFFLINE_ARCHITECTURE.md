# Offline-First Architecture for UltraCare

## Your Requirements

✅ **Multi-hospital deployment** - Can't setup servers at each location
✅ **Intranet-based** - Most hospitals have local network
✅ **Offline capability** - Works when internet/Supabase is down
✅ **Auto-sync** - Data syncs to cloud when online
✅ **Core features offline** - Patient management, case creation
✅ **Optional features online** - Collections, reports, AI analysis

## Architecture: Progressive Web App (PWA) with Offline-First

```
┌─────────────────────────────────────────────────────────┐
│                    Hospital A                            │
│  ┌─────────────┐      ┌──────────────┐                 │
│  │  Browser    │◄────►│ IndexedDB    │                 │
│  │  (PWA)      │      │ (Local Data) │                 │
│  └──────┬──────┘      └──────────────┘                 │
│         │                                                │
│         │ Background Sync                                │
│         ▼                                                │
│  ┌────────────────┐                                     │
│  │ Service Worker │                                     │
│  └────────┬───────┘                                     │
└───────────┼─────────────────────────────────────────────┘
            │
            │ When Online
            ▼
   ┌────────────────┐
   │ Supabase Cloud │ (Central Database)
   │  (PostgreSQL)  │
   └────────────────┘
            ▲
            │
┌───────────┼─────────────────────────────────────────────┐
│           │                                              │
│  ┌────────┴───────┐                                     │
│  │ Service Worker │                                     │
│  └────────┬───────┘                                     │
│           │                                              │
│           ▼                                              │
│  ┌─────────────┐      ┌──────────────┐                 │
│  │  Browser    │◄────►│ IndexedDB    │                 │
│  │  (PWA)      │      │ (Local Data) │                 │
│  └─────────────┘      └──────────────┘                 │
│                    Hospital B                            │
└─────────────────────────────────────────────────────────┘
```

## How It Works

### 1. **Normal Operation (Online)**
- User creates patient/case
- Data saved to **local IndexedDB** immediately
- Background sync sends to **Supabase** asynchronously
- User sees instant response (no waiting)

### 2. **Offline Mode**
- User creates patient/case
- Data saved to **local IndexedDB** only
- Marked as "pending sync"
- User continues working normally

### 3. **Back Online (Auto-Sync)**
- Service Worker detects internet connection
- Automatically sends pending data to Supabase
- Updates local records with server IDs
- No user interaction needed

## Implementation Strategy

### Phase 1: Frontend PWA (React + IndexedDB)

#### Install Dependencies
```bash
npm install dexie  # IndexedDB wrapper
npm install workbox-webpack-plugin  # Service Worker
```

#### Create Local Database

```javascript
// src/offline/db.js
import Dexie from 'dexie';

export const db = new Dexie('UltraCareDB');

// Define schema
db.version(1).stores({
  patients: '++id, name, phone, syncStatus, createdAt',
  cases: '++id, patientId, amount, syncStatus, createdAt',
  reports: '++id, caseId, syncStatus, createdAt',
  syncQueue: '++id, entity, data, action, timestamp'
});

// Sync status: 'synced' | 'pending' | 'error'
```

#### Offline-First Patient Creation

```javascript
// src/services/patientService.js
import { db } from '../offline/db';
import apiClient from '../api/client';

export const createPatient = async (patientData) => {
  try {
    // 1. Save to local IndexedDB immediately
    const localId = await db.patients.add({
      ...patientData,
      syncStatus: 'pending',
      createdAt: new Date().toISOString(),
      localId: Date.now().toString() // Temporary ID
    });

    // 2. Try to sync to Supabase (if online)
    if (navigator.onLine) {
      try {
        const { data } = await apiClient.post('/patients', patientData);
        
        // Update local record with server ID
        await db.patients.update(localId, {
          id: data.patient.id,  // Real server ID
          syncStatus: 'synced'
        });
        
        return { patient: data.patient, fromServer: true };
      } catch (error) {
        // Network error - data saved locally, will sync later
        console.log('Offline: Will sync later');
        
        // Add to sync queue
        await db.syncQueue.add({
          entity: 'patient',
          action: 'create',
          data: patientData,
          localId: localId,
          timestamp: new Date().toISOString()
        });
      }
    } else {
      // Offline - add to sync queue
      await db.syncQueue.add({
        entity: 'patient',
        action: 'create',
        data: patientData,
        localId: localId,
        timestamp: new Date().toISOString()
      });
    }

    // Return local data
    const localPatient = await db.patients.get(localId);
    return { patient: localPatient, fromServer: false };
    
  } catch (error) {
    console.error('Error creating patient:', error);
    throw error;
  }
};
```

#### Background Sync Service

```javascript
// src/services/syncService.js
import { db } from '../offline/db';
import apiClient from '../api/client';

export class SyncService {
  constructor() {
    this.isSyncing = false;
  }

  // Start background sync
  async startSync() {
    if (this.isSyncing) return;
    if (!navigator.onLine) return;

    this.isSyncing = true;
    console.log('🔄 Starting background sync...');

    try {
      // Get all pending items
      const queue = await db.syncQueue
        .where('syncStatus')
        .notEqual('synced')
        .sortBy('timestamp');

      for (const item of queue) {
        await this.syncItem(item);
      }

      console.log('✅ Sync completed');
    } catch (error) {
      console.error('Sync error:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  async syncItem(item) {
    try {
      let response;
      
      switch (item.entity) {
        case 'patient':
          response = await apiClient.post('/patients', item.data);
          // Update local record with server ID
          await db.patients.update(item.localId, {
            id: response.data.patient.id,
            syncStatus: 'synced'
          });
          break;

        case 'case':
          response = await apiClient.post('/cases', item.data);
          await db.cases.update(item.localId, {
            id: response.data.case.id,
            syncStatus: 'synced'
          });
          break;

        case 'report':
          response = await apiClient.post(
            `/cases/${item.data.caseId}/reports`,
            item.data
          );
          await db.reports.update(item.localId, {
            id: response.data.report.id,
            syncStatus: 'synced'
          });
          break;
      }

      // Remove from sync queue
      await db.syncQueue.delete(item.id);
      console.log(`✅ Synced ${item.entity}`);

    } catch (error) {
      console.error(`Failed to sync ${item.entity}:`, error);
      // Mark as error but keep in queue for retry
      await db.syncQueue.update(item.id, { 
        syncStatus: 'error',
        lastError: error.message 
      });
    }
  }
}

// Create singleton instance
export const syncService = new SyncService();

// Auto-sync when online
window.addEventListener('online', () => {
  console.log('🌐 Back online! Starting sync...');
  syncService.startSync();
});

// Periodic sync (every 5 minutes if online)
setInterval(() => {
  if (navigator.onLine) {
    syncService.startSync();
  }
}, 5 * 60 * 1000);
```

#### Fetch Patients (Offline-First)

```javascript
// src/services/patientService.js
export const getPatients = async () => {
  try {
    // 1. Always get local data first (instant response)
    const localPatients = await db.patients.toArray();

    // 2. If online, fetch from server in background
    if (navigator.onLine) {
      try {
        const { data } = await apiClient.get('/patients');
        
        // Update local DB with server data
        for (const patient of data.patients) {
          await db.patients.put({
            ...patient,
            syncStatus: 'synced'
          });
        }

        // Return fresh data
        return { patients: data.patients, fromServer: true };
      } catch (error) {
        console.log('Server fetch failed, using local data');
      }
    }

    // Return local data (if offline or server failed)
    return { patients: localPatients, fromServer: false };

  } catch (error) {
    console.error('Error fetching patients:', error);
    throw error;
  }
};
```

### Phase 2: Service Worker (for true offline PWA)

```javascript
// public/service-worker.js
const CACHE_NAME = 'ultracare-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/static/js/main.js',
  '/static/css/main.css',
];

// Install service worker
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(urlsToCache);
    })
  );
});

// Fetch from cache first, network fallback
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});

// Background sync when online
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-data') {
    event.waitUntil(syncData());
  }
});

async function syncData() {
  // Trigger sync service
  const clients = await self.clients.matchAll();
  clients.forEach((client) => {
    client.postMessage({ type: 'SYNC_NOW' });
  });
}
```

### Phase 3: UI Indicators

```javascript
// components/OfflineIndicator.js
import { useState, useEffect } from 'react';
import { db } from '../offline/db';

export const OfflineIndicator = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Count pending items
    const updateCount = async () => {
      const count = await db.syncQueue.count();
      setPendingCount(count);
    };

    updateCount();
    const interval = setInterval(updateCount, 5000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="offline-indicator">
      {isOnline ? (
        <div className="status online">
          🟢 Online
          {pendingCount > 0 && (
            <span className="pending">
              {pendingCount} syncing...
            </span>
          )}
        </div>
      ) : (
        <div className="status offline">
          🔴 Offline - Data saved locally
        </div>
      )}
    </div>
  );
};
```

## Backend Changes (Minimal)

### Handle Duplicate Prevention

```typescript
// src/controllers/patientController.ts
export const createPatient = async (c: AppContext) => {
  try {
    const data = await c.req.json();
    
    // Check for duplicates (phone + name)
    const { data: existing } = await supabase
      .from('patients')
      .select('*')
      .eq('phone', data.phone)
      .eq('name', data.name)
      .maybeSingle();
    
    if (existing) {
      // Return existing patient instead of error
      return c.json({ patient: existing, duplicate: true });
    }
    
    // Create new patient
    const { data: patient, error } = await supabase
      .from('patients')
      .insert(data)
      .select()
      .single();
    
    if (error) throw error;
    
    return c.json({ patient, duplicate: false });
  } catch (err) {
    return c.json({ error: 'Failed to create patient' }, 500);
  }
};
```

## Deployment

### Single Deployment for All Hospitals

1. **Deploy Frontend** to Vercel/Netlify (Free)
   - All hospitals access same URL: `https://ultracare.yourcompany.com`
   - PWA caches app for offline use
   - Each hospital has own Supabase organization

2. **Deploy Backend** to Fly.io/Railway (Free tier)
   - Single API server for all hospitals
   - Scales automatically

3. **Supabase** (Cloud Database)
   - All hospitals use same Supabase project
   - Multi-tenant via organization_id

### No Per-Hospital Setup Required!

✅ Deploy once, works everywhere
✅ Automatic updates (PWA)
✅ Offline-first by default
✅ Auto-sync when online

## Features by Connectivity

### ✅ Offline (Core Features)
- Create patients
- Create cases
- View local patient list
- View local case list
- Search local data

### 🌐 Online Only (Advanced Features)
- Collection reports
- Referral reports
- Dashboard analytics
- Export to PDF/Excel
- AI analysis
- Multi-hospital sync

## Conflict Resolution

If same patient edited offline in two locations:

```javascript
// Use "last write wins" strategy
const handleConflict = async (localData, serverData) => {
  if (new Date(localData.updatedAt) > new Date(serverData.updatedAt)) {
    // Local is newer, update server
    await apiClient.patch(`/patients/${serverData.id}`, localData);
    return localData;
  } else {
    // Server is newer, update local
    await db.patients.update(localData.id, serverData);
    return serverData;
  }
};
```

## Summary

**What You Get:**
- ✅ **Single deployment** - Works for all hospitals
- ✅ **Offline-first** - Core features always work
- ✅ **Auto-sync** - No user action needed
- ✅ **No per-hospital setup** - Just access URL
- ✅ **Supabase cloud** - Central database
- ✅ **Free hosting** - Vercel + Railway free tiers

**User Experience:**
- Hospital staff opens `https://ultracare.yourcompany.com`
- App installs as PWA (works offline)
- Create patients/cases instantly (IndexedDB)
- When online, data syncs to Supabase automatically
- No difference between online/offline for core features

This is the best solution for your multi-hospital deployment! 🎉
