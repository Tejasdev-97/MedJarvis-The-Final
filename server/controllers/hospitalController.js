import Hospital from "../models/Hospital.js";
import Profile from "../models/Profile.js";
import AuditLog from "../models/AuditLog.js";
import SupportingStaff from "../models/SupportingStaff.js";
import { getDistanceTable } from "../services/routingService.js";

// =====================================================================
// GET /api/hospitals  — Super Admin: all hospitals
// =====================================================================
export const getAllHospitals = async (req, res) => {
    try {
        const userRole = req.user?.role;

        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const hospitals = await Hospital.find()
            .populate("managedBy", "displayName employeeId phone profileStatus")
            .populate("createdBy", "displayName")
            .sort({ createdAt: -1 });

        return res.json({
            success: true,
            data: hospitals,
        });
    } catch (error) {
        console.error("getAllHospitals error:", error);
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// =====================================================================
// GET /api/hospitals/my  — Hospital Manager: own hospital
// =====================================================================
export const getMyHospital = async (req, res) => {
    try {
        const profileId = req.user?.profileId;
        if (!profileId) {
            return res.status(401).json({ success: false, message: "Unauthorized profile context." });
        }

        // First find profile to check direct hospitalRef
        const profile = await Profile.findById(profileId);
        let hospital = null;

        if (profile?.hospitalRef) {
            hospital = await Hospital.findById(profile.hospitalRef)
                .populate("managedBy", "displayName employeeId phone profileStatus");
        }

        if (!hospital) {
            hospital = await Hospital.findOne({ managedBy: profileId })
                .populate("managedBy", "displayName employeeId phone profileStatus");
        }

        if (!hospital) {
            return res.status(404).json({
                success: false,
                message: "No active hospital linked to this manager profile.",
            });
        }

        return res.json({
            success: true,
            data: hospital,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// =====================================================================
// POST /api/hospitals  — Super Admin: create hospital
// =====================================================================
export const createHospital = async (req, res) => {
    try {
        const userRole = req.user?.role;
        const profileId = req.user?.profileId;

        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const {
            name,
            hospitalCode,
            type,
            district,
            state,
            pincode,
            address,
            phone,
            email,
            managedByProfileId,
        } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Hospital name is required.",
            });
        }

        if (!hospitalCode || !hospitalCode.trim()) {
            return res.status(400).json({
                success: false,
                message: "Hospital Code is required.",
            });
        }

        const formattedCode = hospitalCode.toUpperCase().trim();
        if (!/^[A-Z][A-Z0-9]{3}$/.test(formattedCode)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Hospital Code. Must be exactly 4 characters: first an uppercase letter, then uppercase letters or digits (e.g. MDH1).",
            });
        }

        // Check uniqueness (case-insensitive)
        const existingCode = await Hospital.findOne({
            hospitalCode: formattedCode,
        });

        if (existingCode) {
            return res.status(400).json({
                success: false,
                message: "This hospital code is already in use. Choose another code.",
            });
        }

        // Verify linked manager if provided
        let managerProfile = null;
        if (managedByProfileId) {
            managerProfile = await Profile.findOne({
                _id: managedByProfileId,
                role: "Hospital Manager",
                profileStatus: "Active",
            });

            if (!managerProfile) {
                return res.status(400).json({
                    success: false,
                    message: "The selected manager profile does not exist, is inactive, or does not have the Hospital Manager role.",
                });
            }
        }

        const hospital = await Hospital.create({
            name: name.trim(),
            hospitalCode: formattedCode,
            type: type || "Government Hospital",
            district: district || "",
            state: state || "Karnataka",
            pincode: pincode || "",
            address: address || "",
            phone: phone || "",
            email: email || "",
            managedBy: managerProfile ? [managerProfile._id] : [],
            createdBy: profileId,
        });

        // Link manager profile to this hospital
        if (managerProfile) {
            managerProfile.hospitalRef = hospital._id;
            managerProfile.hospital = hospital.name;
            await managerProfile.save();
        }

        // Audit
        try {
            await AuditLog.create({
                user: req.user?.accountId || profileId,
                action: "HOSPITAL_CREATED",
                details: `Hospital "${hospital.name}" (${hospital.hospitalId}, Code: ${hospital.hospitalCode}) created by Super Admin.`,
                targetModel: "Hospital",
                targetId: hospital._id,
            });
        } catch (auditErr) {
            console.warn("Hospital create audit log failed:", auditErr.message);
        }

        return res.status(201).json({
            success: true,
            message: "Hospital created successfully.",
            data: hospital,
        });
    } catch (error) {
        console.error("createHospital error:", error);
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "This hospital code is already in use. Choose another code.",
            });
        }
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// =====================================================================
// PUT /api/hospitals/:id  — Super Admin: update hospital
// =====================================================================
export const updateHospital = async (req, res) => {
    try {
        const userRole = req.user?.role;

        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({ success: false, message: "Hospital not found." });
        }

        const {
            name,
            hospitalCode,
            type,
            district,
            state,
            pincode,
            address,
            phone,
            email,
            status,
            managedByProfileId,
        } = req.body;

        // Code immutability check
        if (hospitalCode !== undefined) {
            const formattedCode = hospitalCode.toUpperCase().trim();
            if (formattedCode !== hospital.hospitalCode) {
                return res.status(400).json({
                    success: false,
                    message: "Hospital Code cannot be changed once created.",
                });
            }
        }

        if (name !== undefined) hospital.name = name.trim();
        if (type !== undefined) hospital.type = type;
        if (district !== undefined) hospital.district = district;
        if (state !== undefined) hospital.state = state;
        if (pincode !== undefined) hospital.pincode = pincode;
        if (address !== undefined) hospital.address = address;
        if (phone !== undefined) hospital.phone = phone;
        if (email !== undefined) hospital.email = email;
        if (status !== undefined) hospital.status = status;

        // Manager assignment handling
        if (managedByProfileId !== undefined) {
            if (managedByProfileId === null || managedByProfileId === "") {
                // Clear managers list
                hospital.managedBy = [];
            } else {
                const newManager = await Profile.findOne({
                    _id: managedByProfileId,
                    role: "Hospital Manager",
                    profileStatus: "Active",
                });
                if (!newManager) {
                    return res.status(400).json({
                        success: false,
                        message: "The selected manager does not exist, is inactive, or does not have the Hospital Manager role.",
                    });
                }

                // Add manager if not already in managedBy array
                const existsInList = hospital.managedBy.some(id => id.toString() === newManager._id.toString());
                if (!existsInList) {
                    hospital.managedBy.push(newManager._id);
                }

                newManager.hospitalRef = hospital._id;
                newManager.hospital = hospital.name;
                await newManager.save();
            }
        }

        await hospital.save();

        // Audit
        try {
            await AuditLog.create({
                user: req.user?.accountId || req.user?.profileId,
                action: "HOSPITAL_UPDATED",
                details: `Hospital "${hospital.name}" (${hospital.hospitalId}) updated by Super Admin.`,
                targetModel: "Hospital",
                targetId: hospital._id,
            });
        } catch (auditErr) {
            console.warn("Hospital update audit log failed:", auditErr.message);
        }

        return res.json({
            success: true,
            message: "Hospital updated successfully.",
            data: hospital,
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// =====================================================================
// DELETE /api/hospitals/:id  — Super Admin: soft-delete (set Inactive)
// =====================================================================
export const deleteHospital = async (req, res) => {
    try {
        const userRole = req.user?.role;

        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({ success: false, message: "Hospital not found." });
        }

        hospital.status = "Inactive";
        await hospital.save();

        // Audit
        try {
            await AuditLog.create({
                user: req.user?.accountId || req.user?.profileId,
                action: "HOSPITAL_DEACTIVATED",
                details: `Hospital "${hospital.name}" (${hospital.hospitalId}) deactivated by Super Admin.`,
                targetModel: "Hospital",
                targetId: hospital._id,
            });
        } catch (auditErr) {
            console.warn("Hospital delete audit log failed:", auditErr.message);
        }

        return res.json({
            success: true,
            message: "Hospital deactivated.",
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// =====================================================================
// GET /api/hospitals/:id/staff  — List staff profiles for a hospital
//   Super Admin: any hospital
//   Hospital Manager: only their own hospital
// =====================================================================
export const getHospitalStaff = async (req, res) => {
    try {
        const userRole = req.user?.role;
        const profileId = req.user?.profileId;

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({ success: false, message: "Hospital not found." });
        }

        // Hospital Manager permission check
        if (userRole === "Hospital Manager") {
            const isManagerForHosp = hospital.managedBy.some(id => id.toString() === profileId.toString());
            const profile = await Profile.findById(profileId);
            const isLinkedRef = profile?.hospitalRef?.toString() === hospital._id.toString();

            if (!isManagerForHosp && !isLinkedRef) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You can only view staff for your own assigned hospital.",
                });
            }
        } else if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        // 1. Query Profile staff (Doctors, Health Workers, Ambulance Staff, Hospital Managers)
        const staffProfiles = await Profile.find({
            $or: [
                { hospitalRef: hospital._id },
                { hospitalRef: null, hospital: hospital.name },
            ],
            role: { $in: ["Doctor", "Health Worker", "Ambulance Staff", "Hospital Manager"] },
        }).select("displayName role employeeId profileStatus hospital phone createdAt");

        // 2. Query SupportingStaff records
        const supportingStaffRecords = await SupportingStaff.find({
            $or: [
                { hospitalRef: hospital._id },
                { hospitalRef: null, hospital: hospital.name },
            ],
        }).select("displayName designation staffId status hospital phone createdAt");

        const mappedSupporting = supportingStaffRecords.map((s) => ({
            _id: s._id,
            displayName: s.displayName,
            role: "Supporting Staff",
            designation: s.designation || "Hospital Staff",
            employeeId: s.staffId,
            profileStatus: s.status,
            hospital: s.hospital || hospital.name,
            phone: s.phone || "",
            createdAt: s.createdAt,
            isSupportingStaff: true,
        }));

        const combinedStaff = [...staffProfiles, ...mappedSupporting];

        return res.json({
            success: true,
            data: combinedStaff,
            hospital: {
                _id: hospital._id,
                name: hospital.name,
                hospitalId: hospital.hospitalId,
                hospitalCode: hospital.hospitalCode,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// =====================================================================
// GET /api/hospitals/managers — List all Hospital Manager profiles
//   (For Super Admin)
// =====================================================================
export const getHospitalManagers = async (req, res) => {
    try {
        const userRole = req.user?.role;
        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const managers = await Profile.find({
            role: "Hospital Manager",
            profileStatus: "Active",
        })
            .populate("account", "phone")
            .populate("hospitalRef", "name hospitalCode hospitalId")
            .select("displayName employeeId hospital hospitalRef profileStatus account createdAt");

        return res.json({ success: true, data: managers });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// =====================================================================
// PATCH /api/hospitals/:id/location  — Add or update hospital GPS
//   Super Admin only.
//   Only updates location fields; does NOT touch name, code, etc.
// =====================================================================
export const addHospitalLocation = async (req, res) => {
    try {
        const userRole = req.user?.role;

        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({
                success: false,
                message: "Hospital not found.",
            });
        }

        const { latitude, longitude, entranceLatitude, entranceLongitude } =
            req.body;

        // Validate coordinates
        const lat = parseFloat(latitude);
        const lon = parseFloat(longitude);

        if (isNaN(lat) || lat < -90 || lat > 90) {
            return res.status(400).json({
                success: false,
                message: "latitude must be a number between -90 and 90.",
            });
        }

        if (isNaN(lon) || lon < -180 || lon > 180) {
            return res.status(400).json({
                success: false,
                message: "longitude must be a number between -180 and 180.",
            });
        }

        // GeoJSON stores [longitude, latitude]
        hospital.location = {
            type: "Point",
            coordinates: [lon, lat],
        };

        // Reset verification when coordinates change
        hospital.isLocationVerified = false;
        hospital.locationVerifiedAt = null;
        hospital.locationVerifiedBy = null;

        // Optional ambulance entrance
        if (
            entranceLatitude !== undefined &&
            entranceLongitude !== undefined
        ) {
            const eLat = parseFloat(entranceLatitude);
            const eLon = parseFloat(entranceLongitude);

            if (!isNaN(eLat) && !isNaN(eLon)) {
                hospital.ambulanceEntrance = {
                    latitude: eLat,
                    longitude: eLon,
                };
            }
        }

        await hospital.save();

        try {
            await AuditLog.create({
                user: req.user?.accountId || req.user?.profileId,
                action: "HOSPITAL_LOCATION_ADDED",
                details: `Location set for hospital "${hospital.name}" (${hospital.hospitalId}): [${lat}, ${lon}] by Super Admin.`,
            });
        } catch (auditErr) {
            console.warn("Hospital location audit failed:", auditErr.message);
        }

        return res.json({
            success: true,
            message: "Hospital location updated. Verification required.",
            data: hospital,
        });
    } catch (error) {
        console.error("addHospitalLocation error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// =====================================================================
// PATCH /api/hospitals/:id/verify-location — Super Admin verifies GPS
// =====================================================================
export const verifyHospitalLocation = async (req, res) => {
    try {
        const userRole = req.user?.role;
        const profileId = req.user?.profileId;

        if (userRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res
                .status(404)
                .json({ success: false, message: "Hospital not found." });
        }

        if (
            !hospital.location ||
            !hospital.location.coordinates ||
            hospital.location.coordinates.length < 2
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "No coordinates set for this hospital. Add location first.",
            });
        }

        hospital.isLocationVerified = true;
        hospital.locationVerifiedAt = new Date();
        hospital.locationVerifiedBy = profileId;

        await hospital.save();

        try {
            await AuditLog.create({
                user: req.user?.accountId || profileId,
                action: "HOSPITAL_LOCATION_VERIFIED",
                details: `Location verified for hospital "${hospital.name}" (${hospital.hospitalId}) by Super Admin.`,
            });
        } catch (auditErr) {
            console.warn(
                "Hospital verify location audit failed:",
                auditErr.message
            );
        }

        return res.json({
            success: true,
            message: "Hospital location verified.",
            data: hospital,
        });
    } catch (error) {
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// =====================================================================
// GET /api/hospitals/nearby?lat=&lon=  — Nearby verified hospitals
//   Returns active hospitals with verified coordinates, sorted by ETA.
//   Available to all authenticated roles.
// =====================================================================
export const getNearbyHospitals = async (req, res) => {
    try {
        const { lat, lon } = req.query;

        const qLat = parseFloat(lat);
        const qLon = parseFloat(lon);

        if (isNaN(qLat) || isNaN(qLon)) {
            return res.status(400).json({
                success: false,
                message: "Query parameters lat and lon must be valid numbers.",
            });
        }

        // Find active hospitals with verified, valid coordinates
        const hospitals = await Hospital.find({
            status: "Active",
            isLocationVerified: true,
            "location.type": "Point",
            "location.coordinates": { $exists: true, $ne: [] },
        }).lean();

        if (hospitals.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: "No verified hospitals found.",
            });
        }

        // Try to get OSRM distance table
        let durations = null;
        let distances = null;

        try {
            const destinations = hospitals.map((h) => ({
                lon: h.location.coordinates[0],
                lat: h.location.coordinates[1],
            }));

            const table = await getDistanceTable(
                { lat: qLat, lon: qLon },
                destinations
            );

            durations = table.durations;
            distances = table.distances;
        } catch (err) {
            console.warn(
                "OSRM table unavailable, falling back to straight-line:",
                err.message
            );
        }

        // Enrich and sort
        const enriched = hospitals.map((h, i) => {
            const hLon = h.location.coordinates[0];
            const hLat = h.location.coordinates[1];

            const durationSec =
                durations && durations[i] !== null ? durations[i] : null;
            const distanceM =
                distances && distances[i] !== null
                    ? distances[i]
                    : haversineDistanceM(qLat, qLon, hLat, hLon);

            return {
                _id: h._id,
                name: h.name,
                hospitalId: h.hospitalId,
                type: h.type,
                address: h.address,
                district: h.district,
                state: h.state,
                phone: h.phone,
                lat: hLat,
                lon: hLon,
                ambulanceEntrance: h.ambulanceEntrance || null,
                isLocationVerified: h.isLocationVerified,
                estimatedDurationSec: durationSec,
                estimatedDistanceM: distanceM,
            };
        });

        // Sort by duration if available, else by distance
        enriched.sort((a, b) => {
            if (
                a.estimatedDurationSec !== null &&
                b.estimatedDurationSec !== null
            ) {
                return a.estimatedDurationSec - b.estimatedDurationSec;
            }
            return (
                (a.estimatedDistanceM || 0) - (b.estimatedDistanceM || 0)
            );
        });

        return res.json({ success: true, data: enriched });
    } catch (error) {
        console.error("getNearbyHospitals error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// ── Haversine straight-line distance in metres ─────────────────────────
function haversineDistanceM(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Earth radius in metres
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) *
            Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
