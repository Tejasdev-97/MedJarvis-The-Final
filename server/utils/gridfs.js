import mongoose from "mongoose";

// ============================================================
// GRIDFS BUCKET UTILITY — EXTERNAL MEDICAL RECORDS
//
// Reuses the established MongoDB/Mongoose connection.
// Provides a singleton instance of GridFSBucket named
// "externalRecordsBucket".
//
// Bucket collections in MongoDB:
//   - externalRecordsBucket.files
//   - externalRecordsBucket.chunks
// ============================================================

let gridFsBucket = null;

export function getGridFSBucket() {
    if (!mongoose.connection || !mongoose.connection.db) {
        throw new Error(
            "MongoDB connection not established. Ensure connectDB() has resolved before accessing GridFS."
        );
    }

    if (!gridFsBucket) {
        gridFsBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
            bucketName: "externalRecordsBucket",
        });
    }

    return gridFsBucket;
}

export default getGridFSBucket;

