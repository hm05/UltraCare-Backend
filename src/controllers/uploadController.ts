import type { AppBindings } from '../types/app';
import type { Context } from 'hono';
import { createClient } from '@supabase/supabase-js';
import { getSupabase } from '../db';

type AppContext = Context<AppBindings>;

/**
 * Upload report image/DICOM file
 * Accessible by both doctors and staff
 */
export const uploadReportFile = async (c: AppContext) => {
    try {
        const supabase = await getSupabase(c.env);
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

        // At this point, TypeScript knows fileEntry is a File
        const file: File = fileEntry;

        // Validate file type - Allow images and DICOM files
        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/jpg',
            'application/dicom',
            'application/octet-stream' // DICOM files often have this MIME type
        ];

        const isValidType = allowedTypes.includes(file.type) ||
            file.name.toLowerCase().endsWith('.dcm') ||
            file.name.toLowerCase().endsWith('.dicom');

        if (!isValidType) {
            return c.json({
                error: 'Invalid file type. Allowed: JPG, PNG, DICOM (.dcm)'
            }, 400);
        }

        // Validate file size (max 100MB for DICOM files)
        const maxSize = 100 * 1024 * 1024; // 100MB
        if (file.size > maxSize) {
            return c.json({
                error: `File too large. Max size is 100MB. Your file: ${(file.size / 1024 / 1024).toFixed(2)}MB`
            }, 400);
        }

        // Generate unique filename
        const timestamp = Date.now();
        const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
        const filename = `${profile.organization_id}/${timestamp}-${sanitizedName}`;

        // Convert file to buffer
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        console.log(`Uploading file: ${filename} (${(file.size / 1024 / 1024).toFixed(2)}MB)`);

        // Upload to Supabase Storage
        const { data, error } = await supabase.storage
            .from('report-images')
            .upload(filename, buffer, {
                contentType: file.type,
                upsert: false,
                cacheControl: '3600'
            });

        if (error) {
            console.error('Supabase upload error:', error);
            return c.json({
                error: 'Upload failed: ' + error.message
            }, 500);
        }

        // Get public URL
        const { data: urlData } = supabase.storage
            .from('report-images')
            .getPublicUrl(filename);

        return c.json({
            success: true,
            url: urlData.publicUrl,
            filename: data.path,
            size: file.size,
            sizeFormatted: `${(file.size / 1024 / 1024).toFixed(2)}MB`,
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
 * Get signed URL for private file access
 * Accessible by both doctors and staff
 */
export const getSignedUrl = async (c: AppContext) => {
    try {
        const supabase = await getSupabase(c.env);
        const user = c.get('user');
        const { filename } = c.req.param();

        // Verify user is authenticated
        const { data: profile } = await supabase
            .from('profiles')
            .select('id')
            .eq('id', user.id)
            .single();

        if (!profile) {
            return c.json({ error: 'Unauthorized' }, 401);
        }

        // Generate signed URL (valid for 1 hour)
        const { data, error } = await supabase.storage
            .from('report-images')
            .createSignedUrl(filename, 3600); // 1 hour

        if (error) {
            console.error('Error creating signed URL:', error);
            return c.json({ error: 'Failed to get file URL' }, 500);
        }

        return c.json({
            url: data.signedUrl,
            expiresIn: 3600,
            expiresAt: new Date(Date.now() + 3600000).toISOString()
        });

    } catch (err: any) {
        console.error('Error getting signed URL:', err);
        return c.json({ error: 'Internal Server Error' }, 500);
    }
};

/**
 * Delete uploaded file
 * Only doctors can delete
 */
export const deleteReportFile = async (c: AppContext) => {
    try {
        const supabase = await getSupabase(c.env);
        const user = c.get('user');
        const { filename } = c.req.param();

        // Get user's role
        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (!profile || profile.role !== 'doctor') {
            return c.json({ error: 'Forbidden - Doctor only' }, 403);
        }

        const { error } = await supabase.storage
            .from('report-images')
            .remove([filename]);

        if (error) {
            console.error('Error deleting file:', error);
            return c.json({ error: 'Delete failed: ' + error.message }, 500);
        }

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
 * List files for an organization
 * Accessible by both doctors and staff
 */
export const listFiles = async (c: AppContext) => {
    try {
        const supabase = await getSupabase(c.env);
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

        // List files in organization folder
        const { data, error } = await supabase.storage
            .from('report-images')
            .list(profile.organization_id, {
                limit: 100,
                sortBy: { column: 'created_at', order: 'desc' }
            });

        if (error) {
            console.error('Error listing files:', error);
            return c.json({ error: 'Failed to list files' }, 500);
        }

        // Calculate total storage used
        const totalSize = data.reduce((sum, file) => sum + (file.metadata?.size || 0), 0);

        return c.json({
            files: data.map(file => ({
                name: file.name,
                id: file.id,
                size: file.metadata?.size || 0,
                sizeFormatted: `${((file.metadata?.size || 0) / 1024 / 1024).toFixed(2)}MB`,
                createdAt: file.created_at,
                updatedAt: file.updated_at
            })),
            totalFiles: data.length,
            totalSize,
            totalSizeFormatted: `${(totalSize / 1024 / 1024).toFixed(2)}MB`,
            organizationId: profile.organization_id
        });

    } catch (err: any) {
        console.error('Error listing files:', err);
        return c.json({ error: 'Internal Server Error' }, 500);
    }
};
