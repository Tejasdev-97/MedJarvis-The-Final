/**
 * MedJarvisMap.jsx
 *
 * Pure vanilla Leaflet map wrapper using useRef + useEffect.
 * No react-leaflet dependency — compatible with React 19.
 *
 * Props:
 *   center          [lat, lon]  Initial map center (required)
 *   zoom            number      Initial zoom level (default 14)
 *   markers         Array of { lat, lon, popup, icon, id, draggable, onDragEnd }
 *   polyline        Array of [lat, lon] points for a route line
 *   polylineColor   string  (default "#2563eb")
 *   tileUrl         string  (default OSM)
 *   style           object  container style (default { width: "100%", height: "400px" })
 *   onMapClick      function(lat, lon) — optional click handler
 */

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

const DEFAULT_TILE =
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export default function MedJarvisMap({
    center,
    zoom = 14,
    markers = [],
    polyline = [],
    polylineColor = "#2563eb",
    tileUrl = DEFAULT_TILE,
    style = { width: "100%", height: "400px" },
    onMapClick,
}) {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const tileLayerRef = useRef(null);
    const markerRefs = useRef({});
    const polylineRef = useRef(null);

    // ── Initialise map ───────────────────────────────────────────
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        import("leaflet").then((L) => {
            // Fix default icon path in Vite/Webpack bundlers
            delete L.Icon.Default.prototype._getIconUrl;
            L.Icon.Default.mergeOptions({
                iconRetinaUrl:
                    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
                iconUrl:
                    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
                shadowUrl:
                    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
            });

            const map = L.map(containerRef.current, {
                center: center || [20.5937, 78.9629],
                zoom,
                zoomControl: true,
                scrollWheelZoom: true,
            });

            tileLayerRef.current = L.tileLayer(tileUrl, {
                attribution: OSM_ATTRIBUTION,
                maxZoom: 19,
            }).addTo(map);

            if (onMapClick) {
                map.on("click", (e) => {
                    onMapClick(e.latlng.lat, e.latlng.lng);
                });
            }

            mapRef.current = { map, L };

            // Invalidate size once initial load settles
            setTimeout(() => {
                map.invalidateSize();
            }, 100);
        });

        // ResizeObserver to adapt dynamically to layout/sidebar toggles
        const resizeObserver = new ResizeObserver(() => {
            if (mapRef.current?.map) {
                mapRef.current.map.invalidateSize();
            }
        });

        if (containerRef.current) {
            resizeObserver.observe(containerRef.current);
        }

        return () => {
            resizeObserver.disconnect();
            if (mapRef.current?.map) {
                mapRef.current.map.remove();
                mapRef.current = null;
                markerRefs.current = {};
                polylineRef.current = null;
            }
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Update center when prop changes ──────────────────────────
    useEffect(() => {
        if (!mapRef.current?.map || !center) return;
        mapRef.current.map.setView(center, zoom);
    }, [center, zoom]);

    // ── Sync markers ─────────────────────────────────────────────
    useEffect(() => {
        if (!mapRef.current) return;
        const { map, L } = mapRef.current;

        // Remove stale markers
        Object.keys(markerRefs.current).forEach((key) => {
            if (!markers.find((m) => String(m.id ?? m.lat + m.lon) === key)) {
                markerRefs.current[key].remove();
                delete markerRefs.current[key];
            }
        });

        // Add / update markers
        markers.forEach((m) => {
            const key = String(m.id ?? m.lat + m.lon);

            if (markerRefs.current[key]) {
                markerRefs.current[key].setLatLng([m.lat, m.lon]);
                return;
            }

            const markerOpts = { draggable: !!m.draggable };
            if (m.icon) markerOpts.icon = m.icon;

            const marker = L.marker([m.lat, m.lon], markerOpts).addTo(map);

            if (m.popup) {
                marker.bindPopup(m.popup);
            }

            if (m.draggable && m.onDragEnd) {
                marker.on("dragend", (e) => {
                    const pos = e.target.getLatLng();
                    m.onDragEnd(pos.lat, pos.lng);
                });
            }

            markerRefs.current[key] = marker;
        });
    }, [markers]);

    // ── Sync polyline ─────────────────────────────────────────────
    useEffect(() => {
        if (!mapRef.current) return;
        const { map, L } = mapRef.current;

        if (polylineRef.current) {
            polylineRef.current.remove();
            polylineRef.current = null;
        }

        if (polyline && polyline.length >= 2) {
            polylineRef.current = L.polyline(polyline, {
                color: polylineColor,
                weight: 4,
                opacity: 0.85,
            }).addTo(map);
        }
    }, [polyline, polylineColor]);

    return (
        <div
            ref={containerRef}
            style={style}
            className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
        />
    );
}

