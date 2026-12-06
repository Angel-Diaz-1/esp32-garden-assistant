const weatherPanel = document.querySelector('#weather-panel');
const weatherLoad = document.querySelector('#weather-load');
const weatherMessage = document.querySelector('#weather-message');
const weatherLocation = document.querySelector('#weather-location');
const weatherConditions = document.querySelector('#weather-conditions');
const weatherUpdated = document.querySelector('#weather-updated');
const weatherMap = document.querySelector('#weather-map');
const weatherLayer = document.querySelector('#weather-layer');
const weatherFields = Object.fromEntries(['temperature', 'humidity', 'precipitation', 'wind']
  .map(key => [key, document.querySelector(`#weather-${key}`)]));
let weatherOutdoor = false;
let weatherGeneration = 0;
let weatherCoordinates = null;
let weatherRefresh;

function resetWeather(message) {
  weatherLocation.textContent = 'Outdoor weather';
  weatherConditions.textContent = 'Enter your plant ZIP code to load local conditions.';
  weatherUpdated.textContent = '';
  for (const field of Object.values(weatherFields)) field.textContent = '—';
  weatherMessage.textContent = message;
}

function refreshWeatherMap() {
  if (!weatherOutdoor) return;
  const location = weatherCoordinates || { latitude: 39.5, longitude: -98.35 };
  weatherMap.src = GardenWeather.mapUrl(location.latitude, location.longitude, weatherLayer.value,
    weatherCoordinates ? 8 : 4);
  weatherMap.title = weatherCoordinates ? `Weather forecast map for ${weatherLocation.textContent}` : 'United States weather forecast overview';
}

function setOutdoorWeatherMode(enabled) {
  weatherOutdoor = enabled;
  weatherGeneration++;
  clearTimeout(weatherRefresh);
  weatherLoad.disabled = false;
  document.body.classList.toggle('outdoor-mode', enabled);
  weatherPanel.hidden = !enabled;
  if (enabled) {
    refreshWeatherMap();
    if (/^\d{5}$/.test(zipCodeInput.value.trim())) loadOutdoorWeather();
  } else weatherMap.removeAttribute('src');
}

async function loadOutdoorWeather() {
  if (!weatherOutdoor) return;
  if (!zipCodeInput.checkValidity() || !/^\d{5}$/.test(zipCodeInput.value.trim())) {
    zipCodeInput.reportValidity();
    resetWeather('Enter a valid 5-digit US ZIP code.');
    return;
  }
  const zip = zipCodeInput.value.trim();
  const generation = ++weatherGeneration;
  clearTimeout(weatherRefresh);
  weatherLoad.disabled = true;
  resetWeather('Loading local weather…');
  try {
    const data = await GardenWeather.current(zip);
    if (!weatherOutdoor || generation !== weatherGeneration) return;
    weatherCoordinates = data;
    weatherLocation.textContent = data.location;
    weatherConditions.textContent = GardenWeather.description(data.weatherCode);
    weatherFields.temperature.textContent = `${Math.round(data.temperatureF)} °F / ${Math.round((data.temperatureF - 32) / 1.8)} °C`;
    weatherFields.humidity.textContent = `${Math.round(data.humidity)}%`;
    weatherFields.precipitation.textContent = `${data.precipitation.toFixed(1)} mm`;
    weatherFields.wind.textContent = `${data.windMph.toFixed(1)} mph`;
    weatherUpdated.textContent = `Conditions: ${data.time.replace('T', ' ')} (${data.timezone}) · refreshes every 10 minutes`;
    weatherMessage.textContent = data.rain > 0 ? 'Rain reported near the plant. Water-saving mode can skip watering.' : 'No rain reported in the current conditions.';
    refreshWeatherMap();
    weatherRefresh = setTimeout(loadOutdoorWeather, 600000);
  } catch (error) {
    if (!weatherOutdoor || generation !== weatherGeneration) return;
    resetWeather(error.message || 'Weather could not load. Please retry.');
  } finally {
    if (generation === weatherGeneration) weatherLoad.disabled = false;
  }
}

weatherLoad.addEventListener('click', loadOutdoorWeather);
weatherLayer.addEventListener('change', refreshWeatherMap);
zipCodeInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') { event.preventDefault(); loadOutdoorWeather(); }
});
zipCodeInput.addEventListener('input', () => {
  weatherGeneration++;
  clearTimeout(weatherRefresh);
  weatherLoad.disabled = false;
  weatherCoordinates = null;
  resetWeather('ZIP changed · click Show local weather.');
  refreshWeatherMap();
});
