
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../src/models/User';
import MediaFile from '../src/models/MediaFile';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/dumpify-ai';

const fixPaths = async () => {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('Connected to MongoDB');

        const user = await User.findOne({ username: 'soumen_pasari' });
        if (user) {
            console.log('User targetBackupFolder:', user.targetBackupFolder);
        } else {
            const admin = await User.findOne({ username: 'admin' });
            if (admin) console.log('Admin targetBackupFolder:', admin.targetBackupFolder);
        }

        const files = await MediaFile.find({ storedPath: { $regex: ':\\\\:' } });
        console.log(`Found ${files.length} files with double colon.`);

        for (const f of files) {
            const newPath = f.storedPath.replace(':\\:', ':\\');
            f.storedPath = newPath;
            await f.save();
            process.stdout.write('.');
        }
        console.log('\nFixed paths.');

        // Sanity check
        const sample = await MediaFile.findOne();
        if (sample) console.log('Sample path:', sample.storedPath);

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
};

fixPaths();
