
import os
import sys

print(f"Python executable: {sys.executable}")

try:
    import imageio_ffmpeg
    exe = imageio_ffmpeg.get_ffmpeg_exe()
    print(f"imageio_ffmpeg.get_ffmpeg_exe() returned: '{exe}'")
    if os.path.exists(exe):
        print("File exists.")
    else:
        print("File DOES NOT exist.")
except ImportError:
    print("Could not import imageio_ffmpeg")
except Exception as e:
    print(f"Error: {e}")
