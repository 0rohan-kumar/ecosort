from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import uvicorn
import logging
import json
from cv_module import CVModule
from sensor_module import SensorModule
from classifier import Classifier
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger('ecosort')
app = FastAPI(title='EcoSort AI Backend', description='Multi-modal waste classification: YOLOv8 CV + IoT Sensors + LLM reasoning', version='2.0.0')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:3000', 'http://localhost:5173'], allow_credentials=True, allow_methods=['*'], allow_headers=['*'])
cv = CVModule()
sensor_sim = SensorModule()
classifier = Classifier()

class SensorInput(BaseModel):
    gas_ppm: float = Field(..., ge=0, le=1000, description='MQ-135 gas sensor reading in ppm')
    humidity_pct: float = Field(..., ge=0, le=100, description='DHT22 relative humidity %')
    temperature_c: float = Field(..., ge=-10, le=85, description='DS18B20 temperature in °C')
    ph: float = Field(..., ge=0, le=14, description='pH probe reading')
    metal_detected: bool = Field(..., description='Inductive proximity sensor result')
    color_hex: str = Field(..., description='TCS3200 dominant color in hex format e.g. #8B7355')

class ClassificationResult(BaseModel):
    category: str
    confidence: int
    subcategory: str
    risk_level: str
    key_signals: dict
    simulated_sensors: dict
    reasoning: str
    mode: str
    cv_detections: Optional[list] = None

@app.get('/')
def root():
    return {'system': 'EcoSort', 'status': 'online', 'version': '2.0.0'}

@app.get('/health')
def health():
    return {'status': 'ok', 'cv_model': cv.model_loaded, 'llm_available': classifier.check_ollama()}

@app.post('/analyze-image', response_model=ClassificationResult)
async def analyze_image(image: UploadFile=File(...), sensors: Optional[str]=Form(None)):
    if not image.content_type.startswith('image/'):
        raise HTTPException(status_code=400, detail='File must be an image')
    logger.info(f'[ANALYZE-IMAGE] Processing: {image.filename} (Sensors provided: {sensors is not None})')
    try:
        image_bytes = await image.read()
        cv_result = cv.analyze(image_bytes)
        logger.info(f"[CV] Detections: {cv_result['detections']}")
        if sensors:
            try:
                sensor_data = json.loads(sensors)
                mode = 'combined'
            except Exception as e:
                logger.error(f'Failed to parse sensor JSON: {e}')
                sensor_data = sensor_sim.simulate_for_cv_result(cv_result)
                mode = 'image'
        else:
            sensor_data = sensor_sim.simulate_for_cv_result(cv_result)
            mode = 'image'
        result = classifier.classify(mode=mode, cv_result=cv_result, sensor_data=sensor_data)
        result['mode'] = mode
        result['cv_detections'] = cv_result.get('detections', [])
        logger.info(f"[CLASSIFY] Mode={mode} → {result['category']} ({result['confidence']}%)")
        return result
    except Exception as e:
        logger.error(f'[ERROR] {e}')
        raise HTTPException(status_code=500, detail=str(e))

@app.post('/analyze-sensor', response_model=ClassificationResult)
async def analyze_sensor(sensors: SensorInput):
    logger.info(f'[ANALYZE-SENSOR] gas={sensors.gas_ppm}ppm pH={sensors.ph} metal={sensors.metal_detected}')
    try:
        result = classifier.classify(mode='sensor', cv_result=None, sensor_data=sensors.dict())
        result['mode'] = 'sensor'
        result['simulated_sensors'] = sensors.dict()
        result['cv_detections'] = None
        logger.info(f"[CLASSIFY] → {result['category']} ({result['confidence']}%)")
        return result
    except Exception as e:
        logger.error(f'[ERROR] {e}')
        raise HTTPException(status_code=500, detail=str(e))
if __name__ == '__main__':
    uvicorn.run('main:app', host='0.0.0.0', port=8000, reload=True)