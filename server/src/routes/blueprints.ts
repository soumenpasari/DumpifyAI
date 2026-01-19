import express, { Request, Response } from 'express';
import Blueprint from '../models/Blueprint';
import MediaFile from '../models/MediaFile';
import User from '../models/User';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import ffmpeg from 'fluent-ffmpeg';
import { promisify } from 'util';

const router = express.Router();
const stat = promisify(fs.stat);
const copyFile = promisify(fs.copyFile);
const readdir = promisify(fs.readdir);

// --- Helpers ---
const ensureDir = (dirPath: string) => {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
};

// In-memory progress tracking
interface BackupStats {
    images: number;
    videos: number;
    documents: number;
    totalSize: number;
}
interface ProgressData {
    status: 'idle' | 'running' | 'completed' | 'error';
    processed: number;
    total: number;
    currentFile: string;
    stats: BackupStats;
    isCancelled?: boolean;
}

const backupProgress = new Map<string, ProgressData>();

// --- Routes ---

// GET /browse - List directories for file picker
router.get('/browse', async (req: Request, res: Response): Promise<void> => {
    try {
        const username = req.query.username as string;
        let browsePath = req.query.path as string;

        if (!username) {
            res.status(400).json({ message: 'Username required' });
            return;
        }
        // Basic auth check already done by checkUser if applied, but here we just check user exists
        const user = await User.findOne({ username });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        // Default to home dir if no path provided
        if (!browsePath) {
            browsePath = process.env.HOME || '/';
        }

        if (!fs.existsSync(browsePath)) {
            res.status(400).json({ message: 'Path does not exist' });
            return;
        }

        const items = fs.readdirSync(browsePath, { withFileTypes: true });
        const folders = items
            .filter(item => item.isDirectory() && !item.name.startsWith('.'))
            .map(item => item.name);

        res.json({
            currentPath: path.resolve(browsePath),
            parentPath: path.resolve(browsePath, '..'),
            folders
        });

    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

// GET / - List Blueprints
router.get('/', async (req: Request, res: Response): Promise<void> => {
    try {
        const username = req.query.username as string;
        if (!username) {
            res.status(400).json({ message: 'Username required' });
            return;
        }
        const user = await User.findOne({ username });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        const blueprints = await Blueprint.find({ userId: user._id }).sort({ createdAt: -1 });

        // Merge with in-memory progress
        const results = blueprints.map(bp => {
            const bpObj = bp.toObject();
            const progress = backupProgress.get(bp._id.toString());
            if (progress) {
                return { ...bpObj, status: progress.status, progress };
            }
            return bpObj;
        });

        res.json(results);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

// POST / - Create Blueprint
router.post('/', async (req: Request, res: Response): Promise<void> => {
    try {
        const { username, name, sourceFolder, fileTypes, targetFolder } = req.body;

        const user = await User.findOne({ username });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }

        // Validate Source Folder
        if (!fs.existsSync(sourceFolder)) {
            res.status(400).json({ message: 'Source folder does not exist' });
            return;
        }

        // Validate Target Folder if provided
        if (targetFolder && !fs.existsSync(targetFolder)) {
            res.status(400).json({ message: 'Target destination folder does not exist' });
            return;
        }

        const blueprint = new Blueprint({
            userId: user._id,
            name,
            sourceFolder,
            targetFolder,
            targetAlbumId: req.body.targetAlbumId,
            fileTypes
        });
        await blueprint.save();

        res.status(201).json(blueprint);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

// PUT /:id - Update Blueprint
router.put('/:id', async (req: Request, res: Response): Promise<void> => {
    try {
        const { name, sourceFolder, fileTypes, targetFolder } = req.body;
        const blueprintId = req.params.id;

        // Validate Source Folder if provided
        if (sourceFolder && !fs.existsSync(sourceFolder)) {
            res.status(400).json({ message: 'Source folder does not exist' });
            return;
        }

        // Validate Target Folder if provided
        if (targetFolder && !fs.existsSync(targetFolder)) {
            res.status(400).json({ message: 'Target destination folder does not exist' });
            return;
        }

        const updatedBlueprint = await Blueprint.findByIdAndUpdate(
            blueprintId,
            { name, sourceFolder, fileTypes, targetFolder, targetAlbumId: req.body.targetAlbumId },
            { new: true }
        );

        if (!updatedBlueprint) {
            res.status(404).json({ message: 'Blueprint not found' });
            return;
        }

        res.json(updatedBlueprint);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

// DELETE /:id - Delete Blueprint
router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
    try {
        const bpId = req.params.id;
        // Check if running
        if (backupProgress.get(bpId)?.status === 'running') {
            res.status(400).json({ message: 'Cannot delete running backup. Stop it first.' });
            return;
        }
        await Blueprint.findByIdAndDelete(bpId);
        backupProgress.delete(bpId); // Clear any progress data
        res.json({ message: 'Blueprint deleted' });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

// GET /:id/progress
router.get('/:id/progress', (req: Request, res: Response) => {
    const progress = backupProgress.get(req.params.id);
    if (!progress) {
        return res.json({ status: 'idle', processed: 0, total: 0 });
    }
    res.json(progress);
});

// POST /:id/cancel - Stop Backup
router.post('/:id/cancel', (req: Request, res: Response) => {
    const blueprintId = req.params.id;
    const progress = backupProgress.get(blueprintId);

    if (progress && progress.status === 'running') {
        progress.isCancelled = true; // Signal to stop
        res.json({ message: 'Cancellation requested' });
    } else {
        res.status(400).json({ message: 'Backup not running' });
    }
});

// POST /:id/execute - Start Backup
router.post('/:id/execute', async (req: Request, res: Response): Promise<void> => {
    const blueprintId = req.params.id;
    try {
        const blueprint = await Blueprint.findById(blueprintId).populate('userId');
        if (!blueprint) {
            res.status(404).json({ message: 'Blueprint not found' });
            return;
        }

        const user = blueprint.userId as any; // Populated

        // Determine Target Folder: Blueprint override > Global User Setting
        const targetRoot = (blueprint as any).targetFolder || user.targetBackupFolder;

        if (!targetRoot) {
            res.status(400).json({ message: 'Target backup folder not set' });
            return;
        }

        // Check if already running
        if (backupProgress.get(blueprintId)?.status === 'running') {
            res.status(400).json({ message: 'Backup already in progress' });
            return;
        }

        // Initialize Progress
        backupProgress.set(blueprintId, {
            status: 'running',
            processed: 0,
            total: 0,
            currentFile: '',
            stats: { images: 0, videos: 0, documents: 0, totalSize: 0 },
            isCancelled: false
        });

        // Start Async Job (Fire and Forget)
        runBackupJob(blueprint, targetRoot);

        res.json({ message: 'Backup started' });

    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});


// --- Backup Logic ---
// In-memory progress tracking
// --- Routes ---
// ... (Routes remain largely the same, I will only target the runBackupJob function and variable definition)

// [Note: I'll use separate tool calls if I can't catch all in one, but here I'm targeting the whole bottom part]

// --- Backup Logic ---
async function runBackupJob(blueprint: any, targetRoot: string) {
    const { sourceFolder, fileTypes, _id: blueprintId, userId, targetAlbumId } = blueprint;
    const bpIdStr = blueprintId.toString();

    try {
        // 1. Scan Files
        console.log(`Scanning ${sourceFolder}...`);
        const allExtensions = [
            ...(fileTypes.images || []),
            ...(fileTypes.videos || []),
            ...(fileTypes.documents || [])
        ].map(ext => ext.toLowerCase().replace('.', ''));

        const filesToProcess: string[] = [];
        let totalBytesToProcess = 0;

        async function scanDir(dir: string) {
            const items = await readdir(dir);
            for (const item of items) {
                const fullPath = path.join(dir, item);
                try {
                    const stats = await stat(fullPath);
                    if (stats.isDirectory()) {
                        await scanDir(fullPath);
                    } else if (stats.isFile()) {
                        const ext = path.extname(fullPath).toLowerCase().replace('.', '');
                        if (allExtensions.includes(ext)) {
                            filesToProcess.push(fullPath);
                            totalBytesToProcess += stats.size;
                        }
                    }
                } catch (e) {
                    console.error(`Error scanning ${fullPath}:`, e);
                }
            }
        }

        await scanDir(sourceFolder);

        // Update Total
        const progress = backupProgress.get(bpIdStr);
        if (progress) {
            progress.total = filesToProcess.length;
            // We can also store totalBytesToProcess if we want progress by size
        }

        console.log(`Found ${filesToProcess.length} files to backup.`);

        // 2. Process Each File
        for (const filePath of filesToProcess) {
            // Check Cancellation
            if (backupProgress.get(bpIdStr)?.isCancelled) {
                console.log(`Backup ${bpIdStr} cancelled.`);
                break; // Stop processing
            }

            try {
                const fileStats = await stat(filePath);
                const creationDate = fileStats.birthtime;
                const year = creationDate.getFullYear().toString();
                const month = (creationDate.getMonth() + 1).toString().padStart(2, '0');
                const filename = path.basename(filePath);

                // Determine Type
                const ext = path.extname(filename).toLowerCase().replace('.', '');
                let type: 'image' | 'video' | 'document' = 'document';
                let subfolder = 'documents';

                if (fileTypes.images.includes(ext)) {
                    type = 'image';
                    subfolder = 'images';
                } else if (fileTypes.videos.includes(ext)) {
                    type = 'video';
                    subfolder = 'videos';
                }

                // Target: /Year/Month/Type/filename
                const targetDir = path.join(targetRoot, year, month, subfolder);
                ensureDir(targetDir);

                const targetPath = path.join(targetDir, filename);

                // Check if target file already exists
                if (fs.existsSync(targetPath)) {
                    console.log(`Skipping ${filename}, already exists.`);
                    const currentProgress = backupProgress.get(bpIdStr);
                    if (currentProgress) {
                        currentProgress.processed++;
                        // We might want to update stats? Or just processed count?
                        // If we skip, we don't add to "images" count etc?
                        // Usually "processed" is just a progress bar ticker.
                    }
                    continue;
                }

                // Copy File
                await copyFile(filePath, targetPath);

                // Generate Thumbnail (if needed)
                let thumbnailPath = '';
                const thumbnailsDir = path.join(targetRoot, '.thumbnails', year, month); // Keep thumbnails separate or parallel? Keeping separate to not clutter

                if (type === 'image' || type === 'video') {
                    ensureDir(thumbnailsDir);
                    const thumbName = `${path.basename(filename, path.extname(filename))}_thumb.jpg`;
                    const thumbFullPath = path.join(thumbnailsDir, thumbName);

                    if (!fs.existsSync(thumbFullPath)) {
                        try {
                            if (type === 'image') {
                                await sharp(targetPath)
                                    .resize(300, 300, { fit: 'cover' })
                                    .toFile(thumbFullPath);
                            } else if (type === 'video') {
                                await new Promise((resolve, reject) => {
                                    ffmpeg(targetPath)
                                        .screenshots({
                                            count: 1,
                                            folder: thumbnailsDir,
                                            filename: thumbName,
                                            size: '300x300'
                                        })
                                        .on('end', resolve)
                                        .on('error', reject);
                                });
                            }
                            thumbnailPath = thumbFullPath;
                        } catch (e) {
                            console.error(`Failed to generate thumbnail for ${filename}`, e);
                        }
                    } else {
                        thumbnailPath = thumbFullPath;
                    }
                }

                // Save to DB
                const existing = await MediaFile.findOne({ storedPath: targetPath });
                if (!existing) {
                    await MediaFile.create({
                        userId: userId,
                        blueprintId: blueprintId,
                        originalName: filename,
                        storedPath: targetPath,
                        fileType: type,
                        fileExtension: ext,
                        fileSize: fileStats.size,
                        mimeType: 'application/octet-stream',
                        thumbnailPath: thumbnailPath,
                        createdAt: creationDate,
                        albumIds: targetAlbumId ? [targetAlbumId] : [], // Link to album if set
                        metadata: {}
                    });
                }

                // Update Progress
                const currentProgress = backupProgress.get(bpIdStr);
                if (currentProgress) {
                    currentProgress.processed++;
                    currentProgress.currentFile = filename;

                    // Update Stats
                    if (type === 'image') currentProgress.stats.images++;
                    else if (type === 'video') currentProgress.stats.videos++;
                    else currentProgress.stats.documents++;

                    currentProgress.stats.totalSize += fileStats.size;
                }

            } catch (err) {
                console.error(`Error processing ${filePath}:`, err);
            }
        }

        // Finish
        const finalProgress = backupProgress.get(bpIdStr);
        if (finalProgress) {
            // If cancelled, loop breaks but status might still be running.
            // Check if it was cancelled
            if (finalProgress.isCancelled) {
                finalProgress.status = 'idle'; // Or 'cancelled' if we add that state, keeping it idle/completed for simplicity or 'error'
                // Let's set it to 'idle' so run button appears again, or 'completed' so we see stats?
                // User wants to stop it. Ideally 'idle' so they can restart.
                // But they might want to see how much was done. 
                // Let's assume 'completed' but partial? 
                // Simple approach: Completed.
                finalProgress.status = 'completed';
            } else {
                finalProgress.status = 'completed';
            }
            // REMOVED AUTO-CLEAR
        }

    } catch (error) {
        console.error("Backup failed", error);
        const progress = backupProgress.get(bpIdStr);
        if (progress) progress.status = 'error';
    }
}

export default router;
