/* Familien-Poker – Funk: Verbindung über einen kostenlosen Vermittlungsdienst (MQTT über WebSocket).
 * Der Fernseher ist das Gehirn. Handys und Fernseher treffen sich in einem geheimen "Raum".
 * Alle Nachrichten sind mit dem Raumschlüssel verschlüsselt (tweetnacl secretbox),
 * der Vermittlungsdienst sieht nur Datensalat.
 * Absichtlich einfaches JavaScript, damit es auch im älteren Fernseher-Browser läuft.
 */
(function (root) {
  'use strict';

  // Öffentliche, kostenlose Vermittlungsdienste (der erste, der klappt, wird benutzt)
  var DIENSTE = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];

  /* ---------- Kleine Helfer ---------- */
  var enc = new TextEncoder(), dec = new TextDecoder();
  function zufall(n) { var a = new Uint8Array(n); root.crypto.getRandomValues(a); return a; }
  function hex(a) { var s = ''; for (var i = 0; i < a.length; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16); return s; }
  function b64u(a) { var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function vonB64u(t) {
    t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '=';
    var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a;
  }
  function verschluessle(schluessel, obj) {
    var nonce = zufall(24);
    var box = root.nacl.secretbox(enc.encode(JSON.stringify(obj)), nonce, schluessel);
    var out = new Uint8Array(24 + box.length); out.set(nonce, 0); out.set(box, 24); return out;
  }
  function entschluessle(schluessel, daten) {
    if (daten.length < 40) return null;
    var klar = root.nacl.secretbox.open(daten.subarray(24), daten.subarray(0, 24), schluessel);
    if (!klar) return null;
    try { return JSON.parse(dec.decode(klar)); } catch (e) { return null; }
  }

  /* ---------- Minimaler MQTT-3.1.1-Client über WebSocket (nur QoS 0) ---------- */
  function laenge(n) { var b = []; do { var x = n % 128; n = Math.floor(n / 128); if (n > 0) x |= 128; b.push(x); } while (n > 0); return b; }
  function str(s) { var u = enc.encode(s); var a = new Uint8Array(2 + u.length); a[0] = u.length >> 8; a[1] = u.length & 255; a.set(u, 2); return a; }
  function paket(typ, teile) {
    var n = 0, i; for (i = 0; i < teile.length; i++) n += teile[i].length;
    var kopf = [typ].concat(laenge(n));
    var out = new Uint8Array(kopf.length + n); out.set(kopf, 0);
    var p = kopf.length; for (i = 0; i < teile.length; i++) { out.set(teile[i], p); p += teile[i].length; }
    return out;
  }

  function Mqtt(url, beiNachricht, beiStatus) {
    this.url = url; this.beiNachricht = beiNachricht; this.beiStatus = beiStatus || function () {};
    this.ws = null; this.verbunden = false; this.abos = []; this.puffer = new Uint8Array(0); this.pid = 1;
    this.ping = null; this.zuletzt = 0; this.aus = false; this.wiederTimer = null;
  }
  Mqtt.prototype.oeffne = function () {
    var m = this;
    if (m.aus) return;
    try { if (m.ws) m.ws.close(); } catch (e) { /* egal */ }
    var ws;
    try { ws = new WebSocket(m.url, ['mqtt']); } catch (e) { m.spaeter(); return; }
    m.ws = ws; ws.binaryType = 'arraybuffer';
    ws.onopen = function () {
      var id = 'fp' + hex(zufall(8));
      ws.send(paket(0x10, [str('MQTT'), new Uint8Array([4, 2, 0, 30]), str(id)]));
    };
    ws.onmessage = function (ev) { m.zuletzt = Date.now(); m.lies(new Uint8Array(ev.data)); };
    ws.onclose = function () { if (m.ws !== ws) return; m.setze(false); m.spaeter(); };
    ws.onerror = function () { /* onclose folgt */ };
    clearInterval(m.ping);
    m.ping = setInterval(function () {
      if (!m.verbunden) return;
      if (Date.now() - m.zuletzt > 70000) { m.oeffne(); return; }
      try { ws.send(new Uint8Array([0xC0, 0])); } catch (e) { /* egal */ }
    }, 20000);
  };
  Mqtt.prototype.spaeter = function () {
    var m = this;
    clearTimeout(m.wiederTimer);
    if (!m.aus) m.wiederTimer = setTimeout(function () { m.oeffne(); }, 1500);
  };
  Mqtt.prototype.setze = function (an) { if (this.verbunden !== an) { this.verbunden = an; this.beiStatus(an); } };
  Mqtt.prototype.lies = function (neu) {
    var b = new Uint8Array(this.puffer.length + neu.length); b.set(this.puffer, 0); b.set(neu, this.puffer.length);
    var p = 0;
    while (p + 2 <= b.length) {
      var typ = b[p], mult = 1, n = 0, k = p + 1, ok = false;
      while (k < b.length) { var x = b[k++]; n += (x & 127) * mult; mult *= 128; if (!(x & 128)) { ok = true; break; } }
      if (!ok || k + n > b.length) break;
      this.paket(typ, b.subarray(k, k + n));
      p = k + n;
    }
    this.puffer = b.slice(p);
  };
  Mqtt.prototype.paket = function (typ, d) {
    var art = typ >> 4;
    if (art === 2) { // CONNACK
      if (d[1] === 0) { this.setze(true); for (var i = 0; i < this.abos.length; i++) this.sendeAbo(this.abos[i]); }
    } else if (art === 3) { // PUBLISH
      var tl = (d[0] << 8) | d[1];
      var thema = dec.decode(d.subarray(2, 2 + tl));
      var start = 2 + tl + (((typ >> 1) & 3) ? 2 : 0);
      this.beiNachricht(thema, d.slice(start));
    }
  };
  Mqtt.prototype.sendeAbo = function (thema) {
    var id = this.pid++; if (this.pid > 60000) this.pid = 1;
    try { this.ws.send(paket(0x82, [new Uint8Array([id >> 8, id & 255]), str(thema), new Uint8Array([0])])); } catch (e) { /* egal */ }
  };
  Mqtt.prototype.abonniere = function (thema) { this.abos.push(thema); if (this.verbunden) this.sendeAbo(thema); };
  Mqtt.prototype.sende = function (thema, daten) {
    if (!this.verbunden) return false;
    try { this.ws.send(paket(0x30, [str(thema), daten])); return true; } catch (e) { return false; }
  };
  Mqtt.prototype.schliesse = function () { this.aus = true; clearInterval(this.ping); clearTimeout(this.wiederTimer); try { this.ws.close(); } catch (e) { /* egal */ } };

  /* ---------- Raum: ein kurzes Geheimnis im Link, daraus Raum-Kennung und Schlüssel ---------- */
  // Der Vermittlungsdienst sieht nur die abgeleitete Kennung, nie den Schlüssel.
  function leite(raum) {
    if (raum.s && !raum.k) {
      raum.k = b64u(root.nacl.hash(enc.encode('schluessel:' + raum.s)).subarray(0, 32));
      raum.r = b64u(root.nacl.hash(enc.encode('raum:' + raum.s)).subarray(0, 12));
    }
    return raum;
  }
  function neuerRaum() { return leite({ s: b64u(zufall(16)), b: 0 }); }
  function raumAusHash(hash) {
    var p = {}; (hash || '').replace(/^#/, '').split('&').forEach(function (t) { var i = t.indexOf('='); if (i > 0) p[t.slice(0, i)] = decodeURIComponent(t.slice(i + 1)); });
    if (!p.s && !(p.r && p.k)) return null;
    return leite({ s: p.s || '', r: p.r || '', k: p.k || '', b: p.b ? +p.b : 0, bu: p.bu || '' });
  }
  function dienstUrl(raum) { return raum.bu || DIENSTE[raum.b] || DIENSTE[0]; }
  function hashVon(raum) {
    var h = raum.s ? '#s=' + raum.s : '#r=' + raum.r + '&k=' + raum.k;
    return h + (raum.bu ? '&bu=' + encodeURIComponent(raum.bu) : (raum.b ? '&b=' + raum.b : ''));
  }

  /* ---------- Fernseher (Gehirn) ---------- */
  function fernseher(raum, steuerung, beiStatus) {
    var schluessel = vonB64u(raum.k);
    var basis = 'fp1/' + raum.r + '/';
    var handys = {}; // cid -> { token, zuletzt }
    var mqtt = new Mqtt(dienstUrl(raum), angekommen, function (an) { if (an) allenSenden(); if (beiStatus) beiStatus(an); });
    function an(cid, obj) { mqtt.sende(basis + 'c/' + cid, verschluessle(schluessel, obj)); }
    function angekommen(thema, daten) {
      if (thema !== basis + 'tv') return;
      var m = entschluessle(schluessel, daten);
      if (!m || !m.cid || typeof m.cid !== 'string' || m.cid.length > 40) return;
      var h = handys[m.cid] || (handys[m.cid] = { token: '', zuletzt: 0, neu: true });
      h.zuletzt = Date.now();
      if (m.tok !== undefined) h.token = m.tok || '';
      if (m.t === 'api') {
        var k = m.k || {};
        var r = steuerung.api(m.was, k);
        if (r && r.token) h.token = r.token;
        if (m.was === 'verlassen' && r && r.ok) h.token = '';
        an(m.cid, { t: 'r', n: m.n, r: r });
        pruefeVerbunden();
        allenSenden();
      } else if (m.t === 'hallo') {
        var war = h.neu; h.neu = false;
        pruefeVerbunden();
        if (war || m.bitte) { h.zuletztGesendet = null; an(m.cid, { t: 'd', d: steuerung.ansicht('handy', h.token) }); }
      }
    }
    function pruefeVerbunden() {
      var liste = [], jetzt = Date.now();
      for (var cid in handys) {
        if (jetzt - handys[cid].zuletzt < 12000) { if (handys[cid].token) liste.push(handys[cid].token); }
        else if (jetzt - handys[cid].zuletzt > 600000) delete handys[cid];
      }
      steuerung.setzeVerbundene(liste);
    }
    var geplant = false;
    function allenSenden() {
      if (geplant) return;
      geplant = true;
      setTimeout(function () {
        geplant = false;
        var jetzt = Date.now();
        for (var cid in handys) {
          var h = handys[cid];
          if (jetzt - h.zuletzt >= 60000) continue;
          var d = steuerung.ansicht('handy', h.token);
          // Unverändert? Dann nicht neu verschlüsseln und senden (spart Rechenzeit im Fernseher)
          var st = d.serverZeit; d.serverZeit = 0;
          var j = JSON.stringify(d);
          d.serverZeit = st;
          if (j === h.zuletztGesendet) continue;
          h.zuletztGesendet = j;
          an(cid, { t: 'd', d: d });
        }
      }, 120);
    }
    setInterval(pruefeVerbunden, 2000);
    mqtt.abonniere(basis + 'tv');
    mqtt.oeffne();
    return { senden: allenSenden, mqtt: mqtt };
  }

  /* ---------- Handy ---------- */
  function handy(raum) {
    var schluessel = vonB64u(raum.k);
    var basis = 'fp1/' + raum.r + '/';
    var cid = null;
    try { cid = root.localStorage.getItem('fpCid'); } catch (e) { /* egal */ }
    if (!cid) { cid = hex(zufall(10)); try { root.localStorage.setItem('fpCid', cid); } catch (e) { /* egal */ } }
    var beiDaten = null, beiStatus = null, tokenFn = function () { return ''; };
    var offen = {}, nr = 1, zuletzt = 0;
    var mqtt = new Mqtt(dienstUrl(raum), function (thema, daten) {
      var m = entschluessle(schluessel, daten);
      if (!m) return;
      zuletzt = Date.now();
      if (beiStatus) beiStatus(true);
      if (m.t === 'd' && beiDaten) beiDaten(m.d);
      else if (m.t === 'r' && offen[m.n]) { offen[m.n](m.r); delete offen[m.n]; }
    }, function (an) { if (an) hallo(true); else if (beiStatus) beiStatus(false); });
    function zumTv(obj) { obj.cid = cid; return mqtt.sende(basis + 'tv', verschluessle(schluessel, obj)); }
    function hallo(bitte) { zumTv({ t: 'hallo', tok: tokenFn(), bitte: !!bitte }); }
    mqtt.abonniere(basis + 'c/' + cid);
    mqtt.oeffne();
    setInterval(function () {
      hallo(false);
      // Fernseher antwortet nicht mehr (z. B. ausgeschaltet)
      if (beiStatus && zuletzt && Date.now() - zuletzt > 20000) beiStatus(false);
    }, 4000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { if (!mqtt.verbunden) mqtt.oeffne(); else hallo(true); }
    });
    return {
      verbinde: function (tokFn, daten, status) {
        tokenFn = tokFn; beiDaten = daten; beiStatus = status;
        hallo(true);
        return { neu: function () { hallo(true); }, zu: function () { mqtt.schliesse(); } };
      },
      sende: function (was, k) {
        return new Promise(function (ok) {
          var n = nr++;
          var t = setTimeout(function () { delete offen[n]; ok({ ok: false, grund: 'netz' }); }, 9000);
          offen[n] = function (r) { clearTimeout(t); ok(r || { ok: false }); };
          if (!zumTv({ t: 'api', n: n, was: was, k: k || {}, tok: tokenFn() })) { clearTimeout(t); delete offen[n]; ok({ ok: false, grund: 'netz' }); }
        });
      }
    };
  }

  root.Funk = {
    DIENSTE: DIENSTE, neuerRaum: neuerRaum, raumAusHash: raumAusHash, hashVon: hashVon, dienstUrl: dienstUrl,
    fernseher: fernseher, handy: handy, Mqtt: Mqtt, b64u: b64u, zufall: zufall
  };
})(window);
