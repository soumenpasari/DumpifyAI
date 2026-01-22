import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

import authRoutes from './routes/auth';
import userRoutes from './routes/user';

dotenv.config();

// Ensure Directories Exist
const ensureDirs = () => {
    const dirs = [
        path.join(process.cwd(), 'thumbnails'),
        path.join(process.cwd(), '../client/public/avatars')
    ];

    dirs.forEach(dir => {
        if (!fs.existsSync(dir)) {
            console.log(`Creating directory: ${dir}`);
            fs.mkdirSync(dir, { recursive: true });
        }
    });
};

ensureDirs();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(helmet());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);

import blueprintRoutes from './routes/blueprints';
import dashboardRoutes from './routes/dashboard';
import mediaRoutes from './routes/media';
import albumRoutes from './routes/albums';
app.use('/api/blueprints', blueprintRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/albums', albumRoutes);


// Basic route
// Trigger Reload
app.get('/', (req, res) => {
    res.send('Dumpify API is running');
});

// Connect to MongoDB
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/media-backup';

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('Connected to MongoDB');
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
    })
    .catch((err) => {
        console.error('MongoDB connection error:', err);
    });
