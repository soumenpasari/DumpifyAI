"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const dotenv_1 = __importDefault(require("dotenv"));
const mongoose_1 = __importDefault(require("mongoose"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const auth_1 = __importDefault(require("./routes/auth"));
const user_1 = __importDefault(require("./routes/user"));
dotenv_1.default.config();
// Ensure Directories Exist
const ensureDirs = () => {
    const dirs = [
        path_1.default.join(process.cwd(), 'thumbnails'),
        path_1.default.join(process.cwd(), '../client/public/avatars')
    ];
    dirs.forEach(dir => {
        if (!fs_1.default.existsSync(dir)) {
            console.log(`Creating directory: ${dir}`);
            fs_1.default.mkdirSync(dir, { recursive: true });
        }
    });
};
ensureDirs();
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
app.use((0, cors_1.default)());
app.use((0, helmet_1.default)());
app.use(express_1.default.json());
app.use('/api/auth', auth_1.default);
app.use('/api/user', user_1.default);
const blueprints_1 = __importDefault(require("./routes/blueprints"));
const dashboard_1 = __importDefault(require("./routes/dashboard"));
const media_1 = __importDefault(require("./routes/media"));
const albums_1 = __importDefault(require("./routes/albums"));
app.use('/api/blueprints', blueprints_1.default);
app.use('/api/dashboard', dashboard_1.default);
app.use('/api/media', media_1.default);
app.use('/api/albums', albums_1.default);
// Basic route
// Trigger Reload
app.get('/', (req, res) => {
    res.send('Dumpify API is running');
});
// Connect to MongoDB
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/media-backup';
mongoose_1.default.connect(MONGODB_URI)
    .then(() => {
    console.log('Connected to MongoDB');
    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
})
    .catch((err) => {
    console.error('MongoDB connection error:', err);
});
