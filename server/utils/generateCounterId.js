import Counter from "../models/Counter.js";

/**
 * Generates an atomic sequential ID for a given scope and prefix.
 * @param {Object} options
 * @param {string} options.scope - Uniqueness scope for the counter (e.g., 'HOSPITAL_MDH1', 'MDH1_DOC')
 * @param {string} options.prefix - Prefix for the ID (e.g., 'HOSP-KA-MDH1', 'MDH1-DOC')
 * @param {number} [options.minDigits=3] - Minimum zero-padded digit length
 * @returns {Promise<string>} Generated public ID
 */
export async function generateCounterId({ scope, prefix, minDigits = 3 }) {
    if (!scope || !prefix) {
        throw new Error("Both scope and prefix are required for ID generation.");
    }
    const cleanScope = String(scope).toUpperCase().trim();
    const counter = await Counter.findOneAndUpdate(
        { key: cleanScope },
        { $inc: { seq: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const formattedNumber = String(counter.seq).padStart(minDigits, "0");
    return `${prefix}-${formattedNumber}`;
}

export default generateCounterId;
