import Patient from "../models/Patient.js";
import User from "../models/User.js";
import Profile from "../models/Profile.js";
import Hospital from "../models/Hospital.js";
import SupportingStaff from "../models/SupportingStaff.js";
import AuditLog from "../models/AuditLog.js";
import generateMedJarvisId from "../utils/generateMedJarvisId.js";
import { calculateAge, parseAndValidateDOB } from "../utils/dateUtils.js";
import {
    normalizePhone,
    normalizeGender,
    normalizeBloodGroup,
} from "../utils/patientValidationUtils.js";
import generateCounterId from "../utils/generateCounterId.js";
import bcrypt from "bcryptjs";

/**
 * Bulk Import / Bulk Update Controller
 * Handles server-side validation, RBAC enforcement, duplicate handling,
 * record creation/updating, provenance tracking, and audit logging.
 */
export const bulkImportRecords = async (req, res) => {
    try {
        const { entityType = "Patients", rows = [], options = {} } = req.body;

        const userRole = req.user?.role || "Patient";
        const profileId = req.user?.profileId || req.user?.id;
        const accountId = req.user?.accountId || req.user?.id;

        // ========================================================
        // 1. RBAC PERMISSION ENFORCEMENT
        // ========================================================
        const allowedEntitiesByRole = {
            "Super Admin": ["Patients", "Doctors", "Health Workers", "Staff"],
            "Hospital Manager": ["Patients", "Doctors", "Health Workers", "Staff"],
            "Health Worker": ["Patients"],
            "Doctor": ["Patients"],
            "Patient": [],
            "Ambulance Staff": [],
        };

        const permittedEntities = allowedEntitiesByRole[userRole] || [];

        if (!permittedEntities.includes(entityType)) {
            return res.status(403).json({
                success: false,
                message: `Forbidden: Your role (${userRole}) is not permitted to bulk import ${entityType}.`,
            });
        }

        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No import rows provided.",
            });
        }

        // Resolve Hospital Manager's linked hospital from server-side relationship
        let managerHospital = null;
        if (userRole === "Hospital Manager") {
            const mgrProfile = await Profile.findById(profileId);
            if (mgrProfile?.hospitalRef) {
                managerHospital = await Hospital.findById(mgrProfile.hospitalRef);
            }
            if (!managerHospital) {
                managerHospital = await Hospital.findOne({ managedBy: profileId });
            }
            if (!managerHospital && (entityType === "Doctors" || entityType === "Health Workers" || entityType === "Staff")) {
                return res.status(400).json({
                    success: false,
                    message: "No active hospital linked to your manager profile. Cannot import staff.",
                });
            }
        }

        // Batch tracking metadata
        const bulkImportId = `BULK-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
        const importedAt = new Date();

        let createdCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;
        let failedCount = 0;

        const rowResults = [];

        // Track phone numbers and MedJarvis IDs within this batch to prevent internal overwrites
        const seenBatchPhones = new Map();
        const seenBatchMedJarvisIds = new Map();

        // ========================================================
        // 2. PROCESS ENTITIES
        // ========================================================
        if (entityType === "Patients") {
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const rowNumber = i + 1;

                try {
                    const actionPreference = String(row._action || "AUTO").toUpperCase();

                    if (actionPreference === "SKIP") {
                        skippedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "SKIPPED",
                            message: "Row explicitly marked to skip.",
                            data: row,
                        });
                        continue;
                    }

                    // 1. First & Last Name validation
                    const firstName = String(row.firstName || "").trim();
                    const lastName = String(row.lastName || "").trim();

                    if (!firstName || !lastName) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: "Missing required fields: Both First Name and Last Name are required.",
                            data: row,
                        });
                        continue;
                    }

                    // 2. Primary Phone normalization & validation
                    const phoneRes = normalizePhone(row.phone);
                    if (!phoneRes.isValid) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: phoneRes.error || "A valid 10-digit phone number is required.",
                            data: row,
                        });
                        continue;
                    }
                    const phone = phoneRes.normalized;

                    // 3. Batch internal duplicate detection for phone
                    if (seenBatchPhones.has(phone)) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: `Duplicate phone number ${phone} within this file (conflicts with Row #${seenBatchPhones.get(phone)}).`,
                            data: row,
                        });
                        continue;
                    }
                    seenBatchPhones.set(phone, rowNumber);

                    // 4. Batch internal duplicate detection for MedJarvis ID if provided
                    if (row.medJarvisId && String(row.medJarvisId).trim()) {
                        const cleanMjId = String(row.medJarvisId).trim();
                        if (seenBatchMedJarvisIds.has(cleanMjId)) {
                            failedCount++;
                            rowResults.push({
                                rowNumber,
                                status: "FAILED",
                                message: `Duplicate MedJarvis ID ${cleanMjId} within this file (conflicts with Row #${seenBatchMedJarvisIds.get(cleanMjId)}).`,
                                data: row,
                            });
                            continue;
                        }
                        seenBatchMedJarvisIds.set(cleanMjId, rowNumber);
                    }

                    // 5. Gender normalization
                    const genderRes = normalizeGender(row.gender);
                    if (!genderRes.isValid) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: genderRes.error || "Gender must be Male, Female, or Other.",
                            data: row,
                        });
                        continue;
                    }
                    const gender = genderRes.normalized;

                    // 6. Blood group normalization
                    const bloodRes = normalizeBloodGroup(row.bloodGroup);
                    if (!bloodRes.isValid) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: bloodRes.error || "Valid blood group is required (e.g. A+, O-, B+).",
                            data: row,
                        });
                        continue;
                    }
                    const bloodGroup = bloodRes.normalized;

                    // 7. Emergency Contact validation (allows patient phone as self-contact if not specified)
                    const rawEmergency = row.emergencyContact ? String(row.emergencyContact).trim() : "";
                    let emergencyContact = phone;
                    if (rawEmergency) {
                        const emergencyRes = normalizePhone(rawEmergency);
                        if (!emergencyRes.isValid) {
                            failedCount++;
                            rowResults.push({
                                rowNumber,
                                status: "FAILED",
                                message: `Invalid Emergency Contact: ${emergencyRes.error}`,
                                data: row,
                            });
                            continue;
                        }
                        emergencyContact = emergencyRes.normalized;
                    }

                    // 8. Village & Address validation (No fabricated placeholders)
                    const village = String(row.village || "").trim();
                    const address = String(row.address || "").trim();

                    if (!village) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: "Village is required.",
                            data: row,
                        });
                        continue;
                    }

                    if (!address) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: "Address is required.",
                            data: row,
                        });
                        continue;
                    }

                    // 9. DOB & Age handling (DOB authoritative, dynamic calculation; age never imported independently)
                    const dobRaw = row.dateOfBirth || row.dob || null;
                    let parsedDOB = null;
                    let computedAge = null;

                    if (dobRaw && String(dobRaw).trim()) {
                        const dobVal = parseAndValidateDOB(dobRaw);
                        if (dobVal.isValid) {
                            parsedDOB = dobVal.date;
                            computedAge = calculateAge(parsedDOB);
                        } else {
                            failedCount++;
                            rowResults.push({
                                rowNumber,
                                status: "FAILED",
                                message: dobVal.error || "Invalid Date of Birth format.",
                                data: row,
                            });
                            continue;
                        }
                    }
                    // If DOB is not provided, parsedDOB and computedAge remain null (age is unavailable)

                    // Check for existing patient by phone or medJarvisId
                    let existingPatient = await Patient.findOne({ phone });

                    if (!existingPatient && row.medJarvisId) {
                        existingPatient = await Patient.findOne({ medJarvisId: String(row.medJarvisId).trim() });
                    }

                    if (existingPatient) {
                        // UPDATE PATH
                        if (actionPreference === "CREATE") {
                            failedCount++;
                            rowResults.push({
                                rowNumber,
                                status: "FAILED",
                                message: `Cannot CREATE: Patient with phone ${phone} already exists (${existingPatient.medJarvisId}).`,
                                data: row,
                            });
                            continue;
                        }

                        // Update existing patient record (preserve existing valid data if cell is blank)
                        existingPatient.firstName = firstName || existingPatient.firstName;
                        existingPatient.lastName = lastName || existingPatient.lastName;
                        if (computedAge !== null && computedAge >= 0) existingPatient.age = computedAge;
                        if (parsedDOB) existingPatient.dateOfBirth = parsedDOB;
                        if (gender) existingPatient.gender = gender;
                        if (bloodGroup) existingPatient.bloodGroup = bloodGroup;
                        if (emergencyContact) existingPatient.emergencyContact = emergencyContact;
                        if (village) existingPatient.village = village;
                        if (address) existingPatient.address = address;
                        if (row.aadhaarNumber && String(row.aadhaarNumber).trim()) existingPatient.aadhaarNumber = String(row.aadhaarNumber).trim();
                        if (row.district && String(row.district).trim()) existingPatient.district = String(row.district).trim();
                        if (row.state && String(row.state).trim()) existingPatient.state = String(row.state).trim();
                        if (row.pincode && String(row.pincode).trim()) existingPatient.pincode = String(row.pincode).trim();

                        existingPatient.bulkImportId = bulkImportId;
                        existingPatient.importedAt = importedAt;
                        existingPatient.importedBy = profileId;

                        await existingPatient.save();

                        updatedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "UPDATED",
                            message: `Updated existing patient ${existingPatient.medJarvisId}`,
                            recordId: existingPatient._id,
                            medJarvisId: existingPatient.medJarvisId,
                        });
                    } else {
                        // CREATE PATH
                        if (actionPreference === "UPDATE") {
                            failedCount++;
                            rowResults.push({
                                rowNumber,
                                status: "FAILED",
                                message: `Cannot UPDATE: Patient with phone ${phone} does not exist.`,
                                data: row,
                            });
                            continue;
                        }

                        const medJarvisId = (row.medJarvisId && String(row.medJarvisId).trim())
                            ? String(row.medJarvisId).trim()
                            : (await generateMedJarvisId());

                        const newPatient = await Patient.create({
                            medJarvisId,
                            firstName,
                            lastName,
                            dateOfBirth: parsedDOB,
                            age: computedAge,
                            gender,
                            bloodGroup,
                            phone,
                            emergencyContact,
                            village,
                            address,
                            aadhaarNumber: row.aadhaarNumber ? String(row.aadhaarNumber).trim() : "",
                            district: row.district ? String(row.district).trim() : "",
                            state: row.state ? String(row.state).trim() : "Karnataka",
                            pincode: row.pincode ? String(row.pincode).trim() : "",
                            createdBy: profileId,
                            createdSource: "BULK_IMPORT",
                            bulkImportId,
                            importedAt,
                            importedBy: profileId,
                            status: "Healthy",
                        });

                        // Ensure User Account & Patient Profile exist
                        let userAccount = await User.findOne({ phone });

                        if (!userAccount) {
                            const hashedPin = await bcrypt.hash("1234", 10);
                            userAccount = await User.create({
                                phone,
                                pin: hashedPin,
                            });
                        }

                        let patientProfile = await Profile.findOne({ patient: newPatient._id });

                        if (!patientProfile) {
                            await Profile.create({
                                account: userAccount._id,
                                role: "Patient",
                                displayName: `${firstName} ${lastName}`,
                                patient: newPatient._id,
                                isDefault: false, // Preserves existing account profile default
                            });
                        }

                        createdCount++;
                        rowResults.push({
                            rowNumber,
                            status: "CREATED",
                            message: `Registered new patient ${medJarvisId}`,
                            recordId: newPatient._id,
                            medJarvisId,
                        });
                    }
                } catch (rowErr) {
                    console.error(`Error processing bulk row ${i + 1}:`, rowErr);
                    failedCount++;
                    rowResults.push({
                        rowNumber: i + 1,
                        status: "FAILED",
                        message: rowErr.message || "Database insert error",
                    });
                }
            }
        } else if (entityType === "Staff") {
            // Processing Supporting Staff Personnel (NO User Account, NO PIN)
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const rowNumber = i + 1;

                try {
                    const displayName = String(row.displayName || `${row.firstName || ''} ${row.lastName || ''}`).trim();
                    let phone = String(row.phone || "").trim();
                    if (phone) {
                        const pRes = normalizePhone(phone);
                        if (pRes.isValid) phone = pRes.normalized;
                    }
                    const designation = String(row.designation || row.role || "Hospital Staff").trim();

                    if (!displayName) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: "Missing Name field.",
                        });
                        continue;
                    }

                    // Check existing SupportingStaff by phone or staffId
                    let existingStaff = null;
                    if (phone) {
                        existingStaff = await SupportingStaff.findOne({
                            phone,
                            hospitalRef: managerHospital?._id || null,
                        });
                    }
                    if (!existingStaff && row.employeeId) {
                        const candidateByStaffId = await SupportingStaff.findOne({ staffId: String(row.employeeId).trim() });
                        if (candidateByStaffId) {
                            const candidateHospital = candidateByStaffId.hospitalRef?.toString();
                            const managerHospitalStr = managerHospital?._id?.toString();
                            if (candidateHospital && managerHospitalStr && candidateHospital === managerHospitalStr) {
                                existingStaff = candidateByStaffId;
                            } else if (candidateHospital && managerHospitalStr && candidateHospital !== managerHospitalStr) {
                                failedCount++;
                                rowResults.push({
                                    rowNumber,
                                    status: "FAILED",
                                    message: `Staff record ${row.employeeId} belongs to a different hospital.`,
                                });
                                continue;
                            }
                        }
                    }

                    if (existingStaff) {
                        existingStaff.displayName = displayName;
                        if (designation) existingStaff.designation = designation;
                        if (phone) existingStaff.phone = phone;
                        if (managerHospital) {
                            existingStaff.hospitalRef = managerHospital._id;
                            existingStaff.hospital = managerHospital.name;
                        }
                        await existingStaff.save();
                        updatedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "UPDATED",
                            message: `Updated Supporting Staff record for ${displayName} (${existingStaff.staffId})`,
                            recordId: existingStaff._id,
                            staffId: existingStaff.staffId,
                        });
                    } else {
                        // Generate staffId via shared counter
                        const hospCode = managerHospital?.hospitalCode || "GEN";
                        const staffId = await generateCounterId({
                            scope: `${hospCode}_ST`,
                            prefix: `${hospCode}-ST`,
                            minDigits: 3,
                        });

                        const newStaff = await SupportingStaff.create({
                            staffId,
                            displayName,
                            designation: designation || "Hospital Staff",
                            phone: phone || "",
                            hospitalRef: managerHospital?._id || null,
                            hospital: managerHospital?.name || row.hospital || "",
                            createdBy: profileId,
                        });

                        createdCount++;
                        rowResults.push({
                            rowNumber,
                            status: "CREATED",
                            message: `Registered Supporting Staff ${displayName} (${newStaff.staffId})`,
                            recordId: newStaff._id,
                            staffId: newStaff.staffId,
                        });
                    }
                } catch (staffErr) {
                    failedCount++;
                    rowResults.push({
                        rowNumber: i + 1,
                        status: "FAILED",
                        message: staffErr.message || "Failed to process supporting staff row",
                    });
                }
            }
        } else {
            // Processing Doctors / Health Workers Profiles
            const targetRole = entityType === "Doctors" ? "Doctor" : "Health Worker";
            const rolePrefix = entityType === "Doctors" ? "DOC" : "HW";

            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const rowNumber = i + 1;

                try {
                    const displayName = String(row.displayName || `${row.firstName || ''} ${row.lastName || ''}`).trim();
                    const rawPhone = String(row.phone || "").trim();
                    const pRes = normalizePhone(rawPhone);

                    if (!displayName || !pRes.isValid) {
                        failedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "FAILED",
                            message: !displayName ? "Missing Name." : (pRes.error || "A valid 10-digit phone number is required."),
                        });
                        continue;
                    }
                    const phone = pRes.normalized;

                    let userAccount = await User.findOne({ phone });

                    if (!userAccount) {
                        const hashedPin = await bcrypt.hash("1234", 10);
                        userAccount = await User.create({ phone, pin: hashedPin });
                    }

                    // Look up profile by account + targetRole + hospitalRef
                    let profile = await Profile.findOne({
                        account: userAccount._id,
                        role: targetRole,
                        hospitalRef: managerHospital?._id || null,
                    });

                    if (profile) {
                        profile.displayName = displayName;
                        if (managerHospital) {
                            profile.hospitalRef = managerHospital._id;
                            profile.hospital = managerHospital.name;
                        }
                        await profile.save();
                        updatedCount++;
                        rowResults.push({
                            rowNumber,
                            status: "UPDATED",
                            message: `Updated ${targetRole} profile for ${displayName} (${profile.employeeId})`,
                            recordId: profile._id,
                            employeeId: profile.employeeId,
                        });
                    } else {
                        // Generate employee ID using shared counter
                        const hospCode = managerHospital?.hospitalCode || "GEN";
                        const employeeId = await generateCounterId({
                            scope: `${hospCode}_${rolePrefix}`,
                            prefix: `${hospCode}-${rolePrefix}`,
                            minDigits: 3,
                        });

                        profile = await Profile.create({
                            account: userAccount._id,
                            role: targetRole,
                            displayName,
                            employeeId,
                            hospitalRef: managerHospital?._id || null,
                            hospital: managerHospital?.name || row.hospital || "General Hospital",
                            isDefault: false,
                        });
                        createdCount++;
                        rowResults.push({
                            rowNumber,
                            status: "CREATED",
                            message: `Created ${targetRole} profile for ${displayName} (${employeeId})`,
                            recordId: profile._id,
                            employeeId,
                        });
                    }
                } catch (profileErr) {
                    failedCount++;
                    rowResults.push({
                        rowNumber: i + 1,
                        status: "FAILED",
                        message: profileErr.message || "Failed to process profile row",
                    });
                }
            }
        }

        // ========================================================
        // 3. AUDIT LOG ENTRY
        // ========================================================
        try {
            const auditUser = accountId || profileId;
            const logDetails = `Bulk Import [${bulkImportId}] - Entity: ${entityType}. Total: ${rows.length}, Created: ${createdCount}, Updated: ${updatedCount}, Skipped: ${skippedCount}, Failed: ${failedCount}. Performed by role: ${userRole}.`;

            await AuditLog.create({
                user: auditUser,
                action: `BULK_IMPORT_${entityType.toUpperCase().replace(/\s+/g, "_")}`,
                details: logDetails,
            });
        } catch (auditErr) {
            console.warn("Failed to write bulk import audit log:", auditErr.message);
        }

        return res.status(200).json({
            success: true,
            message: `Bulk import completed for ${entityType}`,
            data: {
                bulkImportId,
                entityType,
                summary: {
                    total: rows.length,
                    created: createdCount,
                    updated: updatedCount,
                    skipped: skippedCount,
                    failed: failedCount,
                },
                rowResults,
            },
        });

    } catch (error) {
        console.error("BULK IMPORT CONTROLLER ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Server error during bulk import execution.",
        });
    }
};
