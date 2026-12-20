/*
 * MiniWebSocket.h
 *
 * Minimaler WebSocket-Server (RFC 6455) fuer genau EINEN Client.
 * Nutzt ausschliesslich WiFiServer/WiFiClient aus dem ESP32-Arduino-Core.
 * SHA-1 und Base64 fuer den Handshake sind hier selbst implementiert, damit der
 * Code mit allen Core-Versionen (3.x / 4.x) ohne weitere Abhaengigkeiten laeuft.
 *
 * Unterstuetzt:
 *  - Handshake (Sec-WebSocket-Key -> Sec-WebSocket-Accept)
 *  - Text-Frames bis ca. 250 Byte Nutzlast (fuer Steuerbefehle voellig ausreichend)
 *  - Ping/Pong, Close
 * Ein neu verbindender Client ersetzt den bisherigen.
 */
#pragma once

#include <Arduino.h>
#include <WiFi.h>

// ---------------------------------------------------------------------
// Kompakte SHA-1 (nur fuer kurze Eingaben wie den WebSocket-Key)
// ---------------------------------------------------------------------
namespace miniws {

static inline uint32_t rol(uint32_t v, uint8_t b) { return (v << b) | (v >> (32 - b)); }

static void sha1Block(uint32_t h[5], const uint8_t *blk) {
  uint32_t w[80];
  for (int i = 0; i < 16; i++) {
    w[i] = ((uint32_t)blk[i * 4] << 24) | ((uint32_t)blk[i * 4 + 1] << 16) | ((uint32_t)blk[i * 4 + 2] << 8) | blk[i * 4 + 3];
  }
  for (int i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
  uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
  for (int i = 0; i < 80; i++) {
    uint32_t f, k;
    if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; }
    else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
    else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
    else { f = b ^ c ^ d; k = 0xCA62C1D6; }
    uint32_t t = rol(a, 5) + f + e + k + w[i];
    e = d; d = c; c = rol(b, 30); b = a; a = t;
  }
  h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e;
}

static void sha1(const uint8_t *data, size_t len, uint8_t out[20]) {
  uint32_t h[5] = { 0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0 };
  uint8_t blk[64];
  size_t i = 0;
  for (; i + 64 <= len; i += 64) sha1Block(h, data + i);
  size_t rest = len - i;
  memset(blk, 0, sizeof(blk));
  memcpy(blk, data + i, rest);
  blk[rest] = 0x80;
  if (rest >= 56) {
    sha1Block(h, blk);
    memset(blk, 0, sizeof(blk));
  }
  uint64_t bits = (uint64_t)len * 8;
  for (int j = 0; j < 8; j++) blk[63 - j] = (uint8_t)(bits >> (8 * j));
  sha1Block(h, blk);
  for (int j = 0; j < 20; j++) out[j] = (uint8_t)(h[j / 4] >> (24 - 8 * (j % 4)));
}

static size_t base64Encode(const uint8_t *in, size_t len, char *out) {
  static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  size_t o = 0;
  for (size_t i = 0; i < len; i += 3) {
    uint32_t v = (uint32_t)in[i] << 16;
    if (i + 1 < len) v |= (uint32_t)in[i + 1] << 8;
    if (i + 2 < len) v |= in[i + 2];
    out[o++] = tbl[(v >> 18) & 63];
    out[o++] = tbl[(v >> 12) & 63];
    out[o++] = (i + 1 < len) ? tbl[(v >> 6) & 63] : '=';
    out[o++] = (i + 2 < len) ? tbl[v & 63] : '=';
  }
  out[o] = '\0';
  return o;
}

}  // namespace miniws

class MiniWebSocketServer {
public:
  typedef void (*MessageHandler)(const char *msg, size_t len);
  typedef void (*ConnectionHandler)(bool connected);

  explicit MiniWebSocketServer(uint16_t port) : _server(port) {}

  void begin() {
    _server.begin();
    _server.setNoDelay(true);
  }

  void onMessage(MessageHandler h) { _onMessage = h; }
  void onConnection(ConnectionHandler h) { _onConnection = h; }

  bool connected() const { return _state == STATE_OPEN; }

  bool sendText(const char *text) {
    if (_state != STATE_OPEN) return false;
    return sendFrame(OP_TEXT, (const uint8_t *)text, strlen(text));
  }

  void loop() {
    // Neuer Client? -> ersetzt den alten
    WiFiClient incoming = _server.accept();
    if (incoming) {
      drop(true);
      _client = incoming;
      _client.setNoDelay(true);
      _state = STATE_HANDSHAKE;
      _len = 0;
      _since = millis();
    }

    if (_state == STATE_IDLE) return;

    if (!_client.connected()) {
      drop(false);
      return;
    }

    readIntoBuffer();

    if (_state == STATE_HANDSHAKE) {
      handleHandshake();
    } else if (_state == STATE_OPEN) {
      while (parseFrame()) {}
    }
  }

private:
  enum State : uint8_t { STATE_IDLE, STATE_HANDSHAKE, STATE_OPEN };
  enum : uint8_t { OP_CONT = 0x0, OP_TEXT = 0x1, OP_BIN = 0x2, OP_CLOSE = 0x8, OP_PING = 0x9, OP_PONG = 0xA };

  static const size_t BUF_SIZE = 768;
  static const uint32_t HANDSHAKE_TIMEOUT_MS = 2000;

  WiFiServer _server;
  WiFiClient _client;
  State _state = STATE_IDLE;
  uint8_t _buf[BUF_SIZE + 1];
  size_t _len = 0;
  uint32_t _since = 0;
  MessageHandler _onMessage = nullptr;
  ConnectionHandler _onConnection = nullptr;

  void drop(bool sendClose) {
    if (_state == STATE_IDLE) return;
    bool wasOpen = (_state == STATE_OPEN);
    if (wasOpen && sendClose && _client.connected()) {
      sendFrame(OP_CLOSE, nullptr, 0);
    }
    _client.stop();
    _state = STATE_IDLE;
    _len = 0;
    if (wasOpen && _onConnection) _onConnection(false);
  }

  void readIntoBuffer() {
    int avail = _client.available();
    while (avail > 0 && _len < BUF_SIZE) {
      size_t chunk = min((size_t)avail, BUF_SIZE - _len);
      int got = _client.read(_buf + _len, chunk);
      if (got <= 0) break;
      _len += got;
      avail = _client.available();
    }
  }

  // Sucht einen HTTP-Header (Gross-/Kleinschreibung egal) und kopiert den Wert
  static bool findHeader(const char *req, const char *name, char *out, size_t outSize) {
    size_t nameLen = strlen(name);
    const char *p = req;
    while ((p = strchr(p, '\n')) != nullptr) {
      p++;
      if (strncasecmp(p, name, nameLen) == 0 && p[nameLen] == ':') {
        p += nameLen + 1;
        while (*p == ' ' || *p == '\t') p++;
        size_t n = 0;
        while (p[n] && p[n] != '\r' && p[n] != '\n' && n < outSize - 1) n++;
        memcpy(out, p, n);
        out[n] = '\0';
        return true;
      }
    }
    return false;
  }

  void handleHandshake() {
    _buf[_len] = '\0';
    if (strstr((const char *)_buf, "\r\n\r\n") == nullptr) {
      if (_len >= BUF_SIZE || millis() - _since > HANDSHAKE_TIMEOUT_MS) {
        _client.stop();
        _state = STATE_IDLE;
        _len = 0;
      }
      return;
    }

    char key[64];
    if (!findHeader((const char *)_buf, "Sec-WebSocket-Key", key, sizeof(key))) {
      _client.print("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      _client.stop();
      _state = STATE_IDLE;
      _len = 0;
      return;
    }

    char concat[128];
    snprintf(concat, sizeof(concat), "%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11", key);
    uint8_t hash[20];
    miniws::sha1((const uint8_t *)concat, strlen(concat), hash);
    char accept[32];
    miniws::base64Encode(hash, sizeof(hash), accept);

    char resp[200];
    snprintf(resp, sizeof(resp),
             "HTTP/1.1 101 Switching Protocols\r\n"
             "Upgrade: websocket\r\n"
             "Connection: Upgrade\r\n"
             "Sec-WebSocket-Accept: %s\r\n\r\n",
             accept);
    _client.print(resp);

    _state = STATE_OPEN;
    _len = 0;
    if (_onConnection) _onConnection(true);
  }

  // Liefert true, wenn ein Frame verarbeitet wurde (dann evtl. weitere im Puffer)
  bool parseFrame() {
    if (_len < 2) return false;
    uint8_t opcode = _buf[0] & 0x0F;
    bool masked = _buf[1] & 0x80;
    size_t payloadLen = _buf[1] & 0x7F;
    size_t hdr = 2;

    if (payloadLen == 126) {
      if (_len < 4) return false;
      payloadLen = ((size_t)_buf[2] << 8) | _buf[3];
      hdr = 4;
    } else if (payloadLen == 127) {
      drop(true);  // so grosse Frames werden nicht unterstuetzt
      return false;
    }
    if (!masked) {  // Client-Frames muessen maskiert sein
      drop(true);
      return false;
    }
    hdr += 4;
    if (hdr + payloadLen > BUF_SIZE) {
      drop(true);
      return false;
    }
    if (_len < hdr + payloadLen) return false;  // Frame noch unvollstaendig

    const uint8_t *mask = _buf + hdr - 4;
    uint8_t *payload = _buf + hdr;
    for (size_t i = 0; i < payloadLen; i++) payload[i] ^= mask[i & 3];

    switch (opcode) {
      case OP_TEXT:
      case OP_CONT: {
        char saved = payload[payloadLen];
        payload[payloadLen] = '\0';
        if (_onMessage) _onMessage((const char *)payload, payloadLen);
        payload[payloadLen] = saved;
        break;
      }
      case OP_PING:
        sendFrame(OP_PONG, payload, payloadLen);
        break;
      case OP_CLOSE:
        drop(true);
        return false;
      default:  // Binary/Pong ignorieren
        break;
    }

    size_t used = hdr + payloadLen;
    memmove(_buf, _buf + used, _len - used);
    _len -= used;
    return true;
  }

  bool sendFrame(uint8_t opcode, const uint8_t *data, size_t len) {
    uint8_t hdr[4];
    size_t hdrLen;
    hdr[0] = 0x80 | opcode;  // FIN + Opcode, Server-Frames unmaskiert
    if (len < 126) {
      hdr[1] = len;
      hdrLen = 2;
    } else {
      hdr[1] = 126;
      hdr[2] = (len >> 8) & 0xFF;
      hdr[3] = len & 0xFF;
      hdrLen = 4;
    }
    if (_client.write(hdr, hdrLen) != hdrLen) return false;
    if (len && _client.write(data, len) != len) return false;
    return true;
  }
};
