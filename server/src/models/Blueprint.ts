import mongoose, { Schema, Document } from 'mongoose';

export interface IBlueprint extends Document {
    userId: mongoose.Types.ObjectId;
    name: string;
    sourceFolder: string;
    fileTypes: {
        images: string[];
        videos: string[];
        documents: string[];
    };
    targetFolder?: string;
    targetAlbumId?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const BlueprintSchema: Schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    sourceFolder: { type: String, required: true },
    targetFolder: { type: String, required: false },
    targetAlbumId: { type: Schema.Types.ObjectId, ref: 'Album', required: false },
    fileTypes: {
        images: { type: [String], default: [] },
        videos: { type: [String], default: [] },
        documents: { type: [String], default: [] },
    },
}, { timestamps: true });

export default mongoose.model<IBlueprint>('Blueprint', BlueprintSchema);
