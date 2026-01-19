import mongoose, { Schema, Document } from 'mongoose';

export interface IFaceGroup extends Document {
    userId: mongoose.Types.ObjectId;
    name: string; // "Person 1", "Person 2"
    meanDescriptor: number[];
    faceCount: number;
    thumbnailMediaId?: mongoose.Types.ObjectId; // Cover photo
    externalId?: string; // UUID from Python service
    avatar?: string;
}

const FaceGroupSchema: Schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    externalId: { type: String },
    meanDescriptor: { type: [Number], required: true },
    faceCount: { type: Number, default: 0 },
    thumbnailMediaId: { type: Schema.Types.ObjectId, ref: 'MediaFile' },
    avatar: { type: String } // Path to cropped face image
}, { timestamps: true });

export default mongoose.model<IFaceGroup>('FaceGroup', FaceGroupSchema);
