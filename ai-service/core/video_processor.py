import subprocess
import os
import shutil
import uuid
import logging
from typing import List

logger = logging.getLogger(__name__)

class VideoProcessor:
    def __init__(self):
        pass

    async def extract_frames(self, media_items) -> tuple[List[dict], str]:
        """
        Extract keyframes from videos.
        Returns (list of dicts, temp_dir_path)
        """
        logger.info(f"VideoProcessor: Extracting frames for {len(media_items)} videos")
        
        all_frames = []
        temp_dir = os.path.join(os.getcwd(), "temp_frames_" + str(uuid.uuid4()))
        os.makedirs(temp_dir, exist_ok=True)
        
        try:
            for item in media_items:
                vid_temp_dir = os.path.join(temp_dir, item.media_id)
                os.makedirs(vid_temp_dir, exist_ok=True)
                
                frame_pattern = os.path.join(vid_temp_dir, "frame_%03d.jpg")
                
                # Absolute path to ffmpeg
                ffmpeg_path = "/home/soumen-pasari/Code/Pet projects/Dumpify/server/node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
                
                cmd = [
                    ffmpeg_path, "-i", item.path,
                    "-vf", "fps=0.5", # One frame every 2 seconds
                    "-q:v", "2",      # High quality jpg
                    frame_pattern,
                    "-y" # Overwrite
                ]
                
                try:
                    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
                except Exception as e:
                    logger.error(f"FFmpeg failed for {item.path}: {e}")
                    continue
                
                # Collect frames
                if os.path.exists(vid_temp_dir):
                    for f in os.listdir(vid_temp_dir):
                        if f.endswith(".jpg"):
                            all_frames.append({
                                "media_id": item.media_id,
                                "path": os.path.join(vid_temp_dir, f),
                                "type": "image",
                                "is_frame": True
                            })
            
            return all_frames, temp_dir

        except Exception as e:
            logger.error(f"Video Extraction Error: {e}")
            return [], temp_dir
