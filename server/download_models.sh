#!/bin/bash
mkdir -p ./models
cd ./models

BASE_URL="https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights"

# SSD MobileNet V1
curl -O "$BASE_URL/ssd_mobilenetv1_model-weights_manifest.json"
curl -O "$BASE_URL/ssd_mobilenetv1_model-shard1"
curl -O "$BASE_URL/ssd_mobilenetv1_model-shard2"

# Face Landmark 68
curl -O "$BASE_URL/face_landmark_68_model-weights_manifest.json"
curl -O "$BASE_URL/face_landmark_68_model-shard1"

# Face Recognition
curl -O "$BASE_URL/face_recognition_model-weights_manifest.json"
curl -O "$BASE_URL/face_recognition_model-shard1"
curl -O "$BASE_URL/face_recognition_model-shard2"

echo "Models downloaded to ./models"
