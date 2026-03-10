import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import {
    uploadReportFile,
    getSignedUrl,
    deleteReportFile,
    listFiles,
    getSignedUrlHandler
} from '../controllers/uploadController';

const uploadRoutes = new Hono();

// Upload file (both doctor and staff)
uploadRoutes.post('/file', authMiddleware, uploadReportFile);

// Get signed URL for any file URL (both doctor and staff)
uploadRoutes.get('/signed-url', authMiddleware, getSignedUrlHandler);

// Get signed URL for file (both doctor and staff)
uploadRoutes.get('/file/:filename/url', authMiddleware, getSignedUrl);

// Delete file (doctor only - checked in controller)
uploadRoutes.delete('/file/:filename/delete', authMiddleware, deleteReportFile);

// List files for organization (both doctor and staff)
uploadRoutes.get('/files', authMiddleware, listFiles);

export default uploadRoutes;
