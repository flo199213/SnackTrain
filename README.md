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

📄 **[Bedienungsanleitung (PDF)](docs/SnackTrain-Anleitung.pdf)** · 📖 [als Webseite](https://flo199213.github.io/SnackTrain/anleitung.html)
· 🎓 [Lokführerschein-Spiel](https://flo199213.github.io/SnackTrain/fuehrerschein.html)

## Webseite (GitHub Pages)

Oben in der Mitte lässt sich zwischen drei Bereichen wechseln:

* **Programmieren** (`site/index.html`): Firmware per Browser auf den ESP32-C3 installieren.
* **Anleitung** (`site/anleitung.html`): die Bedienungsanleitung als Webseite, das PDF zum Herunterladen.
* **Führerschein** (`site/fuehrerschein.html`, `site/fuehrerschein.js`): Browserspiel mit zufällig gedecktem
  Tisch (Raclette mit herzhaften Zutaten oder Spielzeug mit Süßem) und zufälliger Holzschienen-Strecke.
  *Freie Fahrt* oder *Führerschein* mit 5 Aufgaben (Zutaten gezielt von A nach B fahren, rückwärts rangieren,
  randvolle Soße ohne Kleckern). Am Ende gibt es den Spaß-Führerschein als PDF, das komplett im Browser
  entsteht. Keine externen Bibliotheken.

`tools/build-site.sh <ordner>` stellt die Seite lokal zusammen (ohne Firmware-Abbild), z. B. zum Testen mit
`python3 -m http.server`.

## Firmware installieren – im Browser

**https://flo199213.github.io/SnackTrain/** mit Chrome oder Edge (Computer) öffnen, ESP32-C3 per USB anstecken
und auf „Firmware installieren“ klicken. Es wird nichts installiert, keine Treiber, keine IDE.

Alternativ liegt jedem [Release](https://github.com/flo199213/SnackTrain/releases) ein komplettes Abbild bei
(`SnackTrain-vX.Y.Z-ESP32C3.bin`, Adresse `0x0`):

```bash
esptool --chip esp32c3 write-flash 0x0 SnackTrain-v1.0.1-ESP32C3.bin
```

## Entwicklung (Arduino IDE 2)

1. Arduino IDE 2 → Boardverwalter → **esp32 von Espressif** (Version ≥ 3.0, getestet mit 3.3.11) installieren.
2. Ordner `SnackTrain/` öffnen (`SnackTrain.ino`).
3. Board: **ESP32C3 Dev Module**, *USB CDC On Boot: Enabled*.
4. Hochladen.

## Betriebsmodi

Bei jedem Einschalten wird zum nächsten Modus weitergeschaltet (gespeichert im Flash).
Beim Start pulsieren beide LEDs so oft, wie die Nummer des Modus angibt.

| Modus | Funktion |
|-------|----------|
| 1 | **WLAN**: Access Point `SnackTrain` (offen, max. 1 Client). Bis ein Client verbunden ist, blitzen beide LEDs. Danach atmen beide langsam. Beim Fahren verhalten sie sich wie Fahrt- und Rücklicht. |
| 2 | **Lokal vorwärts** mit dem Automatik-Tempo. Front-LED dauerhaft an, Heck-LED atmet langsam. |
| 3 | **Lokal rückwärts**, LEDs vertauscht. |

Weitergeschaltet wird nur bei einem echten Einschalten (bzw. der Reset-Taste), nicht bei einem Neustart nach dem Hochladen oder durch einen Brownout
(`MODE_ADVANCE_ONLY_ON_POWERON`).

## Webseite (Modus 1)

Mit dem WLAN `SnackTrain` verbinden, das Captive Portal öffnet sich automatisch (sonst `http://192.168.4.1`).

* Vertikaler Gashebel: nach oben vorwärts, nach unten rückwärts, Rastung bei 0.
* Zahnrad → Einstellungen: maximale Geschwindigkeit und „Hebel springt auf 0 zurück“.
  Außerdem das **Automatik-Tempo** für Modus 2 und 3. Es gilt nicht für die WLAN-Steuerung,
  ist aber nur hier einstellbar. Alle Einstellungen werden auf dem ESP gespeichert.
* Die Seite sendet alle 100 ms den Hebelwert per WebSocket (Port 81). Ist „Hebel springt auf 0 zurück“
  aktiv und bleibt ein Update länger als `WS_TIMEOUT_MS` aus, hält die Lok an. Ohne Rückfederung fährt sie
  mit dem letzten Wert weiter, auch bei ausgeschaltetem Display.

## Release erstellen

`FW_VERSION` in `SnackTrain/SnackTrain.ino` erhöhen (z. B. `1.0.1`) und auf `main` pushen, mehr nicht.

Die GitHub Action (`.github/workflows/release.yml`) erkennt die neue Version, baut die Firmware mit dem
getesteten Core, erstellt das Release `v1.0.1` mit `.bin` und Anleitung und aktualisiert den
Browser-Installer auf GitHub Pages. Jeder andere Push auf `main` veröffentlicht nur die Webseite neu
(mit dem Firmware-Abbild des bestehenden Releases), ein Release entsteht dabei nicht.

Einmalig nötig: *Settings → Pages → Build and deployment → Source: **GitHub Actions***.

## Ausfallsicherheit

* LEDs, Servo und Totmann-Timeout laufen in einer eigenen Task mit hoher Priorität, unabhängig vom Netzwerk.
* Task-Watchdog überwacht Steuerung und Netzwerk; nach einem Hänger startet der ESP neu,
  ohne den Modus weiterzuschalten. Die Lok steht danach.
* Captive Portal für Android, iOS, Windows, macOS und Linux: DNS-Umleitung, HTTP-Redirects und
  DHCP-Option 114 mit Captive-Portal-API (RFC 8908/8910).

## Wichtige Einstellungen (`SnackTrain.ino`)

| Define | Bedeutung |
|--------|-----------|
| `LED_PWM_MAX` | maximaler PWM-Tastgrad der LEDs |
| `SERVO_LOCAL_SPEED_PERCENT` | Voreinstellung der Geschwindigkeit in Modus 2/3 (auf der Webseite änderbar) |
| `SERVO_STOP_US`, `SERVO_RANGE_US` | Servo-Kalibrierung (Stillstand / Ausschlag) |
| `SERVO_INVERT` | Drehrichtung umkehren |
| `SERVO_OFF_WHEN_STOPPED` | bei 0 % kein Puls → kein Kriechen |
| `WIFI_TX_POWER` | Sendeleistung (reduziert für die bessere Stabilität vieler C3 Super Minis) |
| `DEFAULT_MAX_SPEED`, `DEFAULT_SPRING_BACK` | Voreinstellungen der Webseite |
| `WS_TIMEOUT_MS` | Totmann-Timeout bei aktivem „Hebel springt auf 0 zurück“ |
| `DEBUG_STATS` | Diagnose über die serielle Schnittstelle (beliebiges Zeichen senden) |
