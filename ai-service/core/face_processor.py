import insightface
from insightface.app import FaceAnalysis
import cv2
import numpy as np
from sklearn.cluster import DBSCAN
import logging
import uuid
import os

logger = logging.getLogger(__name__)

class FaceProcessor:
    def __init__(self):
        # Initialize FaceAnalysis (this downloads models if not present)
        # providers=['CUDAExecutionProvider', 'CPUExecutionProvider'] if GPU available
        self.app = FaceAnalysis(providers=['CPUExecutionProvider'])
        self.app.prepare(ctx_id=0, det_size=(640, 640))
        logger.info("InsightFace model loaded.")

    async def process_batch(self, media_items, existing_groups=[]):
        """
        Process a list of media items to detect and cluster faces.
        Matches against existing_groups first, then clusters the remaining.
        """
        logger.info(f"FaceProcessor: Processing {len(media_items)} items with {len(existing_groups)} existing groups")
        
        all_faces = [] # List of face_info dicts
        
        # 1. Detection Phase
        for item in media_items:
            try:
                # We expect item to check file existence before calling this service, but good to be safe
                if not os.path.exists(item.path):
                    continue
                    
                img = cv2.imread(item.path)
                if img is None:
                    continue

                faces = self.app.get(img)
                
                for face in faces:
                    face_info = {
                        "media_id": item.media_id,
                        "path": item.path,
                        "embedding": face.embedding,
                        "bbox": face.bbox.astype(int).tolist(),
                        "kps": face.kps.astype(int).tolist(),
                        "det_score": float(face.det_score)
                    }
                    all_faces.append(face_info)

            except Exception as e:
                logger.error(f"Error processing {item.path}: {e}")

        if not all_faces:
            return []

        # 2. Matching Phase (Against Existing Groups)
        matched_results = {} # group_id -> { person_id, display_name, media_ids, ... }
        unmatched_faces = []
        
        # Pre-process existing groups for faster lookup? 
        # existing_groups is list of { group_id, mean_descriptor, name }
        
        for face in all_faces:
            best_match_id = None
            best_score = -1.0
            
            # Simple linear search for best match (O(N*M)) - ok for small-medium N, M
            # Cosine Sim: dot product of normalized vectors
            # embeddings from InsightFace are usually normalized (or close to it)
            # stored mean_descriptors should also be normalized.
            
            face_emb = face["embedding"]
            face_emb_norm = face_emb / np.linalg.norm(face_emb)
            
            for group in existing_groups:
                if not group.mean_descriptor or len(group.mean_descriptor) == 0:
                    continue
                    
                group_emb = np.array(group.mean_descriptor)
                group_emb_norm = group_emb / np.linalg.norm(group_emb)
                
                score = np.dot(face_emb_norm, group_emb_norm)
                
                # Threshold? 0.4-0.5 is usually good for ArcFace cosine sim
                if score > 0.45 and score > best_score:
                    best_score = score
                    best_match_id = group.group_id
            
            if best_match_id:
                # Add to matched results
                if best_match_id not in matched_results:
                     matched_results[best_match_id] = {
                         "person_id": best_match_id, # External ID
                         "display_name": "Existing", # Backend handles name
                         "media_ids": set(),
                         "avatar_face": face, # Update candidate?
                         "mean_descriptor": [] # Not updating mean here for now
                     }
                matched_results[best_match_id]["media_ids"].add(face["media_id"])
            else:
                unmatched_faces.append(face)

        # 3. Clustering Phase (On Unmatched Faces)
        new_groups = {}
        
        if unmatched_faces:
            embeddings = [f["embedding"] for f in unmatched_faces]
            X = np.array(embeddings)
            norm = np.linalg.norm(X, axis=1)
            X = X / norm[:, np.newaxis]
            
            # DBSCAN
            clustering = DBSCAN(eps=0.65, min_samples=1, metric='euclidean').fit(X)
            labels = clustering.labels_
            
            for idx, label in enumerate(labels):
                person_label = str(label)
                # Assign unique ID to new clusters
                # Note: label comes from DBSCAN, so it groups same-person faces together
                
                # Use a temp dictionary to aggregate by label first
                if person_label not in new_groups:
                    new_groups[person_label] = {
                         "person_id": str(uuid.uuid4()),
                         "display_name": f"New Person {label}",
                         "media_ids": set(),
                         "avatar_face": unmatched_faces[idx],
                         "mean_descriptor": unmatched_faces[idx]["embedding"].tolist() # Init with first face
                    }
                
                new_groups[person_label]["media_ids"].add(unmatched_faces[idx]["media_id"])
                
                if unmatched_faces[idx]["det_score"] > new_groups[person_label]["avatar_face"]["det_score"]:
                    new_groups[person_label]["avatar_face"] = unmatched_faces[idx]


        # 4. Format Output (Combine Matched + New)
        formatted_people = []
        
        # Add matched
        for gid, group in matched_results.items():
            formatted_people.append({
                "person_id": group["person_id"],
                "display_name": group["display_name"],
                "avatar_path": "", # Don't overwrite avatar for existing
                "media_ids": list(group["media_ids"]),
                "mean_descriptor": [] # No update
            })
            
        # Add new
        for label, group in new_groups.items():
            avatar_path = self._save_avatar_crop(group["avatar_face"], group["person_id"])
            formatted_people.append({
                "person_id": group["person_id"],
                "display_name": group["display_name"],
                "avatar_path": avatar_path,
                "media_ids": list(group["media_ids"]),
                "mean_descriptor": group["mean_descriptor"] 
            })

        return formatted_people

    def _save_avatar_crop(self, face_info, person_id):
        try:
            # We need a place to store avatars. 
            # Ideally Node.js serves them, so we might save to a shared volume or Node's public dir.
            # Let's assume a 'public/avatars' dir relative to where Node is?
            # Or just return a data URL?
            # The prompt says: "avatar_path: /avatars/person_a12.jpg"
            # This implies a file on disk.
            
            # Use absolute path to the Dumpify/client/public/avatars (if Next.js)
            # user workspace is /home/soumen-pasari/Code/Pet projects/Dumpify
            # Next.js public: client/public/avatars
            
            # Use dynamic path relative to this file
            # core/face_processor.py -> ../../client/public/avatars
            current_dir = os.path.dirname(os.path.abspath(__file__))
            project_root = os.path.dirname(os.path.dirname(current_dir))
            base_dir = os.path.join(project_root, "client", "public", "avatars")
            os.makedirs(base_dir, exist_ok=True)
            
            filename = f"{person_id}.jpg"
            out_path = os.path.join(base_dir, filename)
            
            # Re-read image (inefficient but safe)
            img = cv2.imread(face_info["path"])
            bbox = face_info["bbox"]
            
            # Crop with padding
            h, w, _ = img.shape
            x1, y1, x2, y2 = bbox
            pad_w = int((x2 - x1) * 0.2)
            pad_h = int((y2 - y1) * 0.2)
            
            x1 = max(0, x1 - pad_w)
            y1 = max(0, y1 - pad_h)
            x2 = min(w, x2 + pad_w)
            y2 = min(h, y2 + pad_h)
            
            crop = img[y1:y2, x1:x2]
            cv2.imwrite(out_path, crop)
            
            return f"/avatars/{filename}"
            
        except Exception as e:
            logger.error(f"Failed to save avatar: {e}")
            return ""

