# Real-World Computer Vision Mapper

This project uses a single camera to estimate depth and 3D spatial coordinates of an object (using a face by default) via the pinhole camera model.

## Setup Instructions

Please follow these steps in order:

1. **Run `setup.bat`**
   - Double-click `setup.bat` to automatically install the required dependencies (`opencv-python` and `numpy`).

2. **Run `startup.bat`**
   - Once setup is complete, double-click `startup.bat` to launch the mapper application.

## How to Use

When the application opens, it will proceed in two phases:

### Phase 1: Calibration
Instead of relying on a static reference image saved on disk, **you will click/capture the reference image live** every time you run the setup.
- The app will open your webcam feed.
- Position yourself (or the target face) exactly **76.2 cm** away from the camera.
- Wait for a red bounding box to appear around your face.
- Press the **`c`** key to capture the reference frame. This instantly calibrates your camera's focal length.

### Phase 2: Spatial Mapping
- After calibration, the system begins real-time tracking.
- The UI will display:
  - **Z (Depth):** Your real-world distance from the camera.
  - **X (Horizontal):** Your real-world horizontal offset from the camera's center.
  - **Y (Vertical):** Your real-world vertical offset from the camera's center.
- Press **`q`** at any time to exit the application.

## How it Works
The mapper uses the live reference image to dynamically calculate the camera's intrinsic focal length. Using this focal length and a known real-world width (default 14.3 cm for a face), it estimates depth. The X and Y spatial coordinates are then derived by mapping the 2D image coordinates back to 3D world coordinates using the estimated depth constraint.
