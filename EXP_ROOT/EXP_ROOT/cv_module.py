import io
import logging
import numpy as np
from PIL import Image
from typing import Optional
logger = logging.getLogger('ecosort.cv')
WASTE_MAP = {'banana': 'Organic Waste', 'apple': 'Organic Waste', 'orange': 'Organic Waste', 'broccoli': 'Organic Waste', 'carrot': 'Organic Waste', 'hot dog': 'Organic Waste', 'pizza': 'Organic Waste', 'sandwich': 'Organic Waste', 'cake': 'Organic Waste', 'donut': 'Organic Waste', 'bottle': 'Plastic Waste', 'cup': 'Plastic Waste', 'wine glass': 'Plastic Waste', 'bowl': 'Plastic Waste', 'book': 'Paper/Cardboard', 'suitcase': 'Paper/Cardboard', 'scissors': 'Metal Waste', 'knife': 'Metal Waste', 'fork': 'Metal Waste', 'spoon': 'Metal Waste', 'can': 'Metal Waste', 'cell phone': 'Electronic Waste', 'laptop': 'Electronic Waste', 'tv': 'Electronic Waste', 'remote': 'Electronic Waste', 'keyboard': 'Electronic Waste', 'mouse': 'Electronic Waste', 'clock': 'Electronic Waste', 'microwave': 'Electronic Waste', 'fire hydrant': 'Hazardous Waste', 'vase': 'Glass Waste'}
VISUAL_DESCRIPTORS = {'Organic Waste': ['organic fibrous texture', 'irregular decomposing surface', 'natural color variation'], 'Plastic Waste': ['smooth synthetic surface', 'uniform polymer sheen', 'mold-formed geometry'], 'Paper/Cardboard': ['fibrous paper texture', 'flat rectangular form', 'printed surface markings'], 'Metal Waste': ['metallic specular highlights', 'rigid structural geometry', 'oxide surface patterns'], 'Glass Waste': ['transparent or translucent body', 'smooth curved glass surface', 'light refraction visible'], 'Electronic Waste': ['circuit board components', 'mixed material construction', 'electronic port visible'], 'Hazardous Waste': ['chemical container markings', 'warning label present', 'sealed containment form']}

class CVModule:

    def __init__(self, model_path: str='yolov8n.pt'):
        self.model = None
        self.model_loaded = False
        self._load_model(model_path)

    def _load_model(self, model_path: str):
        try:
            from ultralytics import YOLO
            self.model = YOLO(model_path)
            self.model_loaded = True
            logger.info(f'[CV] YOLOv8 loaded: {model_path}')
        except ImportError:
            logger.warning('[CV] ultralytics not installed. Running in mock mode.')
            self.model_loaded = False
        except Exception as e:
            logger.error(f'[CV] Model load failed: {e}')
            self.model_loaded = False

    def analyze(self, image_bytes: bytes) -> dict:
        img = Image.open(io.BytesIO(image_bytes)).convert('RGB')
        if self.model_loaded and self.model:
            return self._run_yolo(img)
        else:
            return self._mock_analysis(img)

    def _run_yolo(self, img: Image.Image) -> dict:
        results = self.model(img, verbose=False, conf=0.25)
        detections = []
        for r in results:
            for box in r.boxes:
                cls_id = int(box.cls[0])
                cls_name = self.model.names[cls_id]
                conf = float(box.conf[0])
                waste_cat = WASTE_MAP.get(cls_name, None)
                if waste_cat:
                    bbox = box.xyxy[0].tolist()
                    detections.append({'class': cls_name, 'confidence': round(conf, 3), 'waste_category': waste_cat, 'bbox': [round(x, 1) for x in bbox]})
        detections.sort(key=lambda x: x['confidence'], reverse=True)
        primary = detections[0] if detections else None
        category = primary['waste_category'] if primary else 'Unknown'
        features = VISUAL_DESCRIPTORS.get(category, ['unidentified object', 'unclear material composition'])
        return {'detections': detections, 'primary_class': primary['class'] if primary else 'unknown', 'primary_category': category, 'primary_confidence': primary['confidence'] if primary else 0.0, 'visual_features': features, 'detection_count': len(detections)}

    def _mock_analysis(self, img: Image.Image) -> dict:
        arr = np.array(img.resize((64, 64)))
        avg_r, avg_g, avg_b = (arr[:, :, 0].mean(), arr[:, :, 1].mean(), arr[:, :, 2].mean())
        if avg_g > avg_r and avg_g > avg_b:
            cat = 'Organic Waste'
        elif avg_b > avg_r and avg_b > avg_g:
            cat = 'Plastic Waste'
        elif avg_r > 150 and avg_g > 100:
            cat = 'Hazardous Waste'
        else:
            cat = 'Metal Waste'
        return {'detections': [{'class': 'unknown_object', 'confidence': 0.62, 'waste_category': cat, 'bbox': [0, 0, 100, 100]}], 'primary_class': 'unknown_object', 'primary_category': cat, 'primary_confidence': 0.62, 'visual_features': VISUAL_DESCRIPTORS.get(cat, ['unknown visual features']), 'detection_count': 1, 'mock': True}