(function (root) {
  function coordinate(value, limit) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return null;
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
  }

  function mapUrl(latitude, longitude, layer = 'rain', zoom = 8) {
    if (coordinate(latitude, 90) === null || coordinate(longitude, 180) === null ||
        !['rain', 'temp', 'wind'].includes(layer)) throw new Error('Invalid weather map location or layer.');
    const url = new URL('https://embed.windy.com/embed.html');
    url.search = new URLSearchParams({ type: 'map', location: 'coordinates',
      lat: String(latitude), lon: String(longitude), zoom: String(zoom),
      overlay: layer, product: 'ecmwf', level: 'surface',
      metricTemp: '°F', metricRain: 'mm', metricWind: 'mph', marker: 'true', message: 'true' });
    return url.href;
  }

  async function current(zip, fetcher = root.fetch.bind(root)) {
    if (!/^\d{5}$/.test(zip)) throw new Error('Enter a valid 5-digit US ZIP code.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetcher(`https://api.zippopotam.us/us/${zip}`, { signal: controller.signal });
      if (!response.ok) throw new Error(response.status === 404 ? 'ZIP code not found.' : 'ZIP lookup is unavailable.');
      const place = (await response.json()).places?.[0];
      const latitude = coordinate(place?.latitude, 90);
      const longitude = coordinate(place?.longitude, 180);
      if (latitude === null || longitude === null) throw new Error('ZIP lookup returned an invalid location.');
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude),
        current: 'temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m',
        temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'mm', timezone: 'auto' });
      const weather = await fetcher(url.href, { signal: controller.signal, cache: 'no-store' });
      if (!weather.ok) throw new Error('Weather service is unavailable. Please retry.');
      const data = await weather.json();
      const now = data.current;
      const valid = now && ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'rain',
        'weather_code', 'wind_speed_10m'].every(key => typeof now[key] === 'number' && Number.isFinite(now[key]));
      if (!valid || !now.time || now.relative_humidity_2m < 0 || now.relative_humidity_2m > 100 ||
          now.precipitation < 0 || now.rain < 0 || now.wind_speed_10m < 0) {
        throw new Error('Weather service returned incomplete conditions.');
      }
      return { latitude, longitude, location: `${place['place name'] || zip}, ${place['state abbreviation'] || 'US'}`,
        time: now.time, timezone: data.timezone || 'local time',
        temperatureF: now.temperature_2m, humidity: now.relative_humidity_2m,
        precipitation: now.precipitation, rain: now.rain, windMph: now.wind_speed_10m,
        weatherCode: now.weather_code };
    } catch (error) {
      if (controller.signal.aborted) throw new Error('Weather request timed out. Please retry.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  function description(code) {
    if (code === 0) return 'Clear sky';
    if ([1, 2].includes(code)) return 'Partly cloudy';
    if (code === 3) return 'Overcast';
    if ([45, 48].includes(code)) return 'Fog';
    if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
    if ([61, 63, 65, 66, 67].includes(code)) return 'Rain';
    if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
    if ([80, 81, 82].includes(code)) return 'Rain showers';
    if ([95, 96, 99].includes(code)) return 'Thunderstorm';
    return 'Conditions unavailable';
  }

  root.GardenWeather = { current, mapUrl, description };
  if (typeof module !== 'undefined') module.exports = root.GardenWeather;
})(globalThis);
