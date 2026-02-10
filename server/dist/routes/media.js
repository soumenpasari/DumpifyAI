"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const MediaFile_1 = __importDefault(require("../models/MediaFile"));
const User_1 = __importDefault(require("../models/User"));
const FaceGroup_1 = __importDefault(require("../models/FaceGroup")); // Added
const pythonService_1 = __importDefault(require("../services/ai/pythonService")); // Added
const fs_1 = __importDefault(require("fs"));
const sharp_1 = __importDefault(require("sharp"));
const router = express_1.default.Router();
// Middleware (Same basic one as Dashboard - should be centralized)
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
// GET / - List Media
router.get('/', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 30;
        const skip = (page - 1) * limit;
        const filters = { userId: user._id };
        // Type Filter
        if (req.query.type && req.query.type !== 'all') {
            filters.fileType = req.query.type;
        }
        // Search Filter
        if (req.query.search) {
            filters.originalName = { $regex: req.query.search, $options: 'i' };
        }
        // Date Filters (createdAt)
        const year = req.query.year ? parseInt(req.query.year) : null;
        const month = req.query.month ? parseInt(req.query.month) : null; // 1-12
        const dateStr = req.query.date; // YYYY-MM-DD
        if (dateStr) {
            // Specific Date
            const start = new Date(dateStr);
            start.setHours(0, 0, 0, 0);
            const end = new Date(dateStr);
            end.setHours(23, 59, 59, 999);
            filters.createdAt = { $gte: start, $lte: end };
        }
        else if (year) {
            if (month) {
                // Specific Month in Year
                const start = new Date(year, month - 1, 1);
                const end = new Date(year, month, 0, 23, 59, 59, 999);
                filters.createdAt = { $gte: start, $lte: end };
            }
            else {
                // Full Year
                const start = new Date(year, 0, 1);
                const end = new Date(year, 11, 31, 23, 59, 59, 999);
                filters.createdAt = { $gte: start, $lte: end };
            }
        }
        // Rating Filter (Existing)
        if (req.query.rating && req.query.rating !== 'all') {
            filters.rating = parseInt(req.query.rating);
        }
        // Face Group Filter
        if (req.query.faceGroupId) {
            filters.faceGroupIds = req.query.faceGroupId;
        }
        // Scene Filter
        if (req.query.scene) {
            filters.aiCategories = req.query.scene;
        }
        // Default: Hide deleted files
        filters.isDeleted = { $ne: true };
        console.log('GET /media Query:', req.query);
        console.log('GET /media Filters:', JSON.stringify(filters, null, 2));
        const total = await MediaFile_1.default.countDocuments(filters);
        const files = await MediaFile_1.default.find(filters)
            .sort({ backedUpAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('faceGroupIds', 'name avatar');
        res.json({
            data: files,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST /cleanup - Check for missing files
router.post('/cleanup', checkUser, async (req, res) => {
    try {
        const user = req.user;
        if (!user.targetBackupFolder || !fs_1.default.existsSync(user.targetBackupFolder)) {
            res.status(400).json({ message: 'Target drive not connected or configured.' });
            return;
        }
        console.log(`[Cleanup] Starting cleanup for ${user.username}...`);
        // Fetch ALL files to check deletion AND restoration
        const files = await MediaFile_1.default.find({ userId: user._id }).select('_id storedPath isDeleted');
        const missingIds = [];
        const restoredIds = [];
        for (const file of files) {
            const exists = fs_1.default.existsSync(file.storedPath);
            if (exists && file.isDeleted) {
                // Restore re-appearing files
                restoredIds.push(file._id);
            }
            else if (!exists && !file.isDeleted) {
                // Delete missing files
                missingIds.push(file._id);
            }
        }
        if (restoredIds.length > 0) {
            await MediaFile_1.default.updateMany({ _id: { $in: restoredIds } }, { $set: { isDeleted: false } });
        }
        if (missingIds.length > 0) {
            await MediaFile_1.default.updateMany({ _id: { $in: missingIds } }, { $set: { isDeleted: true } });
        }
        const msg = `Sync complete. ${missingIds.length} hidden, ${restoredIds.length} restored.`;
        console.log(`[Cleanup] ${msg}`);
        res.json({
            message: msg,
            deletedCount: missingIds.length,
            restoredCount: restoredIds.length
        });
    }
    catch (error) {
        console.error('Cleanup error:', error);
        res.status(500).json({ message: 'Server error during cleanup', error });
    }
});
// ... (GET /scenes) ...
// ... (GET /faces) ...
// POST /faces/scan - Trigger Complete Gallery Scan (Python AI)
// ...
// GET /scenes - List Detected Scenes
router.get('/scenes', checkUser, async (req, res) => {
    try {
        const user = req.user;
        // Aggregate on aiCategories array
        const scenes = await MediaFile_1.default.aggregate([
            { $match: { userId: user._id, aiCategories: { $exists: true, $ne: [] } } },
            { $unwind: "$aiCategories" },
            {
                $group: {
                    _id: "$aiCategories",
                    count: { $sum: 1 },
                    thumbnail: { $first: "$_id" }
                }
            },
            { $sort: { count: -1 } }
        ]);
        res.json(scenes);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /faces - List Detected Face Groups
router.get('/faces', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 18;
        const search = req.query.search || '';
        const skip = (page - 1) * limit;
        const query = { userId: user._id };
        if (search) {
            query.name = { $regex: search, $options: 'i' };
        }
        // Fetch groups from FaceGroup collection (Real AI)
        const [groups, total] = await Promise.all([
            FaceGroup_1.default.find(query)
                .sort({ faceCount: -1 })
                .skip(skip)
                .limit(limit),
            FaceGroup_1.default.countDocuments(query)
        ]);
        // Map to expected format
        const items = groups.map(g => ({
            _id: g._id,
            name: g.name,
            count: g.faceCount,
            thumbnail: g.thumbnailMediaId,
            externalId: g.externalId,
            avatar: g.avatar
        }));
        res.json({
            items,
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
// POST /faces/scan - Trigger Complete Gallery Scan (Python AI)
router.post('/faces/scan', checkUser, async (req, res) => {
    try {
        const user = req.user;
        console.log(`[AI Scan] Triggering gallery scan for ${user.username}...`);
        // Check if Python service is alive
        const isAlive = await pythonService_1.default.checkHealth();
        if (!isAlive) {
            res.status(503).json({ message: 'AI Service is unavailable. Please make sure the Python microservice is running.' });
            return;
        }
        const stats = await pythonService_1.default.scanGallery(user._id.toString());
        res.json({ message: `Scan complete. Found ${stats.people} people and ${stats.scenes} scenes.`, stats });
    }
    catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error', error });
    }
});
// DELETE /faces/all - Wipe Face Data
router.delete('/faces/all', checkUser, async (req, res) => {
    try {
        const user = req.user;
        await FaceGroup_1.default.deleteMany({ userId: user._id });
        await MediaFile_1.default.updateMany({ userId: user._id }, {
            $unset: { faceGroupId: 1 },
            $set: { aiCategories: [], faceGroupIds: [] }
        });
        res.json({ message: 'All AI data wiped.' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// PUT /faces/:id - Rename Face Group
router.put('/faces/:id', checkUser, async (req, res) => {
    try {
        const { newName } = req.body;
        const groupId = req.params.id;
        const user = req.user;
        if (!newName) {
            res.status(400).json({ message: 'New name is required' });
            return;
        }
        // Update the FaceGroup name
        const group = await FaceGroup_1.default.findOneAndUpdate({ _id: groupId, userId: user._id }, { name: newName }, { new: true });
        if (!group) {
            res.status(404).json({ message: 'Face group not found' });
            return;
        }
        res.json({ message: 'Face group renamed', group });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /:id/file - Serve Content
router.get('/:id/file', async (req, res) => {
    try {
        const file = await MediaFile_1.default.findById(req.params.id);
        if (!file) {
            res.status(404).json({ message: 'File not found' });
            return;
        }
        const username = req.query.username;
        console.log(`[Media Serve] Request for file ${file._id} (${file.originalName}) by user '${username}'`);
        if (!username) {
            console.log('[Media Serve] Missing username');
            res.status(401).send('Unauthorized');
            return;
        }
        if (!fs_1.default.existsSync(file.storedPath)) {
            console.error(`[Media Serve] File missing on disk: ${file.storedPath}`);
            res.status(404).send('File missing on disk');
            return;
        }
        // Differentiate caching based on file type
        const isVideo = file.fileType === 'video';
        if (isVideo) {
            // VIDEO STREAMING LOGIC
            const stat = fs_1.default.statSync(file.storedPath);
            const fileSize = stat.size;
            const range = req.headers.range;
            const contentType = file.mimeType || 'video/mp4';
            if (range) {
                const parts = range.replace(/bytes=/, "").split("-");
                const start = parseInt(parts[0], 10);
                const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
                // Chunk size cannot be larger than the file
                if (start >= fileSize) {
                    res.status(416).send('Requested range not satisfiable\n' + start + ' >= ' + fileSize);
                    return;
                }
                const chunksize = (end - start) + 1;
                const fileStream = fs_1.default.createReadStream(file.storedPath, { start, end });
                const head = {
                    'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                    'Accept-Ranges': 'bytes',
                    'Content-Length': chunksize,
                    'Content-Type': contentType,
                };
                res.writeHead(206, head);
                fileStream.pipe(res);
            }
            else {
                const head = {
                    'Content-Length': fileSize,
                    'Content-Type': contentType,
                    'Accept-Ranges': 'bytes', // Crucial for Chrome to know it CAN request ranges
                };
                res.writeHead(200, head);
                fs_1.default.createReadStream(file.storedPath).pipe(res);
            }
            return;
        }
        else {
            // IMAGE / OTHER LOGIC (Aggressive Caching)
            res.setHeader('Cache-Control', 'public, max-age=31557600, immutable');
            // Send the file
            res.sendFile(file.storedPath, {
                cacheControl: false,
                immutable: true
            }, (err) => {
                if (err) {
                    if (err.code !== 'ECONNABORTED' && err.syscall !== 'write') {
                        console.error('Error sending file:', err);
                    }
                    if (!res.headersSent) {
                        res.status(404).send('File not found or inaccessible');
                    }
                }
            });
        }
    }
    catch (error) {
        res.status(500).send('Server error');
    }
});
// GET /:id/thumbnail - Serve Thumbnail
router.get('/:id/thumbnail', async (req, res) => {
    try {
        const file = await MediaFile_1.default.findById(req.params.id);
        if (!file) {
            res.status(404).json({ message: 'File not found' });
            return;
        }
        const username = req.query.username;
        if (!username) {
            res.status(401).send('Unauthorized');
            return;
        }
        // 1. Prioritize On-the-fly generation for Images
        if (file.fileType === 'image' && fs_1.default.existsSync(file.storedPath)) {
            try {
                const image = (0, sharp_1.default)(file.storedPath);
                const buffer = await image
                    .rotate() // Auto-orient based on EXIF
                    .resize(300, 300, { fit: 'cover' })
                    .jpeg({ quality: 80, mozjpeg: true })
                    .toBuffer();
                res.type('image/jpeg');
                res.set('Cache-Control', 'public, max-age=86400, immutable');
                res.send(buffer);
                return;
            }
            catch (e) {
                console.error(`[Thumbnail] Generation failed for ${file._id}:`, e);
                // Fallthrough to other methods
            }
        }
        // 2. Serve pre-generated thumbnail if exists
        if (file.thumbnailPath && fs_1.default.existsSync(file.thumbnailPath)) {
            res.type('image/jpeg');
            res.set('Cache-Control', 'public, max-age=86400, immutable');
            fs_1.default.createReadStream(file.thumbnailPath).pipe(res);
            return;
        }
        // 3. Fallback: Serve original file
        if (fs_1.default.existsSync(file.storedPath)) {
            // For video, we can't easily fallback to original as thumb, so maybe just 404 or a placeholder?
            // But for now, let's try serving it if it's an image.
            if (file.fileType === 'image') {
                if (file.mimeType)
                    res.type(file.mimeType);
                fs_1.default.createReadStream(file.storedPath).pipe(res);
                return;
            }
        }
        res.status(404).send('Thumbnail not available');
    }
    catch (error) {
        res.status(500).send('Server error');
    }
});
// PATCH /:id/rating
// PATCH /:id/rating
router.patch('/:id/rating', checkUser, async (req, res) => {
    try {
        const { rating } = req.body;
        if (typeof rating !== 'number' || rating < 0 || rating > 5) {
            res.status(400).json({ message: 'Invalid rating' });
            return;
        }
        const file = await MediaFile_1.default.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { rating }, { new: true });
        if (!file) {
            res.status(404).json({ message: 'File not found' });
            return;
        }
        res.json(file);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// PATCH /:id/tags - Add AI Tags
router.patch('/:id/tags', checkUser, async (req, res) => {
    try {
        const { tags } = req.body;
        if (!Array.isArray(tags)) {
            res.status(400).json({ message: 'Tags must be an array' });
            return;
        }
        const file = await MediaFile_1.default.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { $addToSet: { aiCategories: { $each: tags } } }, { new: true });
        if (!file) {
            res.status(404).json({ message: 'File not found' });
            return;
        }
        res.json(file);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// PATCH /face-groups/:id - Update Face Group Name
router.patch('/face-groups/:id', checkUser, async (req, res) => {
    try {
        const { id } = req.params;
        const { name } = req.body;
        const user = req.user;
        if (!name) {
            res.status(400).json({ message: 'Name is required' });
            return;
        }
        const group = await FaceGroup_1.default.findOneAndUpdate({ _id: id, userId: user._id }, { name }, { new: true });
        if (!group) {
            res.status(404).json({ message: 'Face Group not found' });
            return;
        }
        res.json(group);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
exports.default = router;
