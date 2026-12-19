"""
Regional endpoints and metadata for Central America (SV, GT, PA).
"""

from typing import Dict, Any

REGIONS: Dict[str, Dict[str, Any]] = {
    "sv": {
        "auth_url": "https://id.wompi.sv",
        "api_url": "https://api.wompi.sv",
        "default_currency": "USD",
        "supported_currencies": ["USD", "BTC"],
    },
    "gt": {
        "auth_url": "https://id.wompi.gt",
        "api_url": "https://api.wompi.gt",
        "default_currency": "GTQ",
        "supported_currencies": ["GTQ", "USD"],
    },
    "pa": {
        "auth_url": "https://id.wompi.pa",
        "api_url": "https://api.wompi.pa",
        "default_currency": "USD",
        "supported_currencies": ["USD", "PAB"],
    },
}

def get_region_config(region: str = "sv") -> Dict[str, Any]:
    return REGIONS.get(region.lower(), REGIONS["sv"])
