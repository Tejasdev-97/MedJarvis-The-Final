import AccessGrant from "../models/AccessGrant.js";
import AuditLog from "../models/AuditLog.js";
import createAuditLog from "../utils/createAuditLog.js";
import { getOrCreateEmergencyPolicy } from "../models/SystemConfig.js";
import { calculateAge } from "../utils/dateUtils.js";

/**
 * Maps Super Admin's selected emergency categories to MedJarvis AccessGrant scopes.
 */
export function mapEmergencyCategoriesToScopes(categories = []) {
    const scopeSet = new Set(["EMERGENCY_BASIC"]);

    if (categories.includes("PATIENT_IDENTITY")) scopeSet.add("PROFILE");
    if (categories.includes("ALLERGIES")) scopeSet.add("ALLERGIES");
    if (categories.includes("CURRENT_MEDICATIONS")) scopeSet.add("PRESCRIPTIONS");
    if (categories.includes("MEDICAL_CONDITIONS")) scopeSet.add("MEDICAL_HISTORY");
    if (categories.includes("RECENT_VITALS")) scopeSet.add("VITALS");
    if (categories.includes("RECENT_HISTORY")) {
        scopeSet.add("VISIT_NOTES");
        scopeSet.add("MEDICAL_HISTORY");
    }

    return Array.from(scopeSet);
}

/**
 * Fine-grained check verifying whether an Emergency grant allows a given route scope.
 */
export function isScopeAllowedForEmergencyGrant(grant, scope) {
    if (!scope) return true;

    const cats = Array.isArray(grant?.emergencyCategories) && grant.emergencyCategories.length > 0
        ? grant.emergencyCategories
        : null;

    // If legacy emergency grant has no emergencyCategories array, fall back strictly to scopes
    if (!cats) {
        const scopes = grant?.scopes || [];
        return scopes.includes("ALL") || scopes.includes(scope);
    }

    switch (scope) {
        case "EMERGENCY_BASIC":
            return cats.length > 0;
        case "PROFILE":
            // Allow /patients/:id read when any emergency category is enabled;
            // field-level serializer strips identity fields unless PATIENT_IDENTITY is selected.
            return cats.length > 0;
        case "ALLERGIES":
            return cats.includes("ALLERGIES");
        case "VITALS":
        case "MONITORING":
            return cats.includes("RECENT_VITALS");
        case "PRESCRIPTIONS":
            return cats.includes("CURRENT_MEDICATIONS");
        case "VISIT_NOTES":
            return cats.includes("RECENT_HISTORY");
        case "MEDICAL_HISTORY":
            return cats.includes("MEDICAL_CONDITIONS") || cats.includes("RECENT_HISTORY");
        case "EXTERNAL_RECORDS":
        case "AI_SUMMARY":
            return false;
        default:
            return false;
    }
}

/**
 * Strictly constructs a Patient response object containing ONLY fields authorized
 * by the active Emergency Break-Glass categories.
 */
export function filterPatientRecordForEmergency(patientObj, emergencyCategories = []) {
    if (!patientObj) return null;

    const cats = Array.isArray(emergencyCategories) ? emergencyCategories : [];
    const safe = {
        _id: patientObj._id,
    };

    if (cats.includes("PATIENT_IDENTITY")) {
        safe.medJarvisId = patientObj.medJarvisId;
        safe.firstName = patientObj.firstName;
        safe.lastName = patientObj.lastName;
        safe.dateOfBirth = patientObj.dateOfBirth;
        safe.age = patientObj.dateOfBirth
            ? calculateAge(patientObj.dateOfBirth)
            : patientObj.age ?? null;
        safe.gender = patientObj.gender;
        safe.village = patientObj.village;
        safe.district = patientObj.district;
        safe.state = patientObj.state;
        safe.phone = patientObj.phone;
    }

    if (cats.includes("BLOOD_GROUP")) {
        safe.bloodGroup = patientObj.bloodGroup;
    }

    if (cats.includes("ALLERGIES")) {
        safe.allergies = Array.isArray(patientObj.allergies) ? patientObj.allergies : [];
    }

    if (cats.includes("CURRENT_MEDICATIONS")) {
        safe.medications = Array.isArray(patientObj.medications) ? patientObj.medications : [];
    }

    if (cats.includes("MEDICAL_CONDITIONS")) {
        safe.medicalHistory = Array.isArray(patientObj.medicalHistory) ? patientObj.medicalHistory : [];
        safe.status = patientObj.status || "Healthy";
    }

    if (cats.includes("EMERGENCY_CONTACTS")) {
        safe.emergencyContact = patientObj.emergencyContact || "";
    }

    return safe;
}

/**
 * Marks any expired EMERGENCY grant as EXPIRED and logs the expiration event once.
 */
export async function handleExpiredEmergencyGrant(grant, { user, accountId, profileId, role, ip = "" } = {}) {
    if (!grant) return;

    const now = new Date();
    const updated = await AccessGrant.findOneAndUpdate(
        { _id: grant._id, status: "EMERGENCY", expiredRecordedAt: null },
        { $set: { status: "EXPIRED", expiredRecordedAt: now } },
        { new: true }
    );

    if (updated) {
        await createAuditLog({
            user: accountId || user,
            patient: grant.patient,
            action: "EMERGENCY_ACCESS_EXPIRED",
            details: "Emergency break-glass access session expired automatically.",
            profile: profileId || grant.provider,
            role: role || grant.providerRole,
            actionCategory: "EMERGENCY_ACCESS_EXPIRED",
            accessGrantId: grant._id,
            isEmergency: true,
            emergencyReason: grant.emergencyReason || "",
            dataCategories: grant.emergencyCategories || grant.scopes || [],
            result: "DENIED",
            ipAddress: ip,
        });
    } else {
        // Already marked EXPIRED earlier; record the rejected post-expiry attempt
        await AuditLog.create({
            user: accountId || user,
            patient: grant.patient,
            action: "EMERGENCY_ACCESS_EXPIRED_ATTEMPT",
            details: "Attempted to access patient data with an expired emergency break-glass grant.",
            profile: profileId || grant.provider,
            role: role || grant.providerRole,
            actionCategory: "EMERGENCY_ACCESS_EXPIRED",
            accessGrantId: grant._id,
            isEmergency: true,
            emergencyReason: grant.emergencyReason || "",
            result: "DENIED",
            ipAddress: ip,
        });
    }
}

export async function getActiveEmergencyPolicy() {
    const doc = await getOrCreateEmergencyPolicy();
    return doc.emergencyPolicy;
}

