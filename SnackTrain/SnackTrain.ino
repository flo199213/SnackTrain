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
 * enthalten sind (WiFi, WebServer, DNSServer, Preferences, mbedTLS).
 *
 * Betriebsmodi (schalten bei jedem Einschalten weiter, nichtfluechtig gespeichert):
 *   1 = WLAN-Steuerung (Access Point "SnackTrain" + Webseite mit Gashebel)
 *   2 = Lokal vorwaerts mit SERVO_LOCAL_SPEED_PERCENT
 *   3 = Lokal rueckwaerts mit SERVO_LOCAL_SPEED_PERCENT
 */

#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Preferences.h>
#include <esp_system.h>
#include "MiniWebSocket.h"
#include "WebPage.h"

// =====================================================================
// Globale Einstellungen
// =====================================================================

// --- Pins ---
#define PIN_LED_FWD 3  // LED Vorwaertsfahrt
#define PIN_LED_REV 4  // LED Rueckwaertsfahrt
#define PIN_SERVO 9    // Continuous SG90

// --- LEDs (nur analogWrite, 8 Bit) ---
#define LED_PWM_MAX 180  // Maximaler PWM-Tastgrad der LEDs (0..255), wird nie ueberschritten

// --- Servo ---
#define SERVO_LOCAL_SPEED_PERCENT 50  // Geschwindigkeit in Modus 2/3: 0..100 %
#define SERVO_STOP_US 1500            // Pulsbreite fuer Stillstand (ggf. trimmen)
#define SERVO_RANGE_US 500            // +/- Pulsbreite bei 100 % (1000..2000 us)
#define SERVO_INVERT 0                // 1 = Drehrichtung umkehren
#define SERVO_OFF_WHEN_STOPPED 1      // 1 = bei 0 % kein Puls -> Servo steht garantiert still (kein Kriechen)
#define SERVO_FREQ_HZ 50
#define SERVO_RES_BITS 14

// --- Modusumschaltung ---
#define MODE_COUNT 3
#define MODE_ADVANCE_ONLY_ON_POWERON 1  // 1 = nur echtes Einschalten (bzw. Reset-Taste) schaltet weiter,
                                        //     nicht Brownout/Absturz/Neustart nach dem Hochladen

// --- WLAN ---
#define WIFI_SSID "SnackTrain"
#define WIFI_CHANNEL 6
#define WIFI_TX_POWER WIFI_POWER_8_5dBm  // Viele C3 Super Minis verbinden mit reduzierter Sendeleistung zuverlaessiger
#define WS_PORT 81
#define WS_TIMEOUT_MS 300  // Client sendet alle 100 ms; bleibt ein Update laenger aus -> Lok haelt an.
                           // Gilt nur, wenn "Hebel springt auf 0 zurueck" aktiv ist. Sonst faehrt die Lok
                           // mit dem letzten Wert weiter (auch bei ausgeschaltetem Handy-Display).
#define DEBUG_STATS 0      // 1 = Diagnose: beliebiges Zeichen auf der seriellen Schnittstelle sendet Statistik

// --- Voreinstellungen Webseite (werden im Flash gespeichert, sobald geaendert) ---
#define DEFAULT_MAX_SPEED 60  // % maximale Geschwindigkeit mit dem Hebel
#define DEFAULT_SPRING_BACK 1  // 1 = Hebel springt beim Loslassen auf 0 zurueck
#define MIN_MAX_SPEED 10

// --- Animationen ---
#define BOOT_PULSE_MS 320          // Dauer eines schnellen Atem-Pulses beim Einschalten
#define BOOT_PULSE_GAP_MS 120      // Pause zwischen den Pulsen
#define BOOT_END_PAUSE_MS 500      // Pause nach der Anzeige
#define TAIL_BREATH_PERIOD_MS 3200 // langsames Atmen (Ruecklicht): Periodendauer
#define TAIL_BREATH_ON_MS 1300     //   davon "an" (Rest ist aus -> laenger aus als an)
#define FLASH_PERIOD_MS 1000       // Warten auf WLAN-Client: Blitz-Periode
#define FLASH_ON_MS 40             //   Blitzdauer

// =====================================================================

enum Mode : uint8_t { MODE_WIFI = 1, MODE_FORWARD = 2, MODE_REVERSE = 3 };

static Preferences prefs;
static uint8_t mode = MODE_WIFI;

static DNSServer dnsServer;
static WebServer webServer(80);
static MiniWebSocketServer wsServer(WS_PORT);
static const IPAddress apIP(192, 168, 4, 1);

static int leverValue = 0;          // vom Client: -100..100 (Hebelstellung)
static uint32_t lastUpdateMs = 0;   // letzter Wert vom Client
static uint8_t maxSpeed = DEFAULT_MAX_SPEED;
static bool springBack = DEFAULT_SPRING_BACK;

#if DEBUG_STATS
static uint32_t statMaxGapMs = 0;    // groesster Abstand zwischen zwei Hebel-Updates
static uint32_t statMaxLoopMs = 0;   // laengster Durchlauf von loop()
static uint32_t statTimeouts = 0;    // wie oft der Timeout die Lok angehalten hat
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
// Modus (nichtfluechtig)
// ---------------------------------------------------------------------

uint8_t determineMode() {
  prefs.begin("snacktrain", false);
  uint8_t m = prefs.getUChar("mode", 0);
  bool advance = true;
#if MODE_ADVANCE_ONLY_ON_POWERON
  advance = (esp_reset_reason() == ESP_RST_POWERON);
#endif
  if (m < 1 || m > MODE_COUNT) {
    m = MODE_WIFI;  // erster Start
  } else if (advance) {
    m = (m % MODE_COUNT) + 1;
  }
  if (prefs.getUChar("mode", 0) != m) prefs.putUChar("mode", m);  // Flash nur bei Aenderung beschreiben
  maxSpeed = constrain(prefs.getUChar("vmax", DEFAULT_MAX_SPEED), MIN_MAX_SPEED, 100);
  springBack = prefs.getBool("spring", DEFAULT_SPRING_BACK);
  return m;
}

// ---------------------------------------------------------------------
// Webserver / Captive Portal
// ---------------------------------------------------------------------

void redirectToPortal() {
  webServer.sendHeader("Location", String("http://") + apIP.toString() + "/", true);
  webServer.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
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
  if (isForeignHost()) {
    redirectToPortal();
    return;
  }
  webServer.sendHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  webServer.send(200, "text/html; charset=utf-8", INDEX_HTML);
}

void sendConfig() {
  char msg[24];
  snprintf(msg, sizeof(msg), "c:%u,%u,%d", maxSpeed, springBack ? 1 : 0, leverValue);
  wsServer.sendText(msg);
}

void onWsConnection(bool connected) {
  // Ohne Rueckfeder-Modus behaelt die Lok ihren Wert (Display aus, Verbindung weg)
  if (springBack) leverValue = 0;
  lastUpdateMs = millis();
  if (connected) sendConfig();
}

// Protokoll (Text):
//   Client -> ESP:  "t:<-100..100>"         Hebelstellung (alle 100 ms)
//                   "s:<maxSpeed>,<0|1>"     Einstellungen speichern
//   ESP -> Client:  "c:<maxSpeed>,<0|1>,<hebel>"  Einstellungen + aktuelle Hebelstellung
void onWsMessage(const char *msg, size_t len) {
  if (len < 3 || msg[1] != ':') return;
  if (msg[0] == 't') {
    uint32_t now = millis();
#if DEBUG_STATS
    if (now - lastUpdateMs > statMaxGapMs) statMaxGapMs = now - lastUpdateMs;
    statUpdates++;
#endif
    leverValue = constrain(atoi(msg + 2), -100, 100);
    lastUpdateMs = now;
  } else if (msg[0] == 's') {
    int v = 0, s = 0;
    if (sscanf(msg + 2, "%d,%d", &v, &s) == 2) {
      uint8_t newMax = constrain(v, MIN_MAX_SPEED, 100);
      bool newSpring = (s != 0);
      if (newMax != maxSpeed) prefs.putUChar("vmax", newMax);
      if (newSpring != springBack) prefs.putBool("spring", newSpring);
      maxSpeed = newMax;
      springBack = newSpring;
      sendConfig();
    }
  }
}

void startWifi() {
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(apIP, apIP, IPAddress(255, 255, 255, 0));
  WiFi.softAP(WIFI_SSID, nullptr, WIFI_CHANNEL, 0, 1);  // offen, max. 1 Client
  WiFi.setTxPower(WIFI_TX_POWER);
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 4, 2)
  WiFi.AP.enableDhcpCaptivePortal();  // DHCP-Option 114 (neuere Android/iOS-Versionen)
#endif

  dnsServer.setErrorReplyCode(DNSReplyCode::NoError);
  dnsServer.start(53, "*", apIP);  // jeder Hostname -> ESP

  webServer.on("/", handleRoot);
  webServer.onNotFound(redirectToPortal);
  webServer.begin();

  wsServer.onConnection(onWsConnection);
  wsServer.onMessage(onWsMessage);
  wsServer.begin();
}

void loopWifiMode() {
  dnsServer.processNextRequest();
  webServer.handleClient();
  wsServer.loop();
  // Zeit erst NACH der Netzwerkverarbeitung lesen: ein gerade empfangenes Update
  // darf nicht "in der Zukunft" liegen (sonst Unterlauf -> scheinbarer Timeout)
  uint32_t now = millis();

  bool stationConnected = WiFi.softAPgetStationNum() > 0;
  int speed = leverValue * maxSpeed / 100;
  if (springBack) {
    // Totmann-Funktion: nur solange der Client regelmaessig sendet
    bool alive = stationConnected && wsServer.connected() && (int32_t)(now - lastUpdateMs) <= WS_TIMEOUT_MS;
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
  } else if (stationConnected) {
    int v = tailValue(now);
    setLed(PIN_LED_FWD, v);
    setLed(PIN_LED_REV, v);
  } else {
    int v = flashValue(now);
    setLed(PIN_LED_FWD, v);
    setLed(PIN_LED_REV, v);
  }
}

// ---------------------------------------------------------------------

#if DEBUG_STATS
void debugStats(uint32_t loopMs) {
  if (loopMs > statMaxLoopMs) statMaxLoopMs = loopMs;
  if (Serial.available() <= 0) return;
  while (Serial.available() > 0) Serial.read();
  Serial.printf("STATS mode=%u updates=%lu maxGap=%lums timeouts=%lu maxLoop=%lums lever=%d vmax=%u spring=%u stations=%u ws=%u\n",
                mode, (unsigned long)statUpdates, (unsigned long)statMaxGapMs, (unsigned long)statTimeouts,
                (unsigned long)statMaxLoopMs, leverValue, maxSpeed, springBack, WiFi.softAPgetStationNum(),
                wsServer.connected());
  statMaxGapMs = statMaxLoopMs = statTimeouts = statUpdates = 0;
}
#endif

void setup() {
#if DEBUG_STATS
  Serial.begin(115200);
#endif
  // LEDs zuerst belegen (analogWrite), danach Servo-Kanal
  analogWrite(PIN_LED_FWD, 0);
  analogWrite(PIN_LED_REV, 0);
  ledcAttach(PIN_SERVO, SERVO_FREQ_HZ, SERVO_RES_BITS);
  servoSetSpeed(0);

  mode = determineMode();
  bootAnimation(mode);

  if (mode == MODE_WIFI) {
    startWifi();
  } else {
    WiFi.mode(WIFI_OFF);
    servoSetSpeed(mode == MODE_FORWARD ? SERVO_LOCAL_SPEED_PERCENT : -SERVO_LOCAL_SPEED_PERCENT);
  }
}

void loop() {
  uint32_t now = millis();
  switch (mode) {
    case MODE_WIFI:
      loopWifiMode();
      break;
    case MODE_FORWARD:
      showDriveLights(true, now);
      break;
    case MODE_REVERSE:
      showDriveLights(false, now);
      break;
  }
#if DEBUG_STATS
  debugStats(millis() - now);
#endif
  delay(2);
}
