import type { AppBindings } from '../types/app';
import type { Context } from 'hono';
import { getSupabase } from '../db';
import {
    uploadToOCI,
    deleteFromOCI,
    generatePresignedUrl,
    listOCIObjects,
    ociConfigFromEnv,
} from '../utils/ociStorage';

type AppContext = Context<AppBindings>;

/**
 * Upload report image/DICOM file to OCI Object Storage.
 * Accessible by both doctors and staff.
 */
export const uploadReportFile = async (c: AppContext) => {
    try {
        const { getSupabaseAdmin } = await import('../db');
        const supabase = getSupabaseAdmin(c.env);
        const user = c.get('user');

        // Get user's profile with role and organization
        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('role, organization_id')
            .eq('id', user.id)
            .single();

        if (profileError || !profile) {
            return c.json({ error: 'User profile not found' }, 404);
        }

        // Both doctors and staff can upload
        if (profile.role !== 'doctor' && profile.role !== 'staff') {
            return c.json({ error: 'Forbidden' }, 403);
        }

        // Get file from form data
        const formData = await c.req.formData();
        const fileEntry = formData.get('file');

        if (!fileEntry || typeof fileEntry === 'string') {
            return c.json({ error: 'No file provided' }, 400);
        }

        const file: File = fileEntry;

        // Validate file type — allow images and DICOM files
        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/jpg',
            'application/dicom',
            'application/octet-stream', // DICOM files often have this MIME type
            'application/pdf',
        ];

        const isValidType = allowedTypes.includes(file.type) ||
            file.name.toLowerCase().endsWith('.dcm') ||
            file.name.toLowerCase().endsWith('.dicom');

        if (!isValidType) {
            return c.json({
                error: 'Invalid file type. Allowed: JPG, PNG, PDF, DICOM (.dcm)'
            }, 400);
        }

        // Validate file size (max 100MB for DICOM files)
        const maxSize = 100 * 1024 * 1024; // 100MB
        if (file.size > maxSize) {
            return c.json({
                error: `File too large. Max size is 100MB. Your file: ${(file.size / 1024 / 1024).toFixed(2)}MB`
            }, 400);
        }

        // Generate unique object name scoped by organization
        const timestamp = Date.now();
        const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const objectName = `${profile.organization_id}/${timestamp}-${sanitizedName}`;

        // Convert file to buffer
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        console.log(`Uploading file to OCI: ${objectName} (${(file.size / 1024 / 1024).toFixed(2)}MB)`);

        // Upload to OCI Object Storage
        const ociConfig = ociConfigFromEnv(c.env as unknown as Record<string, string>);
        const publicUrl = await uploadToOCI(ociConfig, objectName, buffer, file.type);

        // Optional: link to a report if reportId is provided
        const reportId = formData.get('reportId') as string | null;
        let linked = false;

        if (reportId) {
            // Insert into report_documents table
            const { error: docError } = await supabase
                .from('report_documents')
                .insert({
                    report_id: reportId,
                    file_url: publicUrl,
                    file_name: file.name,
                    file_size: file.size,
                    content_type: file.type,
                });

            if (!docError) {
                linked = true;
                // Also update case_reports.image_url for backward compat
                await supabase
                    .from('case_reports')
                    .update({ image_url: publicUrl })
                    .eq('id', reportId);
            } else {
                console.error('Error linking file to report:', docError);
            }
        }

        return c.json({
            success: true,
            url: publicUrl,
            objectName,
            size: file.size,
            sizeFormatted: `${(file.size / 1024 / 1024).toFixed(2)}MB`,
            linkedToReport: linked,
            reportId: reportId ?? undefined,
            uploadedBy: profile.role,
            uploadedAt: new Date().toISOString()
        });

    } catch (err: any) {
        console.error('Error uploading file:', err);
        return c.json({
            error: 'Internal Server Error',
            details: err.message
        }, 500);
    }
};

/**
 * Get a Pre-Authenticated Request (PAR) URL for private file access.
 * Accessible by both doctors and staff.
 */
export const getSignedUrl = async (c: AppContext) => {
    try {
        const supabase = getSupabase(c.env);
        const user = c.get('user');
        const objectName = c.req.param('filename');

        // Verify user is authenticated
        const { data: profile } = await supabase
            .from('profiles')
            .select('id')
            .eq('id', user.id)
            .single();

        if (!profile) {
            return c.json({ error: 'Unauthorized' }, 401);
        }

        const ociConfig = ociConfigFromEnv(c.env as unknown as Record<string, string>);
        const url = await generatePresignedUrl(ociConfig, objectName, 3600);

        return c.json({
            url,
            expiresIn: 3600,
            expiresAt: new Date(Date.now() + 3600000).toISOString()
        });

    } catch (err: any) {
        console.error('Error getting signed URL:', err);
        return c.json({ error: 'Internal Server Error' }, 500);
    }
};

/**
 * Delete uploaded file from OCI Object Storage.
 * Only doctors can delete.
 */
export const deleteReportFile = async (c: AppContext) => {
    try {
        const supabase = getSupabase(c.env);
        const user = c.get('user');
        const objectName = c.req.param('filename');

        // Get user's role
        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (!profile || profile.role !== 'doctor') {
            return c.json({ error: 'Forbidden - Doctor only' }, 403);
        }

        const ociConfig = ociConfigFromEnv(c.env as unknown as Record<string, string>);
        await deleteFromOCI(ociConfig, objectName);

        return c.json({
            success: true,
            message: 'File deleted successfully',
            deletedAt: new Date().toISOString()
        });

    } catch (err: any) {
        console.error('Error deleting file:', err);
        return c.json({ error: 'Internal Server Error' }, 500);
    }
};

/**
 * List files for an organization from OCI Object Storage.
 * Accessible by both doctors and staff.
 */
export const listFiles = async (c: AppContext) => {
    try {
        const supabase = getSupabase(c.env);
        const user = c.get('user');

        // Get user's organization
        const { data: profile } = await supabase
            .from('profiles')
            .select('organization_id')
            .eq('id', user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: 'Organization not found' }, 404);
        }

        // List files in organization folder (prefix)
        const ociConfig = ociConfigFromEnv(c.env as unknown as Record<string, string>);
        const objects = await listOCIObjects(ociConfig, profile.organization_id, 100);

        // Calculate total storage used
        const totalSize = objects.reduce((sum, obj) => sum + (obj.size || 0), 0);

        return c.json({
            files: objects.map(obj => ({
                name: obj.name,
                size: obj.size || 0,
                sizeFormatted: `${((obj.size || 0) / 1024 / 1024).toFixed(2)}MB`,
                createdAt: obj.timeCreated,
                updatedAt: obj.timeModified,
            })),
            totalFiles: objects.length,
            totalSize,
            totalSizeFormatted: `${(totalSize / 1024 / 1024).toFixed(2)}MB`,
            organizationId: profile.organization_id
        });

    } catch (err: any) {
        console.error('Error listing files:', err);
        return c.json({ error: 'Internal Server Error' }, 500);
    }
};
/**
 * Generate signed URL for secure access to private bucket files
 * GET /api/upload/signed-url?url=<file_url>
 */
export const getSignedUrlHandler = async (c: AppContext) => {
  try {
    const fileUrl = c.req.query('url');
    if (!fileUrl) {
      return c.json({ error: 'File URL is required' }, 400);
    }

    // Extract object name from URL
    // URL format: https://objectstorage.region.oraclecloud.com/n/namespace/b/bucket/o/objectName
    const urlParts = fileUrl.split('/o/');
    if (urlParts.length !== 2) {
      return c.json({ error: 'Invalid file URL format' }, 400);
    }

    const objectName = decodeURIComponent(urlParts[1]);

    // Determine which bucket this file is in
    let bucketName: string;
    if (fileUrl.includes('/b/UltraCare-assets/')) {
      bucketName = 'UltraCare-assets';
    } else if (fileUrl.includes('/b/UltraCare/')) {
      bucketName = 'UltraCare';
    } else {
      return c.json({ error: 'Unknown bucket in URL' }, 400);
    }

    const config = ociConfigFromEnv(c.env as any);
    config.bucketName = bucketName; // Override bucket name for this request

    // Generate signed URL valid for 1 hour
    const signedUrl = await generatePresignedUrl(config, objectName, 3600);

    return c.json({ signedUrl });
  } catch (err: any) {
    console.error('getSignedUrl error:', err);
    return c.json({ error: err.message || 'Failed to generate signed URL' }, 500);
  }
};
