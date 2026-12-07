/**
 * auditFormatters.js
 *
 * Presentation-layer mapping from raw MongoDB AuditLog event codes
 * to human-readable display descriptions.
 * The raw event/action code in MongoDB remains 100% untouched.
 */

export const ACTION_PRESENTATION_MAP = {
    // Emergency & Ambulance
    EMERGENCY_CASE_ACCEPTED: "Ambulance staff accepted an emergency case",
    EMERGENCY_PATIENT_HANDED_OVER: "Patient successfully handed over",
    EMERGENCY_ACCESS: "Emergency break-glass access invoked",
    EMERGENCY_ACCESS_REVOKED: "Emergency break-glass access revoked",
    EMERGENCY_CASE_ASSIGNED: "Ambulance assigned to emergency case",
    EMERGENCY_STATUS_UPDATED: "Emergency case status updated",

    // Hospital & Location Management
    HOSPITAL_LOCATION_ADDED: "Hospital location added",
    HOSPITAL_LOCATION_VERIFIED: "Hospital location verified",
    HOSPITAL_LOCATION_UPDATED: "Hospital location updated",
    HOSPITAL_CREATED: "New hospital registered",
    HOSPITAL_UPDATED: "Hospital details updated",

    // Profiles & Users
    PROFILE_CREATED: "New user profile created",
    PROFILE_UPDATED: "User profile updated",
    STAFF_CREATED: "New supporting staff added",

    // Patient & Clinical Data Access
    VIEW_PATIENT_PROFILE: "Patient profile viewed",
    VIEW_VITALS: "Patient vitals viewed",
    VIEW_PRESCRIPTIONS: "Prescriptions viewed",
    VIEW_MEDICAL_HISTORY: "Medical history viewed",
    VIEW_VISIT_NOTES: "Doctor visit notes viewed",
    VIEW_EXTERNAL_RECORD: "External medical record viewed",
    VIEW_AI_SUMMARY: "AI health summary viewed",
    VIEW_TIMELINE: "Medical timeline viewed",
    DOWNLOAD_HEALTH_CARD: "Health card downloaded",
    CREATE_PRESCRIPTION: "New prescription created",
    CREATE_PATIENT: "New patient registered",
    UPDATE_PATIENT: "Patient record updated",
    DELETE_PATIENT: "Patient record deleted",

    // Consent Management
    QR_SCAN: "Provider QR code scanned",
    CONSENT_REQUEST: "Patient consent requested",
    CONSENT_GRANTED: "Patient consent granted",
    CONSENT_DENIED: "Patient consent denied",
    CONSENT_REVOKED: "Patient consent revoked",
    CONSENT_EXPIRED: "Patient consent expired",
    CONSENT_PIN_USED: "Patient consent PIN verified",
    CONSENT_PIN_FAILED: "Consent PIN verification failed",
};

export function formatAuditEventName(action, category) {
    if (!action && !category) return "Platform Activity";

    // Exact match in map
    if (action && ACTION_PRESENTATION_MAP[action]) {
        return ACTION_PRESENTATION_MAP[action];
    }
    if (category && ACTION_PRESENTATION_MAP[category]) {
        return ACTION_PRESENTATION_MAP[category];
    }

    // Fallback: format snake_case or raw code to Sentence case
    const raw = action || category || "Activity";
    return raw
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/^\w/, (c) => c.toUpperCase());
}

