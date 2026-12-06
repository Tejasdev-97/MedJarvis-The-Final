import mongoose from "mongoose";
import generateCounterId from "../utils/generateCounterId.js";

const supportingStaffSchema = new mongoose.Schema(
    {
        staffId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        displayName: {
            type: String,
            required: true,
            trim: true,
        },

        designation: {
            type: String,
            default: "Hospital Staff",
            trim: true,
        },

        phone: {
            type: String,
            default: "",
            trim: true,
        },

        hospitalRef: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Hospital",
            default: null,
        },

        hospital: {
            type: String,
            default: "",
            trim: true,
        },

        status: {
            type: String,
            enum: ["Active", "Inactive"],
            default: "Active",
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Auto-generate a stable public staff ID before validation if not present
supportingStaffSchema.pre("validate", async function (next) {
    if (!this.staffId) {
        try {
            if (this.hospitalRef) {
                const hosp = await mongoose.model("Hospital").findById(this.hospitalRef);
                if (hosp?.hospitalCode) {
                    this.staffId = await generateCounterId({
                        scope: `${hosp.hospitalCode}_ST`,
                        prefix: `${hosp.hospitalCode}-ST`,
                        minDigits: 3,
                    });
                    return next();
                }
            }
            this.staffId = await generateCounterId({
                scope: "GLOBAL_ST",
                prefix: "STF-KA",
                minDigits: 3,
            });
        } catch (err) {
            return next(err);
        }
    }
    next();
});

export default mongoose.model("SupportingStaff", supportingStaffSchema);
