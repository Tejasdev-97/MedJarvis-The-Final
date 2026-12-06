/**
 * dateUtils.js
 *
 * Frontend utilities for Date of Birth (DOB) presentation (DD/MM/YYYY),
 * input validation, and dynamic patient age calculation.
 */

/**
 * Calculates exact age in completed years from a Date of Birth.
 * - Handles leap years and birthday boundaries accurately.
 * - Avoids timezone-related off-by-one errors.
 * - Uses current date (or optional referenceDate).
 * - Rejects future dates and invalid dates by returning null.
 *
 * @param {Date|string} dobInput
 * @param {Date} [referenceDate=new Date()]
 * @returns {number|null}
 */
export function calculateAge(dobInput, referenceDate = new Date()) {
    if (!dobInput) return null;

    let birthYear = null;
    let birthMonth = null;
    let birthDay = null;

    if (typeof dobInput === "string") {
        const trimmed = dobInput.trim();
        const ddmmyyyyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(trimmed);
        const yyyymmddMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);

        if (ddmmyyyyMatch) {
            birthDay = parseInt(ddmmyyyyMatch[1], 10);
            birthMonth = parseInt(ddmmyyyyMatch[2], 10);
            birthYear = parseInt(ddmmyyyyMatch[3], 10);
        } else if (yyyymmddMatch) {
            birthYear = parseInt(yyyymmddMatch[1], 10);
            birthMonth = parseInt(yyyymmddMatch[2], 10);
            birthDay = parseInt(yyyymmddMatch[3], 10);
        } else {
            const d = new Date(trimmed);
            if (Number.isNaN(d.getTime())) return null;
            if (trimmed.includes("T") || trimmed.endsWith("Z")) {
                birthYear = d.getUTCFullYear();
                birthMonth = d.getUTCMonth() + 1;
                birthDay = d.getUTCDate();
            } else {
                birthYear = d.getFullYear();
                birthMonth = d.getMonth() + 1;
                birthDay = d.getDate();
            }
        }
    } else if (dobInput instanceof Date) {
        if (Number.isNaN(dobInput.getTime())) return null;
        if (dobInput.getUTCHours() === 0 && dobInput.getUTCMinutes() === 0) {
            birthYear = dobInput.getUTCFullYear();
            birthMonth = dobInput.getUTCMonth() + 1;
            birthDay = dobInput.getUTCDate();
        } else {
            birthYear = dobInput.getFullYear();
            birthMonth = dobInput.getMonth() + 1;
            birthDay = dobInput.getDate();
        }
    } else {
        return null;
    }

    if (!birthYear || !birthMonth || !birthDay) return null;

    const ref = referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime()) ? referenceDate : new Date();
    const refYear = ref.getFullYear();
    const refMonth = ref.getMonth() + 1;
    const refDay = ref.getDate();

    // Reject future DOB
    if (
        birthYear > refYear ||
        (birthYear === refYear && birthMonth > refMonth) ||
        (birthYear === refYear && birthMonth === refMonth && birthDay > refDay)
    ) {
        return null;
    }

    let age = refYear - birthYear;
    if (refMonth < birthMonth || (refMonth === birthMonth && refDay < birthDay)) {
        age--;
    }

    return age >= 0 ? age : 0;
}

/**
 * Formats a patient's age for display on UI cards.
 * Date of Birth is the single source of truth.
 * Missing or invalid DOB strictly displays "Age unavailable".
 *
 * @param {Object} patient - Patient document or card object
 * @returns {string} e.g., "21 yrs" or "Age unavailable"
 */
export function formatPatientAge(patient) {
    if (!patient || !patient.dateOfBirth) return "Age unavailable";

    const computed = calculateAge(patient.dateOfBirth);
    if (computed !== null && !isNaN(computed)) {
        return `${computed} yrs`;
    }

    return "Age unavailable";
}

/**
 * Formats a Date object or string as DD/MM/YYYY.
 *
 * @param {Date|string} value
 * @returns {string} Formatted DD/MM/YYYY or ""
 */
export function formatDOB(value) {
    if (!value) return "";
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return "";

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();

    return `${day}/${month}/${year}`;
}

/**
 * Converts ISO/Date object to YYYY-MM-DD for native <input type="date"> value.
 *
 * @param {Date|string} value
 * @returns {string} YYYY-MM-DD string
 */
export function toISOInputDate(value) {
    if (!value) return "";
    let d = null;
    if (typeof value === "string" && /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.test(value.trim())) {
        const [_, day, month, year] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
        d = new Date(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10));
    } else {
        d = value instanceof Date ? value : new Date(value);
    }
    if (!d || Number.isNaN(d.getTime())) return "";

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();

    return `${year}-${month}-${day}`;
}

/**
 * Parses and validates user-submitted DOB string (accepts DD/MM/YYYY or YYYY-MM-DD).
 *
 * @param {string} inputStr
 * @returns {{ isValid: boolean, date: Date|null, formatted: string, isoString: string, error: string|null }}
 */
export function parseAndValidateDOB(inputStr) {
    if (!inputStr || !String(inputStr).trim()) {
        return { isValid: false, date: null, formatted: "", isoString: "", error: "Date of Birth is required." };
    }

    const str = String(inputStr).trim();
    let day, month, year;
    let parsedDate = null;

    // DD/MM/YYYY match
    const ddmmyyyyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
    if (ddmmyyyyMatch) {
        day = parseInt(ddmmyyyyMatch[1], 10);
        month = parseInt(ddmmyyyyMatch[2], 10);
        year = parseInt(ddmmyyyyMatch[3], 10);
        parsedDate = new Date(year, month - 1, day);

        if (
            parsedDate.getFullYear() !== year ||
            parsedDate.getMonth() !== month - 1 ||
            parsedDate.getDate() !== day
        ) {
            return { isValid: false, date: null, formatted: "", isoString: "", error: "Please enter a valid calendar date." };
        }
    } else {
        // YYYY-MM-DD match (HTML native date input format)
        const yyyymmddMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
        if (yyyymmddMatch) {
            year = parseInt(yyyymmddMatch[1], 10);
            month = parseInt(yyyymmddMatch[2], 10);
            day = parseInt(yyyymmddMatch[3], 10);
            parsedDate = new Date(year, month - 1, day);

            if (
                parsedDate.getFullYear() !== year ||
                parsedDate.getMonth() !== month - 1 ||
                parsedDate.getDate() !== day
            ) {
                return { isValid: false, date: null, formatted: "", isoString: "", error: "Please enter a valid calendar date." };
            }
        } else {
            parsedDate = new Date(str);
            if (Number.isNaN(parsedDate.getTime())) {
                return { isValid: false, date: null, formatted: "", isoString: "", error: "Date of Birth must be in DD/MM/YYYY format." };
            }
        }
    }

    if (parsedDate.getTime() > Date.now()) {
        return { isValid: false, date: null, formatted: "", isoString: "", error: "Date of Birth cannot be in the future." };
    }

    if (parsedDate.getFullYear() < 1900) {
        return { isValid: false, date: null, formatted: "", isoString: "", error: "Please enter a realistic birth year (1900 or later)." };
    }

    const isoString = toISOInputDate(parsedDate);
    const formatted = formatDOB(parsedDate);

    return {
        isValid: true,
        date: parsedDate,
        formatted,
        isoString,
        error: null,
    };
}
