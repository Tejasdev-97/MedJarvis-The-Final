/**
 * externalRecordService.js
 *
 * Frontend service for External Medical Records.
 * Uses the shared axios instance from api.js (auto-injects JWT).
 */

import api from "./api";

/** Upload a new external record (multipart/form-data: document + optional thumbnail) */
export const uploadExternalRecord = (formData) =>
    api.post("/external-records", formData, {
        headers: { "Content-Type": "multipart/form-data" },
    });

/** Get the authenticated patient's own records (newest first, optional search & filters) */
export const getMyExternalRecords = (params) =>
    api.get("/external-records/my", { params });

/** Get records for a specific patient (Doctor/Staff - consent gated) */
export const getPatientExternalRecords = (patientId, params) =>
    api.get(`/external-records/patient/${patientId}`, { params });

/** Get a single record by ID */
export const getExternalRecord = (id) =>
    api.get(`/external-records/${id}`);

/** Preview a record — returns an authenticated binary stream (PDF or image) */
export const previewExternalRecord = (id) =>
    api.get(`/external-records/${id}/preview`, { responseType: "blob" });

/** Get record thumbnail — returns a lightweight preview image Blob */
export const getThumbnailExternalRecord = (id) =>
    api.get(`/external-records/${id}/thumbnail`, { responseType: "blob" });

/** Permanently delete an external record and its MongoDB GridFS files */
export const deleteExternalRecord = (id) =>
    api.delete(`/external-records/${id}`);
