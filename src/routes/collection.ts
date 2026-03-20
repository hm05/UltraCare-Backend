import { Hono } from "hono";
import type { AppBindings } from "../types/app";
import { authMiddleware } from "../middleware/auth";
import { doctorOnly } from "../middleware/role";
import {
    getCollectionInformation,
    exportCollectionPDF,
    exportCollectionExcel,
    exportCollectionMarkdown,
    exportModifiedCollection,
} from "../controllers/collectionController";

const collection = new Hono<AppBindings>();

// Protect all collection routes with authentication + doctor role
collection.use(
    "*", 
    authMiddleware,
    doctorOnly,
);

// Get collection information
collection.get(
    "/",
    getCollectionInformation
);

// Export collection report as Markdown
collection.get(
    "/export/md",
    exportCollectionMarkdown
);

// Export collection report as PDF
collection.get(
    "/export/pdf",
    exportCollectionPDF
);

// Export collection report as Excel
collection.get(
    "/export/xlsx",
    exportCollectionExcel
);

// Export modified collection
collection.post(
    "/export/modified",
    exportModifiedCollection
);

export default collection;
