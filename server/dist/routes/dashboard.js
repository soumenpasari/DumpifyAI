"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const MediaFile_1 = __importDefault(require("../models/MediaFile"));
const User_1 = __importDefault(require("../models/User"));
const router = express_1.default.Router();
// Middleware to check user (basic) - ideally this should be a real middleware
const checkUser = async (req, res, next) => {
    const username = req.query.username;
    if (!username) {
        res.status(400).json({ message: 'Username required' });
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
const getDateFilter = (range, defaultDays) => {
    let days = defaultDays;
    if (range) {
        if (range === 'lifetime')
            days = 'lifetime';
        else
            days = parseInt(range);
    }
    if (days === 'lifetime')
        return null;
    const date = new Date();
    date.setDate(date.getDate() - days);
    return { $gte: date };
};
// GET /stats
router.get('/stats', checkUser, async (req, res) => {
    try {
        const user = req.user;
        // Aggregation for counts and sizes by type
        const stats = await MediaFile_1.default.aggregate([
            { $match: { userId: user._id, isDeleted: { $ne: true } } },
            {
                $group: {
                    _id: "$fileType",
                    count: { $sum: 1 },
                    totalSize: { $sum: "$fileSize" }
                }
            }
        ]);
        const formatted = {
            image: { count: 0, size: 0 },
            video: { count: 0, size: 0 },
            document: { count: 0, size: 0 }
        };
        stats.forEach((s) => {
            if (formatted[s._id]) {
                formatted[s._id] = { count: s.count, size: s.totalSize };
            }
        });
        res.json(formatted);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /recent
router.get('/recent', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const recentFiles = await MediaFile_1.default.find({ userId: user._id, isDeleted: { $ne: true } })
            .sort({ backedUpAt: -1 })
            .limit(12)
            .populate('faceGroupIds', 'name avatar');
        // Map to simpler object if needed or just return
        res.json(recentFiles);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /chart-data (Monthly uploads)
router.get('/chart-data', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
        const data = await MediaFile_1.default.aggregate([
            {
                $match: {
                    userId: user._id,
                    isDeleted: { $ne: true },
                    backedUpAt: { $gte: sixMonthsAgo }
                }
            },
            {
                $group: {
                    _id: {
                        month: { $month: "$backedUpAt" },
                        year: { $year: "$backedUpAt" },
                        type: "$fileType"
                    },
                    count: { $sum: 1 }
                }
            },
            { $sort: { "_id.year": 1, "_id.month": 1 } }
        ]);
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const resultMap = new Map();
        data.forEach((item) => {
            const key = `${monthNames[item._id.month - 1]} ${item._id.year}`;
            if (!resultMap.has(key)) {
                resultMap.set(key, { name: key, image: 0, video: 0, document: 0 });
            }
            const entry = resultMap.get(key);
            entry[item._id.type] = item.count;
        });
        res.json(Array.from(resultMap.values()));
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /charts/distribution (Pie Chart - Shares)
router.get('/charts/distribution', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const range = req.query.range;
        const match = { userId: user._id, isDeleted: { $ne: true } };
        const dateFilter = getDateFilter(range, 'lifetime');
        if (dateFilter)
            match.backedUpAt = dateFilter;
        const stats = await MediaFile_1.default.aggregate([
            { $match: match },
            { $group: { _id: "$fileType", value: { $sum: 1 } } }
        ]);
        // Format for Recharts Pie: [{ name: 'image', value: 10 }, ...]
        const formatted = stats.map(s => ({
            name: s._id.charAt(0).toUpperCase() + s._id.slice(1), // Capitalize
            value: s.value,
            type: s._id // Keep raw type for colors
        }));
        res.json(formatted);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /charts/history (Spline Chart - Daily/Weekly Uploads)
router.get('/charts/history', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const range = req.query.range;
        const match = { userId: user._id, isDeleted: { $ne: true } };
        const dateFilter = getDateFilter(range, 30); // Default 30 days
        if (dateFilter)
            match.backedUpAt = dateFilter;
        const data = await MediaFile_1.default.aggregate([
            { $match: match },
            {
                $group: {
                    _id: {
                        date: { $dateToString: { format: "%Y-%m-%d", date: "$backedUpAt" } },
                        type: "$fileType"
                    },
                    count: { $sum: 1 }
                }
            },
            { $sort: { "_id.date": 1 } }
        ]);
        // Transform: [{ date: '2023-01-01', image: 5, video: 2 }, ...]
        const resultMap = new Map();
        data.forEach((item) => {
            const date = item._id.date;
            if (!resultMap.has(date)) {
                resultMap.set(date, { date, image: 0, video: 0, document: 0 });
            }
            resultMap.get(date)[item._id.type] = item.count;
        });
        res.json(Array.from(resultMap.values()));
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /charts/ratings (Scatter Plot - Quality over Time)
router.get('/charts/ratings', checkUser, async (req, res) => {
    try {
        const user = req.user;
        const range = req.query.range;
        const query = {
            userId: user._id,
            rating: { $gt: 0 },
            isDeleted: { $ne: true }
        };
        const dateFilter = getDateFilter(range, 30); // Default 30 days
        if (dateFilter)
            query.backedUpAt = dateFilter;
        // Limit to reasonable amount to not crash frontend chart
        const data = await MediaFile_1.default.find(query)
            .select('backedUpAt rating fileType originalName fileSize')
            .sort({ backedUpAt: 1 })
            .limit(500); // Increased limit as filters might return more relevant data
        const formatted = data.map(item => ({
            x: item.backedUpAt.getTime(), // Timestamp for X-Axis
            y: item.rating, // Rating for Y-Axis
            z: item.fileSize, // Size for Bubble Size (Z-Axis)
            type: item.fileType, // Color
            name: item.originalName // Tooltip
        }));
        res.json(formatted);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /top-rated
router.get('/top-rated', checkUser, async (req, res) => {
    try {
        const user = req.user;
        // Get top 5 sorted by rating (desc) then recent (desc)
        const best = await MediaFile_1.default.find({
            userId: user._id,
            rating: { $gt: 0 }, // Only rated files
            isDeleted: { $ne: true }
        })
            .sort({ rating: -1, backedUpAt: -1 })
            .limit(5)
            .populate('faceGroupIds', 'name avatar');
        // Get worst 5 sorted by rating (asc) then recent (desc)
        const worst = await MediaFile_1.default.find({
            userId: user._id,
            rating: { $gt: 0 },
            isDeleted: { $ne: true }
        })
            .sort({ rating: 1, backedUpAt: -1 })
            .limit(5)
            .populate('faceGroupIds', 'name avatar');
        res.json({ best, worst });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
exports.default = router;
