import express from "express";
import protect from "../middleware/authMiddleware.js";
import {
    getAllHospitals,
    getMyHospital,
    createHospital,
    updateHospital,
    deleteHospital,
    getHospitalStaff,
    getHospitalManagers,
    addHospitalLocation,
    verifyHospitalLocation,
    getNearbyHospitals,
} from "../controllers/hospitalController.js";

const router = express.Router();

// Super Admin: list all hospitals
router.get("/", protect, getAllHospitals);

// Super Admin: list Hospital Manager profiles (for assignment)
router.get("/managers", protect, getHospitalManagers);

// All authenticated roles: get nearby verified hospitals
router.get("/nearby", protect, getNearbyHospitals);

// Hospital Manager: get own hospital
router.get("/my", protect, getMyHospital);

// Super Admin: create hospital
router.post("/", protect, createHospital);

// Super Admin: update hospital
router.put("/:id", protect, updateHospital);

// Super Admin: deactivate hospital
router.delete("/:id", protect, deleteHospital);

// Super Admin or Hospital Manager: list staff for a hospital
router.get("/:id/staff", protect, getHospitalStaff);

// Super Admin: add or update hospital GPS location
router.patch("/:id/location", protect, addHospitalLocation);

// Super Admin: verify hospital GPS location
router.patch("/:id/verify-location", protect, verifyHospitalLocation);

export default router;
