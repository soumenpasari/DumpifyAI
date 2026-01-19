from transformers import CLIPProcessor, CLIPModel
from PIL import Image
import torch
import logging

logger = logging.getLogger(__name__)

class SceneProcessor:
    def __init__(self):
        # Load CLIP functionality
        self.categories = [
            "beach", "mountain", "city", "indoor", "food", 
            "sunset", "crowd", "nature", "street", "office",
            "party", "concert", "snow", "forest", "night"
        ]
        
        self.model_name = "openai/clip-vit-base-patch32"
        # Check for GPU
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        
        try:
            self.model = CLIPModel.from_pretrained(self.model_name).to(self.device)
            self.processor = CLIPProcessor.from_pretrained(self.model_name)
            logger.info("CLIP model loaded.")
        except Exception as e:
            logger.error(f"Failed to load CLIP: {e}")
            self.model = None

    async def process_batch(self, media_items):
        """
        Classify a list of images into scenes.
        """
        if not self.model:
            return []

        logger.info(f"SceneProcessor: Processing {len(media_items)} items")
        
        results = {} # scene_id -> { scene_name, media_ids }
        
        # Initialize results map
        for cat in self.categories:
            results[cat] = {
                "scene_id": cat,
                "scene_name": cat.capitalize(),
                "media_ids": [],
                "thumbnail_media_id": None
            }

        batch_images = []
        valid_items = []
        
        for item in media_items:
            try:
                # PIL Image for CLIP
                image = Image.open(item.path)
                batch_images.append(image)
                valid_items.append(item)
            except Exception as e:
                logger.error(f"Error loading image for scene {item.path}: {e}")

        if not valid_items:
            return []

        # Process in chunks to avoid OOM?
        # CLIP inputs can be batched easily.
        
        try:
            inputs = self.processor(
                text=self.categories, 
                images=batch_images, 
                return_tensors="pt", 
                padding=True
            ).to(self.device)
            
            with torch.no_grad():
                outputs = self.model(**inputs)
                
            # probs: [batch_size, num_categories]
            probs = outputs.logits_per_image.softmax(dim=1)
            
            for idx, item in enumerate(valid_items):
                # Get top category
                top_prob, top_idx = probs[idx].topk(1)
                
                # Threshold logic (e.g. > 20% confidence?)
                # Softmax sums to 1, so 1/15 categories ~ 6%. 
                # Let's say dominant if > 0.2
                confidence = top_prob.item()
                category = self.categories[top_idx.item()]
                
                if confidence > 0.2:
                    results[category]["media_ids"].append(item.media_id)
                    # Set thumb if not set
                    if not results[category]["thumbnail_media_id"]:
                         results[category]["thumbnail_media_id"] = item.media_id
            
        except Exception as e:
            logger.error(f"CLIP Inference failed: {e}")
            return []

        # Format output (remove empty scenes)
        formatted_scenes = []
        for cat, data in results.items():
            if data["media_ids"]:
                formatted_scenes.append(data)
                
        return formatted_scenes
