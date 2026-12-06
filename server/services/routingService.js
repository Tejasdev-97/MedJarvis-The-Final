// ============================================================
// ROUTING SERVICE — OSRM (Project OSRM public demo server)
// Zero cost. Backend proxy prevents CORS issues.
// ============================================================

const OSRM_BASE =
    process.env.OSRM_URL || "https://router.project-osrm.org";

const TIMEOUT_MS = 8000;

/**
 * Get a road route between two coordinates.
 *
 * @param {number} originLon
 * @param {number} originLat
 * @param {number} destLon
 * @param {number} destLat
 * @returns {Promise<{
 *   geometry: { coordinates: [number, number][] },
 *   distance: number,
 *   duration: number,
 *   steps: object[]
 * }>}
 */
export async function getRoute(originLon, originLat, destLon, destLat) {
    const coords = `${originLon},${originLat};${destLon},${destLat}`;
    const url = `${OSRM_BASE}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`;

    const response = await fetch(url, {
        headers: { "User-Agent": "MedJarvis-Healthcare-App" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
        throw new Error(`OSRM route error: HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
        throw new Error(`OSRM returned no route: ${data.code}`);
    }

    const route = data.routes[0];
    const leg = route.legs[0];

    return {
        geometry: route.geometry, // GeoJSON LineString
        distance: route.distance, // metres
        duration: route.duration, // seconds
        steps: leg ? leg.steps : [],
    };
}

/**
 * Get a distance/duration table from one origin to multiple destinations.
 *
 * @param {{ lon: number, lat: number }} origin
 * @param {{ lon: number, lat: number }[]} destinations
 * @returns {Promise<{ durations: number[], distances: number[] }>}
 *   durations[i] = seconds to destinations[i]
 *   distances[i] = metres to destinations[i]
 */
export async function getDistanceTable(origin, destinations) {
    if (!destinations || destinations.length === 0) {
        return { durations: [], distances: [] };
    }

    // Build coordinate string: origin first, then all destinations
    const allCoords = [origin, ...destinations]
        .map((c) => `${c.lon},${c.lat}`)
        .join(";");

    const sourceIndices = "0";
    const destIndices = destinations.map((_, i) => i + 1).join(";");

    const url =
        `${OSRM_BASE}/table/v1/driving/${allCoords}` +
        `?sources=${sourceIndices}&destinations=${destIndices}&annotations=duration,distance`;

    const response = await fetch(url, {
        headers: { "User-Agent": "MedJarvis-Healthcare-App" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
        throw new Error(`OSRM table error: HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.code !== "Ok") {
        throw new Error(`OSRM table returned error: ${data.code}`);
    }

    // durations is a 1×N matrix
    const durations = (data.durations[0] || []).map((d) =>
        d !== null ? Math.round(d) : null
    );
    const distances = data.distances
        ? (data.distances[0] || []).map((d) =>
              d !== null ? Math.round(d) : null
          )
        : destinations.map(() => null);

    return { durations, distances };
}

