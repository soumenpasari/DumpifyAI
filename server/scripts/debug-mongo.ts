
import mongoose from 'mongoose';

const MONGODB_URI = 'mongodb://localhost:27017/dumipy-ai-test';

const testConnection = async () => {
    console.log(`Connecting to ${MONGODB_URI}...`);
    try {
        await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
        console.log('Successfully connected to MongoDB!');
        await mongoose.disconnect();
    } catch (error) {
        console.error('Failed to connect to MongoDB:', error);
    }
};

testConnection();
