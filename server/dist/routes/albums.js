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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const Album_1 = __importDefault(require("../models/Album"));
const MediaFile_1 = __importDefault(require("../models/MediaFile"));
const User_1 = __importDefault(require("../models/User"));
const router = express_1.default.Router();
// Middleware
const checkUser = async (req, res, next) => {
    const username = req.query.username || req.body.username;
    if (!username) {
        res.status(401).json({ message: 'Username required (query param)' });
        return;
    }
    const user = await User_1.default.findOne({ username });
    if (!user) {
        res.status(404).json({ message: 'User not found' });
        return;
    }
    req.user = user;
    next();
};
// GET / - List Albums
router.get('/', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const albums = await Album_1.default.find({ userId: user._id }).sort({ createdAt: -1 });
        // Calculate counts for each album
        // This might be expensive for many albums, optimization: aggregate or store counts in Album model
        const results = await Promise.all(albums.map(async (album) => {
            const stats = await MediaFile_1.default.aggregate([
                { $match: { userId: user._id, albumIds: album._id, isDeleted: { $ne: true } } },
                {
                    $group: {
                        _id: null,
                        images: { $sum: { $cond: [{ $eq: ["$fileType", "image"] }, 1, 0] } },
                        videos: { $sum: { $cond: [{ $eq: ["$fileType", "video"] }, 1, 0] } },
                        documents: { $sum: { $cond: [{ $eq: ["$fileType", "document"] }, 1, 0] } },
                        total: { $sum: 1 }
                    }
                }
            ]);
            // Get cover image if specified, else pick first image/video
            let coverMediaId = album.coverMediaId;
            let coverType = 'image'; // Default to image if we don't know, but we will check
            if (coverMediaId) {
                const cover = await MediaFile_1.default.findById(coverMediaId);
                if (cover) {
                    coverType = cover.fileType;
                }
            }
            else {
                const first = await MediaFile_1.default.findOne({ userId: user._id, albumIds: album._id, isDeleted: { $ne: true }, fileType: { $in: ['image', 'video'] } }).sort({ backedUpAt: -1 });
                if (first) {
                    coverMediaId = first._id;
                    coverType = first.fileType;
                }
            }
            return {
                ...album.toObject(),
                stats: stats[0] || { images: 0, videos: 0, documents: 0, total: 0 },
                coverMediaId,
                coverType
            };
        }));
        res.json(results);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST / - Create Album
router.post('/', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const { name, description } = req.body;
        if (!name) {
            res.status(400).json({ message: 'Name is required' });
            return;
        }
        const album = await Album_1.default.create({
            userId: user._id,
            name,
            description
        });
        res.status(201).json(album);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /:id - Get Album Details
router.get('/:id', checkUser, async (req, res) => {
    try {
        const album = await Album_1.default.findById(req.params.id);
        if (!album) {
            res.status(404).json({ message: 'Album not found' });
            return;
        }
        res.json(album);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /:id/files - Get Files in Album
router.get('/:id/files', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 30;
        const skip = (page - 1) * limit;
        const query = {
            userId: user._id,
            albumIds: req.params.id,
            isDeleted: { $ne: true }
        };
        const total = await MediaFile_1.default.countDocuments(query);
        const files = await MediaFile_1.default.find(query)
            .sort({ backedUpAt: -1 }) // Sort by date added? or date taken?
            .skip(skip)
            .limit(limit)
            .populate('faceGroupIds', 'name avatar');
        res.json({
            data: files,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST /:id/add - Add Files
router.post('/:id/add', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const { mediaIds } = req.body; // Array of IDs
        if (!Array.isArray(mediaIds)) {
            res.status(400).json({ message: 'mediaIds must be an array' });
            return;
        }
        await MediaFile_1.default.updateMany({ _id: { $in: mediaIds }, userId: user._id }, { $addToSet: { albumIds: req.params.id } });
        // Update cover if none exists
        const album = await Album_1.default.findById(req.params.id);
        if (album && !album.coverMediaId && mediaIds.length > 0) {
            album.coverMediaId = mediaIds[0];
            await album.save();
        }
        res.json({ message: `Added ${mediaIds.length} files to album.` });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST /:id/remove - Remove Files
router.post('/:id/remove', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const { mediaIds } = req.body;
        if (!Array.isArray(mediaIds)) {
            res.status(400).json({ message: 'mediaIds must be an array' });
            return;
        }
        await MediaFile_1.default.updateMany({ _id: { $in: mediaIds }, userId: user._id }, { $pull: { albumIds: req.params.id } });
        res.json({ message: `Removed ${mediaIds.length} files from album.` });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// DELETE /:id - Delete Album
router.delete('/:id', checkUser, async (req, res) => {
    try {
        const user = req.user;
        // 1. Unlink files
        await MediaFile_1.default.updateMany({ albumIds: req.params.id, userId: user._id }, { $pull: { albumIds: req.params.id } });
        // 2. Delete Album
        await Album_1.default.deleteOne({ _id: req.params.id, userId: user._id });
        res.json({ message: 'Album deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST /:id/refresh-cover - Update Album Cover to Latest
router.post('/:id/refresh-cover', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const album = await Album_1.default.findById(req.params.id);
        if (!album) {
            res.status(404).json({ message: 'Album not found' });
            return;
        }
        // Find latest media
        const latestMedia = await MediaFile_1.default.findOne({
            userId: user._id,
            albumIds: album._id,
            isDeleted: { $ne: true },
            fileType: { $in: ['image', 'video'] }
        }).sort({ createdAt: -1 }); // Using createdAt for "latest added" logic, or backedUpAt
        if (latestMedia) {
            album.coverMediaId = latestMedia._id;
            await album.save();
            res.json({ message: 'Cover updated', coverMediaId: latestMedia._id });
        }
        else {
            // If no media, maybe clear cover?
            res.json({ message: 'No media found to set as cover' });
        }
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST /:id/export - Export Album files to local path (Streaming)
router.post('/:id/export', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const { targetPath } = req.body;
        if (!targetPath) {
            res.status(400).json({ message: 'Target path is required' });
            return;
        }
        const album = await Album_1.default.findById(req.params.id);
        if (!album) {
            res.status(404).json({ message: 'Album not found' });
            return;
        }
        // Create export directory
        const exportDir = path.join(targetPath, album.name.replace(/[^a-z0-9]/gi, '_').trim()); // Sanitize name
        if (!fs.existsSync(exportDir)) {
            fs.mkdirSync(exportDir, { recursive: true });
        }
        // Get all files
        const mediaFiles = await MediaFile_1.default.find({
            userId: user._id,
            albumIds: album._id,
            isDeleted: { $ne: true }
        });
        // Set Headers for Streaming
        res.setHeader('Content-Type', 'text/plain');
        res.setHeader('Transfer-Encoding', 'chunked');
        // Initial Progress
        res.write(JSON.stringify({ type: 'start', total: mediaFiles.length }) + '\n');
        let successCount = 0;
        let errorCount = 0;
        for (let i = 0; i < mediaFiles.length; i++) {
            const file = mediaFiles[i];
            const destPath = path.join(exportDir, file.originalName);
            try {
                // Copy file
                if (fs.existsSync(file.storedPath)) {
                    fs.copyFileSync(file.storedPath, destPath);
                    successCount++;
                    res.write(JSON.stringify({
                        type: 'progress',
                        current: i + 1,
                        total: mediaFiles.length,
                        filename: file.originalName
                    }) + '\n');
                }
                else {
                    errorCount++;
                    // Optional: Report error for specific file
                    res.write(JSON.stringify({
                        type: 'error',
                        filename: file.originalName,
                        message: 'Source file not found'
                    }) + '\n');
                }
            }
            catch (err) {
                errorCount++;
                res.write(JSON.stringify({
                    type: 'error',
                    filename: file.originalName,
                    message: err.message
                }) + '\n');
            }
        }
        // Final message
        res.write(JSON.stringify({
            type: 'complete',
            successCount,
            errorCount,
            path: exportDir
        }) + '\n');
        res.end();
    }
    catch (error) {
        // If header not sent, send 500
        if (!res.headersSent) {
            res.status(500).json({ message: 'Server error', error: error.message });
        }
        else {
            res.write(JSON.stringify({ type: 'fatal', message: error.message }) + '\n');
            res.end();
        }
    }
});
exports.default = router;
