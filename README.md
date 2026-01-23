# Dumpify

![Dumpify Logo](client/public/logo/PNG/block-whitecopy.png)

Dumpify is a self-hosted media backup and management solution that leverages AI for intelligent organization. It allows users to store photos and videos to your desired storage location (internal or external) in an organised folder sturcture based on year and month of the files, automatically detecting faces and scenes to organize content. It helps you when you need a photo or video of based on faces or scenes.

## 🏗 Architecture

The project is structured as a monorepo containing three main services:

*   **`client/`**: The frontend user interface.
*   **`server/`**: The main backend API and business logic.
*   **`ai-service/`**: A specialized microservice for computer vision tasks.

## 🛠 Tech Stack

### Client (Frontend)
*   **Framework**: Next.js 15+ (React)
*   **Language**: TypeScript
*   **Styling**: Tailwind CSS
*   **State Management**: Zustand / React Query
*   **UI Components**: Radix UI / Shadcn

### Server (Backend)
*   **Runtime**: Node.js
*   **Framework**: Express.js
*   **Language**: TypeScript
*   **Database**: MongoDB (via Mongoose)
*   **File Processing**: Multer, FFmpeg

### AI Service (Microservice)
*   **Runtime**: Python 3.8+
*   **Framework**: FastAPI
*   **ML Libraries**:
    *   `insightface`: For state-of-the-art face detection and recognition.
    *   `torch` / `torchvision`: Deep learning backend.
    *   `scikit-learn`: For clustering logic.

## 🚀 Getting Started

### Prerequisites
*   Node.js (v18+)
*   Python (v3.8+)
*   MongoDB (running locally or cloud)
*   ffmpeg (installed on system path)

### 1. Setup Server
```bash
cd server
npm install
# Create .env file with:
# PORT=5000
# MONGODB_URI=mongodb://localhost:27017/dumpify
# PYTHON_SERVICE_URL=http://localhost:8000
npm run dev
```

### 2. Setup AI Service
```bash
cd ai-service
python -m venv venv
source venv/bin/activate  # or venv\Scripts\activate on Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Setup Client
```bash
cd client
npm install
# Create .env.local file if needed
npm run dev
```

The application will be available at `http://localhost:3000`.

## 🏁 Initial Setup
When you run the application for the first time, you will be guided through a setup process:
1.  **Create Admin Account**: Enter a username and password to secure your personal media gallery.
2.  **Set Target Folder**: Choose the default location where your backups will be stored. This can be an internal drive or an external hard drive path.


## 📱 Application Guide

### 🏠 Home Tab
The **Dashboard** provides a high-level overview of your media collection:
*   **Storage Stats**: View total counts of backed-up images, videos, and documents.
*   **Activity Graphs**: Visualizations showing upload activity, file type distribution, and rating breakdown.
*   **Highlights**: Cards showcasing your top-rated ("Best 5") and lowest-rated ("Worst 5") files.
*   **Recent Activity**: A quick view of the most recently backed-up files.

### 💾 Backups Tab
Control how your media is imported and stored:
*   **Create Blueprint**: Define a backup job by selecting a **Source Folder** (where files are currently) and a **Target Folder** (destination). If no target is specified, it defaults to the location set during initial setup.
*   **Album Linking**: You can optionally link a backup blueprint to an specific album, so all imported files are automatically added to that album.
*   **Run Backup**: Start the process and monitor progress via a real-time progress bar showing file stats and remaining items.

### 🖼️ Gallery Tab
Browse your entire media library with powerful tools:
*   **Filtering**: Easily find files by Rating, Year, Month, Face (people), Scene (context), or File Type.
*   **File Details**: Click any thumbnail to view the file.
*   **Info Panel**: Click the "More Info" button (top-right) to see metadata like storage path, date, and detected faces/scenes associated with the file.

### 📒 Albums
Organize your media into collections:
*   **Manage Albums**: Create new albums, view contents, and remove files.
*   **Export**: Export an entire album to a specific location on your storage. This is useful for sharing a curated set of photos or preparing them for external editing workflows.

### 🧠 AI Features
Leverage machine learning to organize your memories:
*   **Faces**: View all detected faces. You can rename them to identify people (e.g., " Mom", "John"), and clicking a face shows all photos/videos featuring that person.
*   **Scenes**: Browse media categorized by detecting scenes (e.g., "Beach", "Mountain", "Wedding").

### ⚙️ Settings
Customize your experience:
*   **Appearance**: Toggle between Light and Dark themes.
*   **Storage**: Change the default Target Folder location.
*   **Security**: Change your admin password.
*   **Gallery Maintenance**:
    *   **Cleanup**: Remove database entries for files that have been manually deleted from the storage.
    *   **Restore**: Re-import files that were previously deleted but have been restored to the storage folder.

