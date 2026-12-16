"""PlasmoLens inference API — a thin HTTP wrapper around ``plasmolens.analysis``.

The decoder pixel cap must be set before OpenCV is first imported (OpenCV reads
``OPENCV_IO_MAX_IMAGE_PIXELS`` at load time):
https://docs.opencv.org/4.x/d6/dea/tutorial_env_reference.html
"""

import os

# Same default as Settings.max_pixels (MAX_IMAGE_PIXELS).
os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS",
                      os.environ.get("MAX_IMAGE_PIXELS", str(4 * 1024 * 1024)))

__version__ = "0.1.0"
