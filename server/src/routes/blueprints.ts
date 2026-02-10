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

        // 1. Root Request: List Drives & MTP Devices
        if (!browsePath || browsePath === 'ROOT') {
            const drives = await listDrives();
            res.json({
                currentPath: '',
                parentPath: null,
                folders: drives
            });
            return;
        }

        // 3. Standard File System Request
        // Ensure path exists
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
            parentPath: path.dirname(browsePath),
            folders
        });

    } catch (error) {
        console.error("Browse error:", error);
        res.status(500).json({ message: 'Server error', error });
    }
});

// --- System Helpers ---
import { exec } from 'child_process';

const execAsync = promisify(exec);

async function listDrives(): Promise<string[]> {
    try {
        // Use WMIC to get logical drives
        const { stdout } = await execAsync('wmic logicaldisk get caption');
        // Output format:
        // Caption
        // C:
        // D:
        return stdout.split('\n')
            .map(line => line.trim())
            .filter(line => line.length === 2 && line.endsWith(':'))
            .map(drive => drive + '\\'); // C:\
    } catch (e) {
        console.error("Failed to list drives:", e);
        return ['C:\\']; // Fallback
    }
}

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
        if (!sourceFolder.startsWith('MTP://') && !fs.existsSync(sourceFolder)) {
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
        if (sourceFolder && !sourceFolder.startsWith('MTP://') && !fs.existsSync(sourceFolder)) {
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
        // Determine Target Folder: Blueprint override > Global User Setting
        // Normalize path to prevent issues like D:\:\
        const rawTarget = (blueprint as any).targetFolder || user.targetBackupFolder;
        const targetRoot = rawTarget ? path.resolve(path.normalize(rawTarget)) : null;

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
        ].map((ext: string) => ext.toLowerCase().replace('.', ''));
        console.log(`[DEBUG] Allowed Extensions: ${JSON.stringify(allExtensions)}`);

        interface FileItem {
            path: string;
            size: number;
            birthtime: Date;
        }

        const filesToProcess: FileItem[] = [];

        // --- Standard FS Logic ---
        const scanDir = async (dir: string) => {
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
                            filesToProcess.push({
                                path: fullPath,
                                size: stats.size,
                                birthtime: stats.birthtime,
                            });
                        }
                    }
                } catch (e) {
                    console.error(`Error scanning ${fullPath}:`, e);
                }
            }
        };
        await scanDir(sourceFolder);

        // Update Total
        const progress = backupProgress.get(bpIdStr);
        if (progress) {
            progress.total = filesToProcess.length;
        }

        console.log(`Found ${filesToProcess.length} files to backup.`);

        // 2. Process Each File
        for (const fileItem of filesToProcess) {
            // Check Cancellation
            if (backupProgress.get(bpIdStr)?.isCancelled) {
                console.log(`Backup ${bpIdStr} cancelled.`);
                break; // Stop processing
            }

            try {
                const creationDate = fileItem.birthtime;
                const year = isNaN(creationDate.getFullYear()) ? 'Unknown' : creationDate.getFullYear().toString();
                const month = isNaN(creationDate.getMonth()) ? '00' : (creationDate.getMonth() + 1).toString().padStart(2, '0');
                const filename = path.basename(fileItem.path);

                // Determine Type
                const ext = path.extname(filename).toLowerCase().replace('.', '');
                let type: 'image' | 'video' | 'document' = 'document';

                if (fileTypes.images?.includes(ext)) {
                    type = 'image';
                } else if (fileTypes.videos?.includes(ext)) {
                    type = 'video';
                }

                // Target: /Year/Month/Type/filename
                let subfolder = 'documents';
                if (type === 'image') subfolder = 'images';
                else if (type === 'video') subfolder = 'videos';

                const targetDir = path.join(targetRoot, year, month, subfolder);
                ensureDir(targetDir);

                const targetPath = path.join(targetDir, filename);

                // Check if target file already exists
                if (fs.existsSync(targetPath)) {
                    console.log(`Skipping ${filename}, already exists.`);
                    const currentProgress = backupProgress.get(bpIdStr);
                    if (currentProgress) currentProgress.processed++;
                    continue;
                }

                // Copy File
                await copyFile(fileItem.path, targetPath);

                // Generate Thumbnail (if needed)
                let thumbnailPath = '';
                const thumbnailsDir = path.join(targetRoot, '.thumbnails', year, month);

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
                        fileSize: fileItem.size,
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

                    currentProgress.stats.totalSize += fileItem.size;
                }

            } catch (err) {
                console.error(`Error processing ${fileItem.path}:`, err);
            }
        }

        // Finish
        const finalProgress = backupProgress.get(bpIdStr);
        if (finalProgress) {
            finalProgress.status = 'completed';
        }

    } catch (error) {
        console.error("Backup failed", error);
        const progress = backupProgress.get(bpIdStr);
        if (progress) progress.status = 'error';
    }
}

export default router;
