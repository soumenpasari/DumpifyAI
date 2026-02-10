
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import MediaFile from '../src/models/MediaFile';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/dumpify-ai';

const checkPaths = async () => {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('Connected to MongoDB');

        const files = await MediaFile.find().limit(5);
        files.forEach(f => {
            console.log(`ID: ${f._id}, Path: ${f.storedPath}`);
        });

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
};

checkPaths();
