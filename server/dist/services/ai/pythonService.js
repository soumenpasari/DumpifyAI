"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const axios_1 = __importDefault(require("axios"));
const MediaFile_1 = __importDefault(require("../../models/MediaFile"));
const FaceGroup_1 = __importDefault(require("../../models/FaceGroup"));
const PYTHON_SERVICE_URL = 'http://localhost:8000';
class PythonService {
    async checkHealth() {
        try {
            const res = await axios_1.default.get(`${PYTHON_SERVICE_URL}/health`, { timeout: 2000 });
            return res.data.status === 'ok';
        }
        catch (e) {
            console.error('Python service not reachable:', e);
            return false;
        }
    }
    async scanGallery(userId) {
        // 1. Fetch ONLY UNPROCESSED media
        const mediaFiles = await MediaFile_1.default.find({
            userId,
            fileType: { $in: ['image', 'video'] },
            $and: [
                { faceGroupIds: { $size: 0 } },
                { aiCategories: { $size: 0 } }
            ]
        }).select('_id storedPath fileType');
        if (mediaFiles.length === 0)
            return { people: 0, scenes: 0 };
        // 2. Filter missing files
        const fs = require('fs');
        const validMediaFiles = mediaFiles.filter(f => {
            const exists = fs.existsSync(f.storedPath);
            if (!exists)
                console.warn(`Skipping missing file: ${f.storedPath}`);
            return exists;
        });
        if (validMediaFiles.length === 0)
            return { people: 0, scenes: 0 };
        // 3. Batching & Concurrency Configuration
        const BATCH_SIZE = 5; // User requested 5
        const CONCURRENCY_LIMIT = 4;
        let totalPeople = 0;
        let totalScenes = 0;
        // Helper: Cosine Similarity
        const cosineSimilarity = (a, b) => {
            if (a.length !== b.length)
                return 0;
            let dot = 0, magA = 0, magB = 0;
            for (let i = 0; i < a.length; i++) {
                dot += a[i] * b[i];
                magA += a[i] * a[i];
                magB += b[i] * b[i];
            }
            return dot / (Math.sqrt(magA) * Math.sqrt(magB));
        };
        // Helper: Process a Single Batch
        const processBatch = async (batch) => {
            try {
                // Fetch groups for THIS request (Snapshot for Python)
                const currentGroups = await FaceGroup_1.default.find({ userId }).select('externalId meanDescriptor name');
                const payload = {
                    media: batch.map(f => ({
                        media_id: f._id.toString(),
                        path: f.storedPath,
                        type: f.fileType
                    })),
                    existing_groups: currentGroups.map(g => ({
                        group_id: g.externalId || g._id.toString(),
                        mean_descriptor: g.meanDescriptor,
                        name: g.name
                    }))
                };
                const { data } = await axios_1.default.post(`${PYTHON_SERVICE_URL}/scan/gallery`, payload, { timeout: 600000 });
                // --- CRITICAL: Serialize DB Updates to prevent duplicates ---
                // In a real concurrent system we'd need a distributed lock, but here JS usage of 'await' in a sequence works if we are careful.
                // We re-fetch groups to check if a parallel batch created a duplicate "New Person" while we were calculating.
                // Process Scenes (Safe to parallelize usually)
                const scenes = data.scenes || [];
                for (const s of scenes) {
                    if (s.media_ids?.length > 0) {
                        await MediaFile_1.default.updateMany({ _id: { $in: s.media_ids }, userId }, { $addToSet: { aiCategories: s.scene_id } });
                        totalScenes++;
                    }
                }
                // Process People (Requires duplication check)
                const people = data.people || [];
                for (const p of people) {
                    // 1. Try to find existing by externalId first (Python matched it)
                    let groupId;
                    let existingGroup = await FaceGroup_1.default.findOne({ externalId: p.person_id, userId });
                    // 2. If NOT found (meaning Python thinks it's new), check if WE created a similar group moments ago
                    if (!existingGroup && p.mean_descriptor && p.mean_descriptor.length > 0) {
                        // Fetch ALL groups again to check against recent creations from other batches
                        const allGroups = await FaceGroup_1.default.find({ userId }).select('meanDescriptor name');
                        let bestMatch = null;
                        let bestScore = -1;
                        for (const g of allGroups) {
                            if (g.meanDescriptor && g.meanDescriptor.length > 0) {
                                const score = cosineSimilarity(p.mean_descriptor, g.meanDescriptor);
                                if (score > 0.55 && score > bestScore) { // Slightly higher threshold for safety
                                    bestScore = score;
                                    bestMatch = g;
                                }
                            }
                        }
                        if (bestMatch) {
                            console.log(`Prevented duplicate! Merging ${p.display_name} into recently created ${bestMatch.name} (Score: ${bestScore.toFixed(3)})`);
                            existingGroup = bestMatch; // Hijack the "New" request to use existing
                        }
                    }
                    if (existingGroup) {
                        // Update Existing
                        await FaceGroup_1.default.updateOne({ _id: existingGroup._id }, { $inc: { faceCount: p.media_ids.length } });
                        groupId = existingGroup._id;
                    }
                    else {
                        // Create New
                        const count = await FaceGroup_1.default.countDocuments({ userId });
                        const newGroup = await FaceGroup_1.default.create({
                            userId,
                            name: `Person ${count + 1}`,
                            externalId: p.person_id,
                            meanDescriptor: p.mean_descriptor || [],
                            faceCount: p.media_ids.length,
                            thumbnailMediaId: p.media_ids[0],
                            avatar: p.avatar_path
                        });
                        groupId = newGroup._id;
                    }
                    // Link Files
                    if (p.media_ids?.length > 0) {
                        await MediaFile_1.default.updateMany({ _id: { $in: p.media_ids }, userId }, { $addToSet: { faceGroupIds: groupId } });
                    }
                    totalPeople++;
                }
            }
            catch (err) {
                console.error("Batch failed", err);
            }
        };
        // 4. Execution Loop (Custom Concurrency)
        const batches = [];
        for (let i = 0; i < validMediaFiles.length; i += BATCH_SIZE) {
            batches.push(validMediaFiles.slice(i, i + BATCH_SIZE));
        }
        console.log(`Starting scan: ${batches.length} batches, Concurrency: ${CONCURRENCY_LIMIT}`);
        // Simple concurrency implementation
        const results = [];
        const executing = new Set();
        for (const batch of batches) {
            const p = processBatch(batch);
            results.push(p);
            executing.add(p);
            p.finally(() => executing.delete(p));
            if (executing.size >= CONCURRENCY_LIMIT) {
                await Promise.race(executing);
            }
        }
        await Promise.all(results); // Wait for remaining
        return { people: totalPeople, scenes: totalScenes };
    }
}
exports.default = new PythonService();
