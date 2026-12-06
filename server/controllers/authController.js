import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import Profile from "../models/Profile.js";
import Hospital from "../models/Hospital.js";
import SupportingStaff from "../models/SupportingStaff.js";
import generateCounterId from "../utils/generateCounterId.js";

// Register Account
export const registerUser = async (req, res) => {
    try {
        const { phone, pin } = req.body;
        if (!/^[0-9]{10}$/.test(phone)) {
            return res.status(400).json({
                success: false,
                message: "Invalid phone number.",
            });
        }

        const existingUser = await User.findOne({ phone });

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: "Phone Number Already Registered",
            });
        }

        if (!pin || pin.length !== 4) {
            return res.status(400).json({
                success: false,
                message: "PIN must be exactly 4 digits.",
            });
        }

        const hashedPin = await bcrypt.hash(pin, 10);

        const account = await User.create({
            phone,
            pin: hashedPin,
        });

        res.status(201).json({
            success: true,
            message: "Account Created Successfully",
            data: account,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

export const createFirstProfile = async (req, res) => {
    try {
        const { phone, pin, role, displayName } = req.body;

        const account = await User.findOne({ phone });

        if (!account) {
            return res.status(404).json({
                success: false,
                message: "Account Not Found",
            });
        }

        const isMatch = await bcrypt.compare(pin, account.pin);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid PIN",
            });
        }

        const existingProfiles = await Profile.countDocuments({
            account: account._id,
        });

        if (existingProfiles > 0) {
            return res.status(400).json({
                success: false,
                message: "First profile already exists",
            });
        }

        const profile = await Profile.create({
            account: account._id,
            role,
            displayName,
            isDefault: true,
        });

        res.status(201).json({
            success: true,
            message: "First Profile Created Successfully",
            data: profile,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Login Step 1
export const loginUser = async (req, res) => {
    try {
        const cleanPhone = String(req.body?.phone || "").trim();
        const rawPin = String(req.body?.pin || "").trim();

        if (!cleanPhone || !rawPin) {
            return res.status(400).json({
                success: false,
                message: "Phone number and PIN are required.",
            });
        }

        const account = await User.findOne({ phone: cleanPhone });

        if (!account) {
            return res.status(401).json({
                success: false,
                message: "Invalid Phone Number",
            });
        }

        if (account.accountStatus && account.accountStatus !== "Active") {
            return res.status(403).json({
                success: false,
                message: "Account is inactive or blocked.",
            });
        }

        const isMatch = await bcrypt.compare(rawPin, account.pin);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid PIN",
            });
        }

        const profiles = await Profile.find({
            account: account._id,
            profileStatus: "Active",
        }).populate("patient").populate("hospitalRef", "name hospitalCode hospitalId");

        if (profiles.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No Profiles Found",
            });
        }

        if (profiles.length === 1) {
            const token = jwt.sign(
                {
                    accountId: account._id,
                    profileId: profiles[0]._id,
                    role: profiles[0].role,
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: "7d",
                }
            );

            return res.status(200).json({
                success: true,
                multipleProfiles: false,
                token,
                profile: {
                    ...profiles[0].toObject(),
                    account: account._id,
                },
            });
        }

        const selectionToken = jwt.sign(
            {
                accountId: account._id,
                step: "profile_selection",
            },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );

        res.status(200).json({
            success: true,
            multipleProfiles: true,
            selectionToken,
            profiles,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

export const selectProfile = async (req, res) => {
    try {
        const { profileId, selectionToken } = req.body || {};

        if (!profileId) {
            return res.status(400).json({
                success: false,
                message: "profileId is required.",
            });
        }

        const profile = await Profile.findById(profileId)
            .populate("patient")
            .populate("hospitalRef", "name hospitalCode hospitalId");

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Profile Not Found",
            });
        }

        if (profile.profileStatus !== "Active") {
            return res.status(403).json({
                success: false,
                message: "Selected profile is inactive.",
            });
        }

        // Verify caller owns this account via either login selectionToken or active session JWT
        const authHeader = req.headers.authorization || "";
        const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : "";

        if (selectionToken) {
            try {
                const decodedSel = jwt.verify(selectionToken, process.env.JWT_SECRET);
                if (
                    decodedSel.step !== "profile_selection" ||
                    String(decodedSel.accountId) !== String(profile.account)
                ) {
                    return res.status(403).json({
                        success: false,
                        message: "Profile does not belong to the authenticated account.",
                    });
                }
            } catch {
                return res.status(401).json({
                    success: false,
                    message: "Profile selection session expired. Please login again.",
                });
            }
        } else if (bearerToken) {
            try {
                const decodedAuth = jwt.verify(bearerToken, process.env.JWT_SECRET);
                if (String(decodedAuth.accountId) !== String(profile.account)) {
                    return res.status(403).json({
                        success: false,
                        message: "Access denied. Profile belongs to another account.",
                    });
                }
            } catch {
                return res.status(401).json({
                    success: false,
                    message: "Session expired. Please login again.",
                });
            }
        } else {
            return res.status(401).json({
                success: false,
                message: "Authentication or profile selection token is required.",
            });
        }

        const token = jwt.sign(
            {
                accountId: profile.account,
                profileId: profile._id,
                role: profile.role,
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d",
            }
        );

        res.status(200).json({
            success: true,
            token,
            profile: {
                ...profile.toObject(),
                account: profile.account,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

export const getMyProfiles = async (req, res) => {
    try {
        const accountId = req.user?.accountId;
        if (!accountId) {
            return res.status(401).json({
                success: false,
                message: "Not authorized.",
            });
        }

        const profiles = await Profile.find({
            account: accountId,
            profileStatus: "Active",
        })
            .populate("patient")
            .populate("hospitalRef", "name hospitalCode hospitalId");

        return res.status(200).json({
            success: true,
            data: profiles,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// =====================================================================
// WORKFLOW A: Super Admin → Create Hospital Manager Profile
// =====================================================================
export const createHospitalManagerProfile = async (req, res) => {
    try {
        const requesterRole = req.user?.role;
        if (requesterRole !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const { phone, displayName, hospitalId } = req.body;

        if (!phone || !/^[0-9]{10}$/.test(phone.trim())) {
            return res.status(400).json({
                success: false,
                message: "A valid 10-digit phone number is required.",
            });
        }

        if (!displayName || !displayName.trim()) {
            return res.status(400).json({
                success: false,
                message: "Display name is required.",
            });
        }

        if (!hospitalId) {
            return res.status(400).json({
                success: false,
                message: "Hospital selection is required.",
            });
        }

        const hospital = await Hospital.findById(hospitalId);
        if (!hospital) {
            return res.status(404).json({
                success: false,
                message: "Selected hospital not found.",
            });
        }

        const cleanPhone = phone.trim();

        // Resolve or create User account
        let account = await User.findOne({ phone: cleanPhone });
        if (!account) {
            const hashedPin = await bcrypt.hash("1234", 10);
            account = await User.create({
                phone: cleanPhone,
                pin: hashedPin,
            });
        }

        // Duplicate check: account + role + hospitalRef
        const existingProfile = await Profile.findOne({
            account: account._id,
            role: "Hospital Manager",
            hospitalRef: hospital._id,
        });

        if (existingProfile) {
            return res.status(400).json({
                success: false,
                message: "This account is already assigned as a Hospital Manager at this hospital.",
            });
        }

        // Generate HM employee ID using atomic counter
        const employeeId = await generateCounterId({
            scope: `${hospital.hospitalCode}_HM`,
            prefix: `${hospital.hospitalCode}-HM`,
            minDigits: 3,
        });

        const profile = await Profile.create({
            account: account._id,
            role: "Hospital Manager",
            displayName: displayName.trim(),
            employeeId,
            hospital: hospital.name,
            hospitalRef: hospital._id,
        });

        // Add to hospital's managedBy array if not already present
        if (!hospital.managedBy.some(id => id.toString() === profile._id.toString())) {
            hospital.managedBy.push(profile._id);
            await hospital.save();
        }

        return res.status(201).json({
            success: true,
            message: "Hospital Manager profile created successfully.",
            data: {
                ...profile.toObject(),
                hospitalCode: hospital.hospitalCode,
                hospitalPublicId: hospital.hospitalId,
            },
        });
    } catch (error) {
        console.error("createHospitalManagerProfile error:", error);
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// =====================================================================
// WORKFLOW B: Hospital Manager → Create Staff Profile / Supporting Staff
// =====================================================================
export const createStaffProfile = async (req, res) => {
    try {
        const requesterRole = req.user?.role;
        const requesterProfileId = req.user?.profileId;

        if (requesterRole !== "Hospital Manager") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Only Hospital Managers can create staff profiles.",
            });
        }

        // Resolve Hospital Manager's hospital assignment from trusted DB relationship
        const managerProfile = await Profile.findById(requesterProfileId);
        let hospital = null;

        if (managerProfile?.hospitalRef) {
            hospital = await Hospital.findById(managerProfile.hospitalRef);
        }
        if (!hospital) {
            hospital = await Hospital.findOne({ managedBy: requesterProfileId });
        }

        if (!hospital) {
            return res.status(400).json({
                success: false,
                message: "No active hospital is assigned to your manager profile.",
            });
        }

        const { role, displayName, phone, designation } = req.body;

        const allowedRoles = ["Doctor", "Health Worker", "Ambulance Staff", "Supporting Staff"];

        if (!allowedRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: `Forbidden role. Only ${allowedRoles.join(", ")} are permitted.`,
            });
        }

        if (!displayName || !displayName.trim()) {
            return res.status(400).json({
                success: false,
                message: "Display Name / Full Name is required.",
            });
        }

        // Supporting Staff branch (NO User Account, NO PIN, NO JWT)
        if (role === "Supporting Staff") {
            const staffId = await generateCounterId({
                scope: `${hospital.hospitalCode}_ST`,
                prefix: `${hospital.hospitalCode}-ST`,
                minDigits: 3,
            });

            const newSupporting = await SupportingStaff.create({
                staffId,
                displayName: displayName.trim(),
                designation: designation || "Hospital Staff",
                phone: phone ? phone.trim() : "",
                hospitalRef: hospital._id,
                hospital: hospital.name,
                createdBy: requesterProfileId,
            });

            return res.status(201).json({
                success: true,
                message: "Supporting Staff registered successfully.",
                data: {
                    ...newSupporting.toObject(),
                    role: "Supporting Staff",
                    employeeId: newSupporting.staffId,
                },
            });
        }

        // Login-enabled roles (Doctor, Health Worker, Ambulance Staff)
        if (!phone || !/^[0-9]{10}$/.test(phone.trim())) {
            return res.status(400).json({
                success: false,
                message: "A valid 10-digit phone number is required for login-enabled profiles.",
            });
        }

        const cleanPhone = phone.trim();

        // Resolve or create User account
        let userAccount = await User.findOne({ phone: cleanPhone });
        if (!userAccount) {
            const hashedPin = await bcrypt.hash("1234", 10);
            userAccount = await User.create({
                phone: cleanPhone,
                pin: hashedPin,
            });
        }

        // Duplicate check: account + role + hospitalRef
        const existing = await Profile.findOne({
            account: userAccount._id,
            role,
            hospitalRef: hospital._id,
        });

        if (existing) {
            return res.status(400).json({
                success: false,
                message: `A ${role} profile for this phone number already exists at ${hospital.name}.`,
            });
        }

        // Role prefix mapping
        const prefixMap = {
            Doctor: "DOC",
            "Health Worker": "HW",
            "Ambulance Staff": "AMB",
        };
        const rolePrefix = prefixMap[role] || "EMP";

        const employeeId = await generateCounterId({
            scope: `${hospital.hospitalCode}_${rolePrefix}`,
            prefix: `${hospital.hospitalCode}-${rolePrefix}`,
            minDigits: 3,
        });

        const profile = await Profile.create({
            account: userAccount._id,
            role,
            displayName: displayName.trim(),
            employeeId,
            hospital: hospital.name,
            hospitalRef: hospital._id,
        });

        return res.status(201).json({
            success: true,
            message: `${role} profile created successfully.`,
            data: profile,
        });
    } catch (error) {
        console.error("createStaffProfile error:", error);
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Dispatcher for createProfile endpoint (routing Super Admin / HM calls)
export const createProfile = async (req, res) => {
    const requesterRole = req.user?.role;
    if (requesterRole === "Super Admin") {
        return createHospitalManagerProfile(req, res);
    } else if (requesterRole === "Hospital Manager") {
        return createStaffProfile(req, res);
    } else {
        return res.status(403).json({
            success: false,
            message: "Access denied. Only Super Admin and Hospital Managers may create profiles.",
        });
    }
};

// =====================================================================
// GET /api/auth/profiles/all-managers — System-wide Hospital Manager list
// =====================================================================
export const getAllHospitalManagers = async (req, res) => {
    try {
        if (req.user?.role !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const managers = await Profile.find({ role: "Hospital Manager" })
            .populate("account", "phone accountStatus")
            .populate("hospitalRef", "name hospitalCode hospitalId")
            .sort({ createdAt: -1 });

        const mapped = managers.map((m) => ({
            _id: m._id,
            displayName: m.displayName,
            role: m.role,
            employeeId: m.employeeId,
            phone: m.account?.phone || "",
            hospital: m.hospitalRef?.name || m.hospital || "Unassigned",
            hospitalCode: m.hospitalRef?.hospitalCode || "—",
            hospitalPublicId: m.hospitalRef?.hospitalId || "—",
            hospitalRef: m.hospitalRef?._id || null,
            profileStatus: m.profileStatus,
            createdAt: m.createdAt,
        }));

        return res.json({
            success: true,
            data: mapped,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// =====================================================================
// GET /api/auth/profiles/:accountId — Get profiles of a specific account
// =====================================================================
export const getProfiles = async (req, res) => {
    try {
        if (req.user?.role !== "Super Admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Super Admin only.",
            });
        }

        const { accountId } = req.params;

        const profiles = await Profile.find({
            account: accountId,
        }).populate("hospitalRef", "name hospitalCode hospitalId");

        return res.json({
            success: true,
            data: profiles,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};