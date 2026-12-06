import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.js?url";

// Set worker source for pdfjs-dist
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

/**
 * Generates an image thumbnail Blob from the first page of a PDF File.
 *
 * @param {File|Blob} file - The uploaded PDF file
 * @param {number} targetWidth - Width of the thumbnail in pixels (default 360)
 * @returns {Promise<Blob|null>}
 */
export async function generatePdfThumbnailBlob(file, targetWidth = 360) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(1);

        const unscaledViewport = page.getViewport({ scale: 1 });
        const scale = targetWidth / unscaledViewport.width;
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const context = canvas.getContext("2d");

        await page.render({
            canvasContext: context,
            viewport,
        }).promise;

        return new Promise((resolve) => {
            canvas.toBlob(
                (blob) => resolve(blob),
                "image/jpeg",
                0.85
            );
        });
    } catch (err) {
        console.warn("Client PDF thumbnail rendering skipped:", err.message);
        return null;
    }
}

