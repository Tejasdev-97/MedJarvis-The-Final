const KNOWLEDGE_BASE = [
    {
        id: "overview",
        title: "About MedJarvis Platform",
        keywords: ["medjarvis", "what is", "about", "roles", "features", "help", "overview", "ecosystem"],
        content:
            "MedJarvis is an integrated rural & hospital healthcare ecosystem with 6 user roles: Patient, Doctor, Health Worker, Hospital Manager, Ambulance Staff, and Super Admin. Features include Digital Health Cards (QR + PDF), Consent-Controlled Patient Access, Emergency Break-Glass Override, AI Health Summary, Prescription & Visit Notes, Medical History Timeline, External Records vault, ESP32 Wearable Vitals Monitoring, Live Emergency Dispatch, 6-language translation (English, Hindi, Kannada, Marathi, Tamil, Telugu), and Light/Dark themes.",
    },
    {
        id: "patient_registration",
        title: "Registering a New Patient",
        keywords: ["register", "registration", "new patient", "add patient", "bulk import", "csv", "create patient"],
        content:
            "To register a patient: Health Workers, Hospital Managers, Doctors, and Super Admins can open 'Register Patient' (/register-patient) from the sidebar or dashboard Quick Actions. Fill in personal details, date of birth, blood group, village/address, phone number, and emergency contact. MedJarvis automatically generates a unique MedJarvis ID (MJ-...) and a Patient profile linked to their phone login. Bulk Patient Import is also available on the 'My Patients' page.",
    },
    {
        id: "health_card_qr",
        title: "Digital Health Card & QR Scanning",
        keywords: ["health card", "qr", "scan", "pdf", "download card", "medjarvis id", "scan patient"],
        content:
            "Patients can view and download their Digital Health Card (with QR code and PDF export) on the 'Health Card' (/health-card) page. Doctors, Health Workers, Hospital Managers, and Ambulance Staff can open 'Scan Patient' (/scan-patient) to scan a patient's Health Card QR (via camera or QR image upload) or search by their MedJarvis ID to locate the patient and request consent.",
    },
    {
        id: "consent_workflow",
        title: "Patient Consent & Privacy Center Workflows",
        keywords: ["consent", "privacy", "approve", "request access", "revoke", "deny", "pin", "ledger", "provider qr", "scan doctor"],
        content:
            "MedJarvis protects medical records with explicit patient consent via two QR/request workflows in the Privacy Center (/privacy): (1) Provider-initiated Request: A doctor scans or searches a patient and selects specific data categories + duration. The patient opens Privacy Center -> 'Requests', clicks 'Approve', reviews preselected permissions, may deselect any categories they do not want to share, and confirms. (2) Patient-initiated Provider QR Scan: A patient clicks 'Scan Doctor / Hospital QR' from the Dashboard or Privacy Center, scans the verified Doctor or Hospital Manager QR code, chooses allowed categories and duration, and grants immediate scoped consent. Patients can also generate a 4-digit physical Consent PIN in Privacy Center -> 'Consent PIN', inspect all access history in 'Access Ledger', or click 'Revoke Access' anytime to stop access immediately.",
    },
    {
        id: "emergency_break_glass",
        title: "Emergency Break-Glass Access",
        keywords: ["emergency", "break-glass", "break glass", "urgent", "override", "unconscious", "alert"],
        content:
            "Emergency Break-Glass Access is a separate, strictly audited mechanism governed by Super Admin Settings (Emergency Break-Glass Access Settings). When enabled, authorised clinical roles (such as Doctors configured by Super Admin) see an active red 'Emergency' button on the patient card in My Patients and must submit a mandatory justification reason. Access is strictly limited to the Super Admin-selected emergency categories and expires automatically after the configured duration. Every break-glass access is logged in the Audit Ledger and triggers an Emergency Access Alert popup + Privacy Center alert for the patient.",
    },
    {
        id: "prescriptions_visits_history",
        title: "Prescriptions, Doctor Visit Notes & Medical History",
        keywords: ["prescription", "medicine", "medicines", "visit", "visit note", "voice", "medical history", "timeline", "external records"],
        content:
            "Patients can view their latest prescriptions on 'Prescriptions' (/prescriptions), full aggregated clinical history on 'Medical History' (/medical-history), and upload external medical files in 'External Records' (/external-records). Authorised Doctors with appropriate consent scopes can add prescriptions (/add-prescription/:patientId) or record voice/text Doctor Visit Notes with editable structured extraction (/visits/:patientId). All authorised prescriptions and visits synchronize automatically to the Patient's Medical History timeline.",
    },
    {
        id: "ai_summary",
        title: "AI Health Summary",
        keywords: ["ai summary", "health summary", "generate summary", "gemini", "ai", "insights"],
        content:
            "The AI Health Summary page (/ai for patients, or inside Patient Summary for clinicians granted the AI_SUMMARY scope) compiles existing records (medical history, allergies, prescriptions, visit notes, and recent vitals) using Gemini AI (with a local structured fallback if offline). Saved summaries include a generation timestamp and can be regenerated on demand using the 'Generate' / 'Regenerate' button.",
    },
    {
        id: "vitals_monitoring_sos",
        title: "Wearable Monitoring & SOS Emergencies",
        keywords: ["vital", "vitals", "sensor", "esp32", "band", "spo2", "heart rate", "temperature", "monitoring", "fall", "sos", "ambulance", "map"],
        content:
            "MedJarvis integrates with the reusable ESP32 Smart Band (BAND-MJ-001) to monitor SpO2, Heart Rate, Temperature, and HRV on 'My Health' (/my-health) and 'Health Monitoring' (/monitoring). If a fall or SOS alert triggers, Ambulance Staff receive real-time alerts on 'Emergency Cases' (/emergency-cases) with live navigation maps and hospital recommendations.",
    },
    {
        id: "settings_theme_language",
        title: "Account Login, Language & Light/Dark Theme",
        keywords: ["login", "password", "pin", "logout", "dark mode", "light mode", "theme", "language", "settings", "hindi", "kannada", "marathi", "tamil", "telugu"],
        content:
            "Users log in using their registered phone number and 4-digit PIN (/login) and select their role profile if multiple profiles share the phone number. The top header bar includes a Light/Dark theme switch and a 6-language selector (English, Hindi, Kannada, Marathi, Tamil, Telugu). Role-specific configuration options are available under 'Settings' (/settings).",
    },
];

/**
 * Retrieves top relevant MedJarvis application documentation sections for a query.
 */
export function retrieveWebsiteKnowledge(query = "", maxResults = 3) {
    const q = String(query || "").toLowerCase();
    const tokens = q
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 2);

    if (tokens.length === 0) {
        return KNOWLEDGE_BASE.slice(0, maxResults);
    }

    const scored = KNOWLEDGE_BASE.map((item) => {
        let score = 0;
        const titleLower = item.title.toLowerCase();
        const contentLower = item.content.toLowerCase();

        for (const kw of item.keywords) {
            if (q.includes(kw)) {
                score += kw.includes(" ") ? 5 : 3;
            }
        }
        for (const tok of tokens) {
            if (titleLower.includes(tok)) score += 2;
            if (contentLower.includes(tok)) score += 1;
        }
        return { item, score };
    })
        .sort((a, b) => b.score - a.score)
        .filter((s) => s.score > 0);

    if (scored.length === 0) {
        return [KNOWLEDGE_BASE[0], KNOWLEDGE_BASE[3]];
    }

    return scored.slice(0, maxResults).map((s) => s.item);
}

