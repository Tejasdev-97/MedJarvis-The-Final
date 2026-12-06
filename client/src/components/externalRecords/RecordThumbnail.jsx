import { useEffect, useState } from "react";
import {
    FileText,
    FlaskConical,
    Stethoscope,
    Syringe,
    ScanLine,
    FolderOpen,
} from "lucide-react";
import { getThumbnailExternalRecord } from "../../services/externalRecordService";

const TYPE_ICONS = {
    LAB_REPORT: FlaskConical,
    HOSPITAL_DISCHARGE: Stethoscope,
    PRESCRIPTION: FileText,
    VACCINATION: Syringe,
    RADIOLOGY: ScanLine,
    PATHOLOGY: FlaskConical,
    REFERRAL: FileText,
    CONSULTATION: Stethoscope,
    OTHER: FolderOpen,
};

export default function RecordThumbnail({
    recordId,
    recordType,
    documentMimeType,
    thumbnailStatus,
    className = "",
    fallbackSize = 24,
}) {
    const [thumbUrl, setThumbUrl] = useState(null);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        let createdUrl = null;

        // If explicitly NONE and not image, fallback directly
        if (
            thumbnailStatus === "NONE" &&
            !documentMimeType?.startsWith("image/")
        ) {
            setFailed(true);
            return;
        }

        async function fetchThumb() {
            try {
                setLoading(true);
                const res = await getThumbnailExternalRecord(recordId);
                if (!active) return;
                createdUrl = URL.createObjectURL(res.data);
                setThumbUrl(createdUrl);
                setFailed(false);
            } catch {
                if (active) setFailed(true);
            } finally {
                if (active) setLoading(false);
            }
        }

        fetchThumb();

        return () => {
            active = false;
            if (createdUrl) URL.revokeObjectURL(createdUrl);
        };
    }, [recordId, thumbnailStatus, documentMimeType]);

    const FallbackIcon = TYPE_ICONS[recordType] || FolderOpen;

    if (thumbUrl && !failed) {
        return (
            <img
                src={thumbUrl}
                alt="Document Thumbnail"
                className={`object-cover ${className}`}
                onError={() => setFailed(true)}
                draggable={false}
            />
        );
    }

    if (loading) {
        return (
            <div
                className={`animate-pulse bg-slate-200 dark:bg-slate-700 flex items-center justify-center ${className}`}
            >
                <FileText size={fallbackSize} className="text-slate-400" />
            </div>
        );
    }

    return (
        <div
            className={`flex items-center justify-center bg-[#F0FBF4] dark:bg-slate-800 text-[#2D6A4F] ${className}`}
        >
            <FallbackIcon size={fallbackSize} />
        </div>
    );
}

