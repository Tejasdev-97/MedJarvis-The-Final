import { useState, useRef } from "react";
import {
    X,
    Upload,
    FileText,
    Image as ImageIcon,
    AlertTriangle,
    Loader2,
    Paperclip,
    Trash2,
} from "lucide-react";
import { uploadExternalRecord } from "../../services/externalRecordService";
import { generatePdfThumbnailBlob } from "../../utils/generatePdfThumbnail";

// ── Constants ─────────────────────────────────────────────────
const RECORD_TYPE_OPTIONS = [
    { value: "LAB_REPORT", label: "Lab Report" },
    { value: "HOSPITAL_DISCHARGE", label: "Discharge Summary" },
    { value: "PRESCRIPTION", label: "Prescription" },
    { value: "VACCINATION", label: "Vaccination Record" },
    { value: "RADIOLOGY", label: "Imaging / Radiology" },
    { value: "PATHOLOGY", label: "Pathology Report" },
    { value: "REFERRAL", label: "Referral Letter" },
    { value: "CONSULTATION", label: "Consultation Note" },
    { value: "OTHER", label: "Other" },
];

const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
const ALLOWED_LABEL = "PDF, JPG, PNG";
const MAX_SIZE_MB = 10;
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function FileIcon({ mime }) {
    if (mime?.startsWith("image/"))
        return <ImageIcon size={20} className="text-blue-500" />;
    return <FileText size={20} className="text-red-500" />;
}

const inputCls =
    "w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] placeholder:text-slate-400 dark:placeholder:text-slate-500";

export default function UploadRecordModal({ onClose, onSuccess }) {
    const fileInputRef = useRef(null);

    const [form, setForm] = useState({
        title: "",
        recordType: "",
        facilityName: "",
        recordDate: "",
        summary: "",
    });
    const [file, setFile] = useState(null);
    const [filePreviewUrl, setFilePreviewUrl] = useState(null);
    const [thumbnailBlob, setThumbnailBlob] = useState(null);
    const [generatingThumb, setGeneratingThumb] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const today = new Date().toISOString().split("T")[0];

    const handleField = (e) =>
        setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

    const handleFileChange = async (e) => {
        setError("");
        const picked = e.target.files?.[0];
        if (!picked) return;

        if (!ALLOWED_MIME.includes(picked.type)) {
            setError(`File type "${picked.type}" is not allowed. Use ${ALLOWED_LABEL}.`);
            return;
        }
        if (picked.size > MAX_SIZE_BYTES) {
            setError(`File exceeds ${MAX_SIZE_MB} MB limit.`);
            return;
        }

        setFile(picked);

        // Generate thumbnail preview
        if (picked.type.startsWith("image/")) {
            setFilePreviewUrl(URL.createObjectURL(picked));
            setThumbnailBlob(null);
        } else if (picked.type === "application/pdf") {
            try {
                setGeneratingThumb(true);
                const thumb = await generatePdfThumbnailBlob(picked);
                if (thumb) {
                    setThumbnailBlob(thumb);
                    setFilePreviewUrl(URL.createObjectURL(thumb));
                }
            } catch (err) {
                console.warn("PDF preview thumbnail error:", err);
            } finally {
                setGeneratingThumb(false);
            }
        }
    };

    const removeFile = () => {
        if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
        setFile(null);
        setFilePreviewUrl(null);
        setThumbnailBlob(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!form.title.trim()) return setError("Record title is required.");
        if (!form.recordType) return setError("Record type is required.");
        if (!form.facilityName.trim())
            return setError("Facility / Provider name is required.");
        if (!form.recordDate) return setError("Record date is required.");
        if (!file) return setError("Please select a document to upload.");

        try {
            setLoading(true);
            const fd = new FormData();
            fd.append("document", file);
            if (thumbnailBlob) {
                fd.append("thumbnail", thumbnailBlob, "thumbnail.jpg");
            }
            fd.append("title", form.title.trim());
            fd.append("recordType", form.recordType);
            fd.append("facilityName", form.facilityName.trim());
            fd.append("recordDate", form.recordDate);
            if (form.summary.trim()) fd.append("summary", form.summary.trim());

            await uploadExternalRecord(fd);
            onSuccess();
        } catch (err) {
            setError(err.response?.data?.message || "Upload failed. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E0D5] dark:border-slate-700 flex-shrink-0">
                    <div className="flex items-center gap-2">
                        <Upload size={18} className="text-[#2D6A4F]" />
                        <h2 className="font-semibold text-[#1B4332] dark:text-slate-100 text-base">
                            Upload Medical Record
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <form
                    onSubmit={handleSubmit}
                    className="overflow-y-auto flex-1 px-6 py-5 space-y-4"
                >
                    {/* Error */}
                    {error && (
                        <div className="flex items-start gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3 text-red-700 dark:text-red-400 text-sm">
                            <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* 1. Record Title */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300">
                            Record Title <span className="text-red-500">*</span>
                        </label>
                        <input
                            name="title"
                            value={form.title}
                            onChange={handleField}
                            placeholder="e.g. Complete Blood Count (CBC) Report"
                            className={inputCls}
                            maxLength={120}
                        />
                    </div>

                    {/* 2. Record Type */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300">
                            Record Type <span className="text-red-500">*</span>
                        </label>
                        <select
                            name="recordType"
                            value={form.recordType}
                            onChange={handleField}
                            className={inputCls}
                        >
                            <option value="">Select record type…</option>
                            {RECORD_TYPE_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* 3. Facility / Provider */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300">
                            Source Facility / Healthcare Provider{" "}
                            <span className="text-red-500">*</span>
                        </label>
                        <input
                            name="facilityName"
                            value={form.facilityName}
                            onChange={handleField}
                            placeholder="e.g. Metropolis Diagnostic Center"
                            className={inputCls}
                            maxLength={120}
                        />
                    </div>

                    {/* 4. Record Date */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300">
                            Record Date <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="date"
                            name="recordDate"
                            value={form.recordDate}
                            max={today}
                            onChange={handleField}
                            className={inputCls}
                        />
                    </div>

                    {/* 5. Notes / Description */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300">
                            Notes / Description{" "}
                            <span className="text-slate-400 font-normal">
                                (optional)
                            </span>
                        </label>
                        <textarea
                            name="summary"
                            value={form.summary}
                            onChange={handleField}
                            rows={3}
                            placeholder="Any clinical observations or notes…"
                            className={`${inputCls} resize-none`}
                            maxLength={500}
                        />
                    </div>

                    {/* File picker */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300">
                            Document <span className="text-red-500">*</span>
                        </label>

                        {file ? (
                            <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-[#F0FBF4] dark:bg-slate-800">
                                {filePreviewUrl ? (
                                    <img
                                        src={filePreviewUrl}
                                        alt="Preview"
                                        className="w-12 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700 flex-shrink-0 bg-white"
                                    />
                                ) : (
                                    <FileIcon mime={file.type} />
                                )}
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-[#1B4332] dark:text-slate-100 truncate">
                                        {file.name}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {formatFileSize(file.size)}
                                        {generatingThumb && " • Rendering preview..."}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={removeFile}
                                    className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full flex flex-col items-center justify-center gap-2 py-6 border-2 border-dashed border-[#D8F3DC] dark:border-slate-600 rounded-xl hover:border-[#2D6A4F] dark:hover:border-[#2D6A4F] text-slate-400 hover:text-[#2D6A4F] transition-colors bg-[#F9FEF9] dark:bg-slate-800/50"
                            >
                                <Paperclip size={22} />
                                <span className="text-xs font-medium">
                                    Click to select document
                                </span>
                                <span className="text-xs text-slate-400">
                                    {ALLOWED_LABEL} · max {MAX_SIZE_MB} MB
                                </span>
                            </button>
                        )}

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={handleFileChange}
                            className="hidden"
                        />
                    </div>
                </form>

                {/* Footer */}
                <div className="flex gap-3 px-6 py-4 border-t border-[#E8E0D5] dark:border-slate-700 flex-shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={loading}
                        onClick={handleSubmit}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-semibold text-sm shadow-md transition-all disabled:opacity-60"
                    >
                        {loading ? (
                            <Loader2 size={15} className="animate-spin" />
                        ) : (
                            <Upload size={15} />
                        )}
                        {loading ? "Saving to GridFS…" : "Upload Record"}
                    </button>
                </div>
            </div>
        </div>
    );
}
