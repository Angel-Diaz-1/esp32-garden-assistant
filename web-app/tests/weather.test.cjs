const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const Weather = require('../src/weather-client.js');
const place = { places: [{ latitude: '26.35', longitude: '-80.08', 'place name': 'Boca Raton', 'state abbreviation': 'FL' }] };
const conditions = { timezone: 'America/New_York', current: { time: '2026-12-05T12:00',
  temperature_2m: 76, relative_humidity_2m: 65, precipitation: 0.4, rain: 0.4, weather_code: 61, wind_speed_10m: 8.2 } };
const response = data => ({ ok: true, json: async () => data });

test('weather uses validated ZIP coordinates and explicit units without API keys', async () => {
  const calls = [];
  const data = await Weather.current('33431', async (url, options) => {
    calls.push(url);
    assert.ok(options.signal);
    return response(calls.length === 1 ? place : conditions);
  });
  assert.equal(data.location, 'Boca Raton, FL');
  assert.equal(data.temperatureF, 76);
  assert.equal(data.rain, 0.4);
  const url = new URL(calls[1]);
  assert.equal(url.hostname, 'api.open-meteo.com');
  assert.equal(url.searchParams.get('temperature_unit'), 'fahrenheit');
  assert.equal(url.searchParams.get('wind_speed_unit'), 'mph');
});

test('invalid ZIPs never produce a network request', async () => {
  for (const zip of ['', '1234', 'ABCDE', '../us', '33431?x=1']) {
    await assert.rejects(Weather.current(zip, async () => { assert.fail('must not fetch'); }), /ZIP/);
  }
});

test('lookup failures and incomplete weather do not become current conditions', async () => {
  await assert.rejects(Weather.current('00000', async () => ({ ok: false, status: 404 })), /not found/);
  await assert.rejects(Weather.current('33431', async () => response({ places: [{ latitude: null, longitude: '' }] })), /location/);
  for (const field of ['temperature_2m', 'rain', 'relative_humidity_2m']) {
    let count = 0;
    await assert.rejects(Weather.current('33431', async () => response(++count === 1 ? place
      : { ...conditions, current: { ...conditions.current, [field]: null } })), /incomplete/);
  }
});

test('forecast embed is restricted to the trusted host and supported layers', () => {
  for (const layer of ['rain', 'temp', 'wind']) {
    const map = new URL(Weather.mapUrl(26.35, -80.08, layer));
    assert.equal(map.origin, 'https://embed.windy.com');
    assert.equal(map.searchParams.get('overlay'), layer);
    assert.equal(map.searchParams.get('lat'), '26.35');
  }
  assert.throws(() => Weather.mapUrl(999, 0));
  assert.throws(() => Weather.mapUrl(0, 0, 'javascript:bad'));
  assert.equal(Weather.description(61), 'Rain');
  assert.equal(Weather.description(0), 'Clear sky');
});

function ui(fetchWeather) {
  const ids = ['weather-panel', 'weather-load', 'weather-message', 'weather-location', 'weather-conditions',
    'weather-updated', 'weather-map', 'weather-layer', 'weather-temperature', 'weather-humidity',
    'weather-precipitation', 'weather-wind', 'plant-type-toggle', 'weather-feedback'];
  const elements = Object.fromEntries(ids.map(id => [id, { hidden: true, value: id === 'weather-layer' ? 'rain' : '',
    listeners: {}, attributes: {}, textContent: '', src: '', addEventListener(type, fn) { this.listeners[type] = fn; },
    getAttribute(name) { return this.attributes[name]; },
    removeAttribute(name) { this[name] = ''; } }]));
  const zip = { value: '', listeners: {}, checkValidity() { return /^\d{5}$/.test(this.value); }, reportValidity() {},
    addEventListener(type, fn) { this.listeners[type] = fn; } };
  const classes = {};
  let refresh;
  const context = vm.createContext({ document: { querySelector: id => elements[id.slice(1)],
    body: { classList: { toggle: (name, on) => { classes[name] = on; } } } }, zipCodeInput: zip,
    GardenWeather: { ...Weather, current: fetchWeather }, setTimeout: fn => { refresh = fn; }, clearTimeout: () => { refresh = null; } });
  vm.runInContext(fs.readFileSync(require.resolve('../src/weather.js'), 'utf8'), context);
  return { elements, zip, classes, refresh: () => refresh, mode: on => vm.runInContext(`setOutdoorWeatherMode(${on})`, context),
    load: () => elements['weather-load'].listeners.click() };
}
const sample = { latitude: 26.35, longitude: -80.08, location: 'Boca Raton, FL', time: '2026-12-05T12:00',
  timezone: 'America/New_York', temperatureF: 76, humidity: 65, precipitation: 0.4, rain: 0.4, windMph: 8.2, weatherCode: 61 };

test('outdoor mode reveals the map overview, indoor mode unloads it', () => {
  const view = ui(async () => sample);
  assert.equal(view.elements['weather-map'].src, '');
  view.mode(true);
  assert.equal(view.elements['weather-panel'].hidden, false);
  assert.equal(view.classes['outdoor-mode'], true);
  assert.match(view.elements['weather-map'].src, /embed.windy.com/);
  view.mode(false);
  assert.equal(view.elements['weather-panel'].hidden, true);
  assert.equal(view.elements['weather-map'].src, '');
});

test('ZIP weather updates cards, map center, forecast layer, and refresh timer', async () => {
  const view = ui(async () => sample);
  view.mode(true); view.zip.value = '33431'; await view.load();
  assert.equal(view.elements['weather-location'].textContent, 'Boca Raton, FL');
  assert.match(view.elements['weather-temperature'].textContent, /76 °F/);
  assert.match(view.elements['weather-message'].textContent, /Rain reported/);
  assert.equal(new URL(view.elements['weather-map'].src).searchParams.get('lat'), '26.35');
  assert.equal(typeof view.refresh(), 'function');
  view.elements['weather-layer'].value = 'wind';
  view.elements['weather-layer'].listeners.change();
  assert.equal(new URL(view.elements['weather-map'].src).searchParams.get('overlay'), 'wind');
});

test('changing ZIP or switching indoors discards late weather responses', async () => {
  for (const action of ['edit', 'indoor']) {
    let finish;
    const view = ui(() => new Promise(resolve => { finish = resolve; }));
    view.mode(true); view.zip.value = '33431'; const pending = view.load();
    if (action === 'edit') { view.zip.value = '90210'; view.zip.listeners.input(); }
    else view.mode(false);
    finish(sample); await pending;
    assert.notEqual(view.elements['weather-location'].textContent, 'Boca Raton, FL');
    assert.equal(view.refresh(), null);
  }
});

test('weather failure clears current conditions and leaves retry available', async () => {
  const view = ui(async () => { throw new Error('Weather service offline'); });
  view.mode(true); view.zip.value = '33431'; await view.load();
  assert.match(view.elements['weather-message'].textContent, /offline/);
  assert.equal(view.elements['weather-temperature'].textContent, '—');
  assert.equal(view.elements['weather-load'].disabled, false);
  assert.match(view.elements['weather-feedback'].textContent, /offline/);
});

test('weather button recovers from an older cached app script with no weather hook', async () => {
  const view = ui(async () => sample);
  // Older app.js reveals the settings and updates the toggle, but never calls weather.js.
  view.elements['plant-type-toggle'].attributes['aria-pressed'] = 'true';
  view.zip.value = '33445';
  await view.load();
  assert.equal(view.elements['weather-panel'].hidden, false);
  assert.equal(view.classes['outdoor-mode'], true);
  assert.equal(view.elements['weather-location'].textContent, sample.location);
  assert.match(view.elements['weather-feedback'].textContent, /Rain reported/);
});

test('outdoor lifecycle listens directly to the plant toggle, independent of pump code', () => {
  const view = ui(async () => sample);
  const toggle = view.elements['plant-type-toggle'];
  toggle.attributes['aria-pressed'] = 'true';
  toggle.listeners.click();
  assert.equal(view.elements['weather-panel'].hidden, false);
  toggle.attributes['aria-pressed'] = 'false';
  toggle.listeners.click();
  assert.equal(view.elements['weather-panel'].hidden, true);
  assert.equal(view.elements['weather-map'].src, '');
});
