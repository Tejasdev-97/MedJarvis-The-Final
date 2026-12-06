import { useEffect, useState } from "react";
import { X, Download, Loader2, AlertTriangle, FileText } from "lucide-react";
import { previewExternalRecord } from "../../services/externalRecordService";

/**
 * DocumentPreviewModal
 *
 * Props:
 *   recordId   – ExternalRecord _id
 *   recordTitle – display title
 *   isDoctor   – bool; when true a watermark overlay is rendered
 *   doctorName – string; shown in watermark
 *   patientName – string; shown in watermark
 *   onClose    – callback
 */
export default function DocumentPreviewModal({
    recordId,
    recordTitle = "Document",
    isDoctor = false,
    doctorName = "",
    patientName = "",
    onClose,
}) {
    const [blobUrl, setBlobUrl]       = useState(null);
    const [mimeType, setMimeType]     = useState("");
    const [loading, setLoading]       = useState(true);
    const [error, setError]           = useState("");

    useEffect(() => {
        let objectUrl = null;

        const load = async () => {
            try {
                const res = await previewExternalRecord(recordId);
                // Determine mime from blob or response content-type header
                const mime = res.headers?.["content-type"]?.split(";")[0] || res.data.type || "application/octet-stream";
                objectUrl = URL.createObjectURL(res.data);
                setBlobUrl(objectUrl);
                setMimeType(mime);
            } catch (err) {
                setError(err.response?.data?.message || "Failed to load document.");
            } finally {
                setLoading(false);
            }
        };

        load();

        return () => {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [recordId]);

    const handleDownload = () => {
        if (!blobUrl) return;
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = recordTitle;
        a.click();
    };

    const isImage = mimeType.startsWith("image/");
    const isPdf   = mimeType === "application/pdf";

    const watermarkText = isDoctor
        ? `MedJarvis Confidential · ${patientName} · Viewed by ${doctorName} · ${new Date().toLocaleString("en-IN")}`
        : "";

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col">

                {/* Header */}
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E8E0D5] dark:border-slate-700 flex-shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                        <FileText size={16} className="text-[#2D6A4F] flex-shrink-0" />
                        <span className="font-semibold text-[#1B4332] dark:text-slate-100 text-sm truncate">
                            {recordTitle}
                        </span>
                        {isDoctor && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-semibold flex-shrink-0">
                                Read-only
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        {/* Only patients may download */}
                        {!isDoctor && blobUrl && (
                            <button
                                onClick={handleDownload}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-lg text-xs font-semibold transition-colors"
                            >
                                <Download size={13} />
                                Download
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-hidden relative bg-slate-100 dark:bg-slate-800 rounded-b-2xl">

                    {/* Loading */}
                    {loading && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500">
                            <Loader2 size={36} className="animate-spin text-[#2D6A4F]" />
                            <p className="text-sm">Loading document…</p>
                        </div>
                    )}

                    {/* Error */}
                    {!loading && error && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-red-500 p-6">
                            <AlertTriangle size={36} />
                            <p className="text-sm font-medium text-center">{error}</p>
                        </div>
                    )}

                    {/* Document */}
                    {!loading && !error && blobUrl && (
                        <div className="relative h-full w-full">
                            {isImage && (
                                <img
                                    src={blobUrl}
                                    alt={recordTitle}
                                    className="h-full w-full object-contain p-4"
                                    draggable={false}
                                />
                            )}
                            {isPdf && (
                                <iframe
                                    src={blobUrl}
                                    title={recordTitle}
                                    className="h-full w-full border-0"
                                />
                            )}
                            {!isImage && !isPdf && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500">
                                    <FileText size={48} className="opacity-30" />
                                    <p className="text-sm">Preview not available for this file type.</p>
                                    {!isDoctor && (
                                        <button
                                            onClick={handleDownload}
                                            className="px-4 py-2 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl text-sm font-semibold transition-colors"
                                        >
                                            Download to view
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Doctor watermark overlay */}
                            {isDoctor && (
                                <div
                                    className="absolute inset-0 pointer-events-none flex items-center justify-center select-none"
                                    style={{ zIndex: 10 }}
                                >
                                    <div
                                        className="text-slate-400/30 dark:text-white/10 font-bold text-lg text-center leading-loose px-6"
                                        style={{
                                            transform: "rotate(-35deg)",
                                            whiteSpace: "pre-line",
                                            userSelect: "none",
                                            WebkitUserSelect: "none",
                                        }}
                                    >
                                        {watermarkText}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

