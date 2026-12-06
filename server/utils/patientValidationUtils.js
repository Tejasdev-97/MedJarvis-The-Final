/**
 * patientValidationUtils.js (Backend)
 *
 * Centralized normalization and validation utilities for patient fields:
 * - Phone numbers (Indian 10-digit, scientific notation detection, +91/0 prefix normalization)
 * - Gender (M/F/Male/Female/Other)
 * - Blood Group (A+, O Positive, B-ve, etc.)
 * - Full Name splitting (unambiguous 2-word, single name, multi-word)
 * - Header alias suggestion
 */

/**
 * Normalizes phone numbers to standard 10-digit string.
 * Detects Excel scientific notation and rejects it with a descriptive message.
 *
 * @param {string|number} val
 * @returns {{ isValid: boolean, normalized: string|null, raw: string, isScientific: boolean, error: string|null }}
 */
export function normalizePhone(val) {
    if (val === null || val === undefined || String(val).trim() === "") {
        return {
            isValid: false,
            normalized: null,
            raw: "",
            isScientific: false,
            error: "Phone number is required.",
        };
    }

    const str = String(val).trim();

    // 1. Detect Excel scientific notation (e.g. 9.87654E+09 or 9.88e9)
    if (/[eE][+-]?\d+/.test(str)) {
        return {
            isValid: false,
            normalized: null,
            raw: str,
            isScientific: true,
            error: "Scientific notation detected (e.g. 9.87E+09). Please format the phone column as Text in Excel.",
        };
    }

    // 2. Strip standard formatting characters (spaces, hyphens, periods, parentheses)
    let cleaned = str.replace(/[\s\-\(\)\.]/g, "");

    // 3. Normalize international/trunk prefixes for India
    if (cleaned.startsWith("+91")) {
        cleaned = cleaned.slice(3);
    } else if (cleaned.startsWith("91") && cleaned.length === 12) {
        cleaned = cleaned.slice(2);
    } else if (cleaned.startsWith("0") && cleaned.length === 11) {
        cleaned = cleaned.slice(1);
    }

    // 4. Validate exact 10 digits
    if (/^[0-9]{10}$/.test(cleaned)) {
        return {
            isValid: true,
            normalized: cleaned,
            raw: str,
            isScientific: false,
            error: null,
        };
    }

    return {
        isValid: false,
        normalized: null,
        raw: str,
        isScientific: false,
        error: "A valid 10-digit phone number is required.",
    };
}

/**
 * Normalizes gender values to Male, Female, or Other.
 *
 * @param {string} val
 * @returns {{ isValid: boolean, normalized: "Male"|"Female"|"Other"|null, raw: string, error: string|null }}
 */
export function normalizeGender(val) {
    if (!val || String(val).trim() === "") {
        return {
            isValid: false,
            normalized: null,
            raw: "",
            error: "Gender is required.",
        };
    }

    const clean = String(val).trim().toLowerCase();

    if (clean === "m" || clean === "male") {
        return { isValid: true, normalized: "Male", raw: val, error: null };
    }
    if (clean === "f" || clean === "female") {
        return { isValid: true, normalized: "Female", raw: val, error: null };
    }
    if (clean === "o" || clean === "other") {
        return { isValid: true, normalized: "Other", raw: val, error: null };
    }

    return {
        isValid: false,
        normalized: null,
        raw: val,
        error: "Gender must be Male, Female, or Other.",
    };
}

/**
 * Normalizes blood group variations to canonical format (A+, A-, B+, B-, AB+, AB-, O+, O-).
 *
 * @param {string} val
 * @returns {{ isValid: boolean, normalized: string|null, raw: string, error: string|null }}
 */
export function normalizeBloodGroup(val) {
    if (!val || String(val).trim() === "") {
        return {
            isValid: false,
            normalized: null,
            raw: "",
            error: "Blood group is required.",
        };
    }

    let clean = String(val).trim().toUpperCase().replace(/[\s_]/g, "");
    clean = clean.replace(/POSITIVE/g, "+").replace(/\+VE/g, "+");
    clean = clean.replace(/NEGATIVE/g, "-").replace(/\-VE/g, "-");

    const validGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

    if (validGroups.includes(clean)) {
        return { isValid: true, normalized: clean, raw: val, error: null };
    }

    return {
        isValid: false,
        normalized: null,
        raw: val,
        error: "Invalid blood group format (e.g. A+, O-, B+).",
    };
}

/**
 * Safely splits a full name string into First Name and Last Name.
 *
 * @param {string} nameStr
 * @returns {{ firstName: string, lastName: string, isAmbiguous: boolean, warning: string|null }}
 */
export function splitFullName(nameStr) {
    const trimmed = String(nameStr || "").trim();
    if (!trimmed) {
        return { firstName: "", lastName: "", isAmbiguous: true, warning: "Name is empty." };
    }

    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) {
        return {
            firstName: parts[0],
            lastName: "",
            isAmbiguous: true,
            warning: "Single name provided. Please specify Last Name.",
        };
    }

    if (parts.length === 2) {
        return {
            firstName: parts[0],
            lastName: parts[1],
            isAmbiguous: false,
            warning: null,
        };
    }

    // 3 or more words (e.g., "Mary Jane Watson" or "Dr. Vikram Singh")
    return {
        firstName: parts[0],
        lastName: parts.slice(1).join(" "),
        isAmbiguous: true,
        warning: "Multi-word name. Please verify First & Last name split.",
    };
}

/**
 * Suggests destination field for an uploaded file column header with strict precedence rules:
 * - Emergency Contact / Kin is matched BEFORE generic phone/contact
 * - Specific First/Last Name matched before generic Full Name
 * - Returns destination key string or null if unmapped.
 *
 * @param {string} header
 * @param {string} entityType - "Patients" | "Doctors" | "Health Workers" | "Staff"
 * @returns {string|null}
 */
export function suggestFieldMapping(header, entityType = "Patients") {
    const clean = String(header || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean) return null;

    // 1. SPECIFIC EMERGENCY / KIN CHECKS FIRST (MUST PRECEDE GENERIC PHONE/CONTACT)
    if (
        clean.includes("emergency") ||
        clean.includes("kin") ||
        clean.includes("guardian") ||
        clean.includes("relative")
    ) {
        return "emergencyContact";
    }

    // 2. DATE OF BIRTH
    if (
        clean === "dob" ||
        clean.includes("birthdate") ||
        clean.includes("dateofbirth") ||
        clean.includes("patientdob") ||
        clean.includes("birth")
    ) {
        return "dateOfBirth";
    }

    // 3. AGE (Ignored: Age is strictly derived from Date of Birth)
    if (clean === "age" || clean === "years" || clean.includes("patientage")) {
        return "ignore";
    }

    // 4. SPECIFIC FIRST NAME
    if (
        clean.includes("firstname") ||
        clean === "first" ||
        clean.includes("givenname") ||
        clean === "fname"
    ) {
        return "firstName";
    }

    // 5. SPECIFIC LAST NAME / SURNAME
    if (
        clean.includes("lastname") ||
        clean === "last" ||
        clean.includes("surname") ||
        clean.includes("familyname")
    ) {
        return "lastName";
    }

    // 6. FULL NAME / PATIENT NAME
    if (
        clean.includes("fullname") ||
        clean.includes("patientname") ||
        clean === "name"
    ) {
        return "fullName";
    }

    // 7. PHONE / MOBILE / CONTACT NUMBER
    if (
        clean.includes("phone") ||
        clean.includes("mobile") ||
        clean.includes("contact")
    ) {
        return "phone";
    }

    // 8. GENDER / SEX
    if (clean.includes("gender") || clean === "sex" || clean === "mf") {
        return "gender";
    }

    // 9. BLOOD GROUP
    if (clean.includes("blood")) {
        return "bloodGroup";
    }

    // 10. VILLAGE / LOCALITY / TOWN / CITY
    if (
        clean.includes("village") ||
        clean.includes("town") ||
        clean.includes("locality") ||
        clean.includes("city")
    ) {
        return "village";
    }

    // 11. ADDRESS / LOCATION
    if (
        clean.includes("address") ||
        clean.includes("location") ||
        clean.includes("street")
    ) {
        return "address";
    }

    // 12. OPTIONAL PATIENT FIELDS
    if (clean.includes("aadhaar") || clean.includes("adhar")) return "aadhaarNumber";
    if (clean.includes("pincode") || clean.includes("postal") || clean.includes("zip")) return "pincode";
    if (clean.includes("district")) return "district";
    if (clean.includes("state")) return "state";

    // 13. STAFF / DOCTOR SPECIFIC FIELDS
    if (clean.includes("empid") || clean.includes("employee") || clean.includes("staffid")) {
        return "employeeId";
    }
    if (clean.includes("designation") || clean.includes("jobtitle") || clean.includes("role")) {
        return "designation";
    }
    if (clean.includes("hospital")) {
        return "hospital";
    }

    return null;
}
