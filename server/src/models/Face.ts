import mongoose, { Schema, Document } from 'mongoose';

export interface IFace extends Document {
    userId: mongoose.Types.ObjectId;
    mediaFileId: mongoose.Types.ObjectId;
    descriptor: number[];
    createdAt: Date;
}

const FaceSchema: Schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mediaFileId: { type: Schema.Types.ObjectId, ref: 'MediaFile', required: true, index: true },
    descriptor: { type: [Number], required: true },
}, { timestamps: true });

export default mongoose.model<IFace>('Face', FaceSchema);
