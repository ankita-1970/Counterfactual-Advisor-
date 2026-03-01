// Current Language State
let currentLang = 'en';

// Dictionary of UI Translations (Frontend Labels Only)
const translations = {
    'en': {
        'toggle': '🇮🇳 हिंदी में बदलें',
        'title': '🌾 AgriAssist-MP',
        'subtitle': 'Smart Fertilizer Recommendations for Madhya Pradesh Wheat Farmers',
        'form_title': 'Enter Farm Details',
        'label_district': 'District (MP)',
        'select_district': 'Select District',
        'label_soil': 'Soil Type',
        'opt_black': 'Black Soil (Kali Mitti)',
        'opt_alluvial': 'Alluvial Soil (Jalodh Mitti)',
        'opt_red': 'Red-Yellow Soil (Lal-Pili Mitti)',
        'label_irrigation': 'Irrigation Availability',
        'opt_high': 'High (Tube well/Canal)',
        'opt_mod': 'Moderate',
        'opt_low': 'Low (Rainfed)',
        'label_budget': 'Budget per Bag (₹)',
        'btn_submit': 'Get Recommendations',

        // Geolocation UI strings
        'geo_btn': '📍 Detect My Location',
        'geo_detecting': '🔄 Detecting location...',
        'geo_success': '✅ Location detected:',
        'geo_error_denied': '❌ Permission denied. Please select district manually.',
        'geo_error_unavailable': '❌ Location unavailable. Please select district manually.',
        'geo_error_timeout': '❌ Location request timed out. Please try again.',
        'geo_error_unsupported': '❌ Geolocation not supported by your browser.',
        'geo_outside_mp': '⚠️ Location seems outside MP. Please verify district.',
        'geo_fallback_label': 'Or select manually:',
    },
    'hi': {
        'toggle': '🇬🇧 Switch to English',
        'title': '🌾 एग्री-सिस्ट एमपी (AgriAssist)',
        'subtitle': 'मध्य प्रदेश के गेहूं किसानों के लिए स्मार्ट उर्वरक सिफारिशें',
        'form_title': 'खेती का विवरण दर्ज करें',
        'label_district': 'जिला (म.प्र.)',
        'select_district': 'जिला चुनें',
        'label_soil': 'मिट्टी का प्रकार',
        'opt_black': 'काली मिट्टी',
        'opt_alluvial': 'जलोढ़ मिट्टी',
        'opt_red': 'लाल-पीली मिट्टी',
        'label_irrigation': 'सिंचाई की उपलब्धता',
        'opt_high': 'उच्च (ट्यूबवेल/नहर)',
        'opt_mod': 'मध्यम',
        'opt_low': 'कम (वर्षा आधारित)',
        'label_budget': 'बजट प्रति बोरी (₹)',
        'btn_submit': 'सुझाव प्राप्त करें',

        // Geolocation UI strings
        'geo_btn': '📍 मेरी लोकेशन पहचानें',
        'geo_detecting': '🔄 लोकेशन पहचाना जा रहा है...',
        'geo_success': '✅ लोकेशन मिली:',
        'geo_error_denied': '❌ अनुमति नहीं मिली। कृपया जिला मैन्युअल चुनें।',
        'geo_error_unavailable': '❌ लोकेशन उपलब्ध नहीं। कृपया जिला मैन्युअल चुनें।',
        'geo_error_timeout': '❌ लोकेशन अनुरोध समय सीमा पार। पुनः प्रयास करें।',
        'geo_error_unsupported': '❌ आपका ब्राउज़र जियोलोकेशन को सपोर्ट नहीं करता।',
        'geo_outside_mp': '⚠️ लोकेशन MP के बाहर लगती है। कृपया जिला जांचें।',
        'geo_fallback_label': 'या मैन्युअल चुनें:',
    }
};


// -------------------------------------------------------
// Geolocation + Reverse Geocoding
// Uses browser Geolocation API + OpenStreetMap Nominatim
// -------------------------------------------------------

// Known MP districts for dropdown matching
const MP_DISTRICTS = ["Bhopal", "Indore", "Ujjain", "Sehore", "Vidisha"];

// Nominatim reverse-geocode: lat/lng → place details
async function reverseGeocode(lat, lon) {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&addressdetails=1`;
    const response = await fetch(url, {
        headers: {
            // Nominatim requires a descriptive User-Agent
            'Accept-Language': 'en'
        }
    });
    if (!response.ok) throw new Error('Nominatim request failed');
    return response.json();
}

// Extract the district/county name from Nominatim address object
function extractDistrict(address) {
    // Nominatim returns different keys depending on region
    // Priority: county > state_district > city > town > village
    return (
        address.county ||
        address.state_district ||
        address.city ||
        address.town ||
        address.village ||
        null
    );
}

// Clean district name: strip "District", "Zila", trailing spaces
function normaliseDistrict(raw) {
    return raw
        .replace(/\s*(district|zila|जिला)\s*/gi, '')
        .trim();
}

// Set district value: try to match dropdown, otherwise use hidden input
function applyDetectedDistrict(districtName) {
    const select = document.getElementById('district');
    const hiddenInput = document.getElementById('detectedDistrict');

    // Try to find a match in the existing <select> options (case-insensitive)
    let matched = false;
    if (select) {
        for (let option of select.options) {
            if (option.value.toLowerCase() === districtName.toLowerCase()) {
                select.value = option.value;
                matched = true;
                break;
            }
        }
    }

    // If no match in dropdown, store raw name in hidden input so Flask still gets it
    if (!matched && hiddenInput) {
        hiddenInput.value = districtName;
        // Visually show the detected name in the select as a new option
        if (select) {
            // Remove any previously injected detected option
            const existing = select.querySelector('option[data-detected]');
            if (existing) existing.remove();

            const newOption = document.createElement('option');
            newOption.value = districtName;
            newOption.text = `📍 ${districtName} (detected)`;
            newOption.setAttribute('data-detected', 'true');
            newOption.selected = true;
            select.appendChild(newOption);
            // Disable the required constraint — hidden input carries the value
            select.removeAttribute('required');
        }
    }

    return matched;
}

function setGeoStatus(message, type = 'info') {
    const statusEl = document.getElementById('geo-status');
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = `geo-status geo-status--${type}`;
    statusEl.style.display = 'block';
}

function detectLocation() {
    const btn = document.getElementById('geo-btn');

    if (!navigator.geolocation) {
        setGeoStatus(translations[currentLang]['geo_error_unsupported'], 'error');
        return;
    }

    // Update button to loading state
    if (btn) {
        btn.disabled = true;
        btn.textContent = translations[currentLang]['geo_detecting'];
    }
    setGeoStatus(translations[currentLang]['geo_detecting'], 'loading');

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude, longitude } = position.coords;
            try {
                const data = await reverseGeocode(latitude, longitude);
                const address = data.address || {};
                const state = address.state || '';

                const rawDistrict = extractDistrict(address);
                if (!rawDistrict) {
                    setGeoStatus(translations[currentLang]['geo_error_unavailable'], 'error');
                    resetGeoBtn();
                    return;
                }

                const district = normaliseDistrict(rawDistrict);

                // Warn if detected state is not MP, but still apply
                if (state && !state.toLowerCase().includes('madhya pradesh')) {
                    setGeoStatus(
                        `${translations[currentLang]['geo_outside_mp']} (${district}, ${state})`,
                        'warning'
                    );
                } else {
                    setGeoStatus(
                        `${translations[currentLang]['geo_success']} ${district}`,
                        'success'
                    );
                }

                applyDetectedDistrict(district);

            } catch (err) {
                console.error('Reverse geocoding error:', err);
                setGeoStatus(translations[currentLang]['geo_error_unavailable'], 'error');
            } finally {
                resetGeoBtn();
            }
        },
        (error) => {
            const messages = {
                1: 'geo_error_denied',
                2: 'geo_error_unavailable',
                3: 'geo_error_timeout'
            };
            const key = messages[error.code] || 'geo_error_unavailable';
            setGeoStatus(translations[currentLang][key], 'error');
            resetGeoBtn();
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000   // Accept cached position up to 1 minute old
        }
    );
}

function resetGeoBtn() {
    const btn = document.getElementById('geo-btn');
    if (btn) {
        btn.disabled = false;
        btn.textContent = translations[currentLang]['geo_btn'];
    }
}


// -------------------------------------------------------
// i18n
// -------------------------------------------------------

function applyTranslations() {
    const toggleBtn = document.getElementById('lang-toggle');
    if (toggleBtn) toggleBtn.innerText = translations[currentLang]['toggle'];

    const elements = document.querySelectorAll('[data-lang]');
    elements.forEach(el => {
        const key = el.getAttribute('data-lang');
        if (translations[currentLang][key]) {
            el.innerText = translations[currentLang][key];
        }
    });

    const hiddenLangInput = document.getElementById('selectedLang');
    if (hiddenLangInput) hiddenLangInput.value = currentLang;

    // Update geo button text if it hasn't been overridden by a loading state
    const geoBtn = document.getElementById('geo-btn');
    if (geoBtn && !geoBtn.disabled) {
        geoBtn.textContent = translations[currentLang]['geo_btn'];
    }
}

function toggleLanguage() {
    currentLang = currentLang === 'en' ? 'hi' : 'en';
    applyTranslations();
}

document.addEventListener("DOMContentLoaded", function () {
    const pageLangInput = document.getElementById('pageLang');
    if (pageLangInput) currentLang = pageLangInput.value;
    applyTranslations();
});