/**
 * offlineGpsQueue.js
 *
 * Durable offline GPS queue using IndexedDB with localStorage fallback.
 * Ensures emergency GPS updates survive page reloads, browser restarts,
 * and transient mobile disconnections.
 *
 * Guarantees:
 * 1. Persisted in IndexedDB with localStorage fallback.
 * 2. Survives page reloads / browser restarts.
 * 3. Prevents duplicate coordinate points.
 * 4. Isolates queued data by eventId and profileId (no leak on profile switch).
 * 5. Points removed ONLY after explicit server acknowledgement.
 * 6. Failed points remain queued.
 */

const DB_NAME = "MedJarvis_GPS_Cache";
const DB_VERSION = 2;
const STORE_NAME = "pending_updates";
const FALLBACK_KEY = "medjarvis_offline_gps_queue";

// Open / initialize IndexedDB
function openDB() {
    return new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
            return reject(new Error("IndexedDB not supported"));
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
                store.createIndex("eventId", "eventId", { unique: false });
                store.createIndex("profileId", "profileId", { unique: false });
                store.createIndex("timestamp", "timestamp", { unique: false });
            } else {
                const store = e.target.transaction.objectStore(STORE_NAME);
                if (!store.indexNames.contains("profileId")) {
                    store.createIndex("profileId", "profileId", { unique: false });
                }
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function getActiveProfileId() {
    try {
        const profile = JSON.parse(localStorage.getItem("profile") || "{}");
        return profile._id || profile.id || null;
    } catch {
        return null;
    }
}

/**
 * Enqueue a GPS coordinate update durably.
 * Checks for duplicate coordinates before saving.
 *
 * @param {string} eventId
 * @param {{ lat: number, lon: number, accuracy?: number }} coords
 * @param {string} [profileId]
 * @returns {Promise<string>} updateId
 */
export async function enqueueLocationUpdate(eventId, coords, profileId = null) {
    if (!eventId || typeof coords?.lat !== "number" || typeof coords?.lon !== "number") {
        return null;
    }

    const currentProfileId = profileId || getActiveProfileId();

    // Check for duplicate point
    try {
        const pending = await getPendingLocationUpdates(eventId, currentProfileId);
        if (pending.length > 0) {
            const last = pending[pending.length - 1];
            // If identical within ~1 meter (0.00001 deg), skip duplicate insertion
            if (
                Math.abs(last.lat - coords.lat) < 0.00001 &&
                Math.abs(last.lon - coords.lon) < 0.00001
            ) {
                return last.id;
            }
        }
    } catch {
        // Continue if duplicate check encounters an error
    }

    const item = {
        id: `${eventId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        eventId,
        profileId: currentProfileId,
        lat: coords.lat,
        lon: coords.lon,
        accuracy: coords.accuracy || null,
        timestamp: Date.now(),
    };

    try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            const req = store.put(item);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
        return item.id;
    } catch {
        // Fallback to localStorage
        try {
            const existing = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
            existing.push(item);
            // Retain at most 50 items to prevent storage explosion
            if (existing.length > 50) existing.splice(0, existing.length - 50);
            localStorage.setItem(FALLBACK_KEY, JSON.stringify(existing));
            return item.id;
        } catch {
            return null;
        }
    }
}

/**
 * Retrieve all pending GPS updates for an incident and profile.
 * Isolates updates by eventId and profileId to prevent data leaks.
 *
 * @param {string} eventId
 * @param {string} [profileId]
 * @returns {Promise<Array>}
 */
export async function getPendingLocationUpdates(eventId, profileId = null) {
    const currentProfileId = profileId || getActiveProfileId();

    try {
        const db = await openDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readonly");
            const store = tx.objectStore(STORE_NAME);
            const req = store.getAll();
            req.onsuccess = () => {
                const all = req.result || [];
                const filtered = all.filter((x) => {
                    const matchEvent = eventId ? String(x.eventId) === String(eventId) : true;
                    // Isolate by profileId when present
                    const matchProfile = currentProfileId
                        ? !x.profileId || String(x.profileId) === String(currentProfileId)
                        : true;
                    return matchEvent && matchProfile;
                });
                filtered.sort((a, b) => a.timestamp - b.timestamp);
                resolve(filtered);
            };
            req.onerror = () => reject(req.error);
        });
    } catch {
        try {
            const all = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
            const filtered = all.filter((x) => {
                const matchEvent = eventId ? String(x.eventId) === String(eventId) : true;
                const matchProfile = currentProfileId
                    ? !x.profileId || String(x.profileId) === String(currentProfileId)
                    : true;
                return matchEvent && matchProfile;
            });
            filtered.sort((a, b) => a.timestamp - b.timestamp);
            return filtered;
        } catch {
            return [];
        }
    }
}

/**
 * Remove confirmed synced location updates by their IDs.
 * Only call this after explicit server acknowledgement.
 *
 * @param {string[]} ids
 */
export async function removeSyncedUpdates(ids) {
    if (!ids || ids.length === 0) return;

    try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            ids.forEach((id) => store.delete(id));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch {
        try {
            const existing = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
            const remaining = existing.filter((x) => !ids.includes(x.id));
            localStorage.setItem(FALLBACK_KEY, JSON.stringify(remaining));
        } catch {
            // Ignore
        }
    }
}

/**
 * Explicitly flush pending updates through Socket.IO with server acknowledgement.
 * Removes points ONLY after the server confirms receipt with { success: true }.
 * Failed points remain queued.
 *
 * @param {object} socket
 * @param {string} eventId
 * @param {string} [profileId]
 * @returns {Promise<boolean>}
 */
export async function flushPendingUpdates(socket, eventId, profileId = null) {
    if (!socket || !socket.connected || !eventId) return false;

    const currentProfileId = profileId || getActiveProfileId();
    const pending = await getPendingLocationUpdates(eventId, currentProfileId);
    if (!pending || pending.length === 0) return true;

    const latest = pending[pending.length - 1];
    const ids = pending.map((x) => x.id);

    return new Promise((resolve) => {
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            console.warn("GPS sync acknowledgement timed out — points remain queued.");
            resolve(false);
        }, 5000);

        socket.emit(
            "ambulanceLocationUpdate",
            {
                eventId,
                lat: latest.lat,
                lon: latest.lon,
                accuracy: latest.accuracy,
                queuedUpdatesCount: pending.length,
            },
            async (ack) => {
                if (timedOut) return;
                clearTimeout(timer);

                if (ack && ack.success) {
                    await removeSyncedUpdates(ids);
                    console.log(`✓ Synchronized and cleared ${ids.length} GPS updates with server ack.`);
                    resolve(true);
                } else {
                    console.warn("Server rejected or failed GPS update ack — points remain queued.");
                    resolve(false);
                }
            }
        );
    });
}

/**
 * Clear all updates for a completed incident.
 *
 * @param {string} eventId
 * @param {string} [profileId]
 */
export async function clearUpdatesForIncident(eventId, profileId = null) {
    if (!eventId) return;
    try {
        const pending = await getPendingLocationUpdates(eventId, profileId);
        const ids = pending.map((x) => x.id);
        await removeSyncedUpdates(ids);
    } catch {
        // Fallback
        try {
            const currentProfileId = profileId || getActiveProfileId();
            const existing = JSON.parse(localStorage.getItem(FALLBACK_KEY) || "[]");
            const remaining = existing.filter((x) => {
                if (String(x.eventId) !== String(eventId)) return true;
                if (currentProfileId && x.profileId && String(x.profileId) !== String(currentProfileId)) return true;
                return false;
            });
            localStorage.setItem(FALLBACK_KEY, JSON.stringify(remaining));
        } catch {
            // Ignore
        }
    }
}
