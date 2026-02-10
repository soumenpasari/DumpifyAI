"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const Blueprint_1 = __importDefault(require("../models/Blueprint"));
const MediaFile_1 = __importDefault(require("../models/MediaFile"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config({ path: path_1.default.join(__dirname, '../../.env') });
async function check() {
    try {
        await mongoose_1.default.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/dumpify-ai');
        console.log("Connected to DB");
        const blueprints = await Blueprint_1.default.find({});
        console.log(`Found ${blueprints.length} blueprints.`);
        for (const bp of blueprints) {
            console.log(`Blueprint: ${bp.name}`);
            console.log(`  Source: ${bp.sourceFolder}`);
            console.log(`  Types: ${JSON.stringify(bp.fileTypes)}`);
            const count = await MediaFile_1.default.countDocuments({ blueprintId: bp._id });
            console.log(`  -> Media Files: ${count}`);
            const files = await MediaFile_1.default.find({ blueprintId: bp._id }).limit(5);
            files.forEach(f => console.log(`     - ${f.originalName} (${f.fileSize})`));
        }
    }
    catch (e) {
        console.error(e);
    }
    finally {
        await mongoose_1.default.disconnect();
    }
}
check();
