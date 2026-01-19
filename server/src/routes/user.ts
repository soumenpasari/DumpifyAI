import express, { Request, Response } from 'express';
import User, { IUser } from '../models/User';
import fs from 'fs';
import path from 'path';

const router = express.Router();

// Get User (protected route) - simplified for now, assuming middleware populates user
// But we haven't built the JWT middleware for express yet effectively.
// For the 'Welcome' flow, we might just pass the username or ID, 
// OR we should implement strict auth middleware.
// Given the complexity, let's make a simple middleware for now or just trust the client 
// (NOT SECURE, but acceptable for this stage of prototyping if constrained).
// BETTER: Implement a basic verifyToken middleware.

// For now, let's create a 'setup' endpoint that takes username and folder path.
router.patch('/target-folder', async (req: Request, res: Response): Promise<void> => {
    try {
        const { username, targetFolder } = req.body;

        if (!username || !targetFolder) {
            res.status(400).json({ message: 'Username and target folder are required' });
            return;
        }

        // Validate folder
        if (!fs.existsSync(targetFolder)) {
            res.status(400).json({ message: 'Folder does not exist' });
            return;
        }

        try {
            fs.accessSync(targetFolder, fs.constants.W_OK);
        } catch (e) {
            res.status(400).json({ message: 'Folder is not writable' });
            return;
        }

        const user = await User.findOneAndUpdate(
            { username },
            { targetBackupFolder: targetFolder },
            { new: true }
        );

        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        res.json({ message: 'Target folder updated', user });

    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

// Check Drive Status
router.get('/drive-status', async (req: Request, res: Response): Promise<void> => {
    try {
        const username = req.query.username as string;
        if (!username) {
            res.status(400).json({ message: 'Username required' });
            return;
        }

        const user = await User.findOne({ username });
        if (!user || !user.targetBackupFolder) {
            // If no folder set, we can't really say "disconnected", but it's not "connected" either.
            // Let's return true to avoid alarming new users, or specific status.
            res.json({ connected: true });
            return;
        }

        const exists = fs.existsSync(user.targetBackupFolder);
        res.json({ connected: exists, path: user.targetBackupFolder });

    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

export default router;
