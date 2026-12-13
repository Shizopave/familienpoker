/* Familien-Poker – Handy */
(function () {
  'use strict';
  var P = window.Poker, el = P.el, zahl = P.zahl, Ton = window.PokerTon;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Speicher (kann im privaten Modus fehlen) ---------- */
  var speicher = {};
  function lies(k) { try { return localStorage.getItem(k); } catch (e) { return speicher[k] || null; } }
  function schreib(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { speicher[k] = v; } }

  var token = lies('fpToken');
  var d = null;
  var warDran = false;
  var schaut = false;
  var erinnerung = null;
  var tonAn = lies('fpTon') !== 'aus';
  Ton.setze(tonAn);

  var GRUND = {
    name: 'Bitte gib einen Namen ein.', voll: 'Der Tisch ist voll (8 Plätze).', nameDoppelt: 'Den Namen gibt es schon. Nimm einen anderen.',
    zuWenig: 'Es braucht mindestens 2 Spieler.', laeuft: 'Das Spiel läuft schon.', nichtDran: 'Du bist gerade nicht dran.',
    keineHand: 'Gerade läuft keine Hand.', netz: 'Keine Verbindung zum Tisch.', keinLeiter: 'Das darf nur der Spielleiter.',
    checkNicht: 'Check geht nicht, du musst mitgehen oder folden.', erhoehenNicht: 'Erhöhen geht gerade nicht.', unbekannt: 'Das hat nicht geklappt.'
  };
  function grundText(g) { return GRUND[g] || 'Das hat nicht geklappt.'; }

  /* ---------- Toast ---------- */
  var toastZeit = null;
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    t.classList.add('zeigen');
    clearTimeout(toastZeit);
    toastZeit = setTimeout(function () { t.classList.remove('zeigen'); }, 2800);
  }

  /* ---------- Verbindung ---------- */
  var verbindungsTimer = null;
  var netz = P.verbinde(function () { return '/strom?rolle=handy&token=' + encodeURIComponent(token || ''); }, zeichne, function (ok) {
    clearTimeout(verbindungsTimer);
    if (ok) $('verbindungWeg').classList.add('versteckt');
    else verbindungsTimer = setTimeout(function () { $('verbindungWeg').classList.remove('versteckt'); }, 2500);
  });

  function befehl(pfad, daten) {
    daten = daten || {};
    daten.token = token;
    return P.sende('/api/' + pfad, daten).then(function (r) {
      if (!r.ok) { toast(grundText(r.grund)); Ton.falsch(); }
      return r;
    });
  }
  function leiter(befehlName, daten) { daten = daten || {}; daten.befehl = befehlName; return befehl('leiter', daten); }

  /* ---------- Bildschirm wach halten (wo der Browser es erlaubt) ---------- */
  var wachSperre = null;
  function wachHalten() {
    try {
      if (navigator.wakeLock && !wachSperre) navigator.wakeLock.request('screen').then(function (s) { wachSperre = s; s.addEventListener('release', function () { wachSperre = null; }); }).catch(function () {});
    } catch (e) { /* egal */ }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') wachHalten(); });

  /* ---------- Seiten ---------- */
  function zeigeSeite(id) {
    ['sBeitreten', 'sLobby', 'sSpiel', 'sEnde'].forEach(function (s) { $(s).classList.toggle('versteckt', s !== id); });
  }

  /* ---------- Beitreten ---------- */
  $('eingabeName').value = lies('fpName') || '';
  $('formBeitreten').addEventListener('submit', function (e) {
    e.preventDefault();
    Ton.wecken();
    wachHalten();
    var name = $('eingabeName').value.trim();
    if (!name) { $('fehlerBeitreten').textContent = grundText('name'); return; }
    $('knopfBeitreten').disabled = true;
    P.sende('/api/beitreten', { name: name, token: token }).then(function (r) {
      $('knopfBeitreten').disabled = false;
      if (!r.ok) { $('fehlerBeitreten').textContent = grundText(r.grund); return; }
      $('fehlerBeitreten').textContent = '';
      token = r.token;
      schreib('fpToken', token);
      schreib('fpName', name);
      netz.neu();
    });
  });

  /* ---------- Einstellungen (Wahl-Knöpfe) ---------- */
  function baueWahl(box) {
    var wahl = box.querySelector('.wahl');
    var werte = wahl.dataset.werte.split(','), texte = wahl.dataset.text.split(',');
    werte.forEach(function (w, k) {
      var b = el('button', '', texte[k]);
      b.type = 'button';
      b.dataset.wert = w;
      b.addEventListener('click', function () {
        var was = {};
        was[box.dataset.einst] = w === 'true' ? true : w === 'false' ? false : +w;
        leiter('einst', { einst: was });
      });
      wahl.appendChild(b);
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.einst'), baueWahl);
  function zeigeWahl(einst) {
    Array.prototype.forEach.call(document.querySelectorAll('.einst'), function (box) {
      var wert = String(einst[box.dataset.einst]);
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.classList.toggle('an', b.dataset.wert === wert); });
    });
  }

  /* ---------- Bestätigen durch zweites Tippen ---------- */
  function bestaetige(knopf, frage, fn) {
    if (knopf.dataset.sicher === '1') { knopf.dataset.sicher = ''; knopf.classList.remove('sicher'); knopf.textContent = knopf.dataset.text; fn(); return; }
    knopf.dataset.text = knopf.textContent;
    knopf.dataset.sicher = '1';
    knopf.classList.add('sicher');
    knopf.textContent = frage;
    setTimeout(function () { if (knopf.dataset.sicher === '1') { knopf.dataset.sicher = ''; knopf.classList.remove('sicher'); knopf.textContent = knopf.dataset.text; } }, 3500);
  }

  /* ---------- Lobby ---------- */
  $('knopfStart').addEventListener('click', function () { Ton.wecken(); leiter('start'); });
  $('knopfBot').addEventListener('click', function () { leiter('bot'); });
  $('knopfZeigen').addEventListener('click', function () { befehl('zeigen'); });
  $('knopfNichtZeigen').addEventListener('click', function () { befehl('nichtZeigen'); });
  $('knopfLobbyVerlassen').addEventListener('click', function () { bestaetige(this, 'Wirklich gehen? Nochmal tippen', verlassen); });

  function zeichneLobby() {
    var ich = d.ich;
    $('lAvatar').textContent = ich.name[0].toUpperCase();
    $('lAvatar').style.setProperty('--farbe', d.sitze[ich.sitz].farbe);
    $('lName').textContent = ich.name;
    var liste = $('lListe');
    liste.innerHTML = '';
    d.sitze.forEach(function (s) {
      if (!s) return;
      var z = el('div', 'spieler-zeile');
      var a = el('div', 'avatar', s.name[0].toUpperCase());
      a.style.setProperty('--farbe', s.farbe);
      z.appendChild(a);
      z.appendChild(el('span', '', s.name));
      if (s.leiter) { a.classList.add('leiter'); z.appendChild(el('span', 'rest', 'Spielleitung')); }
      if (s.bot) z.appendChild(el('span', 'rest', 'Testspieler'));
      else if (!s.verbunden) z.appendChild(el('span', 'rest', 'getrennt'));
      liste.appendChild(z);
    });
    $('lEinstellungen').classList.toggle('versteckt', !ich.leiter);
    var anzahl = d.sitze.filter(Boolean).length;
    $('knopfStart').disabled = anzahl < 1;
    $('knopfStart').textContent = anzahl < 2 ? 'Allein testen (mit Computer)' : 'Spiel starten';
    $('fehlerStart').textContent = anzahl < 2 ? 'Noch niemand da? Du kannst gegen einen Computer-Spieler testen.' : '';
    $('knopfBot').classList.toggle('versteckt', anzahl >= 8);
    var leiterSitz = d.sitze.find(function (s) { return s && s.leiter; });
    $('lWarte').textContent = ich.leiter ? '' : 'Warte, bis ' + (leiterSitz ? leiterSitz.name : 'der Spielleiter') + ' das Spiel startet …';
    $('lUnter').textContent = ich.leiter ? 'Du bist der Spielleiter. Stell alles ein und starte.' : 'Du sitzt am Tisch. Gleich geht\'s los.';
  }

  /* ---------- Karten ansehen ---------- */
  var kartenZustand = '';
  function zeichneKarten() {
    var ich = d.ich, box = $('sKarten');
    var karten = ich.karten || [];
    var offenAmTisch = d.sitze[ich.sitz] && Array.isArray(d.sitze[ich.sitz].karten);
    var schl = karten.join(',') + '|' + (offenAmTisch ? 'o' : 'z');
    if (schl !== kartenZustand) {
      kartenZustand = schl;
      box.innerHTML = '';
      if (karten.length) {
        karten.forEach(function (k) { box.appendChild(P.karte(k, offenAmTisch)); });
      } else {
        for (var n = 0; n < 2; n++) { var c = P.karte(null, false); c.classList.add('leer', 'platz'); box.appendChild(c); }
      }
    }
    box.classList.toggle('gefoldet', !!ich.gefoldet && !offenAmTisch);
    box.classList.toggle('leer', !karten.length);
    if (schaut && karten.length) Array.prototype.forEach.call(box.children, function (c) { c.classList.add('offen'); });
    $('sHinweis').textContent = karten.length ? (offenAmTisch ? 'Deine Karten liegen offen' : 'Gedrückt halten zum Ansehen') : '';
    $('sHandName').textContent = karten.length ? (ich.meineHand || startHand(karten)) : '';
    zeichneChancen(ich, karten);
    // Siegkarten
    var sieg = d.hand && d.hand.siegKarten;
    Array.prototype.forEach.call(box.children, function (c) { c.classList.toggle('genutzt', !!(sieg && sieg.indexOf(c.dataset.karte) >= 0)); });
  }
  /* ---------- Outs und Gewinnchance (rechnet das Handy selbst) ---------- */
  var chancenSchl = '', chancenHtml = '';
  function prozent(x) { var p = Math.round(x * 100); return (p === 0 && x > 0 ? '<1' : p) + ' %'; }
  function zeichneChancen(ich, karten) {
    var h = d.hand, box = $('sChancen');
    var an = d.einst && d.einst.chancen !== false && window.PokerChancen;
    var gegner = 0;
    if (h && d.sitze) d.sitze.forEach(function (s, i) { if (s && i !== ich.sitz && s.imSpiel && !s.gefoldet) gegner++; });
    if (!an || !h || karten.length !== 2 || ich.gefoldet || h.ergebnis || h.strasse === 'showdown' || !gegner) {
      chancenSchl = ''; box.innerHTML = ''; return;
    }
    var board = h.board || [];
    var schl = karten.join(',') + '|' + board.join(',') + '|' + gegner;
    if (schl !== chancenSchl) {
      chancenSchl = schl;
      var zeilen = [];
      try {
        var o = board.length === 3 || board.length === 4 ? PokerChancen.outs(karten, board) : null;
        if (o) {
          if (o.anzahl) {
            zeilen.push('<b>' + o.anzahl + ' Outs</b>: ' + o.ziele.slice(0, 3).map(function (z) { return z.anzahl + ' für ' + z.name; }).join(', '));
            zeilen.push((o.bisRiver ? prozent(o.chance) + ' bis zum River (' + prozent(o.naechste) + ' mit der nächsten Karte)' : prozent(o.chance) + ' am River'));
          } else zeilen.push('Keine Outs, die deine Hand verbessern');
        }
        var g = PokerChancen.gewinnchance(karten, board, gegner, gegner > 3 ? 1000 : 1500);
        if (g !== null) zeilen.push('Gewinnchance ca. <b>' + prozent(g) + '</b> gegen ' + (gegner === 1 ? '1 Spieler' : gegner + ' Spieler'));
      } catch (e) { zeilen = []; }
      chancenHtml = zeilen.join('<br>');
      box.innerHTML = chancenHtml;
    }
  }
  var RANG = { A: 'Ass', K: 'König', Q: 'Dame', J: 'Bube', T: 'Zehn', 9: 'Neun', 8: 'Acht', 7: 'Sieben', 6: 'Sechs', 5: 'Fünf', 4: 'Vier', 3: 'Drei', 2: 'Zwei' };
  var RANG_M = { A: 'Asse', K: 'Könige', Q: 'Damen', J: 'Buben', T: 'Zehnen', 9: 'Neunen', 8: 'Achten', 7: 'Siebenen', 6: 'Sechsen', 5: 'Fünfen', 4: 'Vieren', 3: 'Dreien', 2: 'Zweien' };
  function startHand(k) {
    if (k.length < 2) return '';
    if (k[0][0] === k[1][0]) return 'Paar ' + RANG_M[k[0][0]];
    var ord = 'AKQJT98765432';
    var a = k[0], b = k[1];
    if (ord.indexOf(a[0]) > ord.indexOf(b[0])) { var t = a; a = b; b = t; }
    return RANG[a[0]] + ' – ' + RANG[b[0]] + (a[1] === b[1] ? ', gleiche Farbe' : '');
  }
  function setzeSchauen(an) {
    if (!d || !d.ich || !(d.ich.karten || []).length) an = false;
    if (an === schaut) return;
    schaut = an;
    $('sHand').classList.toggle('schaut', an);
    var offenAmTisch = d && d.ich && d.sitze[d.ich.sitz] && Array.isArray(d.sitze[d.ich.sitz].karten);
    Array.prototype.forEach.call($('sKarten').children, function (c) { c.classList.toggle('offen', an || offenAmTisch); });
    if (an) { Ton.drehen(); if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* egal */ } }
  }
  var hand = $('sHand');
  hand.addEventListener('pointerdown', function (e) { e.preventDefault(); Ton.wecken(); setzeSchauen(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { hand.addEventListener(t, function () { setzeSchauen(false); }); });
  window.addEventListener('blur', function () { setzeSchauen(false); });
  hand.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  hand.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });

  /* ---------- Aktionen ---------- */
  function sendeAktion(art, auf) {
    Ton.wecken();
    setzeKnoepfeAus(true);
    befehl('aktion', { art: art, auf: auf }).then(function () { setzeKnoepfeAus(false); });
  }
  var knoepfeGesperrt = false;
  function setzeKnoepfeAus(an) { knoepfeGesperrt = an; if (d) zeichneAktionen(); }

  $('aFold').addEventListener('click', function () {
    var m = d && d.ich && d.ich.moeglich;
    if (!m) return;
    var k = this;
    if (m.check && !k.classList.contains('bestaetigen')) {
      k.classList.add('bestaetigen');
      toast('Check wäre kostenlos. Nochmal tippen zum Folden.');
      setTimeout(function () { k.classList.remove('bestaetigen'); }, 3000);
      return;
    }
    k.classList.remove('bestaetigen');
    sendeAktion('fold');
  });
  $('aCheck').addEventListener('click', function () {
    var m = d && d.ich && d.ich.moeglich;
    if (!m) return;
    if (m.check) sendeAktion('check');
    else if (m.callAllin) {
      var k = this;
      if (!k.classList.contains('bestaetigen')) {
        k.classList.add('bestaetigen'); toast('Damit gehst du All-in. Nochmal tippen.');
        setTimeout(function () { k.classList.remove('bestaetigen'); }, 3000);
        return;
      }
      k.classList.remove('bestaetigen');
      sendeAktion('call');
    } else sendeAktion('call');
  });
  $('aRaise').addEventListener('click', function () {
    var m = d && d.ich && d.ich.moeglich;
    if (!m || !m.erhoehen) return;
    if (m.minAuf >= m.maxAuf) {
      var k = this;
      if (!k.classList.contains('bestaetigen')) {
        k.classList.add('bestaetigen'); toast('All-in mit ' + zahl(m.chips) + '? Nochmal tippen.');
        setTimeout(function () { k.classList.remove('bestaetigen'); }, 3000);
        return;
      }
      k.classList.remove('bestaetigen');
      sendeAktion('erhoehen', m.maxAuf);
      return;
    }
    oeffneErhoehen(m);
  });

  function livePot() {
    if (!d.hand || d.hand.ergebnis) return 0;
    var s = d.hand.potSumme;
    d.sitze.forEach(function (x) { if (x) s += x.einsatz; });
    return s;
  }

  function zeichneAktionen() {
    var ich = d.ich, h = d.hand, m = ich && ich.moeglich;
    var box = $('sAktionen');
    var imSpiel = ich && ich.imSpiel && !ich.gefoldet && h && !h.fertig && d.phase === 'spiel';
    box.classList.toggle('weg', !imSpiel || ich.allin);
    box.classList.toggle('aus', !m || knoepfeGesperrt);
    var c = $('aCheck'), r = $('aRaise');
    c.className = 'aktion-knopf';
    r.className = 'aktion-knopf';
    if (m) {
      if (m.check) { c.classList.add('check'); c.firstChild.textContent = 'Check'; $('aCheckUnter').textContent = 'schieben'; }
      else if (m.callAllin) { c.classList.add('allin'); c.firstChild.textContent = 'All-in'; $('aCheckUnter').textContent = zahl(m.call); }
      else { c.classList.add('call'); c.firstChild.textContent = 'Call'; $('aCheckUnter').textContent = zahl(m.call); }
      if (m.erhoehen) {
        if (m.minAuf >= m.maxAuf) { r.classList.add('allin'); $('aRaiseTitel').textContent = 'All-in'; $('aRaiseUnter').textContent = zahl(m.maxAuf); }
        else { r.classList.add('raise'); $('aRaiseTitel').textContent = m.istBet ? 'Bet' : 'Raise'; $('aRaiseUnter').textContent = 'ab ' + zahl(m.minAuf); }
      } else r.classList.add('versteckt-knopf');
    } else {
      c.classList.add('check'); c.firstChild.textContent = 'Check'; $('aCheckUnter').textContent = 'warten';
      r.classList.add('raise'); $('aRaiseTitel').textContent = 'Raise'; $('aRaiseUnter').textContent = 'warten';
    }
    zeichneZeigen();
    var nk = !!(ich && ich.darfNachkaufen && d.phase === 'spiel');
    $('sNachkauf').classList.toggle('versteckt', !nk);
    if (nk) box.classList.add('weg');
  }
  $('knopfNachkauf').addEventListener('click', function () { befehl('nachkauf'); });

  /* ---------- Karten nach der Hand zeigen ---------- */
  var empfangen = 0;
  function zeichneZeigen() {
    if (!d || !d.ich) return;
    var ich = d.ich, h = d.hand;
    var meinSitz = d.sitze[ich.sitz];
    var gezeigt = !!(meinSitz && meinSitz.gezeigt);
    var an = !!(d.phase === 'spiel' && h && (ich.darfZeigen || gezeigt || ich.nichtGezeigt));
    $('sZeigenBox').classList.toggle('versteckt', !an);
    $('sSpiel').classList.toggle('mit-zeigen', an);
    if (!an) return;
    $('zeigenWahl').classList.toggle('versteckt', !ich.darfZeigen);
    var rest = d.naechsteHandUm ? Math.ceil((d.naechsteHandUm - d.serverZeit - (Date.now() - empfangen)) / 1000) : 0;
    var uhr = rest > 0 ? 'Nächste Hand in ' + rest + ' s' : '';
    var text = gezeigt ? 'Alle sehen deine Karten' : (ich.nichtGezeigt ? 'Deine Karten bleiben verdeckt' : (ich.showdownVerloren ? 'Verloren. Karten zeigen?' : 'Willst du deine Karten zeigen?'));
    $('sZeigenUhr').textContent = ich.darfZeigen ? (ich.showdownVerloren ? 'Verloren' + (uhr ? ' · ' + uhr : '') : (uhr || text)) : text + (uhr ? ' · ' + uhr : '');
  }
  setInterval(zeichneZeigen, 250);

  /* ---------- Erhöhen-Blatt ---------- */
  var er = null;
  function oeffneErhoehen(m) {
    var bb = d.hand ? d.hand.bb : 20, sb = d.hand ? d.hand.sb : 10;
    er = { min: m.minAuf, max: m.maxAuf, wert: m.minAuf, schritt: bb, sb: sb, istBet: m.istBet, hoechster: m.hoechster, runde: m.runde };
    var reg = $('eRegler');
    reg.min = er.min; reg.max = er.max; reg.step = 1;
    $('eTitel').textContent = m.istBet ? 'Setzen' : 'Erhöhen auf';
    $('eInfo').textContent = 'mindestens ' + zahl(er.min) + ' · höchstens ' + zahl(er.max);
    setzeWert(er.min);
    $('erhoehenHinter').classList.remove('versteckt');
    $('blattErhoehen').classList.add('offen');
  }
  function schliesseErhoehen() {
    er = null;
    $('erhoehenHinter').classList.add('versteckt');
    $('blattErhoehen').classList.remove('offen');
  }
  function runde(w) {
    if (w >= er.max) return er.max;
    var r = Math.round(w / er.sb) * er.sb;
    return Math.max(er.min, Math.min(er.max, r));
  }
  function setzeWert(w) {
    er.wert = Math.max(er.min, Math.min(er.max, Math.round(w)));
    var reg = $('eRegler');
    reg.value = er.wert;
    reg.style.setProperty('--p', ((er.wert - er.min) / Math.max(1, er.max - er.min) * 100) + '%');
    $('eBetrag').textContent = zahl(er.wert);
    var ok = $('eOk');
    var allin = er.wert >= er.max;
    ok.textContent = allin ? 'All-in ' + zahl(er.wert) : (er.istBet ? 'Bet ' : 'Raise auf ') + zahl(er.wert);
    ok.classList.toggle('allin-farbe', allin);
  }
  $('eRegler').addEventListener('input', function () { setzeWert(runde(+this.value)); });
  $('eMinus').addEventListener('click', function () { setzeWert(runde(er.wert - er.schritt)); });
  $('ePlus').addEventListener('click', function () { setzeWert(runde(er.wert + er.schritt)); });
  Array.prototype.forEach.call(document.querySelectorAll('#eSchnell button'), function (b) {
    b.addEventListener('click', function () {
      if (!er) return;
      var t = b.dataset.teil;
      if (t === 'min') return setzeWert(er.min);
      if (t === 'allin') return setzeWert(er.max);
      var pot = livePot(), call = er.hoechster - er.runde;
      var ziel = er.istBet ? pot * +t : er.hoechster + (pot + call) * +t;
      setzeWert(runde(ziel));
    });
  });
  $('eAbbrechen').addEventListener('click', schliesseErhoehen);
  $('erhoehenHinter').addEventListener('click', schliesseErhoehen);
  $('eOk').addEventListener('click', function () {
    if (!er) return;
    var w = er.wert;
    schliesseErhoehen();
    sendeAktion('erhoehen', w);
  });

  /* ---------- Menü ---------- */
  function oeffneMenue() { zeichneMenue(); $('menueHinter').classList.remove('versteckt'); $('blattMenue').classList.add('offen'); }
  function schliesseMenue() { $('menueHinter').classList.add('versteckt'); $('blattMenue').classList.remove('offen'); }
  $('knopfMenue').addEventListener('click', oeffneMenue);
  $('menueHinter').addEventListener('click', schliesseMenue);
  $('mZu').addEventListener('click', schliesseMenue);
  $('mAussetzen').addEventListener('click', function () { befehl('aussetzen', { an: !d.ich.pause }); schliesseMenue(); });
  $('mTon').addEventListener('click', function () {
    tonAn = !tonAn; Ton.setze(tonAn); schreib('fpTon', tonAn ? 'an' : 'aus'); zeichneMenue(); if (tonAn) Ton.klick();
  });
  $('mPause').addEventListener('click', function () { leiter('pause', { an: !d.pausiert }); schliesseMenue(); });
  $('mQr').addEventListener('click', function () { leiter('qr', { an: !d.qrGross }); schliesseMenue(); });
  $('mStufe').addEventListener('click', function () { bestaetige(this, 'Blinds erhöhen? Nochmal tippen', function () { leiter('stufe'); }); });
  $('mBeenden').addEventListener('click', function () { bestaetige(this, 'Spiel beenden? Nochmal tippen', function () { leiter('beenden').then(function (r) { if (r.ok && r.nachHand) toast('Das Spiel endet nach dieser Hand.'); }); schliesseMenue(); }); });
  $('mNeu').addEventListener('click', function () { bestaetige(this, 'Alles zurücksetzen? Nochmal tippen', function () { leiter('lobby'); schliesseMenue(); }); });
  $('mVerlassen').addEventListener('click', function () { bestaetige(this, 'Wirklich gehen? Nochmal tippen', function () { schliesseMenue(); verlassen(); }); });

  function verlassen() {
    befehl('verlassen').then(function () { token = null; schreib('fpToken', null); netz.neu(); });
  }

  function zeichneMenue() {
    if (!d || !d.ich) return;
    $('mAussetzen').textContent = d.ich.pause ? 'Wieder mitspielen' : 'Ab der nächsten Hand aussetzen';
    $('mTon').textContent = tonAn ? 'Ton aus' : 'Ton an';
    $('mLeiter').classList.toggle('versteckt', !d.ich.leiter);
    $('mQr').textContent = d.qrGross ? 'Großen QR-Code ausblenden' : 'QR-Code groß am Fernseher zeigen';
    $('mPause').textContent = d.pausiert ? 'Spiel fortsetzen' : 'Nach dieser Hand pausieren';
    $('mBeenden').classList.toggle('versteckt', d.phase !== 'spiel' || !!d.endeBald);
    var box = $('mSpieler');
    box.innerHTML = '';
    d.sitze.forEach(function (s, i) {
      if (!s || i === d.ich.sitz) return;
      var z = el('div', 'spieler-verwaltung');
      var a = el('div', 'avatar', s.name[0].toUpperCase());
      a.style.setProperty('--farbe', s.farbe);
      z.appendChild(a);
      z.appendChild(el('div', 'sv-name', s.name + (s.bot ? ' (Computer)' : (s.verbunden ? '' : ' (getrennt)'))));
      var p = el('button', '', s.pause ? 'Zurückholen' : 'Aussetzen');
      p.addEventListener('click', function () { leiter('aussetzen', { sitz: i, an: !s.pause }).then(zeichneMenue); });
      var l = el('button', '', 'Leitung geben');
      l.addEventListener('click', function () { bestaetige(l, 'Sicher?', function () { leiter('leiterGeben', { sitz: i }); schliesseMenue(); }); });
      var r = el('button', '', 'Raus');
      r.addEventListener('click', function () { bestaetige(r, 'Sicher?', function () { leiter('raus', { sitz: i }); }); });
      if (!s.bot) { z.appendChild(p); z.appendChild(l); }
      z.appendChild(r);
      box.appendChild(z);
    });
    zeigeWahl(d.einst);
  }

  /* ---------- Spiel zeichnen ---------- */
  function zeichneSpiel() {
    var ich = d.ich, h = d.hand;
    var meinSitz = d.sitze[ich.sitz];
    $('sAvatar').textContent = ich.name[0].toUpperCase();
    $('sAvatar').style.setProperty('--farbe', meinSitz.farbe);
    $('sName').textContent = ich.name;
    $('sAvatar').classList.toggle('leiter', !!ich.leiter);
    $('sChips').textContent = zahl(ich.chips);
    var b = h ? h : d.blinds;
    $('sBlinds').textContent = zahl(b.sb) + ' / ' + zahl(b.bb);
    $('sPot').textContent = zahl(livePot());
    $('sEinsatz').textContent = zahl(ich.einsatz);

    // Mini-Board
    var board = h ? h.board : [];
    // Die offenen Karten in der Mitte gibt es nur am Fernseher (Paves Wunsch)
    var mb = $('sBoard');
    if (mb && mb.dataset.s !== board.join(',') + (h ? h.nr : '')) {
      mb.dataset.s = board.join(',') + (h ? h.nr : '');
      mb.innerHTML = '';
      for (var k = 0; k < 5; k++) {
        var c = P.karte(board[k] || null, !!board[k]);
        if (!board[k]) c.classList.add('leer', 'platz');
        mb.appendChild(c);
      }
    }
    var sieg = h && h.siegKarten;
    if (mb) Array.prototype.forEach.call(mb.children, function (c) {
      c.classList.toggle('genutzt', !!(sieg && c.dataset.karte && sieg.indexOf(c.dataset.karte) >= 0));
    });

    zeichneKarten();

    // Rollen
    var rollen = $('sRollen');
    rollen.innerHTML = '';
    if (h && !h.abgeschlossen) {
      if (h.dealer === ich.sitz) rollen.appendChild(el('div', 'rolle d', 'D'));
      if (h.sbSitz === ich.sitz) rollen.appendChild(el('div', 'rolle sb', 'SB'));
      if (h.bbSitz === ich.sitz) rollen.appendChild(el('div', 'rolle bb', 'BB'));
    }

    // Status
    var st = $('sStatus'), text = '', klasse = '';
    var m = ich.moeglich;
    var dranName = h && h.dran !== null && d.sitze[h.dran] ? d.sitze[h.dran].name : '';
    if (d.pausiert && (!h || h.abgeschlossen)) text = 'Pause';
    else if (!ich.imSpiel) text = ich.chips === 0 ? 'Keine Chips mehr' : (ich.pause ? 'Du setzt aus' : 'Du spielst ab der nächsten Hand mit');
    else if (h && h.ergebnis) {
      var mein = 0;
      h.ergebnis.forEach(function (e) { e.gewinner.forEach(function (g) { if (g.sitz === ich.sitz) mein += g.betrag; }); });
      if (mein) { text = 'Du gewinnst ' + zahl(mein) + '!'; klasse = 'gewonnen'; }
      else {
        var g0 = h.ergebnis[0].gewinner[0];
        text = (d.sitze[g0.sitz] ? d.sitze[g0.sitz].name : '?') + ' gewinnt';
      }
    } else if (m) {
      text = 'Du bist dran!';
      klasse = 'mein-zug';
    } else if (ich.gefoldet) text = 'Du hast gefoldet' + (dranName ? ' · ' + dranName + ' ist dran' : '');
    else if (h && h.durchlauf) text = 'All-in! Die Karten werden aufgedeckt';
    else if (ich.allin) text = 'Du bist All-in' + (dranName ? ' · ' + dranName + ' ist dran' : '');
    else if (dranName) text = dranName + ' ist dran';
    else if (!h) text = 'Warten auf weitere Spieler';
    $('sStatusText').textContent = text;
    st.className = 'status ' + klasse;
    // Andere antreiben: nur wenn jemand anderes gerade dran ist
    var kannAntreiben = !!(d.einst.spass !== false && h && !h.ergebnis && !h.durchlauf && h.dran !== null && h.dran !== undefined && h.dran !== ich.sitz && d.sitze[h.dran] && !d.sitze[h.dran].bot);
    $('knopfAntreiben').classList.toggle('versteckt', !kannAntreiben);
    if (kannAntreiben) $('knopfAntreiben').textContent = '📣 ' + d.sitze[h.dran].name + ', beeil dich!';

    zeichneAktionen();
    if (er && !m) schliesseErhoehen();

    // Dran-Hinweis
    var istDran = !!m;
    $('dranRahmen').classList.toggle('an', istDran);
    if (istDran && !warDran) alarm();
    if (!istDran) { clearInterval(erinnerung); erinnerung = null; }
    warDran = istDran;
  }

  function alarm() {
    Ton.dran();
    try { if (navigator.vibrate) navigator.vibrate([180, 90, 180]); } catch (e) { /* iPhone kann das nicht */ }
    var r = $('dranRahmen');
    r.classList.remove('blitz'); void r.offsetWidth; r.classList.add('blitz');
    setTimeout(function () { r.classList.remove('blitz'); }, 900);
    clearInterval(erinnerung);
    erinnerung = setInterval(function () {
      if (!warDran) return;
      Ton.dran();
      try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) { /* egal */ }
    }, 25000);
  }

  /* ---------- Hauptfunktion ---------- */
  function zeichne(neu) {
    d = neu;
    empfangen = Date.now();
    pruefeEmojis();
    var spassAn = !(d.einst && d.einst.spass === false);
    $('knopfEmoji').classList.toggle('versteckt', !spassAn);
    if (!spassAn) $('emojiLeiste').classList.add('versteckt');
    zeichneSpass();
    if (token && !d.ich) {
      // Token ist nicht mehr gültig (z. B. neu gestartet oder rausgeworfen)
      token = null;
      schreib('fpToken', null);
      toast('Bitte melde dich neu an.');
      netz.neu();
    }
    if (!token || !d.ich) {
      zeigeSeite('sBeitreten');
      $('hinweisLaeuft').textContent = d.phase === 'spiel' ? 'Das Spiel läuft schon. Du steigst ab der nächsten Hand ein.' : '';
      warDran = false;
      $('dranRahmen').classList.remove('an');
      return;
    }
    if (d.phase === 'lobby') { zeigeSeite('sLobby'); zeichneLobby(); zeigeWahl(d.einst); warDran = false; $('dranRahmen').classList.remove('an'); return; }
    if (d.phase === 'ende' && d.endstand) { zeigeSeite('sEnde'); zeichneEnde(); warDran = false; $('dranRahmen').classList.remove('an'); return; }
    zeigeSeite('sSpiel');
    zeichneSpiel();
    if ($('blattMenue').classList.contains('offen')) zeichneMenue();
  }

  /* ---------- Emoji-Reaktionen ---------- */
  function emojiZu() { $('emojiLeiste').classList.add('versteckt'); }
  $('knopfEmoji').addEventListener('click', function (e) { e.stopPropagation(); $('emojiLeiste').classList.toggle('versteckt'); });
  Array.prototype.forEach.call(document.querySelectorAll('#emojiLeiste button'), function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      emojiZu();
      P.sende('/api/emoji', { token: token, e: b.dataset.e }).then(function (r) {
        if (!r.ok && r.grund === 'zuSchnell') toast('Kurz warten …');
      });
      try { if (navigator.vibrate) navigator.vibrate(30); } catch (x) { /* egal */ }
    });
  });
  document.addEventListener('click', function (e) {
    if (!$('emojiLeiste').classList.contains('versteckt') && !$('emojiLeiste').contains(e.target)) emojiZu();
  });

  // Emojis der anderen klein oben einblenden
  var letzteEv = null;
  function pruefeEmojis() {
    var liste = (d && d.ereignisse) || [];
    var max = liste.length ? liste[liste.length - 1].id : 0;
    if (letzteEv === null || max < letzteEv) { letzteEv = max; return; }
    liste.forEach(function (e) {
      if (e.id <= letzteEv) return;
      if (e.typ === 'wurf') {
        var wer = d.sitze[e.sitz] ? d.sitze[e.sitz].name : '';
        if (d.ich && e.an === d.ich.sitz) zeigeTreffer(e.ding, wer, e.gross);
        else if (WURF_NAME[e.ding]) zeigeEmojiKlein(null, wer + ' → ' + (d.sitze[e.an] ? d.sitze[e.an].name : ''), 'wurf/' + e.ding + '.svg');
        return;
      }
      if (e.typ === 'antreiben') {
        if (d.ich && e.an === d.ich.sitz && d.hand && d.hand.dran === d.ich.sitz) zeigeAntreiben(d.sitze[e.sitz] ? d.sitze[e.sitz].name : '');
        return;
      }
      if (e.typ !== 'emoji') return;
      if (d.ich && e.sitz === d.ich.sitz) return;
      var s = d.sitze[e.sitz];
      zeigeEmojiKlein(e.e, s ? s.name : '');
    });
    letzteEv = max;
  }
  /* ---------- Werfen und Rache ---------- */
  var WURF_NAME = { tomate: 'Tomate', torte: 'Torte', ei: 'Ei', wasser: 'Wasserbombe', schnee: 'Schneeball', fisch: 'Fisch', schlappe: 'Schlappe', kacke: 'Häufchen' };
  var wurfModus = 'wurf', wurfDing = null;
  function oeffneWurf(modus) {
    wurfModus = modus; wurfDing = null;
    $('wurfTitel').textContent = modus === 'rache' ? 'Womit nimmst du Rache?' : 'Was willst du werfen?';
    $('wurfDinge').classList.remove('versteckt');
    $('wurfZiele').classList.add('versteckt');
    $('wurfHinter').classList.remove('versteckt'); $('blattWurf').classList.add('offen');
    emojiZu();
  }
  function schliesseWurf() { $('wurfHinter').classList.add('versteckt'); $('blattWurf').classList.remove('offen'); }
  function sendeWurf(an) {
    var was = wurfModus === 'rache' ? '/api/rache' : '/api/wurf';
    schliesseWurf();
    try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) { /* egal */ }
    P.sende(was, { token: token, an: an, ding: wurfDing }).then(function (r) {
      if (r && !r.ok && r.grund === 'zuSchnell') toast('Kurz verschnaufen, gleich kannst du wieder werfen.');
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('#wurfDinge button'), function (b) {
    b.addEventListener('click', function () {
      Ton.wecken();
      wurfDing = b.dataset.ding;
      if (wurfModus === 'rache') { sendeWurf(null); return; }
      var box = $('wurfZiele');
      box.innerHTML = '';
      d.sitze.forEach(function (s, i) {
        if (!s || i === d.ich.sitz) return;
        var k = el('button', '');
        var p = el('span', 'punkt', (s.name[0] || '?').toUpperCase()); p.style.background = s.farbe;
        k.appendChild(p); k.appendChild(el('span', '', s.name));
        k.addEventListener('click', function () { sendeWurf(i); });
        box.appendChild(k);
      });
      $('wurfTitel').textContent = 'Auf wen?';
      $('wurfDinge').classList.add('versteckt');
      box.classList.remove('versteckt');
    });
  });
  $('knopfWurf').addEventListener('click', function () { oeffneWurf('wurf'); });
  $('knopfRache').addEventListener('click', function () { oeffneWurf('rache'); });
  $('wurfZu').addEventListener('click', schliesseWurf);
  $('wurfHinter').addEventListener('click', schliesseWurf);
  var trefferZeit = null;
  function zeigeTreffer(ding, wer, gross) {
    var v = $('trefferVoll');
    $('trefferFleck').className = 'tv-fleck k-' + ding;
    $('trefferBild').src = 'wurf/' + ding + '.svg';
    $('trefferText').textContent = (gross ? 'RACHE von ' : 'Volltreffer von ') + wer + '!';
    v.classList.toggle('gross', !!gross);
    v.classList.remove('an'); void v.offsetWidth; v.classList.add('an');
    clearTimeout(trefferZeit);
    trefferZeit = setTimeout(function () { v.classList.remove('an'); }, 1850);
    try { if (navigator.vibrate) navigator.vibrate(gross ? [300, 60, 300] : [160, 40, 80]); } catch (e) { /* iPhone kann das nicht */ }
    Ton.treffer(ding, gross);
  }
  function zeichneSpass() {
    var an = !(d.einst && d.einst.spass === false) && d.phase === 'spiel' && d.ich;
    $('knopfWurf').classList.toggle('versteckt', !an);
    var r = an && d.ich.rache;
    $('knopfRache').classList.toggle('versteckt', !r);
    if (r) $('knopfRache').textContent = '😈 Rache an ' + r.name + '!';
    if (!an && $('blattWurf').classList.contains('offen')) schliesseWurf();
  }

  /* ---------- Antreiben ---------- */
  var antreibenZeit = null;
  function zeigeAntreiben(wer) {
    var v = $('antreibenVoll');
    $('antreibenWer').textContent = wer ? '📣 ' + wer + ' drängelt!' : '';
    v.classList.remove('an'); void v.offsetWidth; v.classList.add('an');
    clearTimeout(antreibenZeit);
    antreibenZeit = setTimeout(function () { v.classList.remove('an'); }, 1900);
    Ton.antreiben();
    try { if (navigator.vibrate) navigator.vibrate([250, 80, 250, 80, 250]); } catch (e) { /* iPhone kann das nicht */ }
  }
  $('knopfAntreiben').addEventListener('click', function () {
    var k = this;
    Ton.wecken();
    k.classList.add('gedrueckt'); setTimeout(function () { k.classList.remove('gedrueckt'); }, 150);
    try { if (navigator.vibrate) navigator.vibrate(20); } catch (e) { /* egal */ }
    P.sende('/api/antreiben', { token: token }).then(function () {});
  });
  var EMOJI_OK = {lachen: 1, schreck: 1, klatschen: 1, cool: 1, denken: 1, weinen: 1, clown: 1, huhn: 1, kacke: 1, feuer: 1, affe: 1, geld: 1, schlafen: 1, augen: 1, party: 1, finger: 1 };
  function zeigeEmojiKlein(name, wer, bild) {
    if (!bild && !EMOJI_OK[name]) return;
    var box = $('emojiAnzeige');
    var b = el('div', 'emoji-klein');
    var img = document.createElement('img');
    img.src = bild || ('emoji/' + name + '.svg');
    img.alt = '';
    b.appendChild(img);
    b.appendChild(el('span', '', wer));
    box.appendChild(b);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(function () { b.classList.add('weg'); }, 2300);
    setTimeout(function () { b.remove(); }, 2700);
  }

  /* ---------- Hilfe: Welche Hand schlägt welche? ---------- */
  var HAENDE = [
    ['Royal Flush', 'Zehn bis Ass in einer Farbe', ['AS', 'KS', 'QS', 'JS', 'TS']],
    ['Straight Flush', 'Fünf in einer Reihe, alle in einer Farbe', ['9H', '8H', '7H', '6H', '5H']],
    ['Vierling', 'Vier gleiche Werte', ['QC', 'QD', 'QH', 'QS', '7D']],
    ['Full House', 'Drilling und ein Paar', ['KH', 'KC', 'KD', '4S', '4H']],
    ['Flush', 'Fünf Karten in einer Farbe', ['AD', 'JD', '8D', '6D', '2D']],
    ['Straße', 'Fünf in einer Reihe, Farbe egal', ['TC', '9D', '8S', '7H', '6C']],
    ['Drilling', 'Drei gleiche Werte', ['7S', '7H', '7C', 'KD', '2S']],
    ['Zwei Paare', 'Zwei verschiedene Paare', ['JH', 'JS', '5C', '5D', 'AH']],
    ['Ein Paar', 'Zwei gleiche Werte', ['TH', 'TC', 'AS', '8D', '4C']],
    ['Höchste Karte', 'Nichts davon: die höchste Karte zählt', ['AC', 'JD', '9S', '6H', '3C']]
  ];
  function zeichneHilfe() {
    var l = $('hilfeListe');
    if (l.children.length) return;
    HAENDE.forEach(function (h, k) {
      var z = el('div', 'hilfe-zeile');
      var kopf = el('div', 'hilfe-kopf');
      kopf.appendChild(el('span', 'hilfe-nr', String(k + 1)));
      kopf.appendChild(el('span', 'hilfe-name', h[0]));
      z.appendChild(kopf);
      z.appendChild(el('div', 'hilfe-text', h[1]));
      var kk = el('div', 'hilfe-karten');
      h[2].forEach(function (c) { kk.appendChild(P.karte(c, true)); });
      z.appendChild(kk);
      l.appendChild(z);
    });
  }
  function oeffneHilfe() { zeichneHilfe(); $('hilfeHinter').classList.remove('versteckt'); $('blattHilfe').classList.add('offen'); }
  function schliesseHilfe() { $('hilfeHinter').classList.add('versteckt'); $('blattHilfe').classList.remove('offen'); }
  $('mHilfe').addEventListener('click', function () { schliesseMenue(); oeffneHilfe(); });
  $('knopfHilfeLobby').addEventListener('click', oeffneHilfe);
  $('knopfHilfeEnde').addEventListener('click', oeffneHilfe);
  $('hilfeHinter').addEventListener('click', schliesseHilfe);
  $('hilfeZu').addEventListener('click', schliesseHilfe);

  /* ---------- Spielende ---------- */
  $('knopfNeuesSpiel').addEventListener('click', function () { leiter('lobby'); });
  function zeichneEnde() {
    var e = d.endstand, ich = d.ich;
    var erster = e.liste[0];
    var mehrere = e.liste.filter(function (x) { return x.platz === 1; });
    $('eSieger').textContent = mehrere.length > 1 ? mehrere.map(function (x) { return x.name; }).join(' & ') + ' gewinnen!' : (erster ? erster.name + ' gewinnt!' : '');
    var meins = e.liste.find(function (x) { return x.sitz === ich.sitz; });
    $('ePlatz').textContent = meins ? (meins.platz === 1 ? 'Glückwunsch, du hast gewonnen!' : 'Du bist auf Platz ' + meins.platz + ' von ' + e.liste.length + '.') : '';
    var l = $('eListe');
    l.innerHTML = '';
    e.liste.forEach(function (x) {
      var z = el('div', 'ende-zeile' + (x.sitz === ich.sitz ? ' ich' : ''));
      z.appendChild(el('div', 'ende-nr', x.platz + '.'));
      var a = el('div', 'avatar', (x.name[0] || '?').toUpperCase());
      a.style.setProperty('--farbe', x.farbe);
      z.appendChild(a);
      var mitte = el('div', 'ende-mitte');
      mitte.appendChild(el('div', 'ende-name', x.name));
      mitte.appendChild(el('div', 'ende-info', x.gewonnen + (x.gewonnen === 1 ? ' Hand' : ' Hände') + ' gewonnen' + (x.nachkaeufe ? ' · ' + x.nachkaeufe + '× neu eingestiegen' : '')));
      z.appendChild(mitte);
      var wert = e.mitNachkauf ? (x.bilanz > 0 ? '+' : '') + zahl(x.bilanz) : zahl(x.chips);
      z.appendChild(el('div', 'ende-wert' + (e.mitNachkauf && x.bilanz < 0 ? ' minus' : ''), wert));
      l.appendChild(z);
    });
    var f = [];
    f.push(e.haende + (e.haende === 1 ? ' Hand' : ' Hände') + ' gespielt' + (e.minuten ? ' in ' + dauerText(e.minuten) : ''));
    if (e.rekord) f.push('Größter Pot: ' + zahl(e.rekord.betrag) + ' (' + e.rekord.name + ', Hand ' + e.rekord.hand + ')');
    if (e.mitNachkauf) f.push('Gewertet wird Gewinn oder Verlust, weil neu eingestiegen wurde.');
    $('eFakten').innerHTML = '';
    f.forEach(function (t) { $('eFakten').appendChild(el('div', '', t)); });
    $('knopfNeuesSpiel').classList.toggle('versteckt', !ich.leiter);
    var leiterSitz = d.sitze.find(function (s) { return s && s.leiter; });
    $('eWarte').textContent = ich.leiter ? '' : (leiterSitz ? leiterSitz.name + ' kann ein neues Spiel starten.' : '');
  }
  function dauerText(min) {
    if (min < 60) return min + (min === 1 ? ' Minute' : ' Minuten');
    var h = Math.floor(min / 60), m = min % 60;
    return h + ' Std' + (m ? ' ' + m + ' Min' : '');
  }

  P.vorladen();
  zeigeSeite(token ? 'sLobby' : 'sBeitreten');

  /* ---------- Als App installieren ---------- */
  var installEreignis = null;
  var istApp = !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
  var ua = navigator.userAgent;
  function appHinweisText() {
    if (/iPhone|iPad|iPod/.test(ua)) return 'Tippe unten auf „Teilen“ (Viereck mit Pfeil) und dann auf „Zum Home-Bildschirm“.';
    if (/SamsungBrowser/.test(ua)) return 'Tippe unten rechts auf ☰ und dann auf „Seite hinzufügen zu“ → „Startbildschirm“. Oder oben in der Adresszeile auf das App-Symbol.';
    return 'Tippe oben rechts auf ⋮ und dann auf „App installieren“ oder „Zum Startbildschirm hinzufügen“.';
  }
  function zeigeAppKnoepfe() {
    var zeigen = !!window.FP_APP && !istApp;
    Array.prototype.forEach.call(document.querySelectorAll('[data-app-box]'), function (b) { b.classList.toggle('versteckt', !zeigen); });
    $('mApp').classList.toggle('versteckt', !zeigen);
  }
  function installiere(hinweisBox) {
    if (installEreignis) {
      installEreignis.prompt();
      installEreignis.userChoice.then(function () { installEreignis = null; }).catch(function () {});
      return;
    }
    if (hinweisBox) { hinweisBox.textContent = appHinweisText(); hinweisBox.classList.add('da'); }
    else toast(appHinweisText());
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEreignis = e; zeigeAppKnoepfe(); });
  window.addEventListener('appinstalled', function () { installEreignis = null; toast('Fertig! Die Poker-App ist jetzt auf deinem Startbildschirm.'); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-app-box]'), function (b) {
    b.querySelector('[data-app-knopf]').addEventListener('click', function () { installiere(b.querySelector('[data-app-hinweis]')); });
  });
  $('mApp').addEventListener('click', function () { schliesseMenue(); installiere(null); });
  zeigeAppKnoepfe();
  if (window.FP_APP && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  if (window.FP_APP && !window.FunkHandy) {
    $('hinweisLaeuft').textContent = 'Scanne einmal den QR-Code am Fernseher. Danach merkt sich die App den Tisch.';
  }

  /* ---------- Zurück-Knopf: nicht aus dem Spiel fliegen ---------- */
  // Wir legen zwei Schritte in den Verlauf. „Zurück“ schließt dann nur offene Fenster oder öffnet das Menü.
  var puffer = 0;
  function fuellePuffer() {
    if (!history.pushState) return;
    while (puffer < 2) { history.pushState({ fpPoker: puffer + 1 }, '', location.href); puffer++; }
  }
  document.addEventListener('pointerdown', fuellePuffer, true);
  document.addEventListener('keydown', fuellePuffer, true);
  window.addEventListener('popstate', function () {
    if (puffer > 0) puffer--;
    if ($('blattWurf').classList.contains('offen')) schliesseWurf();
    else if ($('blattHilfe').classList.contains('offen')) schliesseHilfe();
    else if ($('blattErhoehen').classList.contains('offen')) schliesseErhoehen();
    else if ($('blattMenue').classList.contains('offen')) schliesseMenue();
    else if (!$('emojiLeiste').classList.contains('versteckt')) emojiZu();
    else if (d && d.ich) oeffneMenue();
  });
  // Sicherheitsnetz im Browser: vor dem Schließen der Seite während des Spiels nachfragen
  window.addEventListener('beforeunload', function (e) {
    if (d && d.ich && d.phase === 'spiel' && !istApp) { e.preventDefault(); e.returnValue = ''; return ''; }
  });

  window.PokerHandy = { zustand: function () { return d; } };
})();
