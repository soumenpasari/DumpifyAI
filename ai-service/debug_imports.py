
print("Testing imports...")
try:
    import numpy
    print("numpy imported")
except ImportError as e:
    print(f"numpy failed: {e}")

try:
    import cv2
    print("opencv imported")
except ImportError as e:
    print(f"opencv failed: {e}")

try:
    import onnxruntime
    print("onnxruntime imported")
except ImportError as e:
    print(f"onnxruntime failed: {e}")

try:
    import insightface
    print("insightface imported")
except ImportError as e:
    print(f"insightface failed: {e}")

try:
    import torch
    print("torch imported")
except ImportError as e:
    print(f"torch failed: {e}")

try:
    from fastapi import FastAPI
    print("fastapi imported")
except ImportError as e:
    print(f"fastapi failed: {e}")

print("Import test complete.")
