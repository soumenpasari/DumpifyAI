"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const Blueprint_1 = __importDefault(require("../models/Blueprint"));
const MediaFile_1 = __importDefault(require("../models/MediaFile"));
const User_1 = __importDefault(require("../models/User"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const sharp_1 = __importDefault(require("sharp"));
const fluent_ffmpeg_1 = __importDefault(require("fluent-ffmpeg"));
const util_1 = require("util");
const router = express_1.default.Router();
const stat = (0, util_1.promisify)(fs_1.default.stat);
const copyFile = (0, util_1.promisify)(fs_1.default.copyFile);
const readdir = (0, util_1.promisify)(fs_1.default.readdir);
const scriptPath = path_1.default.join(process.cwd(), 'src', 'scripts', 'mtp-helper.ps1');
// --- Helpers ---
const ensureDir = (dirPath) => {
    if (!fs_1.default.existsSync(dirPath)) {
        fs_1.default.mkdirSync(dirPath, { recursive: true });
    }
};
const backupProgress = new Map();
// --- Routes ---
// GET /browse - List directories for file picker
router.get('/browse', async (req, res) => {
    try {
        const username = req.query.username;
        let browsePath = req.query.path;
        if (!username) {
            res.status(400).json({ message: 'Username required' });
            return;
        }
        // 1. Root Request: List Drives & MTP Devices
        if (!browsePath || browsePath === 'ROOT') {
            const drives = await listDrives();
            const mtpDevices = await listMTPDevices();
            res.json({
                currentPath: '',
                parentPath: null,
                folders: [...drives, ...mtpDevices] // Mix them
            });
            return;
        }
        // 2. MTP Path Request
        if (browsePath.startsWith('MTP://')) {
            // Format: MTP://DeviceName/Folder/Subfolder
            const parts = browsePath.split('/'); // ["MTP:", "", "DeviceName", "Folder"...]
            const deviceName = parts[2];
            const relativePath = parts.slice(3).join('\\'); // Windows path within device
            const folders = await listMTPFolders(deviceName, relativePath);
            // Parent logic
            let parentPath = '';
            if (parts.length <= 3)
                parentPath = ''; // Back to Root
            else {
                // Remove last segment
                const parentParts = parts.slice(0, parts.length - 1);
                parentPath = parentParts.join('/');
            }
            res.json({
                currentPath: browsePath,
                parentPath: parentPath,
                folders
            });
            return;
        }
        // 3. Standard File System Request
        // Ensure path exists
        if (!fs_1.default.existsSync(browsePath)) {
            res.status(400).json({ message: 'Path does not exist' });
            return;
        }
        const items = fs_1.default.readdirSync(browsePath, { withFileTypes: true });
        const folders = items
            .filter(item => item.isDirectory() && !item.name.startsWith('.'))
            .map(item => item.name);
        res.json({
            currentPath: path_1.default.resolve(browsePath),
            parentPath: path_1.default.dirname(browsePath),
            folders
        });
    }
    catch (error) {
        console.error("Browse error:", error);
        res.status(500).json({ message: 'Server error', error });
    }
});
// --- System Helpers ---
const child_process_1 = require("child_process");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
async function listDrives() {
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
    }
    catch (e) {
        console.error("Failed to list drives:", e);
        return ['C:\\']; // Fallback
    }
}
async function listMTPDevices() {
    try {
        // Use PowerShell to find WPD devices (Phones, GoPros)
        const psCommand = `Get-PnpDevice -Class 'WPD' -Status OK | Select-Object -ExpandProperty FriendlyName`;
        const { stdout } = await execAsync(`powershell -Command "${psCommand}"`);
        return stdout.split('\r\n')
            .map(line => line.trim())
            .filter(line => line.length > 0)
            .map(name => `MTP://${name}`);
    }
    catch (e) {
        console.error("Failed to list MTP devices:", e);
        return [];
    }
}
async function listMTPFolders(deviceName, folderPath) {
    try {
        // Use PowerShell Helper Script
        const command = `powershell -ExecutionPolicy Bypass -File "${scriptPath}" -Action list -DeviceName "${deviceName}" -Path "${folderPath}"`;
        const { stdout } = await execAsync(command);
        return stdout.split('\r\n').map(line => line.trim()).filter(line => line.length > 0);
    }
    catch (e) {
        console.error(`Failed to list MTP folders for ${deviceName}/${folderPath}:`, e);
        return [];
    }
}
// GET / - List Blueprints
router.get('/', async (req, res) => {
    try {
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
        const blueprints = await Blueprint_1.default.find({ userId: user._id }).sort({ createdAt: -1 });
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
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// POST / - Create Blueprint
router.post('/', async (req, res) => {
    try {
        const { username, name, sourceFolder, fileTypes, targetFolder } = req.body;
        const user = await User_1.default.findOne({ username });
        if (!user) {
            res.status(404).json({ message: 'User not found' });
            return;
        }
        // Validate Source Folder
        if (!sourceFolder.startsWith('MTP://') && !fs_1.default.existsSync(sourceFolder)) {
            res.status(400).json({ message: 'Source folder does not exist' });
            return;
        }
        // Validate Target Folder if provided
        if (targetFolder && !fs_1.default.existsSync(targetFolder)) {
            res.status(400).json({ message: 'Target destination folder does not exist' });
            return;
        }
        const blueprint = new Blueprint_1.default({
            userId: user._id,
            name,
            sourceFolder,
            targetFolder,
            targetAlbumId: req.body.targetAlbumId,
            fileTypes
        });
        await blueprint.save();
        res.status(201).json(blueprint);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// PUT /:id - Update Blueprint
router.put('/:id', async (req, res) => {
    try {
        const { name, sourceFolder, fileTypes, targetFolder } = req.body;
        const blueprintId = req.params.id;
        // Validate Source Folder if provided
        if (sourceFolder && !sourceFolder.startsWith('MTP://') && !fs_1.default.existsSync(sourceFolder)) {
            res.status(400).json({ message: 'Source folder does not exist' });
            return;
        }
        // Validate Target Folder if provided
        if (targetFolder && !fs_1.default.existsSync(targetFolder)) {
            res.status(400).json({ message: 'Target destination folder does not exist' });
            return;
        }
        const updatedBlueprint = await Blueprint_1.default.findByIdAndUpdate(blueprintId, { name, sourceFolder, fileTypes, targetFolder, targetAlbumId: req.body.targetAlbumId }, { new: true });
        if (!updatedBlueprint) {
            res.status(404).json({ message: 'Blueprint not found' });
            return;
        }
        res.json(updatedBlueprint);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// DELETE /:id - Delete Blueprint
router.delete('/:id', async (req, res) => {
    try {
        const bpId = req.params.id;
        // Check if running
        if (backupProgress.get(bpId)?.status === 'running') {
            res.status(400).json({ message: 'Cannot delete running backup. Stop it first.' });
            return;
        }
        await Blueprint_1.default.findByIdAndDelete(bpId);
        backupProgress.delete(bpId); // Clear any progress data
        res.json({ message: 'Blueprint deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// GET /:id/progress
router.get('/:id/progress', (req, res) => {
    const progress = backupProgress.get(req.params.id);
    if (!progress) {
        return res.json({ status: 'idle', processed: 0, total: 0 });
    }
    res.json(progress);
});
// POST /:id/cancel - Stop Backup
router.post('/:id/cancel', (req, res) => {
    const blueprintId = req.params.id;
    const progress = backupProgress.get(blueprintId);
    if (progress && progress.status === 'running') {
        progress.isCancelled = true; // Signal to stop
        res.json({ message: 'Cancellation requested' });
    }
    else {
        res.status(400).json({ message: 'Backup not running' });
    }
});
// POST /:id/execute - Start Backup
router.post('/:id/execute', async (req, res) => {
    const blueprintId = req.params.id;
    try {
        const blueprint = await Blueprint_1.default.findById(blueprintId).populate('userId');
        if (!blueprint) {
            res.status(404).json({ message: 'Blueprint not found' });
            return;
        }
        const user = blueprint.userId; // Populated
        // Determine Target Folder: Blueprint override > Global User Setting
        // Determine Target Folder: Blueprint override > Global User Setting
        // Normalize path to prevent issues like D:\:\
        const rawTarget = blueprint.targetFolder || user.targetBackupFolder;
        const targetRoot = rawTarget ? path_1.default.resolve(path_1.default.normalize(rawTarget)) : null;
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
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});
// --- Backup Logic ---
// In-memory progress tracking
// --- Routes ---
// ... (Routes remain largely the same, I will only target the runBackupJob function and variable definition)
// [Note: I'll use separate tool calls if I can't catch all in one, but here I'm targeting the whole bottom part]
// --- Backup Logic ---
async function runBackupJob(blueprint, targetRoot) {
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
        console.log(`[DEBUG] Allowed Extensions: ${JSON.stringify(allExtensions)}`);
        const filesToProcess = [];
        // --- MTP Logic ---
        if (sourceFolder.startsWith('MTP://')) {
            const parts = sourceFolder.split('/');
            const deviceName = parts[2];
            const relativePath = parts.slice(3).join('\\');
            // Helper to scan MTP recursively via PowerShell
            async function scanMTPRecursively(dev, pathDiff) {
                // Use the robust helper script
                const command = `powershell -ExecutionPolicy Bypass -File "${scriptPath}" -Action scan -DeviceName "${dev}" -Path "${pathDiff}"`;
                console.log(`Executing MTP scan: ${command}`);
                try {
                    const { stdout, stderr } = await execAsync(command, { maxBuffer: 1024 * 1024 * 10 });
                    if (stderr)
                        console.error("MTP Scan Stderr:", stderr);
                    const lines = stdout.split('\r\n').map(l => l.trim()).filter(l => l.startsWith('FILE|'));
                    console.log(`Scan returned ${lines.length} potential files.`);
                    for (const line of lines) {
                        const [_tag, sizeStr, dateStr, relPath] = line.split('|');
                        // Check Extension
                        const ext = path_1.default.extname(relPath).toLowerCase().replace('.', '');
                        console.log(`Found MTP file: ${relPath}, Ext: ${ext}, Size: ${sizeStr}, Date: ${dateStr}`);
                        // Force include standard MTP VIDEO/IMAGE extensions if not explicitly present.
                        // User explicitly requested to EXCLUDE lrv, thm, wav.
                        const mtpExtensions = ['mp4', 'jpg', 'jpeg', 'png', 'mov'];
                        const isMtpExt = mtpExtensions.includes(ext);
                        if (allExtensions.includes(ext) || isMtpExt) {
                            // relPath from mtp-helper.ps1 is the full path relative to device root (e.g. DCIM\100GOPRO\img.jpg)
                            filesToProcess.push({
                                path: relPath,
                                size: parseInt(sizeStr || '0', 10),
                                birthtime: new Date(dateStr),
                                isMTP: true,
                                mtpDevice: dev,
                                mtpPath: relPath
                            });
                        }
                        else {
                            console.log(`Skipping ${relPath} - Extension '${ext}' not in allowed list.`);
                        }
                    }
                }
                catch (e) {
                    console.error("MTP Scan failed:", e);
                }
            }
            try {
                await scanMTPRecursively(deviceName, relativePath);
            }
            catch (e) {
                console.error("MTP Scan failed:", e);
            }
        }
        else {
            // --- Standard FS Logic ---
            async function scanDir(dir) {
                const items = await readdir(dir);
                for (const item of items) {
                    const fullPath = path_1.default.join(dir, item);
                    try {
                        const stats = await stat(fullPath);
                        if (stats.isDirectory()) {
                            await scanDir(fullPath);
                        }
                        else if (stats.isFile()) {
                            const ext = path_1.default.extname(fullPath).toLowerCase().replace('.', '');
                            if (allExtensions.includes(ext)) {
                                filesToProcess.push({
                                    path: fullPath,
                                    size: stats.size,
                                    birthtime: stats.birthtime,
                                    isMTP: false
                                });
                            }
                        }
                    }
                    catch (e) {
                        console.error(`Error scanning ${fullPath}:`, e);
                    }
                }
            }
            await scanDir(sourceFolder);
        }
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
                const filename = path_1.default.basename(fileItem.path);
                // Determine Type
                const ext = path_1.default.extname(filename).toLowerCase().replace('.', '');
                let type = 'document';
                let subfolder = 'documents';
                if (fileTypes.images.includes(ext)) {
                    type = 'image';
                    subfolder = 'images';
                }
                else if (fileTypes.videos.includes(ext)) {
                    type = 'video';
                    subfolder = 'videos';
                }
                // Target: /Year/Month/Type/filename
                const targetDir = path_1.default.join(targetRoot, year, month, subfolder);
                ensureDir(targetDir);
                const targetPath = path_1.default.join(targetDir, filename);
                // Check if target file already exists
                if (fs_1.default.existsSync(targetPath)) {
                    console.log(`Skipping ${filename}, already exists.`);
                    const currentProgress = backupProgress.get(bpIdStr);
                    if (currentProgress)
                        currentProgress.processed++;
                    continue;
                }
                // Copy File
                if (fileItem.isMTP) {
                    // MTP Copy via PowerShell
                    const copyScript = `
$deviceName = "${fileItem.mtpDevice}"
$sourceItemPath = "${fileItem.mtpPath?.replace(/\\/g, '\\\\').replace(/^\\/, '')}" 
# Remove leading slash if present, assuming relative to root or whatever

$targetPath = "${targetPath.replace(/\\/g, '\\\\')}"

$shell = New-Object -ComObject Shell.Application
$root = $shell.NameSpace("This PC")
$device = $root.Items() | Where-Object { $_.Name -eq $deviceName } | Select-Object -First 1
if (-not $device) { exit 1 }

# Traverse to file
$currentFolder = $device.GetFolder
$pathParts = $sourceItemPath -split "\\\\"
$fileName = $pathParts[-1]
$folderParts = $pathParts[0..($pathParts.Length - 2)]

foreach ($part in $folderParts) {
    if ($part -eq "") { continue }
    $subItem = $currentFolder.Items() | Where-Object { $_.Name -eq $part } | Select-Object -First 1
    if ($subItem -and $subItem.IsFolder) {
        $currentFolder = $subItem.GetFolder
    } else {
        exit 1
    }
}

$fileItem = $currentFolder.Items() | Where-Object { $_.Name -eq $fileName } | Select-Object -First 1
if ($fileItem) {
    # Shell.Application CopyHere is tricky to target a specific file to a specific renamed dest.
    # It copies to a FOLDER.
    # So we copy to targetDir.
    $destFolder = $shell.NameSpace("${targetDir.replace(/\\/g, '\\\\')}")
    $destFolder.CopyHere($fileItem, 16) # 16 = Yes to all / No UI? 4+16
}
                    `;
                    await execAsync(`powershell -Command "& { ${copyScript.replace(/"/g, '\\"')} }"`);
                    // Rename if needed? Not needed if filename same. 
                    // But if we wanted to rename, we'd do it here.
                }
                else {
                    await copyFile(fileItem.path, targetPath);
                }
                // Generate Thumbnail (if needed)
                let thumbnailPath = '';
                const thumbnailsDir = path_1.default.join(targetRoot, '.thumbnails', year, month);
                if (type === 'image' || type === 'video') {
                    ensureDir(thumbnailsDir);
                    const thumbName = `${path_1.default.basename(filename, path_1.default.extname(filename))}_thumb.jpg`;
                    const thumbFullPath = path_1.default.join(thumbnailsDir, thumbName);
                    if (!fs_1.default.existsSync(thumbFullPath)) {
                        try {
                            if (type === 'image') {
                                await (0, sharp_1.default)(targetPath)
                                    .resize(300, 300, { fit: 'cover' })
                                    .toFile(thumbFullPath);
                            }
                            else if (type === 'video') {
                                await new Promise((resolve, reject) => {
                                    (0, fluent_ffmpeg_1.default)(targetPath)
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
                        }
                        catch (e) {
                            console.error(`Failed to generate thumbnail for ${filename}`, e);
                        }
                    }
                    else {
                        thumbnailPath = thumbFullPath;
                    }
                }
                // Save to DB
                const existing = await MediaFile_1.default.findOne({ storedPath: targetPath });
                if (!existing) {
                    await MediaFile_1.default.create({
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
                    if (type === 'image')
                        currentProgress.stats.images++;
                    else if (type === 'video')
                        currentProgress.stats.videos++;
                    else
                        currentProgress.stats.documents++;
                    currentProgress.stats.totalSize += fileItem.size;
                }
            }
            catch (err) {
                console.error(`Error processing ${fileItem.path}:`, err);
            }
        }
        // Finish
        const finalProgress = backupProgress.get(bpIdStr);
        if (finalProgress) {
            if (finalProgress.isCancelled) {
                finalProgress.status = 'completed';
            }
            else {
                finalProgress.status = 'completed';
            }
        }
    }
    catch (error) {
        console.error("Backup failed", error);
        const progress = backupProgress.get(bpIdStr);
        if (progress)
            progress.status = 'error';
    }
}
exports.default = router;
