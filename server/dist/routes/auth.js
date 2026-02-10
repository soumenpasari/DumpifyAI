"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const User_1 = __importDefault(require("../models/User"));
const router = express_1.default.Router();
// Register
router.post('/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            res.status(400).json({ message: 'Username and password are required' });
            return;
        }
        const existingUser = await User_1.default.findOne({ username });
        if (existingUser) {
            res.status(400).json({ message: 'Username already exists' });
            return;
        }
        const user = new User_1.default({ username, password });
        await user.save();
        res.status(201).json({ message: 'User registered successfully', userId: user._id });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// Login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User_1.default.findOne({ username });
        if (!user || !(await user.comparePassword(password))) {
            res.status(401).json({ message: 'Invalid credentials' });
            return;
        }
        // In a real app with NextAuth, we might just return the user object
        // NextAuth will handle the session/JWT on the client side based on this response.
        // We can also issue a JWT here if we want custom auth.
        // For now, let's just return success.
        res.json({
            message: "Login successful",
            user: {
                id: user._id,
                username: user.username,
                targetBackupFolder: user.targetBackupFolder
            }
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// Update Password
router.put('/password', async (req, res) => {
    try {
        const { newPassword, username } = req.body;
        // Allow passing username via query if not in body
        const targetUsername = username || req.query.username;
        if (!targetUsername || !newPassword) {
            res.status(400).json({ message: 'Username and new password are required' });
            return;
        }
        const user = await User_1.default.findOne({ username: targetUsername });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        user.password = newPassword;
        await user.save();
        res.json({ message: 'Password updated successfully' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
exports.default = router;
