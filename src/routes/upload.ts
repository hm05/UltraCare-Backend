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

uploadRoutes.use(
    "/*",
    authMiddleware,
)

// List files for organization (both doctor and staff)
uploadRoutes.get(
    "/file",
    listFiles
);

// Upload file (both doctor and staff)
uploadRoutes.post(
    "/file",
    uploadReportFile
);

// Get signed URL for any file URL (both doctor and staff)
uploadRoutes.get(
    "/signed-url",
    getSignedUrlHandler
);

// Get signed URL for file (both doctor and staff)
uploadRoutes.get(
    "/:filename",
    getSignedUrl
);

// Delete file (doctor only - checked in controller)
uploadRoutes.delete(
    "/:filename",
    deleteReportFile
);

export default uploadRoutes;
