// ============================================================
// GEOCODING SERVICE — Nominatim (OpenStreetMap)
// Zero cost. Nominatim Terms: max 1 req/sec, User-Agent required.
// ============================================================

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const USER_AGENT = "MedJarvis-Healthcare-App (contact: medjarvis.app)";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

// In-memory cache: query → { result, fetchedAt }
const cache = new Map();

// Last request timestamp for rate limiting
let lastRequestAt = 0;

/**
 * Enforce minimum 1-second gap between Nominatim requests.
 */
async function enforceRateLimit() {
    const now = Date.now();
    const elapsed = now - lastRequestAt;
    if (elapsed < 1100) {
        // Wait the remaining time
        await new Promise((resolve) =>
            setTimeout(resolve, 1100 - elapsed)
        );
    }
    lastRequestAt = Date.now();
}

/**
 * Geocode a free-text address string using Nominatim.
 *
 * @param {string} query  — e.g. "AIIMS, New Delhi, India"
 * @returns {Promise<{ lat: number, lon: number, displayName: string }[] | null>}
 *          Array of candidates (up to 5) or null on failure.
 */
export async function geocodeAddress(query) {
    if (!query || !query.trim()) return null;

    const cacheKey = query.trim().toLowerCase();

    // Check cache
    if (cache.has(cacheKey)) {
        const entry = cache.get(cacheKey);
        if (Date.now() - entry.fetchedAt < CACHE_TTL_MS) {
            return entry.result;
        }
        cache.delete(cacheKey);
    }

    try {
        await enforceRateLimit();

        const url = new URL(`${NOMINATIM_BASE}/search`);
        url.searchParams.set("q", query.trim());
        url.searchParams.set("format", "json");
        url.searchParams.set("limit", "5");
        url.searchParams.set("addressdetails", "0");

        const response = await fetch(url.toString(), {
            headers: { "User-Agent": USER_AGENT },
            signal: AbortSignal.timeout(8000),
        });

        if (!response.ok) {
            console.error("Nominatim HTTP error:", response.status);
            return null;
        }

        const data = await response.json();

        const result = data.map((item) => ({
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            displayName: item.display_name,
        }));

        cache.set(cacheKey, { result, fetchedAt: Date.now() });

        return result;
    } catch (err) {
        console.error("Nominatim geocode error:", err.message);
        return null;
    }
}

/**
 * Reverse-geocode coordinates to a human-readable address.
 *
 * @param {number} lat
 * @param {number} lon
 * @returns {Promise<string | null>}
 */
export async function reverseGeocode(lat, lon) {
    try {
        await enforceRateLimit();

        const url = new URL(`${NOMINATIM_BASE}/reverse`);
        url.searchParams.set("lat", lat.toString());
        url.searchParams.set("lon", lon.toString());
        url.searchParams.set("format", "json");

        const response = await fetch(url.toString(), {
            headers: { "User-Agent": USER_AGENT },
            signal: AbortSignal.timeout(8000),
        });

        if (!response.ok) return null;

        const data = await response.json();
        return data.display_name || null;
    } catch (err) {
        console.error("Nominatim reverse geocode error:", err.message);
        return null;
    }
}

