import mongoose from 'mongoose';

const albumSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    description: { type: String },
    coverMediaId: { type: mongoose.Schema.Types.ObjectId, ref: 'MediaFile' },
}, { timestamps: true });

// Index for faster queries by user
albumSchema.index({ userId: 1 });

export default mongoose.model('Album', albumSchema);
