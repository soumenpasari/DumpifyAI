
import mongoose from 'mongoose';
import MediaFile from './src/models/MediaFile';
import User from './src/models/User';

const MONGODB_URI = 'mongodb://localhost:27017/media-backup';

async function checkRatings() {
    try {
        await mongoose.connect(MONGODB_URI);
        console.log('Connected to MongoDB');

        const users = await User.find();
        console.log(`Found ${users.length} users`);

        for (const user of users) {
            console.log(`Checking user: ${user.username} (${user._id})`);

            const ratedCount = await MediaFile.countDocuments({
                userId: user._id,
                rating: { $gt: 0 }
            });
            console.log(`  Rated files count: ${ratedCount}`);

            if (ratedCount > 0) {
                const best = await MediaFile.find({ userId: user._id, rating: { $gt: 0 } })
                    .sort({ rating: -1, backedUpAt: -1 })
                    .limit(5);
                console.log('  Best 5:', best.map(f => `${f.originalName} (${f.rating})`));

                const worst = await MediaFile.find({ userId: user._id, rating: { $gt: 0 } })
                    .sort({ rating: 1, backedUpAt: -1 })
                    .limit(5);
                console.log('  Worst 5:', worst.map(f => `${f.originalName} (${f.rating})`));
            }
        }

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await mongoose.disconnect();
    }
}

checkRatings();
