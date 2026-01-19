import mongoose from 'mongoose';
import FaceGroup from '../src/models/FaceGroup';
import MediaFile from '../src/models/MediaFile';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') }); // Assuming ts-node runs from within directory or we point correctly. 
// Actually safer:
const envPath = path.resolve(__dirname, '../.env');
console.log('Loading env from:', envPath);
dotenv.config({ path: envPath });

const wipe = async () => {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error('MONGODB_URI not found');
        }
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to DB');

        const deletedGroups = await FaceGroup.deleteMany({});
        console.log(`Deleted ${deletedGroups.deletedCount} FaceGroups`);

        const updatedMedia = await MediaFile.updateMany({}, {
            $unset: { faceGroupId: 1 },
            $set: { aiCategories: [], faceGroupIds: [] }
        });
        console.log(`Updated ${updatedMedia.modifiedCount} MediaFiles`);

        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
};

wipe();
