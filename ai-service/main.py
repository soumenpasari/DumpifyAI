from fastapi import FastAPI, HTTPException, Body
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import logging
from core.face_processor import FaceProcessor
from core.scene_processor import SceneProcessor
from core.video_processor import VideoProcessor
import os
import shutil

# Setup Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Dumpify AI Microservice")

# Initialize Processors
face_processor = FaceProcessor()
scene_processor = SceneProcessor()
video_processor = VideoProcessor()

@app.on_event("startup")
async def startup_event():
    logger.info("Starting up AI Service...")
    pass

class MediaItem(BaseModel):
    media_id: str
    path: str
    type: str # 'image' | 'video'

class ExistingGroup(BaseModel):
    group_id: str
    mean_descriptor: List[float]
    name: Optional[str] = None

class ScanRequest(BaseModel):
    media: List[MediaItem]
    existing_groups: Optional[List[ExistingGroup]] = []

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/scan/gallery")
async def scan_gallery(request: ScanRequest):
    logger.info(f"Received scan request for {len(request.media)} items with {len(request.existing_groups)} existing groups")
    
    results = {
        "people": [],
        "scenes": []
    }
    
    images = [m for m in request.media if m.type == 'image']
    videos = [m for m in request.media if m.type == 'video']
    
    # List of items to process for Face/Scene
    # Can be MediaItem objects or dicts with consistent structure
    # FaceProcessor expects {path, media_id}
    
    # We convert Pydantic models to Mock objects or Dicts
    items_to_process = []
    for img in images:
        items_to_process.append(img)
        
    temp_dir = None
    
    try:
        # Extract Video Frames
        if videos:
            frames, temp_dir = await video_processor.extract_frames(videos)
            logger.info(f"Extracted {len(frames)} frames from videos")
            
            # Convert dicts to objects compatible with MediaItem access pattern (.path, .media_id)
            class FrameWrapper:
                def __init__(self, data):
                    self.path = data['path']
                    self.media_id = data['media_id']
                    self.type = 'image'
                    
            for f in frames:
                items_to_process.append(FrameWrapper(f))

        if items_to_process:
            logger.info(f"Running AI on {len(items_to_process)} total items (Images + Frames)")
            
            # Global Face Clustering
            face_results = await face_processor.process_batch(items_to_process, request.existing_groups)
            results["people"] = face_results
            
            # Global Scene Detection
            scene_results = await scene_processor.process_batch(items_to_process)
            results["scenes"] = scene_results
            
    except Exception as e:
        logger.error(f"Scan failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Cleanup temp frames
        if temp_dir and os.path.exists(temp_dir):
            shutil.rmtree(temp_dir)
            logger.info(f"Cleaned up temp dir: {temp_dir}")
        
    return results
