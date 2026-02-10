"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const albumSchema = new mongoose_1.default.Schema({
    userId: { type: mongoose_1.default.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    description: { type: String },
    coverMediaId: { type: mongoose_1.default.Schema.Types.ObjectId, ref: 'MediaFile' },
}, { timestamps: true });
// Index for faster queries by user
albumSchema.index({ userId: 1 });
exports.default = mongoose_1.default.model('Album', albumSchema);
