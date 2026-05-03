import json
import logging
import httpx
from typing import Optional
logger = logging.getLogger('ecosort.classifier')
OLLAMA_URL = 'http://localhost:11434/api/generate'
MODEL_NAME = 'gemma2:9b'
CLASSIFY_PROMPT_IMAGE = 'You are EcoSort\'s intelligent waste classification engine.\nA computer vision model and IoT sensor array have analyzed a physical waste sample.\nYour task: synthesize all data and determine the final waste category.\n\nCV ANALYSIS RESULT:\n{cv_data}\n\nSENSOR READINGS (MQ-135 gas, DHT22 humidity, DS18B20 temp, pH probe, metal detector, TCS3200 color):\n{sensor_data}\n\nBased on ALL available evidence, respond with ONLY a valid JSON object (no markdown, no explanation outside JSON):\n{{\n  "category": "<exactly one of: Organic Waste | Plastic Waste | Paper/Cardboard | Metal Waste | Glass Waste | Electronic Waste | Hazardous Waste>",\n  "confidence": <integer 1-99>,\n  "subcategory": "<specific item type e.g. \'Banana peel\', \'PET bottle #1\', \'Lithium battery\', \'Newspaper\'>",\n  "risk_level": "<low | medium | high>",\n  "key_signals": {{\n    "visual": ["<visual observation>", "<visual observation>", "<visual observation>"],\n    "sensor": ["<sensor insight>", "<sensor insight>"]\n  }},\n  "reasoning": "<2-3 sentences citing the most significant signals that determined this classification>"\n}}'
CLASSIFY_PROMPT_SENSOR = 'You are EcoSort\'s intelligent waste classification engine operating in SENSOR-ONLY mode.\nThe waste item is degraded, dark, or visually unidentifiable — only IoT sensor data is available.\n\nSENSOR READINGS:\n- Gas (MQ-135): {gas_ppm} ppm\n- Humidity (DHT22): {humidity_pct}%\n- Temperature (DS18B20): {temperature_c}°C\n- pH: {ph}\n- Metal Detection (Inductive): {metal_detected}\n- Color Sensor (TCS3200): {color_hex}\n\nClassify the waste category from these physical signals alone. \nRespond with ONLY a valid JSON object (no markdown, no explanation outside JSON):\n{{\n  "category": "<exactly one of: Organic Waste | Plastic Waste | Paper/Cardboard | Metal Waste | Glass Waste | Electronic Waste | Hazardous Waste>",\n  "confidence": <integer 1-99>,\n  "subcategory": "<best guess at specific item e.g. \'Decomposed food waste\', \'Unknown metal component\'>",\n  "risk_level": "<low | medium | high>",\n  "key_signals": {{\n    "visual": ["No visual data available — sensor-only mode"],\n    "sensor": ["<sensor insight>", "<sensor insight>", "<sensor insight>"]\n  }},\n  "reasoning": "<2-3 sentences explaining how the sensor readings led to this classification>"\n}}'
CLASSIFY_PROMPT_COMBINED = 'You are EcoSort\'s intelligent waste classification engine.\nFULL MULTI-MODAL FUSION MODE — both visual and real IoT sensor data available.\nYour task: synthesize ALL evidence to maximize classification accuracy. These are REAL sensor readings, not simulations.\n\nCV ANALYSIS RESULT:\n{cv_data}\n\nREAL SENSOR READINGS:\n{sensor_data}\n\nRespond with ONLY a valid JSON object (no markdown, no explanation outside JSON):\n{{\n  "category": "<exactly one of: Organic Waste | Plastic Waste | Paper/Cardboard | Metal Waste | Glass Waste | Electronic Waste | Hazardous Waste>",\n  "confidence": <integer 1-99>,\n  "subcategory": "<specific item type e.g. \'PET bottle\', \'Lithium battery\'>",\n  "risk_level": "<low | medium | high>",\n  "key_signals": {{\n    "visual": ["<visual observation>", "<visual observation>"],\n    "sensor": ["<real sensor insight>", "<real sensor insight>"]\n  }},\n  "reasoning": "<2-3 sentences citing how visual cues and sensor data combined to confirm this classification>"\n}}'

class Classifier:

    def check_ollama(self) -> bool:
        try:
            r = httpx.get('http://localhost:11434/api/tags', timeout=2.0)
            return r.status_code == 200
        except Exception:
            return False

    def classify(self, mode: str, cv_result: Optional[dict], sensor_data: dict) -> dict:
        if mode == 'combined' and cv_result:
            prompt = CLASSIFY_PROMPT_COMBINED.format(cv_data=json.dumps(cv_result, indent=2), sensor_data=json.dumps(sensor_data, indent=2))
        elif mode == 'image' and cv_result:
            prompt = CLASSIFY_PROMPT_IMAGE.format(cv_data=json.dumps(cv_result, indent=2), sensor_data=json.dumps(sensor_data, indent=2))
        else:
            prompt = CLASSIFY_PROMPT_SENSOR.format(**sensor_data)
        logger.info(f'[CLASSIFIER] Calling Ollama ({MODEL_NAME})...')
        if self.check_ollama():
            return self._call_ollama(prompt, sensor_data)
        else:
            logger.warning('[CLASSIFIER] Ollama unavailable. Using rule-based fallback.')
            return self._rule_based_fallback(cv_result, sensor_data)

    def _call_ollama(self, prompt: str, sensor_data: dict) -> dict:
        try:
            response = httpx.post(OLLAMA_URL, json={'model': MODEL_NAME, 'prompt': prompt, 'stream': False, 'options': {'temperature': 0.1, 'num_predict': 512}}, timeout=30.0)
            response.raise_for_status()
            raw = response.json()['response']
            result = self._parse_json(raw)
            result['simulated_sensors'] = sensor_data
            return result
        except httpx.TimeoutException:
            logger.error('[CLASSIFIER] Ollama timed out.')
            raise RuntimeError('LLM inference timed out. Ensure Ollama is running.')
        except Exception as e:
            logger.error(f'[CLASSIFIER] Ollama error: {e}')
            raise

    def _parse_json(self, text: str) -> dict:
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass
        import re
        match = re.search('```(?:json)?\\n?([\\s\\S]+?)\\n?```', text)
        if match:
            try:
                return json.loads(match.group(1).strip())
            except json.JSONDecodeError:
                pass
        match = re.search('\\{[\\s\\S]+\\}', text)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
        raise ValueError(f'Could not parse LLM response as JSON:\n{text[:300]}')

    def _rule_based_fallback(self, cv_result: Optional[dict], sensor_data: dict) -> dict:
        gas = sensor_data.get('gas_ppm', 50)
        ph = sensor_data.get('ph', 7.0)
        metal = sensor_data.get('metal_detected', False)
        humidity = sensor_data.get('humidity_pct', 50)
        if cv_result and cv_result.get('primary_category') and (cv_result['primary_category'] != 'Unknown'):
            category = cv_result['primary_category']
            confidence = int(cv_result.get('primary_confidence', 0.7) * 100)
        elif metal:
            category = 'Metal Waste'
            confidence = 78
        elif gas > 200 or ph < 4:
            category = 'Hazardous Waste'
            confidence = 72
        elif gas > 100 and humidity > 60:
            category = 'Organic Waste'
            confidence = 68
        elif ph < 6 and humidity > 55:
            category = 'Organic Waste'
            confidence = 65
        else:
            category = 'Plastic Waste'
            confidence = 55
        return {'category': category, 'confidence': confidence, 'subcategory': 'Identified sample', 'risk_level': 'high' if category == 'Hazardous Waste' else 'medium' if category in ['Electronic Waste'] else 'low', 'key_signals': {'visual': cv_result.get('visual_features', ['Unable to identify visually']) if cv_result else ['Sensor-only mode'], 'sensor': [f'Gas: {gas:.0f}ppm', f'pH: {ph:.1f}', f"Metal: {('detected' if metal else 'clear')}"]}, 'reasoning': f"Rule-based classification (LLM unavailable). Primary signal: {('CV detection' if cv_result else 'sensor data')}. Gas reading {gas:.0f}ppm and pH {ph:.1f} informed category selection.", 'simulated_sensors': sensor_data}