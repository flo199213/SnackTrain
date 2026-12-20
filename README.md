# SnackTrain

Steuerung für einen kleinen Zug mit **ESP32-C3 Super Mini** und einem **Continuous SG90 Servo**.
Arduino IDE 2, nur Bibliotheken aus dem ESP32-Boardpaket, keine zusätzlichen Bibliotheken.

## Hardware

| Funktion          | GPIO |
|-------------------|------|
| LED vorwärts      | 3    |
| LED rückwärts     | 4    |
| Servo (Signal)    | 9    |

Die LEDs werden ausschließlich per `analogWrite` angesteuert und nie über `LED_PWM_MAX` (Standard 180) hinaus.

## Installation

1. Arduino IDE 2 → Boardverwalter → **esp32 von Espressif** (Version ≥ 3.0) installieren.
2. Ordner `SnackTrain/` öffnen (`SnackTrain.ino`).
3. Board: **ESP32C3 Dev Module**, *USB CDC On Boot: Enabled*.
4. Hochladen.

## Betriebsmodi

Bei jedem Einschalten wird zum nächsten Modus weitergeschaltet (gespeichert im Flash).
Beim Start pulsieren beide LEDs so oft, wie die Nummer des Modus angibt.

| Modus | Funktion |
|-------|----------|
| 1 | **WLAN**: Access Point `SnackTrain` (offen, max. 1 Client). Bis ein Client verbunden ist, blitzen beide LEDs. Danach atmen beide langsam. Beim Fahren verhalten sie sich wie Fahrt- und Rücklicht. |
| 2 | **Lokal vorwärts** mit `SERVO_LOCAL_SPEED_PERCENT`. Front-LED dauerhaft an, Heck-LED atmet langsam. |
| 3 | **Lokal rückwärts**, LEDs vertauscht. |

Weitergeschaltet wird nur bei einem echten Einschalten (bzw. der Reset-Taste), nicht bei einem Neustart nach dem Hochladen oder durch einen Brownout
(`MODE_ADVANCE_ONLY_ON_POWERON`).

## Webseite (Modus 1)

Mit dem WLAN `SnackTrain` verbinden, das Captive Portal öffnet sich automatisch (sonst `http://192.168.4.1`).

* Vertikaler Gashebel: nach oben vorwärts, nach unten rückwärts, Rastung bei 0.
* Zahnrad → Einstellungen: maximale Geschwindigkeit und „Hebel springt auf 0 zurück“.
  Die Einstellungen werden auf dem ESP gespeichert.
* Die Seite sendet alle 100 ms den Hebelwert per WebSocket (Port 81). Bleibt ein Update länger als
  `WS_TIMEOUT_MS` aus, hält die Lok an.

## Wichtige Einstellungen (`SnackTrain.ino`)

| Define | Bedeutung |
|--------|-----------|
| `LED_PWM_MAX` | maximaler PWM-Tastgrad der LEDs |
| `SERVO_LOCAL_SPEED_PERCENT` | Geschwindigkeit in Modus 2/3 (0–100 %) |
| `SERVO_STOP_US`, `SERVO_RANGE_US` | Servo-Kalibrierung (Stillstand / Ausschlag) |
| `SERVO_INVERT` | Drehrichtung umkehren |
| `SERVO_OFF_WHEN_STOPPED` | bei 0 % kein Puls → kein Kriechen |
| `WIFI_TX_POWER` | Sendeleistung (reduziert für die bessere Stabilität vieler C3 Super Minis) |
| `DEFAULT_MAX_SPEED`, `DEFAULT_SPRING_BACK` | Voreinstellungen der Webseite |
