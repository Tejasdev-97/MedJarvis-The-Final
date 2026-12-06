import { useState, useMemo, useRef, useEffect } from "react";
import {
    Upload,
    FileSpreadsheet,
    X,
    CheckCircle2,
    AlertTriangle,
    AlertCircle,
    RotateCcw,
    Check,
    Download,
    Eye,
    ArrowRight,
    ArrowLeft,
    Settings2,
    HelpCircle,
} from "lucide-react";
import * as XLSX from "xlsx";
import api from "../../services/api";
import { calculateAge, formatDOB, parseAndValidateDOB } from "../../utils/dateUtils";
import {
    normalizePhone,
    normalizeGender,
    normalizeBloodGroup,
    splitFullName,
    suggestFieldMapping,
} from "../../utils/patientValidationUtils";

export default function BulkImportModal({
    open,
    onClose,
    onSuccess,
    defaultEntity = "Patients",
    isStaffImport = false,
    patientOnly = false,
}) {
    let profile = {};
    try {
        const raw = localStorage.getItem("profile");
        if (raw && raw !== "undefined" && raw !== "null") {
            profile = JSON.parse(raw);
        }
    } catch (e) {
        profile = {};
    }
    const role = profile.role || "Health Worker";

    // Role-based entity permission configuration
    const permittedEntities = useMemo(() => {
        if (patientOnly) {
            return ["Patients"];
        }
        if (isStaffImport) {
            return ["Doctors", "Health Workers", "Staff"];
        }
        if (role === "Super Admin" || role === "Hospital Manager") {
            return ["Patients", "Doctors", "Health Workers", "Staff"];
        }
        return ["Patients"];
    }, [role, isStaffImport, patientOnly]);

    // Initial state
    const [entityType, setEntityType] = useState(
        isStaffImport ? null : (patientOnly ? "Patients" : defaultEntity)
    );
    const [stage, setStage] = useState("UPLOAD"); // UPLOAD | MAPPING | PREVIEW | IMPORTING | RESULTS
    const [fileInfo, setFileInfo] = useState(null);
    const [rawFileData, setRawFileData] = useState(null); // { headers: string[], rows: any[][] }
    const [columnMappings, setColumnMappings] = useState({}); // { [colIdx]: destinationFieldKey }
    const [parsedRows, setParsedRows] = useState([]);
    const [editingCell, setEditingCell] = useState(null); // { rowIndex, colKey }
    const [reviewConfirmed, setReviewConfirmed] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);
    const [errorMsg, setErrorMsg] = useState("");

    const fileInputRef = useRef(null);

    useEffect(() => {
        if (open) {
            setEntityType(isStaffImport ? null : (patientOnly ? "Patients" : defaultEntity));
            setStage("UPLOAD");
            setFileInfo(null);
            setRawFileData(null);
            setColumnMappings({});
            setParsedRows([]);
            setEditingCell(null);
            setReviewConfirmed(false);
            setImporting(false);
            setImportResult(null);
            setErrorMsg("");
        }
    }, [open, defaultEntity, isStaffImport, patientOnly]);

    // Available target destination fields per entity type
    const availableDestinationFields = useMemo(() => {
        if (entityType === "Patients") {
            return [
                { key: "ignore", label: "-- Ignore / Do Not Import --" },
                { key: "firstName", label: "First Name" },
                { key: "lastName", label: "Last Name" },
                { key: "fullName", label: "Full Name (Auto-split into First & Last)" },
                { key: "phone", label: "Phone Number *" },
                { key: "dateOfBirth", label: "Date of Birth (DD/MM/YYYY)" },
                { key: "gender", label: "Gender (Male/Female/Other)" },
                { key: "bloodGroup", label: "Blood Group (e.g. A+, O-)" },
                { key: "emergencyContact", label: "Emergency Contact" },
                { key: "village", label: "Village / Town *" },
                { key: "address", label: "Address *" },
                { key: "aadhaarNumber", label: "Aadhaar Number" },
                { key: "pincode", label: "Pincode" },
                { key: "district", label: "District" },
                { key: "state", label: "State" },
                { key: "medJarvisId", label: "MedJarvis ID (Update existing)" },
            ];
        }
        if (entityType === "Staff") {
            return [
                { key: "ignore", label: "-- Ignore / Do Not Import --" },
                { key: "firstName", label: "First Name *" },
                { key: "lastName", label: "Last Name *" },
                { key: "fullName", label: "Full Name (Auto-split)" },
                { key: "designation", label: "Designation" },
                { key: "phone", label: "Phone Number" },
                { key: "employeeId", label: "Employee ID" },
                { key: "hospital", label: "Hospital" },
            ];
        }
        // Doctors & Health Workers
        return [
            { key: "ignore", label: "-- Ignore / Do Not Import --" },
            { key: "firstName", label: "First Name *" },
            { key: "lastName", label: "Last Name *" },
            { key: "fullName", label: "Full Name (Auto-split)" },
            { key: "phone", label: "Phone Number *" },
            { key: "employeeId", label: "Employee ID" },
            { key: "hospital", label: "Hospital" },
        ];
    }, [entityType]);

    // Handle changing category: clear file and revalidate
    const handleSelectCategory = (category) => {
        setEntityType(category);
        setFileInfo(null);
        setRawFileData(null);
        setColumnMappings({});
        setParsedRows([]);
        setEditingCell(null);
        setReviewConfirmed(false);
        setErrorMsg("");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // Reset workflow state
    const handleReset = () => {
        setStage("UPLOAD");
        setFileInfo(null);
        setRawFileData(null);
        setColumnMappings({});
        setParsedRows([]);
        setEditingCell(null);
        setReviewConfirmed(false);
        setImporting(false);
        setImportResult(null);
        setErrorMsg("");
    };

    // ================================================================
    // 1. CSV / TEXT PARSER
    // ================================================================
    const parseCSVContent = (content) => {
        const lines = content.split(/\r\n|\n/).filter((line) => line.trim().length > 0);
        if (lines.length < 2) {
            throw new Error("CSV file must contain a header row and at least one data row.");
        }

        const rawHeaders = parseCSVLine(lines[0]);
        const rows = [];

        for (let i = 1; i < lines.length; i++) {
            const values = parseCSVLine(lines[i]);
            if (values.length === 0 || (values.length === 1 && !values[0])) continue;
            rows.push(values);
        }

        return { headers: rawHeaders, rows };
    };

    const parseCSVLine = (text) => {
        const result = [];
        let cur = "";
        let inQuotes = false;
        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === "," && !inQuotes) {
                result.push(cur.trim());
                cur = "";
            } else {
                cur += char;
            }
        }
        result.push(cur.trim());
        return result;
    };

    // ================================================================
    // 2. BINARY EXCEL (XLSX / XLS) PARSER
    // ================================================================
    const parseExcelContent = (arrayBuffer) => {
        const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: "array", cellDates: true });
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
            throw new Error("Excel file contains no readable worksheets.");
        }

        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawData = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "", raw: false });

        const validRows = rawData.filter(
            (r) => Array.isArray(r) && r.some((cell) => String(cell).trim().length > 0)
        );

        if (validRows.length < 2) {
            throw new Error("Excel sheet must contain a header row and at least one data row.");
        }

        const rawHeaders = validRows[0].map((cell) => String(cell).trim());
        const rows = [];

        for (let i = 1; i < validRows.length; i++) {
            const cellValues = validRows[i].map((val) =>
                val !== undefined && val !== null ? String(val).trim() : ""
            );
            rows.push(cellValues);
        }

        return { headers: rawHeaders, rows };
    };

    // ================================================================
    // 3. STRUCTURED PDF TABLE PARSER
    // ================================================================
    const parsePDFTable = async (arrayBuffer) => {
        const pdfjsLib = await import("pdfjs-dist/build/pdf.js").catch(() => import("pdfjs-dist"));
        const pdfjs = pdfjsLib.default || pdfjsLib;
        if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
            pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;
        }
        const loadingTask = pdfjs.getDocument
            ? pdfjs.getDocument({ data: arrayBuffer })
            : pdfjsLib.getDocument
            ? pdfjsLib.getDocument({ data: arrayBuffer })
            : null;
        if (!loadingTask) throw new Error("PDF parser library failed to load in browser context.");
        const pdf = await loadingTask.promise;
        let allTextItems = [];

        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();

            const items = textContent.items
                .map((item) => ({
                    str: item.str.trim(),
                    x: Math.round(item.transform[4]),
                    y: Math.round(item.transform[5]),
                }))
                .filter((item) => item.str.length > 0);

            allTextItems = allTextItems.concat(items);
        }

        if (allTextItems.length === 0) {
            throw new Error("Could not detect a structured table in this PDF.");
        }

        const lineMap = new Map();
        allTextItems.forEach((item) => {
            let foundY = null;
            for (const yKey of lineMap.keys()) {
                if (Math.abs(yKey - item.y) <= 4) {
                    foundY = yKey;
                    break;
                }
            }
            const lineY = foundY !== null ? foundY : item.y;
            if (!lineMap.has(lineY)) lineMap.set(lineY, []);
            lineMap.get(lineY).push(item);
        });

        const sortedYKeys = Array.from(lineMap.keys()).sort((a, b) => b - a);

        const tableRows = [];
        sortedYKeys.forEach((yKey) => {
            const lineItems = lineMap.get(yKey);
            lineItems.sort((a, b) => a.x - b.x);

            const rowCells = lineItems.map((item) => item.str);
            if (rowCells.length >= 2) {
                tableRows.push(rowCells);
            }
        });

        if (tableRows.length < 2) {
            throw new Error("Could not detect a structured table in this PDF.");
        }

        const rawHeaders = tableRows[0];
        const rows = tableRows.slice(1);

        return { headers: rawHeaders, rows };
    };

    // ================================================================
    // UNIFIED FILE UPLOAD HANDLER
    // ================================================================
    const handleFileUpload = async (file) => {
        if (!file) return;

        const ext = file.name.split(".").pop().toLowerCase();
        if (!["csv", "txt", "xlsx", "xls", "pdf"].includes(ext)) {
            setErrorMsg("Unsupported file format. Please upload a .csv, .xlsx, .xls, or .pdf file.");
            return;
        }

        setErrorMsg("");

        try {
            let result;
            if (ext === "csv" || ext === "txt") {
                const text = await file.text();
                result = parseCSVContent(text);
            } else if (ext === "xlsx" || ext === "xls") {
                const buffer = await file.arrayBuffer();
                result = parseExcelContent(buffer);
            } else if (ext === "pdf") {
                const buffer = await file.arrayBuffer();
                result = await parsePDFTable(buffer);
            }

            if (!result || !result.rows || result.rows.length === 0) {
                throw new Error("No data rows extracted from file.");
            }

            setFileInfo({
                name: file.name,
                size: `${(file.size / 1024).toFixed(1)} KB`,
                rowCount: result.rows.length,
            });

            setRawFileData(result);

            // Generate initial smart column mappings
            const initialMappings = {};
            result.headers.forEach((hdr, idx) => {
                const suggested = suggestFieldMapping(hdr, entityType);
                initialMappings[idx] = suggested || "ignore";
            });
            setColumnMappings(initialMappings);

            // Advance to Stage 2: MAPPING
            setStage("MAPPING");
        } catch (err) {
            console.error("File parsing error:", err);
            setErrorMsg(err.message || "Failed to parse file.");
        }
    };

    // ================================================================
    // COLUMN MAPPING CONFLICT & REQUIREMENT VALIDATION
    // ================================================================
    const mappingAnalysis = useMemo(() => {
        if (!rawFileData || !rawFileData.headers) {
            return { hasConflict: false, conflicts: [], missingRequired: [] };
        }

        const mappedCounts = {};
        const mappedColumns = {};

        Object.entries(columnMappings).forEach(([colIdx, targetKey]) => {
            if (!targetKey || targetKey === "ignore") return;
            mappedCounts[targetKey] = (mappedCounts[targetKey] || 0) + 1;
            if (!mappedColumns[targetKey]) mappedColumns[targetKey] = [];
            mappedColumns[targetKey].push(rawFileData.headers[colIdx]);
        });

        // 1. Conflict detection (same destination mapped twice)
        const conflicts = [];
        Object.entries(mappedCounts).forEach(([targetKey, count]) => {
            if (count > 1) {
                const fieldObj = availableDestinationFields.find((f) => f.key === targetKey);
                const fieldLabel = fieldObj ? fieldObj.label : targetKey;
                conflicts.push({
                    key: targetKey,
                    label: fieldLabel,
                    columns: mappedColumns[targetKey] || [],
                });
            }
        });

        // 2. Required fields check
        const missingRequired = [];
        const isMapped = (k) => Boolean(mappedCounts[k] && mappedCounts[k] > 0);

        if (entityType === "Patients") {
            const hasName = (isMapped("firstName") && isMapped("lastName")) || isMapped("fullName");
            if (!hasName) {
                missingRequired.push("Name (map either 'Full Name' or both 'First Name' and 'Last Name')");
            }
            if (!isMapped("phone")) {
                missingRequired.push("Phone Number");
            }
        } else if (entityType === "Staff") {
            const hasName = (isMapped("firstName") && isMapped("lastName")) || isMapped("fullName");
            if (!hasName) {
                missingRequired.push("Name (map either 'Full Name' or both 'First Name' and 'Last Name')");
            }
        } else {
            // Doctors & Health Workers
            const hasName = (isMapped("firstName") && isMapped("lastName")) || isMapped("fullName");
            if (!hasName) {
                missingRequired.push("Name (map either 'Full Name' or both 'First Name' and 'Last Name')");
            }
            if (!isMapped("phone")) {
                missingRequired.push("Phone Number");
            }
        }

        return {
            hasConflict: conflicts.length > 0,
            conflicts,
            missingRequired,
            canProceed: conflicts.length === 0 && missingRequired.length === 0,
        };
    }, [rawFileData, columnMappings, entityType, availableDestinationFields]);

    // Handle column mapping dropdown change
    const handleMappingChange = (colIdx, newTargetKey) => {
        setColumnMappings((prev) => ({
            ...prev,
            [colIdx]: newTargetKey,
        }));
    };

    // Helper: parse date value from Excel/CSV
    const parseImportedDate = (val) => {
        if (!val || String(val).trim() === "") return null;
        const str = String(val).trim();

        // 1. Check if Excel numeric serial date (e.g. 35421)
        if (/^\d{4,5}$/.test(str)) {
            const num = parseInt(str, 10);
            if (num > 1000 && num < 60000) {
                const dateObj = new Date(Math.round((num - 25569) * 86400 * 1000));
                if (!isNaN(dateObj.getTime()) && dateObj.getFullYear() >= 1900) {
                    return {
                        date: dateObj,
                        formatted: formatDOB(dateObj),
                        age: calculateAge(dateObj),
                    };
                }
            }
        }

        // 2. Standard parser (DD/MM/YYYY, YYYY-MM-DD, etc.)
        const parsed = parseAndValidateDOB(str);
        if (parsed.isValid) {
            return {
                date: parsed.date,
                formatted: parsed.formatted,
                age: calculateAge(parsed.date),
            };
        }

        return null;
    };

    // ================================================================
    // APPLY COLUMN MAPPINGS & POPULATE PREVIEW DATA
    // ================================================================
    const applyMappingsAndProceedToPreview = () => {
        if (!mappingAnalysis.canProceed) return;

        try {
            const rows = rawFileData.rows;
            const headers = rawFileData.headers;
            const transformed = [];
            const seenPhones = new Map();

            for (let i = 0; i < rows.length; i++) {
                const cellValues = rows[i];
                const rowObj = {
                    _id: i + 1,
                    _action: "AUTO",
                    _edited: {},
                    _warnings: [],
                };

                // Map raw cells based on columnMappings
                headers.forEach((_, colIdx) => {
                    const targetKey = columnMappings[colIdx];
                    if (!targetKey || targetKey === "ignore") return;

                    const rawVal = cellValues[colIdx] !== undefined ? String(cellValues[colIdx]).trim() : "";

                    if (targetKey === "fullName") {
                        const splitRes = splitFullName(rawVal);
                        rowObj.firstName = splitRes.firstName;
                        rowObj.lastName = splitRes.lastName;
                        if (splitRes.warning) {
                            rowObj._warnings.push(splitRes.warning);
                        }
                    } else {
                        rowObj[targetKey] = rawVal;
                    }
                });

                // Normalizations for Patients
                if (entityType === "Patients") {
                    // Date of Birth & Dynamic Age (DOB is single source of truth; uploaded age is never used)
                    if (rowObj.dateOfBirth) {
                        const parsedDate = parseImportedDate(rowObj.dateOfBirth);
                        if (parsedDate) {
                            rowObj.dateOfBirth = parsedDate.formatted;
                            rowObj.age = parsedDate.age !== null ? String(parsedDate.age) : "Not available";
                        } else {
                            rowObj.age = "Not available";
                        }
                    } else {
                        rowObj.age = "Not available";
                    }

                    // Normalize Gender
                    if (rowObj.gender) {
                        const genderRes = normalizeGender(rowObj.gender);
                        if (genderRes.isValid) {
                            rowObj.gender = genderRes.normalized;
                        }
                    }

                    // Normalize Blood Group
                    if (rowObj.bloodGroup) {
                        const bloodRes = normalizeBloodGroup(rowObj.bloodGroup);
                        if (bloodRes.isValid) {
                            rowObj.bloodGroup = bloodRes.normalized;
                        }
                    }

                    // Normalize Phone
                    if (rowObj.phone) {
                        const phoneRes = normalizePhone(rowObj.phone);
                        if (phoneRes.isValid) {
                            rowObj.phone = phoneRes.normalized;
                        }
                    }

                    // Emergency Contact: default to patient phone if omitted
                    if (!rowObj.emergencyContact && rowObj.phone) {
                        rowObj.emergencyContact = rowObj.phone;
                    } else if (rowObj.emergencyContact) {
                        const emergRes = normalizePhone(rowObj.emergencyContact);
                        if (emergRes.isValid) {
                            rowObj.emergencyContact = emergRes.normalized;
                        }
                    }

                    // Track internal batch duplicate phone numbers
                    if (rowObj.phone) {
                        if (seenPhones.has(rowObj.phone)) {
                            rowObj._batchDuplicatePhone = true;
                            rowObj._warnings.push(`Duplicate phone within this file (Row #${seenPhones.get(rowObj.phone)})`);
                        } else {
                            seenPhones.set(rowObj.phone, i + 1);
                        }
                    }
                } else if (entityType === "Staff") {
                    if (rowObj.phone) {
                        const phoneRes = normalizePhone(rowObj.phone);
                        if (phoneRes.isValid) rowObj.phone = phoneRes.normalized;
                    }
                } else {
                    // Doctors / Health Workers
                    if (rowObj.phone) {
                        const phoneRes = normalizePhone(rowObj.phone);
                        if (phoneRes.isValid) rowObj.phone = phoneRes.normalized;
                    }
                }

                transformed.push(rowObj);
            }

            setParsedRows(transformed);
            setStage("PREVIEW");
        } catch (err) {
            console.error("Error applying column mappings:", err);
            setErrorMsg("Failed to apply column mappings: " + err.message);
        }
    };

    // Sample CSV Generator with Date of Birth included
    const downloadSampleCSV = () => {
        if (!entityType) {
            setErrorMsg("Please select an import category first before downloading a template.");
            return;
        }

        let sampleContent = "";
        if (entityType === "Patients") {
            sampleContent =
                "First Name,Last Name,Phone,Date of Birth,Gender,Blood Group,Emergency Contact,Village,Address\n" +
                "Ramesh,Kumar,9876543210,15/08/1979,Male,O+,9876543211,Ramanagara,Main Street House #12\n" +
                "Suresh,Patil,9876543212,22/04/1972,Male,A+,9876543213,Channapatna,Station Road #45\n" +
                "Anita,Sharma,9876543214,10/11/1986,Female,B+,9876543215,Kanakapura,Market Square #88";
        } else if (entityType === "Doctors") {
            sampleContent =
                "First Name,Last Name,Phone,Employee ID,Hospital\n" +
                "Dr. Vikram,Singh,9876500001,DOC-101,District Hospital\n" +
                "Dr. Sunita,Rao,9876500002,DOC-102,District Hospital";
        } else if (entityType === "Health Workers") {
            sampleContent =
                "First Name,Last Name,Phone,Employee ID,Hospital\n" +
                "Priya,Nair,9876500003,HW-201,Rural PHC\n" +
                "Rohan,Verma,9876500004,HW-202,Rural PHC";
        } else if (entityType === "Staff") {
            sampleContent =
                "First Name,Last Name,Designation,Phone\n" +
                "Sunita,Gowda,Senior Nurse,9876500005\n" +
                "Mahesh,Babu,Ward Clerk,9876500006\n" +
                "Kavitha,S,Receptionist,9876500007";
        }

        const blob = new Blob([sampleContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `MedJarvis_${entityType}_Bulk_Sample.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // ================================================================
    // CELL VALIDATION LOGIC FOR PREVIEW TABLE
    // ================================================================
    const validateCell = (row, key, val) => {
        const v = String(val || "").trim();
        const isEdited = Boolean(row?._edited?.[key]);

        if (key === "firstName" || key === "lastName") {
            if (!v) return { state: "RED", msg: "Required name field missing" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        if (key === "phone") {
            if (entityType === "Staff" && !v) return { state: "YELLOW", msg: "Optional phone number" };
            if (!v) return { state: "RED", msg: "Required phone number missing" };
            const phoneRes = normalizePhone(v);
            if (!phoneRes.isValid) return { state: "RED", msg: phoneRes.error || "Invalid 10-digit phone number" };
            if (row?._batchDuplicatePhone) return { state: "RED", msg: "Duplicate phone number within this import file" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        if (key === "dateOfBirth") {
            if (!v) return { state: "YELLOW", msg: "Optional Date of Birth" };
            const dobRes = parseAndValidateDOB(v);
            if (!dobRes.isValid) return { state: "RED", msg: dobRes.error || "Date must be DD/MM/YYYY" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        if (key === "age") {
            if (!v || v === "Not available") return { state: "YELLOW", msg: "Age unavailable (DOB missing)" };
            return { state: "NORMAL" };
        }

        if (key === "gender") {
            if (!v) return { state: "YELLOW", msg: "Gender missing" };
            const gRes = normalizeGender(v);
            if (!gRes.isValid) return { state: "RED", msg: "Must be Male, Female, or Other" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        if (key === "bloodGroup") {
            if (!v) return { state: "YELLOW", msg: "Blood group missing" };
            const bRes = normalizeBloodGroup(v);
            if (!bRes.isValid) return { state: "RED", msg: "Invalid blood group (e.g. A+, O-, B+)" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        if (key === "emergencyContact") {
            if (!v) return { state: "YELLOW", msg: "Using patient phone as fallback" };
            const emergRes = normalizePhone(v);
            if (!emergRes.isValid) return { state: "RED", msg: emergRes.error || "Invalid emergency contact number" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        if (key === "village" || key === "address") {
            if (!v) return { state: "RED", msg: "Required address/village missing" };
            return { state: isEdited ? "GREEN" : "NORMAL" };
        }

        return { state: isEdited ? "GREEN" : "NORMAL" };
    };

    // Calculate row level status
    const getRowValidation = (row) => {
        const fields =
            entityType === "Patients"
                ? ["firstName", "lastName", "phone", "dateOfBirth", "age", "gender", "bloodGroup", "emergencyContact", "village", "address"]
                : entityType === "Staff"
                ? ["firstName", "lastName"]
                : ["firstName", "lastName", "phone"];

        let hasRed = Boolean(row?._batchDuplicatePhone);
        let hasYellow = false;

        fields.forEach((f) => {
            const v = validateCell(row, f, row[f]);
            if (v.state === "RED") hasRed = true;
            if (v.state === "YELLOW") hasYellow = true;
        });

        if (hasRed) return { status: "ERROR", badge: "🔴 Error", color: "bg-red-50 text-red-700 border-red-200" };
        if (hasYellow) return { status: "WARNING", badge: "🟡 Warning", color: "bg-amber-50 text-amber-800 border-amber-200" };
        return { status: "READY", badge: "🟢 Ready", color: "bg-emerald-50 text-emerald-800 border-emerald-200" };
    };

    // Summary statistics for Preview
    const summary = useMemo(() => {
        let ready = 0;
        let warnings = 0;
        let errors = 0;
        let modified = 0;

        parsedRows.forEach((row) => {
            const val = getRowValidation(row);
            if (val.status === "ERROR") errors++;
            else if (val.status === "WARNING") warnings++;
            else ready++;

            if (Object.keys(row._edited || {}).length > 0) modified++;
        });

        return { total: parsedRows.length, ready, warnings, errors, modified };
    }, [parsedRows, entityType]);

    // Handle inline cell edit
    const handleCellChange = (rowIndex, colKey, newVal) => {
        setParsedRows((prev) => {
            const updated = [...prev];
            const row = { ...updated[rowIndex] };
            row[colKey] = newVal;
            row._edited = { ...row._edited, [colKey]: true };

            // If user edited DOB, recalculate Age dynamically
            if (colKey === "dateOfBirth") {
                const parsed = parseImportedDate(newVal);
                if (parsed && parsed.age !== null) {
                    row.age = String(parsed.age);
                } else {
                    row.age = "Not available";
                }
            }

            // If user edited phone, check if duplicate was resolved
            if (colKey === "phone" && row._batchDuplicatePhone) {
                row._batchDuplicatePhone = false;
            }

            updated[rowIndex] = row;
            return updated;
        });
    };

    // Handle per-row action change (Auto / Create / Update / Skip)
    const handleRowActionChange = (rowIndex, action) => {
        setParsedRows((prev) => {
            const updated = [...prev];
            updated[rowIndex] = { ...updated[rowIndex], _action: action };
            return updated;
        });
    };

    // Submit import to backend
    const handleConfirmImport = async () => {
        if (summary.errors > 0) {
            setErrorMsg(`Please resolve all ${summary.errors} red blocking errors before importing.`);
            return;
        }

        if (!reviewConfirmed) {
            setErrorMsg("You must check the review confirmation box before importing.");
            return;
        }

        setImporting(true);
        setStage("IMPORTING");
        setErrorMsg("");

        try {
            const res = await api.post("/bulk/import", {
                entityType,
                rows: parsedRows,
                options: { updateExisting: true },
            });

            setImportResult(res.data?.data);
            setStage("RESULTS");
        } catch (err) {
            console.error("Bulk import API error:", err);
            setErrorMsg(err.response?.data?.message || "Failed to execute bulk import.");
            setStage("PREVIEW");
        } finally {
            setImporting(false);
        }
    };

    if (!open) return null;

    if (permittedEntities.length === 0) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 text-center transition-colors duration-200">
                    <AlertCircle className="w-12 h-12 text-red-600 dark:text-red-400 mx-auto mb-3" />
                    <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">Access Restricted</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                        Your role ({role}) does not have permission to perform bulk operations.
                    </p>
                    <button
                        type="button"
                        onClick={onClose}
                        className="mt-5 w-full bg-slate-900 dark:bg-slate-800 text-white font-bold py-2.5 rounded-xl hover:bg-black dark:hover:bg-slate-700 transition"
                    >
                        Close
                    </button>
                </div>
            </div>
        );
    }

    // ================================================================
    // STAGE 1: FILE UPLOAD
    // ================================================================
    if (stage === "UPLOAD") {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-[#E8E0D5] relative animate-in fade-in zoom-in-95">
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-6 right-6 text-gray-400 hover:text-gray-700 transition p-1 rounded-lg hover:bg-gray-100"
                    >
                        <X size={20} />
                    </button>

                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#D8F3DC] text-[#2D6A4F] flex items-center justify-center font-bold">
                            <Upload size={24} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-[#1A1A1A]">Bulk Import</h2>
                            <p className="text-sm text-gray-600 mt-0.5">Upload a CSV or Excel file to import multiple records</p>
                        </div>
                    </div>

                    {/* Entity selector */}
                    <div className="mt-6">
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                            Select Entity Type to Import <span className="text-red-500">*</span>
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {permittedEntities.map((ent) => (
                                <button
                                    key={ent}
                                    type="button"
                                    onClick={() => handleSelectCategory(ent)}
                                    className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition flex items-center justify-center gap-2 ${
                                        entityType === ent
                                            ? "bg-[#2D6A4F] text-white border-[#2D6A4F] shadow-sm"
                                            : "bg-[#FAF7F2] text-gray-700 border-[#E8E0D5] hover:border-[#2D6A4F]"
                                    }`}
                                >
                                    {entityType === ent && <Check size={16} className="shrink-0 text-white" />}
                                    <span>{ent === "Staff" ? "Staff (Supporting)" : ent}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Drag & drop box */}
                    <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                            e.preventDefault();
                            if (!entityType) {
                                setErrorMsg("Please select an import category above before selecting a file.");
                                return;
                            }
                            if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
                        }}
                        className={`mt-6 border-2 border-dashed rounded-2xl p-8 text-center transition ${
                            entityType
                                ? "border-[#2D6A4F]/40 bg-[#FAF7F2] hover:bg-[#F2F7F4] cursor-pointer"
                                : "border-gray-300 bg-gray-50 opacity-60 cursor-not-allowed"
                        }`}
                        onClick={() => {
                            if (!entityType) {
                                setErrorMsg("Please select an import category above before selecting a file.");
                                return;
                            }
                            fileInputRef.current?.click();
                        }}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".csv,.txt,.xlsx,.xls,.pdf"
                            className="hidden"
                            disabled={!entityType}
                            onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                        />
                        <FileSpreadsheet
                            className={`w-14 h-14 mx-auto mb-3 ${
                                entityType ? "text-[#2D6A4F] opacity-90" : "text-gray-400"
                            }`}
                        />
                        <p className="text-base font-bold text-gray-900">
                            {entityType ? "Drag & drop your file here" : "Select a category above to choose a file"}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                            or{" "}
                            <span
                                className={`${
                                    entityType ? "text-[#2D6A4F] underline font-semibold" : "text-gray-400"
                                }`}
                            >
                                Browse Files
                            </span>{" "}
                            from your device
                        </p>
                        <p className="text-[11px] text-gray-400 mt-3">
                            Supported formats: .csv, .xlsx, .xls, .pdf (structured table)
                        </p>
                    </div>

                    {errorMsg && (
                        <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Bottom actions */}
                    <div className="mt-6 pt-4 border-t border-[#E8E0D5] flex justify-between items-center">
                        <button
                            type="button"
                            onClick={downloadSampleCSV}
                            disabled={!entityType}
                            className={`text-xs font-bold flex items-center gap-1.5 ${
                                entityType ? "text-[#2D6A4F] hover:underline" : "text-gray-400 cursor-not-allowed"
                            }`}
                        >
                            <Download size={14} />
                            Download {entityType ? `"${entityType}"` : ""} Sample Template
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 rounded-xl border border-gray-300 text-gray-700 text-sm font-bold hover:bg-gray-100 transition"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ================================================================
    // STAGE 2: COLUMN MAPPING & VERIFICATION MODAL
    // ================================================================
    if (stage === "MAPPING") {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
                <div className="bg-[#FAF7F2] rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#E8E0D5] overflow-hidden">
                    {/* Header */}
                    <div className="bg-white px-6 py-5 border-b border-[#E8E0D5] shrink-0 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[#D8F3DC] text-[#2D6A4F] flex items-center justify-center font-bold">
                                <Settings2 size={22} />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="bg-[#D8F3DC] text-[#2D6A4F] px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                                        Stage 2 of 3
                                    </span>
                                    <h2 className="text-xl font-extrabold text-[#1A1A1A]">Column Mapping & Review</h2>
                                </div>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    File: <span className="font-mono font-semibold">{fileInfo?.name}</span> ({fileInfo?.rowCount} data rows detected)
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleReset}
                            className="text-gray-400 hover:text-gray-700 transition p-1.5 rounded-lg hover:bg-gray-100"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {/* Information Note */}
                    <div className="bg-[#F4EFE6] px-6 py-3 border-b border-[#E8E0D5] flex items-center gap-2 text-xs text-gray-700">
                        <HelpCircle size={16} className="text-[#2D6A4F] shrink-0" />
                        <span>
                            MedJarvis has automatically suggested field mappings based on your column headers. Please verify each column below before reviewing data rows.
                        </span>
                    </div>

                    {/* Alert Banners (Conflicts or Missing Requirements) */}
                    {mappingAnalysis.hasConflict && (
                        <div className="bg-red-50 border-b border-red-200 px-6 py-3 text-xs text-red-800 font-semibold flex items-start gap-2">
                            <AlertCircle size={18} className="text-red-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-bold">Column Conflict Detected:</p>
                                <ul className="list-disc list-inside mt-1 space-y-0.5">
                                    {mappingAnalysis.conflicts.map((c) => (
                                        <li key={c.key}>
                                            <strong>{c.label}</strong> is mapped to multiple columns:{" "}
                                            <span className="font-mono text-red-950">
                                                {c.columns.map((col) => `"${col}"`).join(", ")}
                                            </span>
                                            . Please map only one column or set others to Ignore.
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    )}

                    {mappingAnalysis.missingRequired.length > 0 && !mappingAnalysis.hasConflict && (
                        <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 text-xs text-amber-900 font-semibold flex items-center gap-2">
                            <AlertTriangle size={18} className="text-amber-700 shrink-0" />
                            <span>
                                Missing required mappings: {mappingAnalysis.missingRequired.join("; ")}. Please map these fields to proceed.
                            </span>
                        </div>
                    )}

                    {/* Scrollable Mapping Table */}
                    <div className="flex-1 overflow-auto p-6 bg-white">
                        <table className="w-full border-collapse text-left text-xs">
                            <thead>
                                <tr className="bg-[#FAF7F2] border-b border-[#E8E0D5] text-gray-700 font-bold uppercase tracking-wider">
                                    <th className="py-3 px-4 w-12 text-center">#</th>
                                    <th className="py-3 px-4 w-1/3">Column Header in File</th>
                                    <th className="py-3 px-4 w-1/3">Sample Value (Row 1)</th>
                                    <th className="py-3 px-4 w-1/3">Map to MedJarvis Field</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 font-medium">
                                {rawFileData?.headers?.map((header, idx) => {
                                    const sampleVal = rawFileData.rows[0]?.[idx] || "";
                                    const selectedTarget = columnMappings[idx] || "ignore";

                                    // Check if this column is part of a conflict
                                    const isConflicted = mappingAnalysis.conflicts.some((c) => c.key === selectedTarget);

                                    return (
                                        <tr key={idx} className={`hover:bg-gray-50/70 transition ${isConflicted ? "bg-red-50/50" : ""}`}>
                                            <td className="py-3 px-4 text-center font-mono text-gray-400 font-bold">
                                                {idx + 1}
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-gray-900">{header}</span>
                                                    {isConflicted && (
                                                        <span className="px-1.5 py-0.5 bg-red-100 text-red-800 rounded text-[10px] font-bold">
                                                            Duplicate
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-gray-600 font-mono truncate max-w-xs">
                                                {sampleVal ? `"${sampleVal}"` : <em className="text-gray-400 font-normal">(empty)</em>}
                                            </td>
                                            <td className="py-3 px-4">
                                                <select
                                                    value={selectedTarget}
                                                    onChange={(e) => handleMappingChange(idx, e.target.value)}
                                                    className={`w-full py-2 px-3 rounded-xl border text-xs font-bold transition focus:outline-none focus:ring-2 ${
                                                        isConflicted
                                                            ? "border-red-400 bg-red-50 text-red-900 focus:ring-red-400"
                                                            : selectedTarget === "ignore"
                                                            ? "border-gray-300 bg-gray-50 text-gray-500 focus:ring-gray-300"
                                                            : "border-[#2D6A4F] bg-[#FAF7F2] text-[#2D6A4F] focus:ring-[#2D6A4F]"
                                                    }`}
                                                >
                                                    {availableDestinationFields.map((field) => (
                                                        <option key={field.key} value={field.key}>
                                                            {field.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Footer Actions */}
                    <div className="bg-white px-6 py-4 border-t border-[#E8E0D5] shrink-0 flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => setStage("UPLOAD")}
                            className="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-100 transition flex items-center gap-1.5"
                        >
                            <ArrowLeft size={16} />
                            Back to Upload
                        </button>

                        <button
                            type="button"
                            onClick={applyMappingsAndProceedToPreview}
                            disabled={!mappingAnalysis.canProceed}
                            className={`px-6 py-2.5 rounded-xl text-white text-xs font-extrabold flex items-center gap-2 transition ${
                                !mappingAnalysis.canProceed
                                    ? "bg-gray-400 cursor-not-allowed opacity-60"
                                    : "bg-[#2D6A4F] hover:bg-[#1B4332] shadow-md hover:shadow-lg"
                            }`}
                        >
                            <span>Proceed to Table Preview</span>
                            <ArrowRight size={16} />
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ================================================================
    // STAGE 3: PREVIEW & INLINE EDIT MODAL (80-90% Fixed Layout, Scrollable)
    // ================================================================
    if (stage === "PREVIEW") {
        const columns =
            entityType === "Patients"
                ? [
                      { key: "firstName", label: "First Name *" },
                      { key: "lastName", label: "Last Name *" },
                      { key: "phone", label: "Phone *" },
                      { key: "dateOfBirth", label: "Date of Birth" },
                      { key: "age", label: "Age (Calculated)", readOnly: true },
                      { key: "gender", label: "Gender" },
                      { key: "bloodGroup", label: "Blood Group" },
                      { key: "emergencyContact", label: "Emergency Contact" },
                      { key: "village", label: "Village *" },
                      { key: "address", label: "Address *" },
                  ]
                : entityType === "Staff"
                ? [
                      { key: "firstName", label: "First Name *" },
                      { key: "lastName", label: "Last Name *" },
                      { key: "designation", label: "Designation" },
                      { key: "phone", label: "Phone" },
                  ]
                : [
                      { key: "firstName", label: "First Name *" },
                      { key: "lastName", label: "Last Name *" },
                      { key: "phone", label: "Phone *" },
                      { key: "employeeId", label: "Employee ID" },
                      { key: "hospital", label: "Hospital" },
                  ];

        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-6">
                <div className="bg-[#FAF7F2] rounded-3xl w-full max-w-7xl h-[90vh] flex flex-col shadow-2xl border border-[#E8E0D5] overflow-hidden">
                    {/* Fixed Header */}
                    <div className="bg-white px-6 py-4 border-b border-[#E8E0D5] shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <div className="flex items-center gap-3">
                                <span className="bg-[#D8F3DC] text-[#2D6A4F] px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                                    {entityType} Import Review
                                </span>
                                <span className="text-xs text-gray-500 font-mono">
                                    File: {fileInfo?.name} ({fileInfo?.rowCount} rows)
                                </span>
                            </div>
                            <h2 className="text-xl font-extrabold text-[#1A1A1A] mt-1">Review & Edit Import Data</h2>
                        </div>

                        {/* Badges */}
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="bg-gray-100 text-gray-800 px-3 py-1.5 rounded-xl text-xs font-bold border">
                                Total: <span className="text-sm font-black">{summary.total}</span>
                            </div>
                            <div className="bg-emerald-50 text-emerald-800 px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-200">
                                🟢 Ready: <span className="text-sm font-black">{summary.ready}</span>
                            </div>
                            <div className="bg-amber-50 text-amber-800 px-3 py-1.5 rounded-xl text-xs font-bold border border-amber-200">
                                🟡 Warnings: <span className="text-sm font-black">{summary.warnings}</span>
                            </div>
                            <div
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                                    summary.errors > 0
                                        ? "bg-red-100 text-red-900 border-red-300 animate-pulse"
                                        : "bg-gray-50 text-gray-600 border-gray-200"
                                }`}
                            >
                                🔴 Errors: <span className="text-sm font-black">{summary.errors}</span>
                            </div>
                            {summary.modified > 0 && (
                                <div className="bg-blue-50 text-blue-800 px-3 py-1.5 rounded-xl text-xs font-bold border border-blue-200">
                                    ✏️ Edited: <span className="text-sm font-black">{summary.modified}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Scrollable Table Area */}
                    <div className="flex-1 overflow-auto p-4 bg-white">
                        <table className="w-full border-collapse text-left text-xs font-medium">
                            <thead className="sticky top-0 bg-[#2D6A4F] text-white z-10 shadow-sm">
                                <tr>
                                    <th className="py-3 px-3 w-12 text-center border-r border-[#1B4332]">#</th>
                                    <th className="py-3 px-3 w-28 text-center border-r border-[#1B4332]">Status</th>
                                    <th className="py-3 px-3 w-28 text-center border-r border-[#1B4332]">Action</th>
                                    {columns.map((col) => (
                                        <th
                                            key={col.key}
                                            className="py-3 px-4 min-w-[130px] border-r border-[#1B4332] font-bold"
                                        >
                                            {col.label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {parsedRows.map((row, idx) => {
                                    const validation = getRowValidation(row);

                                    return (
                                        <tr key={row._id || idx} className="hover:bg-gray-50/80 transition">
                                            {/* Row # */}
                                            <td className="py-2.5 px-3 text-center text-gray-500 font-mono font-bold bg-gray-50/50 border-r">
                                                {idx + 1}
                                            </td>

                                            {/* Row Status Badge */}
                                            <td className="py-2.5 px-2 text-center border-r">
                                                <span
                                                    className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${validation.color}`}
                                                >
                                                    {validation.badge}
                                                </span>
                                            </td>

                                            {/* Action preference selector */}
                                            <td className="py-2.5 px-2 text-center border-r">
                                                <select
                                                    value={row._action}
                                                    onChange={(e) => handleRowActionChange(idx, e.target.value)}
                                                    className="bg-white border border-gray-300 rounded-lg px-2 py-1 text-[11px] font-bold text-gray-800 focus:ring-1 focus:ring-[#2D6A4F]"
                                                >
                                                    <option value="AUTO">Auto</option>
                                                    <option value="CREATE">Create</option>
                                                    <option value="UPDATE">Update</option>
                                                    <option value="SKIP">Skip</option>
                                                </select>
                                            </td>

                                            {/* Editable Data Cells */}
                                            {columns.map((col) => {
                                                const val = row[col.key] || "";
                                                const cellVal = validateCell(row, col.key, val);
                                                const isEditing =
                                                    editingCell?.rowIndex === idx && editingCell?.colKey === col.key;

                                                let cellStyle = "bg-white text-gray-900";
                                                if (cellVal.state === "RED") {
                                                    cellStyle =
                                                        "bg-red-100 text-red-950 font-bold border-2 border-red-400";
                                                } else if (cellVal.state === "YELLOW") {
                                                    cellStyle = "bg-amber-50 text-amber-950 border border-amber-300";
                                                } else if (cellVal.state === "GREEN") {
                                                    cellStyle =
                                                        "bg-emerald-100 text-emerald-950 font-bold border border-emerald-400";
                                                }

                                                const isReadOnly = Boolean(col.readOnly);

                                                return (
                                                    <td
                                                        key={col.key}
                                                        onClick={() => {
                                                            if (!isReadOnly) {
                                                                setEditingCell({ rowIndex: idx, colKey: col.key });
                                                            }
                                                        }}
                                                        title={
                                                            isReadOnly
                                                                ? "Age is dynamically calculated from Date of Birth"
                                                                : cellVal.msg || "Click to edit value"
                                                        }
                                                        className={`py-2 px-3 border-r border-b transition-all min-w-[130px] ${
                                                            isReadOnly ? "cursor-default bg-slate-50 text-slate-700 italic" : "cursor-pointer"
                                                        } ${cellStyle}`}
                                                    >
                                                        {isEditing && !isReadOnly ? (
                                                            <input
                                                                type="text"
                                                                autoFocus
                                                                value={val}
                                                                onChange={(e) =>
                                                                    handleCellChange(idx, col.key, e.target.value)
                                                                }
                                                                onBlur={() => setEditingCell(null)}
                                                                onKeyDown={(e) => e.key === "Enter" && setEditingCell(null)}
                                                                className="w-full bg-white text-gray-900 px-2 py-1 rounded border-2 border-[#2D6A4F] outline-none font-bold text-xs"
                                                            />
                                                        ) : (
                                                            <div className="flex items-center justify-between gap-1">
                                                                <span className="truncate">
                                                                    {val ? (col.key === "age" && val !== "Not available" ? `${val} yrs` : val) : (
                                                                        <em className="text-gray-400 font-normal">
                                                                            empty
                                                                        </em>
                                                                    )}
                                                                </span>
                                                                {cellVal.state === "RED" && (
                                                                    <AlertTriangle
                                                                        size={14}
                                                                        className="text-red-700 shrink-0"
                                                                    />
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Fixed Footer */}
                    <div className="bg-white px-6 py-4 border-t border-[#E8E0D5] shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <label className="flex items-center gap-3 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={reviewConfirmed}
                                onChange={(e) => setReviewConfirmed(e.target.checked)}
                                className="w-5 h-5 rounded text-[#2D6A4F] focus:ring-[#2D6A4F] border-gray-300 cursor-pointer"
                            />
                            <span className="text-xs sm:text-sm font-bold text-gray-900">
                                I have reviewed the imported data and confirm that it is ready to be imported.
                            </span>
                        </label>

                        <div className="flex items-center gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => setStage("MAPPING")}
                                className="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-100 transition flex items-center gap-1.5"
                            >
                                <ArrowLeft size={16} />
                                Back to Column Mapping
                            </button>

                            <button
                                type="button"
                                onClick={handleReset}
                                className="px-4 py-2.5 rounded-xl border border-gray-300 text-gray-700 text-xs font-bold hover:bg-gray-100 transition"
                            >
                                Cancel / Re-upload
                            </button>

                            <button
                                type="button"
                                onClick={handleConfirmImport}
                                disabled={summary.errors > 0 || !reviewConfirmed || importing}
                                className={`px-6 py-2.5 rounded-xl text-white text-xs font-extrabold flex items-center gap-2 transition ${
                                    summary.errors > 0 || !reviewConfirmed || importing
                                        ? "bg-gray-400 cursor-not-allowed opacity-60"
                                        : "bg-[#2D6A4F] hover:bg-[#1B4332] shadow-md hover:shadow-lg"
                                }`}
                            >
                                <Check size={18} />
                                {importing ? "Processing..." : `Import ${summary.total} Records`}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // ================================================================
    // STAGE 4: IMPORTING PROGRESS
    // ================================================================
    if (stage === "IMPORTING") {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
                <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl text-center border border-[#E8E0D5]">
                    <div className="w-16 h-16 rounded-full bg-[#D8F3DC] text-[#2D6A4F] mx-auto flex items-center justify-center mb-4">
                        <RotateCcw className="w-8 h-8 animate-spin" />
                    </div>
                    <h3 className="text-2xl font-bold text-gray-900">Importing Records</h3>
                    <p className="text-sm text-gray-600 mt-2">
                        Writing records to database with duplicate checks and audit logging...
                    </p>
                    <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden mt-6">
                        <div className="bg-[#2D6A4F] h-full w-3/4 animate-pulse rounded-full" />
                    </div>
                </div>
            </div>
        );
    }

    // ================================================================
    // STAGE 5: RESULTS SUMMARY MODAL
    // ================================================================
    if (stage === "RESULTS" && importResult) {
        const { summary: sum, rowResults } = importResult;

        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
                <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-[#E8E0D5]">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                            <CheckCircle2 size={26} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-gray-900">Bulk Import Complete</h2>
                            <p className="text-xs font-mono text-gray-500 mt-0.5">Batch ID: {importResult.bulkImportId}</p>
                        </div>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-4 gap-3 mt-6">
                        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center">
                            <p className="text-2xl font-extrabold text-emerald-800">{sum?.created || 0}</p>
                            <p className="text-[11px] font-bold text-emerald-900 uppercase">Created</p>
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 text-center">
                            <p className="text-2xl font-extrabold text-blue-800">{sum?.updated || 0}</p>
                            <p className="text-[11px] font-bold text-blue-900 uppercase">Updated</p>
                        </div>
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-center">
                            <p className="text-2xl font-extrabold text-amber-800">{sum?.skipped || 0}</p>
                            <p className="text-[11px] font-bold text-amber-900 uppercase">Skipped</p>
                        </div>
                        <div className="bg-red-50 border border-red-200 rounded-2xl p-3 text-center">
                            <p className="text-2xl font-extrabold text-red-800">{sum?.failed || 0}</p>
                            <p className="text-[11px] font-bold text-red-900 uppercase">Failed</p>
                        </div>
                    </div>

                    {/* Row Details List */}
                    <div className="mt-6 border border-gray-200 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                        <div className="bg-gray-100 px-4 py-2 border-b text-xs font-bold text-gray-700">
                            Detailed Execution Results ({rowResults?.length || 0} items)
                        </div>
                        <div className="divide-y divide-gray-100 text-xs">
                            {rowResults?.map((res, i) => (
                                <div key={i} className="px-4 py-2 flex items-center justify-between gap-2">
                                    <span className="font-mono text-gray-500">Row #{res.rowNumber}</span>
                                    <span
                                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                            res.status === "CREATED"
                                                ? "bg-emerald-100 text-emerald-800"
                                                : res.status === "UPDATED"
                                                ? "bg-blue-100 text-blue-800"
                                                : res.status === "SKIPPED"
                                                ? "bg-amber-100 text-amber-800"
                                                : "bg-red-100 text-red-800"
                                        }`}
                                    >
                                        {res.status}
                                    </span>
                                    <span className="truncate flex-1 text-gray-700 text-right">{res.message}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Done Button */}
                    <div className="mt-6 text-right">
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                if (onSuccess) onSuccess();
                            }}
                            className="bg-[#2D6A4F] hover:bg-[#1B4332] text-white px-6 py-2.5 rounded-xl font-bold transition text-sm"
                        >
                            Done & Refresh
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return null;
}
