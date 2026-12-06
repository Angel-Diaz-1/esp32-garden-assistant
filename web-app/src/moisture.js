const moistureValue = document.querySelector('#moisture-value');
const moistureStatus = document.querySelector('#moisture-status');
const moistureLabel = document.querySelector('#moisture-label');
// Starting points on the calibrated relative scale; tune for the plant/soil.
const moistureDryThreshold = 30;
const moistureWetThreshold = 70;
const moistureStateBuffer = 3;
let moistureCondition = null;
let moistureReceivedAt = null;

function labelMoisture(state, text) {
  moistureLabel.dataset.state = state;
  moistureLabel.textContent = text;
}

function classifyMoisture(percent) {
  // A previously Dry/Wet reading must move three percentage points past its
  // boundary before leaving that state, reducing flicker from sensor noise.
  if (moistureCondition === 'dry' && percent < moistureDryThreshold + moistureStateBuffer) return 'dry';
  if (moistureCondition === 'wet' && percent >= moistureWetThreshold - moistureStateBuffer) return 'wet';
  if (percent < moistureDryThreshold) return 'dry';
  if (percent >= moistureWetThreshold) return 'wet';
  return 'moist';
}

function clearMoisture(message) {
  moistureReceivedAt = null;
  moistureCondition = null;
  labelMoisture('unavailable', 'Unavailable');
  moistureValue.textContent = '—';
  moistureValue.dataset.state = 'unavailable';
  moistureStatus.textContent = message;
}

function updateMoisture(data, connected) {
  if (!connected) {
    clearMoisture('Board not connected · moisture unavailable.');
    return;
  }
  if (typeof data?.moistureAvailable !== 'boolean') {
    clearMoisture('Upload the moisture-enabled ESP32 sketch.');
    return;
  }
  const raw = data.moistureRaw;
  if (!data.moistureAvailable || !Number.isInteger(raw) || raw <= 0 || raw >= 4095) {
    clearMoisture('No valid analog reading · check AOUT, 3V3, and GND.');
    return;
  }
  moistureReceivedAt = Date.now();
  moistureValue.dataset.state = 'live';
  const percent = data.moisturePercent;
  if (data.moistureCalibrated === true && typeof percent === 'number' &&
      Number.isFinite(percent) && percent >= 0 && percent <= 100) {
    moistureValue.textContent = `${percent.toFixed(1)}%`;
    moistureCondition = classifyMoisture(percent);
    labelMoisture(moistureCondition, { dry: 'Dry', moist: 'Moist', wet: 'Wet' }[moistureCondition]);
    moistureStatus.textContent = `Calibrated relative moisture · raw ${raw} · refreshes every 2 seconds.`;
  } else {
    moistureCondition = null;
    labelMoisture('uncalibrated', 'Calibration needed');
    moistureValue.textContent = `${raw} raw`;
    moistureStatus.textContent = 'Live ADC reading (0–4095) · dry/wet calibration needed for a percentage.';
  }
}

function checkMoistureFreshness() {
  if (moistureReceivedAt !== null && Date.now() - moistureReceivedAt >= 10000) {
    clearMoisture('Reading is stale · waiting for a fresh board response.');
  }
}
setInterval(checkMoistureFreshness, 1000);
document.addEventListener('visibilitychange', checkMoistureFreshness);
