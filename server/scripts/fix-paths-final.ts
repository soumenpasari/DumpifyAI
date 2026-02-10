
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import MediaFile from '../src/models/MediaFile';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/dumpify-ai';

const run = async () => {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('Connected.');

        // 1. Find corrupted paths
        // We look for ":\:" which likely means "D:\:\Folder"
        const files = await MediaFile.find({ storedPath: { $regex: ':\\\\:' } });
        console.log(`Found ${files.length} corrupted files.`);

        if (files.length > 0) {
            for (const f of files) {
                // Replace ":\:" with ":\"
                f.storedPath = f.storedPath.replace(':\\:', ':\\');
                // Also fixing potential double slashes elsewhere just in case
                f.storedPath = f.storedPath.replace(/\\\\/g, '\\');
                await f.save();
            }
            console.log('Fixed paths.');
        }

        await mongoose.disconnect();
    } catch (e) {
        console.error(e);
    }
};

run();
