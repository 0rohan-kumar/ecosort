import cv2

# Constants for distance calculation
KNOWN_DISTANCE = 76.2  # Known distance from camera to object in cm
KNOWN_WIDTH = 14.3     # Known width of the object in cm (approx face width)

# Colors for drawing
GREEN = (0, 255, 0)
RED = (0, 0, 255)
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
CYAN = (255, 255, 0)

# Font settings
fonts = cv2.FONT_HERSHEY_COMPLEX

# Load the face detection model from OpenCV's built-in data path
# This avoids needing to manually download the haarcascade XML file
face_detector = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")

def get_object_data(image):
    gray_image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    # Detect faces
    objects = face_detector.detectMultiScale(gray_image, scaleFactor=1.3, minNeighbors=5)
    
    if len(objects) > 0:
        # Assuming the first detected face is our target
        x, y, w, h = objects[0]
        return w, h, x, y
    return 0, 0, 0, 0

def calculate_spatial_coords(x_center, y_center, distance, focal_length, frame_w, frame_h):
    # Principal point assumed to be the center of the image
    cx = frame_w / 2
    cy = frame_h / 2
    
    # Calculate real-world X and Y using the pinhole camera model equations:
    # X = (u - cx) * Z / fx
    # Y = (v - cy) * Z / fy
    real_x = (x_center - cx) * distance / focal_length
    real_y = (y_center - cy) * distance / focal_length
    
    return real_x, real_y

def main():
    # Initialize the webcam
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("Error: Could not open webcam.")
        return

    focal_length = None
    frame_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    frame_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    
    print("=== Real-World Spatial Mapper Started ===")
    print(f"1. Please place the object (face) at exactly {KNOWN_DISTANCE} cm from the camera.")
    print("2. Press 'c' to capture the reference image and calibrate.")
    print("3. Press 'q' at any time to quit.\n")

    # --- Phase 1: Calibration (Click reference image) ---
    while focal_length is None:
        ret, frame = cap.read()
        if not ret:
            print("Failed to grab frame.")
            break
            
        display_frame = frame.copy()
        w, h, x, y = get_object_data(frame)
        
        # UI Overlay for Calibration
        cv2.rectangle(display_frame, (0, 0), (frame_w, 60), BLACK, -1)
        if w != 0:
            cv2.rectangle(display_frame, (x, y), (x + w, y + h), RED, 2)
            cv2.putText(display_frame, "Face Detected! Press 'c' to Calibrate", (20, 35), fonts, 0.7, CYAN, 2)
        else:
            cv2.putText(display_frame, f"Looking for face... (Stand at {KNOWN_DISTANCE}cm)", (20, 35), fonts, 0.7, WHITE, 2)
            
        cv2.imshow("Calibration Phase", display_frame)
        
        key = cv2.waitKey(1) & 0xFF
        if key == ord('c') and w != 0:
            # Calibrate using the reference image captured at this exact moment
            focal_length = (w * KNOWN_DISTANCE) / KNOWN_WIDTH
            print(f"Calibration successful! Calculated Focal Length: {focal_length:.2f}")
            cv2.destroyWindow("Calibration Phase")
            break
        elif key == ord('q'):
            cap.release()
            cv2.destroyAllWindows()
            return

    # --- Phase 2: Real-time Mapping ---
    print("=== Mapping Phase Started ===")
    print("Tracking spatial coordinates. Press 'q' to quit.")
    
    while True:
        ret, frame = cap.read()
        if not ret:
            break
            
        w, h, x, y = get_object_data(frame)
        
        if w != 0:
            # Calculate distance (Z-axis)
            distance = (KNOWN_WIDTH * focal_length) / w
            
            # Calculate object center in image coordinates
            x_center = x + w / 2
            y_center = y + h / 2
            
            # Calculate spatial coordinates (X and Y axes)
            real_x, real_y = calculate_spatial_coords(x_center, y_center, distance, focal_length, frame_w, frame_h)
            
            # Visualizations
            # Draw bounding box
            cv2.rectangle(frame, (x, y), (x + w, y + h), GREEN, 2)
            
            # Draw center point
            cv2.circle(frame, (int(x_center), int(y_center)), 5, RED, -1)
            
            # Draw crosshairs at the center of the screen
            cv2.line(frame, (int(frame_w/2), 0), (int(frame_w/2), frame_h), (200, 200, 200), 1)
            cv2.line(frame, (0, int(frame_h/2)), (frame_w, int(frame_h/2)), (200, 200, 200), 1)
            
            # UI Overlay for Data
            # Dark semi-transparent background for text
            overlay = frame.copy()
            cv2.rectangle(overlay, (10, 10), (450, 140), BLACK, -1)
            alpha = 0.6
            cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0, frame)
            
            cv2.putText(frame, f"Z (Depth): {distance:.2f} cm", (20, 45), fonts, 0.7, GREEN, 2)
            cv2.putText(frame, f"X (Horizontal): {real_x:.2f} cm", (20, 80), fonts, 0.7, CYAN, 2)
            # Invert real_y so that moving UP is positive Y in our coordinate display
            cv2.putText(frame, f"Y (Vertical): {-real_y:.2f} cm", (20, 115), fonts, 0.7, CYAN, 2) 

        cv2.imshow("Spatial Mapper", frame)
        
        if cv2.waitKey(1) & 0xFF == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()

if __name__ == "__main__":
    main()
