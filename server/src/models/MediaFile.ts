import mongoose, { Schema, Document } from 'mongoose';

export interface IMediaFile extends Document {
    userId: mongoose.Types.ObjectId;
    blueprintId?: mongoose.Types.ObjectId;
    originalName: string;
    storedPath: string; // Absolute path on disk
    fileType: 'image' | 'video' | 'document';
    fileExtension: string;
    fileSize: number;
    mimeType: string;
    thumbnailPath?: string;
    rating: number;
    aiCategories: string[];
    faceGroupIds?: mongoose.Types.ObjectId[]; // People in this photo
    albumIds?: mongoose.Types.ObjectId[]; // Added for Albums
    metadata: {
        width?: number;
        height?: number;
        duration?: number;
    };
    isDeleted: boolean; // Virtual deletion flag for missing files
    createdAt: Date; // File creation date (from OS/Exif)
    backedUpAt: Date; // Database insertion date
}

const MediaFileSchema: Schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    blueprintId: { type: Schema.Types.ObjectId, ref: 'Blueprint', index: true },
    originalName: { type: String, required: true },
    storedPath: { type: String, required: true },
    fileType: { type: String, enum: ['image', 'video', 'document'], required: true, index: true },
    fileExtension: { type: String },
    fileSize: { type: Number },
    mimeType: { type: String },
    thumbnailPath: { type: String },
    rating: { type: Number, default: 0, index: true },
    aiCategories: { type: [String], default: [] },
    faceGroupIds: { type: [Schema.Types.ObjectId], ref: 'FaceGroup', default: [], index: true },
    albumIds: { type: [Schema.Types.ObjectId], ref: 'Album', default: [], index: true },
    metadata: {
        width: Number,
        height: Number,
        duration: Number,
    },
    isDeleted: { type: Boolean, default: false, index: true },
    createdAt: { type: Date, index: true },
    backedUpAt: { type: Date, default: Date.now },
}, { timestamps: { createdAt: 'backedUpAt', updatedAt: false } }); // Use backedUpAt as the timestamp for DB insertion

export default mongoose.model<IMediaFile>('MediaFile', MediaFileSchema);
