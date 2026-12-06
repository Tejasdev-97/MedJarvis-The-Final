/**
 * dateUtils.js
 *
 * Backend utilities for parsing, validating, formatting Date of Birth (DOB),
 * and calculating patient age dynamically.
 */

/**
 * Calculates exact age in completed years from a Date of Birth.
 * - Handles leap years and birthday boundaries accurately.
 * - Avoids timezone-related off-by-one errors.
 * - Uses the current date (or optional referenceDate for deterministic testing).
 * - Rejects future dates and invalid dates by returning null.
 *
 * @param {Date|string} dobInput - Date object, ISO date string, or DD/MM/YYYY / YYYY-MM-DD string
 * @param {Date} [referenceDate=new Date()] - Reference comparison date (defaults to now)
 * @returns {number|null} Age in integer completed years, or null if invalid or in the future
 */
export const calculateAge = (dobInput, referenceDate = new Date()) => {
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
            // For UTC midnight strings like ISO, preserve UTC day/month/year to avoid timezone rollback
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
        // If stored as UTC midnight (common for Mongoose dates), read UTC components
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
};

/**
 * Parses and validates a Date of Birth string (DD/MM/YYYY or YYYY-MM-DD).
 * Ensures it represents a real calendar date and is not in the future.
 *
 * @param {string|Date} value - User submitted DOB
 * @returns {{ isValid: boolean, date: Date|null, formatted: string, error: string|null }}
 */
export const parseAndValidateDOB = (value) => {
    if (!value) {
        return { isValid: false, date: null, formatted: "", error: "Date of Birth is required." };
    }

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) {
            return { isValid: false, date: null, formatted: "", error: "Invalid date object." };
        }
        if (value.getTime() > Date.now()) {
            return { isValid: false, date: null, formatted: "", error: "Date of Birth cannot be in the future." };
        }
        return {
            isValid: true,
            date: value,
            formatted: formatDOB(value),
            error: null,
        };
    }

    const str = String(value).trim();
    let day, month, year;
    let parsedDate = null;

    // DD/MM/YYYY match
    const ddmmyyyyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
    if (ddmmyyyyMatch) {
        day = parseInt(ddmmyyyyMatch[1], 10);
        month = parseInt(ddmmyyyyMatch[2], 10);
        year = parseInt(ddmmyyyyMatch[3], 10);
        parsedDate = new Date(year, month - 1, day);

        // Calendar bounds verification (e.g. 31/02/2005 fails)
        if (
            parsedDate.getFullYear() !== year ||
            parsedDate.getMonth() !== month - 1 ||
            parsedDate.getDate() !== day
        ) {
            return { isValid: false, date: null, formatted: "", error: "Please enter a valid calendar date." };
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
                return { isValid: false, date: null, formatted: "", error: "Please enter a valid calendar date." };
            }
        } else {
            // ISO or JavaScript parseable fallback
            parsedDate = new Date(str);
            if (Number.isNaN(parsedDate.getTime())) {
                return { isValid: false, date: null, formatted: "", error: "Date of Birth must be in DD/MM/YYYY format." };
            }
        }
    }

    if (parsedDate.getTime() > Date.now()) {
        return { isValid: false, date: null, formatted: "", error: "Date of Birth cannot be in the future." };
    }

    if (parsedDate.getFullYear() < 1900) {
        return { isValid: false, date: null, formatted: "", error: "Please enter a realistic birth year (1900 or later)." };
    }

    return {
        isValid: true,
        date: parsedDate,
        formatted: formatDOB(parsedDate),
        error: null,
    };
};

/**
 * Formats a Date object as DD/MM/YYYY
 *
 * @param {Date|string} value
 * @returns {string} Formatted date string (DD/MM/YYYY) or "Not recorded"
 */
export const formatDOB = (value) => {
    if (!value) return "Not recorded";
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return "Not recorded";

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();

    return `${day}/${month}/${year}`;
};
