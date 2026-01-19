# Dumpify

![Dumpify Logo](client/public/logo/PNG/block-whitecopy.png)

Dumpify is a self-hosted media backup and management solution that leverages AI for intelligent organization. It allows users to store photos and videos, automatically detecting faces and scenes to organize content into smart albums.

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

## ✨ Features
*   **Media Gallery**: Upload and view photos and videos.
*   **Face Recognition**: Automatically identifies and groups people.
*   **Scene Detection**: Categorizes photos by content (e.g., nature, urban).
*   **Smart Albums**: Auto-generated collections based on AI analysis.
