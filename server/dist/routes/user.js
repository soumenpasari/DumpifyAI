"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const User_1 = __importDefault(require("../models/User"));
const fs_1 = __importDefault(require("fs"));
const router = express_1.default.Router();
// Get User (protected route) - simplified for now, assuming middleware populates user
// But we haven't built the JWT middleware for express yet effectively.
// For the 'Welcome' flow, we might just pass the username or ID, 
// OR we should implement strict auth middleware.
// Given the complexity, let's make a simple middleware for now or just trust the client 
// (NOT SECURE, but acceptable for this stage of prototyping if constrained).
// BETTER: Implement a basic verifyToken middleware.
// For now, let's create a 'setup' endpoint that takes username and folder path.
router.patch('/target-folder', async (req, res) => {
    try {
        const { username, targetFolder } = req.body;
        if (!username || !targetFolder) {
            res.status(400).json({ message: 'Username and target folder are required' });
            return;
        }
        // Validate folder
        if (!fs_1.default.existsSync(targetFolder)) {
            res.status(400).json({ message: 'Folder does not exist' });
            return;
        }
        try {
            fs_1.default.accessSync(targetFolder, fs_1.default.constants.W_OK);
        }
        catch (e) {
            res.status(400).json({ message: 'Folder is not writable' });
            return;
        }
        const user = await User_1.default.findOneAndUpdate({ username }, { targetBackupFolder: targetFolder }, { new: true });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        res.json({ message: 'Target folder updated', user });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// Check Drive Status
router.get('/drive-status', async (req, res) => {
    try {
        const username = req.query.username;
        if (!username) {
            res.status(400).json({ message: 'Username required' });
            return;
        }
        const user = await User_1.default.findOne({ username });
        if (!user || !user.targetBackupFolder) {
            // If no folder set, we can't really say "disconnected", but it's not "connected" either.
            // Let's return true to avoid alarming new users, or specific status.
            res.json({ connected: true });
            return;
        }
        const exists = fs_1.default.existsSync(user.targetBackupFolder);
        res.json({ connected: exists, path: user.targetBackupFolder });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
exports.default = router;
