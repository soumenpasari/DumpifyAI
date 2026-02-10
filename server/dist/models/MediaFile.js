"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const MediaFileSchema = new mongoose_1.Schema({
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    blueprintId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Blueprint', index: true },
    originalName: { type: String, required: true },
    storedPath: { type: String, required: true },
    fileType: { type: String, enum: ['image', 'video', 'document'], required: true, index: true },
    fileExtension: { type: String },
    fileSize: { type: Number },
    mimeType: { type: String },
    thumbnailPath: { type: String },
    rating: { type: Number, default: 0, index: true },
    aiCategories: { type: [String], default: [] },
    faceGroupIds: { type: [mongoose_1.Schema.Types.ObjectId], ref: 'FaceGroup', default: [], index: true },
    albumIds: { type: [mongoose_1.Schema.Types.ObjectId], ref: 'Album', default: [], index: true },
    metadata: {
        width: Number,
        height: Number,
        duration: Number,
    },
    isDeleted: { type: Boolean, default: false, index: true },
    createdAt: { type: Date, index: true },
    backedUpAt: { type: Date, default: Date.now },
}, { timestamps: { createdAt: 'backedUpAt', updatedAt: false } }); // Use backedUpAt as the timestamp for DB insertion
exports.default = mongoose_1.default.model('MediaFile', MediaFileSchema);
