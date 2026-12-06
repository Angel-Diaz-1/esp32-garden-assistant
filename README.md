# ESP32 Garden Assistant

ESP32 based garden assistant for an embedded systems project, starting with manual watering and a rain-aware outdoor plant mode.

## Run the web app

Use the published GitHub Pages website, or run `python -m http.server 8000 --directory web-app` and open `http://localhost:8000`. No build step is required. Use HTTP hosting instead of opening the HTML file directly for pump control.

Use the **Dark mode** toggle above the plant icon to switch between light and dark backgrounds. The page starts in light mode and remembers your choice in this browser when local storage is available.

Use **Hide IP address** to mask the address field for screen sharing; **Show IP address** reveals it again without disconnecting the board. Pump confirmations never print the IP. This is visual privacy, not encryption or access control. **Plant temperature** displays the DS18B20 probe reading in Celsius and Fahrenheit, refreshed from the board every two seconds. Missing/disconnected sensors and stale responses show an unavailable state rather than an old live reading.

**Soil moisture** appears beside temperature using a capacitive v1.2 probe: VCC → 3V3, GND → GND, AOUT → GPIO34. No additional MOSFET or library is needed. Upload the moisture-enabled sketch first. The display shows live raw ADC data until you enter your measured dry/wet calibration values, then shows a relative percentage. See the [moisture wiring and calibration guide](docs/soil-moisture-sensor.md).

Calibrated readings also show **Dry / Moist / Wet** badges using starting thresholds of 30% and 70%, with a three-point buffer to prevent flicker. Raw readings show **Calibration needed**; missing or stale data shows **Unavailable**. Thresholds are configurable in `web-app/src/moisture.js` and should be tuned for the plant/soil. Labels do not automatically water the plant.

Upload the updated firmware, enter its current IP, and click **Connect board**. **Water for 10 seconds** sends a real ON command; **Stop pump** sends OFF without a weather check. Status confirms the board's commanded output, not measured water flow. A lost reply leaves the pump state uncertain and is never automatically retried. Use the plant type button to switch between indoor and outdoor settings. For an outdoor plant, water-saving mode checks the plant's US ZIP code against current rain from Open-Meteo and skips START when rain is detected. ZIP-code lookup uses Zippopotam.us. A weather lookup failure is reported and watering continues without the rain check.

The GitHub Actions workflow deploys `web-app/` to GitHub Pages after changes are pushed to `main` (or when manually triggered). Once deployment succeeds, the site is available at <https://angel-diaz-1.github.io/esp32-garden-assistant/>.

## Install on a phone

Open the [Garden Assistant website](https://angel-diaz-1.github.io/esp32-garden-assistant/) on your phone.

- On **Android**, in Chrome, tap **Install app** on the page when it appears, or choose **⋮ → Install and create shortcut → Install**. [Chrome Help](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)
- On **iPhone**, in Safari, open **Share → Add to Home Screen**, turn on **Open as Web App** if shown, and tap **Add**. [Apple Support](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

Open **Garden Assistant** from the home screen. It uses the same website controls for watering, sensor readings, and local weather. Board features require a browser that supports access to the ESP32 on your Wi-Fi network. Weather and the forecast map require internet access. Supported browsers can reopen the interface offline after a successful online visit.

## Outdoor weather and map

Switch **Plant type** to **Outdoor** to open a weather panel occupying the right half of the desktop screen; the ESP32 controls remain on the left. On phones/tablets the panel stacks below the controls. A US forecast overview appears immediately. Enter the plant's five-digit US ZIP code and click **Show local weather** (or press Enter) to load local air temperature, humidity, precipitation, wind, conditions time, and location. The map centers on that location with selectable **Rain forecast**, **Temperature**, and **Wind** layers. Conditions refresh every ten minutes while outdoor mode is active. Switching indoors hides and unloads the map.

Conditions use [Open-Meteo](https://open-meteo.com/en/docs), ZIP coordinates use Zippopotam.us, and the interactive map uses [Windy's supported embed](https://embed.windy.com/config/map). No API key or ESP32 firmware update is required. ZIP codes/coordinates go to those services; no automatic browser geolocation is requested. Forecast layers can differ from current conditions, and weather-model air temperature is separate from the physical DS18B20 probe reading. Network failures clear the conditions and offer retry; a third-party map may be blocked by network/privacy settings, so a direct Windy link is provided.

The existing water-saving START check still requests current rain independently when watering is requested. STOP never waits for weather. Weather lookup failures retain the existing warning-and-continue watering behavior. The weather panel itself does not send pump commands. The board IP field starts empty, preserving the earlier privacy fix.

## Project layout

```text
web-app/
  index.html           Page structure and accessible watering control
  manifest.webmanifest Home-screen app metadata
  service-worker.js    Offline copies of website files
  icons/               Home-screen app icons
  src/
    install.js     Browser installation prompt and service worker setup
    styles.css     Responsive page styling
    app.js         Pump commands, acknowledgement, and rain-aware START
    theme.js       Theme initialization and saved light/dark preference
```

As those components are implemented, add `firmware/garden_controller/` for ESP32 code, `server/` for the device API, `hardware/` for wiring, and `docs/` for team documentation. Static assets can go in `web-app/public/` when needed.

## Connect the ESP32

For the combined Wi-Fi and pump sketch, open `firmware/wifi_connectivity_test/wifi_connectivity_test.ino` and follow the [wiring and upload guide](docs/wifi-connectivity-test.md). It controls an Adafruit MOSFET driver on GPIO25 and reads a DS18B20 probe on GPIO27; see the [sensor wiring guide](docs/ds18b20-temperature-sensor.md). After uploading, Serial Monitor at **115200 baud** prompts for Wi-Fi name, optional user ID, and password. Select **Newline** or **Both NL & CR**. A blank user ID selects home/personal Wi-Fi; a supplied ID selects school WPA2-Enterprise PEAP. After a successful connection, credentials are saved in ESP32 Preferences/NVS flash and restored automatically after reset or switching to external USB power. Wait for **Wi-Fi credentials saved** before unplugging. Credentials are never echoed or sent to the website. Send **W** to change networks or **F** to erase the saved profile. Follow school IT's CA certificate and outer identity settings when using Enterprise Wi-Fi. Once setup is complete, use website/local-page pump buttons or Serial `1` / `0`. Each run is limited to **10 seconds**. No credential header or hardcoded password is required.

With the updated Wi-Fi firmware uploaded, enter the board's IP in the website and click **Connect board**. Stay on the same network and allow local-network access in a supported browser, such as current Chrome. Old firmware is detected and START remains disabled until the new pump API is installed. See the [website-control guide](docs/website-pump-control.md) for setup and troubleshooting.

The ESP32 provides `GET /api/status` and `POST /api/pump` with JSON `{"action":"on"}` or `{"action":"off"}`. CORS supports the published GitHub Pages origin and localhost HTTP previews. The board's own control page and Serial commands still work. Keep this controller on a trusted LAN; it has no user authentication and must not be exposed by router port forwarding.

## Manual check

Connect the board, keep the pump submerged, and test START, STOP, and automatic shutoff after 10 seconds. Disconnect power/network to verify that the page reports an unknown state instead of success. Switch to outdoor mode, enter a valid US ZIP code, enable water-saving mode, and check the rain gate. STOP always bypasses weather. Test both themes, keyboard controls, and a phone-width layout.

Run the web app tests with Node.js: `node --test web-app/tests/*.test.cjs`.
