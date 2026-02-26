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
collection.use("*", authMiddleware);
collection.use("*", doctorOnly);

// Get collection information (with optional date range)
collection.get("/collection", getCollectionInformation);

// Export collection report as PDF
collection.get("/collection/export/pdf", exportCollectionPDF);

// Export collection report as Excel
collection.get("/collection/export/xlsx", exportCollectionExcel);

// Export collection report as Markdown
collection.get("/collection/export/md", exportCollectionMarkdown);

// Export modified collection (with cash deduction)
collection.post("/collection/export/modified", exportModifiedCollection);

export default collection;
