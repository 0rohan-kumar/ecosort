import random
import logging
from typing import Optional
logger = logging.getLogger('ecosort.sensor')
SENSOR_PROFILES = {'Organic Waste': {'gas_ppm': (120, 200), 'humidity_pct': (65, 90), 'temperature_c': (24, 35), 'ph': (4.0, 6.5), 'metal_detected': False, 'color_range': [(80, 60, 20), (200, 180, 60)]}, 'Plastic Waste': {'gas_ppm': (20, 60), 'humidity_pct': (30, 55), 'temperature_c': (22, 28), 'ph': (6.5, 7.5), 'metal_detected': False, 'color_range': [(30, 80, 160), (200, 230, 255)]}, 'Paper/Cardboard': {'gas_ppm': (30, 70), 'humidity_pct': (40, 65), 'temperature_c': (22, 26), 'ph': (5.5, 7.0), 'metal_detected': False, 'color_range': [(180, 160, 120), (230, 220, 190)]}, 'Metal Waste': {'gas_ppm': (10, 40), 'humidity_pct': (35, 55), 'temperature_c': (21, 27), 'ph': (6.0, 8.0), 'metal_detected': True, 'color_range': [(100, 100, 100), (200, 200, 200)]}, 'Glass Waste': {'gas_ppm': (5, 25), 'humidity_pct': (30, 50), 'temperature_c': (20, 25), 'ph': (6.5, 7.5), 'metal_detected': False, 'color_range': [(150, 200, 180), (180, 230, 220)]}, 'Electronic Waste': {'gas_ppm': (50, 120), 'humidity_pct': (25, 45), 'temperature_c': (22, 30), 'ph': (5.0, 7.0), 'metal_detected': True, 'color_range': [(30, 50, 30), (80, 100, 80)]}, 'Hazardous Waste': {'gas_ppm': (200, 450), 'humidity_pct': (20, 70), 'temperature_c': (20, 40), 'ph': (1.0, 4.0), 'metal_detected': False, 'color_range': [(180, 60, 60), (255, 100, 50)]}}

def _rand(lo: float, hi: float, decimals: int=1) -> float:
    return round(random.uniform(lo, hi), decimals)

def _rand_color(rgb_lo: tuple, rgb_hi: tuple) -> str:
    r = int(random.uniform(rgb_lo[0], rgb_hi[0]))
    g = int(random.uniform(rgb_lo[1], rgb_hi[1]))
    b = int(random.uniform(rgb_lo[2], rgb_hi[2]))
    r, g, b = (min(255, r), min(255, g), min(255, b))
    return f'#{r:02X}{g:02X}{b:02X}'

class SensorModule:

    def simulate_for_cv_result(self, cv_result: dict) -> dict:
        category = cv_result.get('primary_category', 'Unknown')
        profile = SENSOR_PROFILES.get(category, SENSOR_PROFILES['Organic Waste'])
        gas = _rand(*profile['gas_ppm'], 1)
        humidity = _rand(*profile['humidity_pct'], 1)
        temp = _rand(*profile['temperature_c'], 1)
        ph = _rand(*profile['ph'], 2)
        metal = profile['metal_detected']
        color = _rand_color(*profile['color_range'])
        result = {'gas_ppm': gas, 'humidity_pct': humidity, 'temperature_c': temp, 'ph': ph, 'metal_detected': metal, 'color_hex': color}
        logger.info(f"[SENSOR] Simulated for '{category}': {result}")
        return result

    def interpret(self, sensor_data: dict) -> dict:
        signals = []
        gas = sensor_data.get('gas_ppm', 0)
        if gas > 200:
            signals.append(f'High gas concentration {gas:.0f}ppm — chemical/organic decomposition')
        elif gas > 100:
            signals.append(f'Elevated gas {gas:.0f}ppm — organic matter suspected')
        else:
            signals.append(f'Low gas reading {gas:.0f}ppm — stable material')
        ph = sensor_data.get('ph', 7.0)
        if ph < 5:
            signals.append(f'Acidic pH {ph:.1f} — decomposing organic or hazardous chemical')
        elif ph > 9:
            signals.append(f'Alkaline pH {ph:.1f} — chemical waste indicator')
        else:
            signals.append(f'Neutral pH {ph:.1f} — inorganic or stable material')
        if sensor_data.get('metal_detected'):
            signals.append('Metal positive — ferrous/non-ferrous component present')
        humidity = sensor_data.get('humidity_pct', 50)
        if humidity > 70:
            signals.append(f'High humidity {humidity:.0f}% — wet organic material')
        return signals