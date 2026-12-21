/*
 * SnackTrain
 *
 * Board:    ESP32-C3 Super Mini  (Arduino IDE 2, Boardpaket "esp32" von Espressif >= 3.0)
 *           Werkzeuge -> Board: "ESP32C3 Dev Module", "USB CDC On Boot: Enabled"
 * Hardware: LED vorwaerts   -> GPIO3
 *           LED rueckwaerts -> GPIO4
 *           SG90 Continuous Servo (Signal) -> GPIO9
 *
 * Es werden ausschliesslich Bibliotheken verwendet, die im ESP32-Boardpaket
 * enthalten sind (WiFi, WebServer, DNSServer, Preferences).
 *
 * Betriebsmodi (schalten bei jedem Einschalten weiter, nichtfluechtig gespeichert):
 *   1 = WLAN-Steuerung (Access Point "SnackTrain" + Webseite mit Gashebel)
 *   2 = Lokal vorwaerts mit der Automatik-Geschwindigkeit
 *   3 = Lokal rueckwaerts mit der Automatik-Geschwindigkeit
 *   (einstellbar auf der Webseite in Modus 1, gespeichert im Flash;
 *    Voreinstellung SERVO_LOCAL_SPEED_PERCENT)
 *
 * Architektur (Ausfallsicherheit):
 *   - controlTask (hohe Prioritaet, alle 5 ms): LEDs, Servo und Totmann-Timeout.
 *     Laeuft unabhaengig vom Netzwerk, ein haengender HTTP-Client kann die Lok
 *     daher nie "mit Gas" weiterfahren lassen.
 *   - loop(): DNS, Webserver, WebSocket.
 *   - Beide Tasks werden vom Task-Watchdog ueberwacht (Neustart nach WDT_TIMEOUT_MS Haenger).
 *     Ein Watchdog-Neustart schaltet den Modus nicht weiter, die Lok steht danach.
 */

#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Preferences.h>
#include <esp_system.h>
#include <esp_task_wdt.h>
#include "MiniWebSocket.h"
#include "WebPage.h"

#if !defined(ESP_ARDUINO_VERSION_MAJOR) || ESP_ARDUINO_VERSION_MAJOR < 3
#error "SnackTrain benoetigt das Boardpaket 'esp32' von Espressif ab Version 3.0"
#endif

// =====================================================================
// Globale Einstellungen
// =====================================================================

#define FW_VERSION "1.0.1"

// --- Pins ---
#define PIN_LED_FWD 3  // LED Vorwaertsfahrt
#define PIN_LED_REV 4  // LED Rueckwaertsfahrt
#define PIN_SERVO 9    // Continuous SG90

// --- LEDs (nur analogWrite, 8 Bit) ---
#define LED_PWM_MAX 180  // Maximaler PWM-Tastgrad der LEDs (0..255), wird nie ueberschritten

// --- Servo ---
#define SERVO_LOCAL_SPEED_PERCENT 50  // Voreinstellung Geschwindigkeit in Modus 2/3 (10..100 %),
                                      // ueberschreibbar auf der Webseite (Einstellungen -> Automatik)
#define SERVO_STOP_US 1500            // Pulsbreite fuer Stillstand (ggf. trimmen)
#define SERVO_RANGE_US 500            // +/- Pulsbreite bei 100 % (1000..2000 us)
#define SERVO_INVERT 0                // 1 = Drehrichtung umkehren
#define SERVO_OFF_WHEN_STOPPED 1      // 1 = bei 0 % kein Puls -> Servo steht garantiert still (kein Kriechen)
#define SERVO_FREQ_HZ 50
#define SERVO_RES_BITS 14

// --- Modusumschaltung ---
#define MODE_COUNT 3
#define MODE_ADVANCE_ONLY_ON_POWERON 1  // 1 = nur echtes Einschalten (bzw. Reset-Taste) schaltet weiter,
                                        //     nicht Brownout/Watchdog/Neustart nach dem Hochladen

// --- WLAN ---
#define WIFI_SSID "SnackTrain"
#define WIFI_CHANNEL 6                   // 1..11 ist weltweit erlaubt
#define WIFI_TX_POWER WIFI_POWER_19_5dBm // Maximale Sendeleistung = maximale Reichweite. Verbindet ein Board damit
                                         // schlecht (bekannt bei manchen C3 Super Minis), stufenweise reduzieren:
                                         // WIFI_POWER_15dBm, WIFI_POWER_11dBm, WIFI_POWER_8_5dBm
#define WS_PORT 81
#define WS_TIMEOUT_MS 300  // Client sendet alle 100 ms; bleibt ein Update laenger aus -> Lok haelt an.
                           // Gilt nur, wenn "Hebel springt auf 0 zurueck" aktiv ist. Sonst faehrt die Lok
                           // mit dem letzten Wert weiter (auch bei ausgeschaltetem Handy-Display).
#ifndef DEBUG_STATS
#define DEBUG_STATS 0      // 1 = Diagnose: beliebiges Zeichen auf der seriellen Schnittstelle sendet Statistik
#endif

// --- Voreinstellungen Webseite (werden im Flash gespeichert, sobald geaendert) ---
#define DEFAULT_MAX_SPEED 60  // % maximale Geschwindigkeit mit dem Hebel
#define DEFAULT_SPRING_BACK 1  // 1 = Hebel springt beim Loslassen auf 0 zurueck
#define MIN_MAX_SPEED 10
#define MIN_LOCAL_SPEED 10

// --- Animationen ---
#define BOOT_PULSE_MS 320          // Dauer eines schnellen Atem-Pulses beim Einschalten
#define BOOT_PULSE_GAP_MS 120      // Pause zwischen den Pulsen
#define BOOT_END_PAUSE_MS 500      // Pause nach der Anzeige
#define TAIL_BREATH_PERIOD_MS 3200 // langsames Atmen (Ruecklicht): Periodendauer
#define TAIL_BREATH_ON_MS 1300     //   davon "an" (Rest ist aus -> laenger aus als an)
#define FLASH_PERIOD_MS 1000       // Warten auf WLAN-Client: Blitz-Periode
#define FLASH_ON_MS 40             //   Blitzdauer

// --- Tasks ---
#define CONTROL_PERIOD_MS 5
#define CONTROL_TASK_PRIO 3        // hoeher als loop() (1), niedriger als WLAN-Stack
#define STATION_POLL_MS 200
#define CPU_MHZ_AUTO_MODES 80      // CPU-Takt in Modus 2/3 (kein WLAN): spart Strom
#define WDT_TIMEOUT_MS 12000       // > 10 s: NetworkClient::write() kann bei toten Clients bis ~10 s blockieren

// =====================================================================

enum Mode : uint8_t { MODE_WIFI = 1, MODE_FORWARD = 2, MODE_REVERSE = 3 };

static Preferences prefs;
static uint8_t mode = MODE_WIFI;

static DNSServer dnsServer;
static WebServer webServer(80);
static MiniWebSocketServer wsServer(WS_PORT);
static const IPAddress apIP(192, 168, 4, 1);

// Von loop() geschrieben, von controlTask gelesen (32-Bit-Zugriffe sind atomar)
static volatile int32_t leverValue = 0;     // vom Client: -100..100 (Hebelstellung)
static volatile uint32_t lastUpdateMs = 0;  // letzter Wert vom Client
static volatile uint8_t maxSpeed = DEFAULT_MAX_SPEED;
static volatile bool springBack = DEFAULT_SPRING_BACK;
static volatile uint8_t localSpeed = SERVO_LOCAL_SPEED_PERCENT;  // Modus 2/3
static volatile bool clientOpen = false;    // WebSocket verbunden
static volatile bool stationConnected = false;

#if DEBUG_STATS
static uint32_t statMaxGapMs = 0;   // groesster Abstand zwischen zwei Hebel-Updates
static uint32_t statMaxLoopMs = 0;  // laengster Durchlauf von loop()
static uint32_t statTimeouts = 0;   // wie oft der Timeout die Lok angehalten hat
static uint32_t statUpdates = 0;
#endif

// ---------------------------------------------------------------------
// LEDs
// ---------------------------------------------------------------------

void setLed(uint8_t pin, int value) {
  static int lastFwd = -1, lastRev = -1;
  value = constrain(value, 0, LED_PWM_MAX);
  int &last = (pin == PIN_LED_FWD) ? lastFwd : lastRev;
  if (value == last) return;
  last = value;
  analogWrite(pin, value);
}

// Weiche Atemkurve: 0..1..0 ueber "x" in [0,1], quadriert fuer natuerlicheren Helligkeitsverlauf
float breathShape(float x) {
  float s = 0.5f - 0.5f * cosf(2.0f * PI * x);
  return s * s;
}

// Periodisches Atmen mit "an"-Anteil onMs und Rest aus
int breathValue(uint32_t now, uint32_t periodMs, uint32_t onMs) {
  uint32_t phase = now % periodMs;
  if (phase >= onMs) return 0;
  return (int)(breathShape((float)phase / onMs) * LED_PWM_MAX + 0.5f);
}

int flashValue(uint32_t now) {
  return (now % FLASH_PERIOD_MS) < FLASH_ON_MS ? LED_PWM_MAX : 0;
}

int tailValue(uint32_t now) {
  return breathValue(now, TAIL_BREATH_PERIOD_MS, TAIL_BREATH_ON_MS);
}

// Fahrtlicht: Front konstant max, Heck atmet langsam
void showDriveLights(bool forward, uint32_t now) {
  setLed(forward ? PIN_LED_FWD : PIN_LED_REV, LED_PWM_MAX);
  setLed(forward ? PIN_LED_REV : PIN_LED_FWD, tailValue(now));
}

void bootAnimation(uint8_t pulses) {
  for (uint8_t i = 0; i < pulses; i++) {
    uint32_t start = millis();
    uint32_t t;
    while ((t = millis() - start) < BOOT_PULSE_MS) {
      int v = (int)(breathShape((float)t / BOOT_PULSE_MS) * LED_PWM_MAX + 0.5f);
      setLed(PIN_LED_FWD, v);
      setLed(PIN_LED_REV, v);
      delay(4);
    }
    setLed(PIN_LED_FWD, 0);
    setLed(PIN_LED_REV, 0);
    delay(BOOT_PULSE_GAP_MS);
  }
  delay(BOOT_END_PAUSE_MS);
}

// ---------------------------------------------------------------------
// Servo (LEDC direkt, 50 Hz)
// ---------------------------------------------------------------------

void servoSetSpeed(int percent) {  // -100 (rueckwaerts) .. +100 (vorwaerts)
  static int32_t lastDuty = -1;
  percent = constrain(percent, -100, 100);
  if (SERVO_INVERT) percent = -percent;

  uint32_t duty = 0;
  if (percent != 0 || !SERVO_OFF_WHEN_STOPPED) {
    int32_t us = SERVO_STOP_US + (int32_t)percent * SERVO_RANGE_US / 100;
    duty = (uint32_t)((uint64_t)us * ((1UL << SERVO_RES_BITS) - 1) / (1000000UL / SERVO_FREQ_HZ));
  }
  if ((int32_t)duty == lastDuty) return;
  lastDuty = duty;
  ledcWrite(PIN_SERVO, duty);
}

// ---------------------------------------------------------------------
// Steuer-Task: LEDs, Servo, Totmann-Timeout
// ---------------------------------------------------------------------

void updateWifiOutputs(uint32_t now) {
  int speed = leverValue * maxSpeed / 100;
  if (springBack) {
    // Totmann-Funktion: nur solange der Client regelmaessig sendet
    bool alive = stationConnected && clientOpen && (int32_t)(now - lastUpdateMs) <= WS_TIMEOUT_MS;
#if DEBUG_STATS
    static bool wasAlive = false;
    if (wasAlive && !alive && speed != 0) statTimeouts++;
    wasAlive = alive;
#endif
    if (!alive) speed = 0;
  }
  servoSetSpeed(speed);

  if (speed > 0) {
    showDriveLights(true, now);
  } else if (speed < 0) {
    showDriveLights(false, now);
  } else {
    int v = stationConnected ? tailValue(now) : flashValue(now);
    setLed(PIN_LED_FWD, v);
    setLed(PIN_LED_REV, v);
  }
}

void controlTask(void *) {
  esp_task_wdt_add(nullptr);  // Watchdog ueberwacht auch diese Task
  TickType_t lastWake = xTaskGetTickCount();
  for (;;) {
    uint32_t now = millis();
    switch (mode) {
      case MODE_WIFI:
        updateWifiOutputs(now);
        break;
      case MODE_FORWARD:
        servoSetSpeed(localSpeed);
        showDriveLights(true, now);
        break;
      case MODE_REVERSE:
        servoSetSpeed(-(int)localSpeed);
        showDriveLights(false, now);
        break;
    }
    esp_task_wdt_reset();
    vTaskDelayUntil(&lastWake, pdMS_TO_TICKS(CONTROL_PERIOD_MS));
  }
}

// ---------------------------------------------------------------------
// Modus (nichtfluechtig)
// ---------------------------------------------------------------------

uint8_t determineMode() {
  if (!prefs.begin("snacktrain", false)) return MODE_WIFI;  // NVS defekt -> sicherer Standard
  uint8_t stored = prefs.getUChar("mode", 0);
  uint8_t m = stored;
  bool advance = true;
#if MODE_ADVANCE_ONLY_ON_POWERON
  advance = (esp_reset_reason() == ESP_RST_POWERON);
#endif
  if (m < 1 || m > MODE_COUNT) {
    m = MODE_WIFI;  // erster Start
  } else if (advance) {
    m = (m % MODE_COUNT) + 1;
  }
  if (stored != m) prefs.putUChar("mode", m);  // Flash nur bei Aenderung beschreiben
  maxSpeed = constrain(prefs.getUChar("vmax", DEFAULT_MAX_SPEED), MIN_MAX_SPEED, 100);
  springBack = prefs.getBool("spring", DEFAULT_SPRING_BACK);
  localSpeed = constrain(prefs.getUChar("lspd", SERVO_LOCAL_SPEED_PERCENT), MIN_LOCAL_SPEED, 100);
  return m;
}

// ---------------------------------------------------------------------
// Webserver / Captive Portal
// ---------------------------------------------------------------------

void sendNoCache() {
  webServer.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  webServer.sendHeader("Pragma", "no-cache");
  webServer.sendHeader("Expires", "-1");
}

void redirectToPortal() {
  webServer.sendHeader("Location", String("http://") + apIP.toString() + "/", true);
  sendNoCache();
  webServer.send(302, "text/plain", "");
}

// Anfragen an fremde Hostnamen (Connectivity-Checks von Android, iOS, Windows,
// Linux, Firefox ...) werden auf die eigene Seite umgeleitet -> Captive Portal
bool isForeignHost() {
  String host = webServer.hostHeader();
  String ip = apIP.toString();
  return !(host == ip || host == ip + ":80");
}

void handleRoot() {
  // RFC 8908: DHCP-Option 114 zeigt auf diese Adresse, neuere Android/iOS fragen hier JSON ab
  if (webServer.header("Accept").indexOf("application/captive+json") >= 0) {
    sendNoCache();
    webServer.send(200, "application/captive+json",
                   String("{\"captive\":true,\"user-portal-url\":\"http://") + apIP.toString() + "/\"}");
    return;
  }
  if (isForeignHost()) {
    redirectToPortal();
    return;
  }
  sendNoCache();
  webServer.send(200, "text/html; charset=utf-8", INDEX_HTML);
}

void sendConfig() {
  char msg[64];
  snprintf(msg, sizeof(msg), "c:%u,%u,%d,%s,%u", maxSpeed, springBack ? 1 : 0, (int)leverValue, FW_VERSION, localSpeed);
  wsServer.sendText(msg);
}

void onWsConnection(bool connected) {
  clientOpen = connected;
  // Ohne Rueckfeder-Modus behaelt die Lok ihren Wert (Display aus, Verbindung weg)
  if (springBack) leverValue = 0;
  lastUpdateMs = millis();
  if (connected) sendConfig();
}

// Protokoll (Text):
//   Client -> ESP:  "t:<-100..100>"         Hebelstellung (alle 100 ms)
//                   "s:<maxSpeed>,<0|1>,<autoSpeed>"   Einstellungen speichern
//   ESP -> Client:  "c:<maxSpeed>,<0|1>,<hebel>,<version>,<autoSpeed>"  Einstellungen + Hebelstellung
void onWsMessage(const char *msg, size_t len) {
  if (len < 3 || msg[1] != ':') return;
  if (msg[0] == 't') {
    int32_t v = constrain(atoi(msg + 2), -100, 100);
    uint32_t now = millis();
#if DEBUG_STATS
    if (now - lastUpdateMs > statMaxGapMs) statMaxGapMs = now - lastUpdateMs;
    statUpdates++;
#endif
    leverValue = v;
    lastUpdateMs = now;
  } else if (msg[0] == 's') {
    int v = 0, s = 0, a = localSpeed;
    if (sscanf(msg + 2, "%d,%d,%d", &v, &s, &a) >= 2) {
      uint8_t newMax = constrain(v, MIN_MAX_SPEED, 100);
      bool newSpring = (s != 0);
      uint8_t newLocal = constrain(a, MIN_LOCAL_SPEED, 100);
      if (newMax != maxSpeed) prefs.putUChar("vmax", newMax);
      if (newSpring != springBack) prefs.putBool("spring", newSpring);
      if (newLocal != localSpeed) prefs.putUChar("lspd", newLocal);
      maxSpeed = newMax;
      springBack = newSpring;
      localSpeed = newLocal;  // wirkt erst in Modus 2/3, nicht auf die WLAN-Steuerung
      lastUpdateMs = millis();  // Umschalten auf Rueckfederung nicht sofort als Timeout werten
      sendConfig();
    }
  }
}

void startWifi() {
  WiFi.persistent(false);  // WLAN-Konfiguration nicht bei jedem Start ins Flash schreiben
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(apIP, apIP, IPAddress(255, 255, 255, 0));
  if (!WiFi.softAP(WIFI_SSID, nullptr, WIFI_CHANNEL, 0, 1)) {  // offen, max. 1 Client
    delay(1000);
    ESP.restart();  // sollte nie passieren; Neustart ist besser als ein stummer Zug
  }
  WiFi.setTxPower(WIFI_TX_POWER);
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 4, 2)
  WiFi.AP.enableDhcpCaptivePortal();  // DHCP-Option 114 (RFC 8910)
#endif

  dnsServer.setErrorReplyCode(DNSReplyCode::NoError);
  dnsServer.start(53, "*", apIP);  // jeder Hostname -> ESP

  static const char *headerKeys[] = { "Accept" };
  webServer.collectHeaders(headerKeys, 1);
  webServer.on("/", handleRoot);
  webServer.on("/favicon.ico", []() { webServer.send(204); });
  webServer.onNotFound(redirectToPortal);
  webServer.begin();

  wsServer.onConnection(onWsConnection);
  wsServer.onMessage(onWsMessage);
  wsServer.begin();
}

void loopWifi() {
  dnsServer.processNextRequest();
  webServer.handleClient();
  wsServer.loop();

  static uint32_t lastPoll = 0;
  uint32_t now = millis();
  if (now - lastPoll >= STATION_POLL_MS) {
    lastPoll = now;
    stationConnected = WiFi.softAPgetStationNum() > 0;
  }
}

#if DEBUG_STATS
void debugStats(uint32_t loopMs) {
  if (loopMs > statMaxLoopMs) statMaxLoopMs = loopMs;
  if (Serial.available() <= 0) return;
  while (Serial.available() > 0) Serial.read();
  Serial.printf("STATS fw=%s mode=%u cpu=%luMHz tx=%.2fdBm updates=%lu maxGap=%lums timeouts=%lu maxLoop=%lums lever=%d vmax=%u spring=%u auto=%u stations=%u ws=%u heap=%lu minHeap=%lu\n",
                FW_VERSION, mode, (unsigned long)getCpuFrequencyMhz(),
                mode == MODE_WIFI ? (int)WiFi.getTxPower() / 4.0f : 0.0f, (unsigned long)statUpdates, (unsigned long)statMaxGapMs, (unsigned long)statTimeouts,
                (unsigned long)statMaxLoopMs, (int)leverValue, maxSpeed, springBack, localSpeed, stationConnected, clientOpen,
                (unsigned long)ESP.getFreeHeap(), (unsigned long)ESP.getMinFreeHeap());
  statMaxGapMs = statMaxLoopMs = statTimeouts = statUpdates = 0;
}
#endif

// ---------------------------------------------------------------------

void setup() {
#if DEBUG_STATS
  Serial.begin(115200);
#endif
  mode = determineMode();
  // Ohne WLAN genuegen 80 MHz. Vor dem Anlegen der PWM-Kanaele setzen, damit diese
  // direkt mit dem endgueltigen Takt konfiguriert werden.
  if (mode != MODE_WIFI) setCpuFrequencyMhz(CPU_MHZ_AUTO_MODES);

  // LEDs zuerst belegen (analogWrite), danach Servo-Kanal
  analogWrite(PIN_LED_FWD, 0);
  analogWrite(PIN_LED_REV, 0);
  ledcAttach(PIN_SERVO, SERVO_FREQ_HZ, SERVO_RES_BITS);
  servoSetSpeed(0);

  bootAnimation(mode);

  if (mode == MODE_WIFI) {
    startWifi();
  } else {
    WiFi.mode(WIFI_OFF);
  }

  esp_task_wdt_config_t wdtConfig = {};
  wdtConfig.timeout_ms = WDT_TIMEOUT_MS;
  wdtConfig.idle_core_mask = 0;
  wdtConfig.trigger_panic = true;  // Panic -> automatischer Neustart
  if (esp_task_wdt_reconfigure(&wdtConfig) != ESP_OK) esp_task_wdt_init(&wdtConfig);

  xTaskCreate(controlTask, "control", 4096, nullptr, CONTROL_TASK_PRIO, nullptr);
  enableLoopWDT();  // Watchdog fuer loop()
}

void loop() {
  uint32_t start = millis();
  if (mode == MODE_WIFI) {
    loopWifi();
  }
#if DEBUG_STATS
  debugStats(millis() - start);
#else
  (void)start;
#endif
  delay(mode == MODE_WIFI ? 2 : 50);
}
