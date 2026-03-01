from flask import Flask, render_template, request
import requests

app = Flask(__name__)

# -------------------------------
# Translation Cache
# -------------------------------

_translation_cache = {}


# -------------------------------
# Translation API Function
# Uses MyMemory API (free, no API key required)
# Docs: https://mymemory.translated.net/doc/spec.php
# -------------------------------

def translate_text(text, target_lang='hi'):
    """Translate a string using the MyMemory API."""

    if not text or not isinstance(text, str):
        return text

    cache_key = f"{text}::{target_lang}"
    if cache_key in _translation_cache:
        return _translation_cache[cache_key]

    try:
        response = requests.get(
            "https://api.mymemory.translated.net/get",
            params={
                "q": text,
                "langpair": f"en|{target_lang}",
            },
            timeout=10
        )
        data = response.json()

        # MyMemory returns status 200 for success, check responseStatus
        if data.get("responseStatus") == 200:
            translated = data["responseData"]["translatedText"]
        else:
            print(f"Translation warning: {data.get('responseDetails', 'Unknown error')}")
            translated = text

    except Exception as e:
        print("Translation error:", e)
        translated = text

    _translation_cache[cache_key] = translated
    return translated


# -------------------------------
# Smart Selective Translator
# Only translates human-readable text fields.
# Skips: prices, scores, NPK ratios, booleans, IDs.
# -------------------------------

# Keys whose values should NOT be translated
_NON_TRANSLATABLE_KEYS = {"price", "score", "npk", "is_subsidized", "id", "budget"}


def translate_structure(data, lang, _key=None):
    """
    Recursively walk a data structure and translate only
    string values that represent human-readable text.
    """
    if lang != 'hi':
        return data

    if isinstance(data, dict):
        return {
            k: translate_structure(v, lang, _key=k)
            for k, v in data.items()
        }

    elif isinstance(data, list):
        return [translate_structure(item, lang, _key=_key) for item in data]

    elif isinstance(data, str):
        # Skip translation for keys that hold non-linguistic values
        if _key in _NON_TRANSLATABLE_KEYS:
            return data
        # Skip NPK-style patterns like "46:0:0"
        if ':' in data and all(part.isdigit() for part in data.split(':')):
            return data
        return translate_text(data, 'hi')

    else:
        # int, float, bool — return as-is
        return data


# -------------------------------
# Mock Database
# -------------------------------

fertilizers_db = [
    {
        "id": 1,
        "name": "Urea (Neem Coated)",
        "price": 270,
        "is_subsidized": True,
        "suitable_soils": ["Black", "Alluvial"],
        "npk": "46:0:0"
    },
    {
        "id": 2,
        "name": "DAP (Di-ammonium Phosphate)",
        "price": 1350,
        "is_subsidized": True,
        "suitable_soils": ["Alluvial", "Red"],
        "npk": "18:46:0"
    }
]


# -------------------------------
# Scoring Engine
# -------------------------------

def calculate_suitability(farmer_data):

    recommendations = []

    for fert in fertilizers_db:
        score = 0
        explanations = []

        if farmer_data['soil'] in fert['suitable_soils']:
            score += 30
            explanations.append(
                f"Highly effective for {farmer_data['soil']} soil."
            )

        if fert['price'] <= int(farmer_data['budget']):
            score += 25
            explanations.append("Fits comfortably within your budget.")
        else:
            explanations.append("Exceeds stated budget.")

        if fert['is_subsidized']:
            score += 25
            explanations.append("Eligible for Govt. Subsidy (Cost reduced).")

        recommendations.append({
            "name": fert['name'],
            "price": fert['price'],
            "score": score,
            "npk": fert['npk'],
            "is_subsidized": fert['is_subsidized'],
            "explanations": explanations
        })

    return sorted(recommendations, key=lambda x: x['score'], reverse=True)


# -------------------------------
# Routes
# -------------------------------

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/recommend', methods=['POST'])
def recommend():

    # Prefer the dropdown value; fall back to the hidden detectedDistrict field
    # which is populated by JS geolocation when the detected district isn't
    # one of the pre-defined dropdown options.
    district = (
        request.form.get('district') or
        request.form.get('detectedDistrict') or
        'Unknown'
    )

    farmer_data = {
        "district": district,
        "soil": request.form.get('soil'),
        "irrigation": request.form.get('irrigation'),
        "budget": request.form.get('budget')
    }

    lang = request.form.get('lang', 'en')

    results = calculate_suitability(farmer_data)

    # Translate only human-readable text, skip numbers/flags/NPK
    if lang == 'hi':
        results = translate_structure(results, 'hi')
        farmer_data = translate_structure(farmer_data, 'hi')

    return render_template(
        'results.html',
        results=results,
        inputs=farmer_data,
        lang=lang
    )


if __name__ == '__main__':
    app.run(debug=True)