import express from "express";

import {
    registerUser,
    createFirstProfile,
    loginUser,
    selectProfile,
    createProfile,
    createHospitalManagerProfile,
    createStaffProfile,
    getAllHospitalManagers,
    getProfiles,
    getMyProfiles,
} from "../controllers/authController.js";

import protect from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", registerUser);

router.post("/create-profile", protect, createProfile);

router.post("/create-hospital-manager", protect, createHospitalManagerProfile);

router.post("/create-staff-profile", protect, createStaffProfile);

router.get("/profiles/all-managers", protect, getAllHospitalManagers);

router.get("/my-profiles", protect, getMyProfiles);

router.get("/profiles/:accountId", protect, getProfiles);

router.post("/create-first-profile", createFirstProfile);

router.post("/login", loginUser);

router.post("/select-profile", selectProfile);

export default router;