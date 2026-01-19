import mongoose from 'mongoose';
import FaceGroup from '../src/models/FaceGroup';
import MediaFile from '../src/models/MediaFile';
import dotenv from 'dotenv';
import path from 'path';

const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

const run = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI!);
        console.log('Connected to DB');

        const targetId = '696780f546209b28a66a1af2'; // ID from user, might be bogus or real.
        // Wait, user provided "696780f546209b28a66a1af2". 
        // Valid ObjectId is 24 hex chars. 
        // 696780f546209b28a66a1af2 is 24 chars.
        // 69... is a valid hex. 

        console.log(`Checking FaceGroup: ${targetId}`);
        const group = await FaceGroup.findById(targetId);
        if (!group) {
            console.log('FaceGroup NOT found in DB. Maybe user copied the externalId?');
            // Try searching by externalId
            const groupByExt = await FaceGroup.findOne({ externalId: targetId });
            if (groupByExt) {
                console.log('Found by externalId!', groupByExt);
            } else {
                console.log('Not found by ID or externalId.');
            }
        } else {
            console.log('Found FaceGroup:', group);
        }

        // Check MediaFiles pointing to this group
        // If we found a group, use its _id. If not, try the raw string.
        const idToSearch = group ? group._id : targetId;

        const count = await MediaFile.countDocuments({ faceGroupId: idToSearch as any });
        console.log(`MediaFiles with faceGroupId=${idToSearch}: ${count}`);

        const mediaId = '6967722c109bb885230f9cb9';
        const media = await MediaFile.findById(mediaId);
        if (media) {
            console.log('Found MediaFile:', media);
            console.log('Media UserId:', media.userId);
            console.log('Group UserId:', group?.userId);
            console.log('Match?', media.userId.toString() === group?.userId.toString());
        } else {
            console.log('MediaFile NOT FOUND:', mediaId);
        }

    } catch (e) {
        console.error(e);
    } finally {
        process.exit(0);
    }
};

run();
