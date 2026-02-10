
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../src/models/User';
import MediaFile from '../src/models/MediaFile';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/dumpify-ai';

const run = async () => {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('--- START DEBUG ---');

        const users = await User.find({});
        console.log('Users found:', users.length);
        users.forEach(u => {
            console.log(`User: ${u.username}, Target: "${u.targetBackupFolder}"`);
        });

        const badFiles = await MediaFile.find({ storedPath: { $regex: ':\\\\:' } });
        console.log(`Files with double colon: ${badFiles.length}`);

        if (badFiles.length > 0) {
            console.log('Sample bad path:', badFiles[0].storedPath);
            // Fix them
            /*
            for (const f of badFiles) {
                f.storedPath = f.storedPath.replace(':\\:', ':\\');
                await f.save();
            }
            console.log('Fixed double colons.');
            */
            // Better Fix: ensure it starts with D:\
            // If path is D:\:\Dumpify media... -> D:\Dumpify media...

            // Actually, let's look at the sample first.
        }

        const sample = await MediaFile.findOne();
        if (sample) console.log('Sample Path:', sample.storedPath);

        console.log('--- END DEBUG ---');
        await mongoose.disconnect();
    } catch (e) {
        console.error(e);
    }
};

run();
