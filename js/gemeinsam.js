/* Familien-Poker – gemeinsame Teile für Fernseher und Handy */
(function (root) {
  'use strict';

  /* ---------- Verbindung zum Spielleiter ---------- */
  function verbinde(url, beiDaten, beiStatus) {
    // Fernseher-App: das Gehirn läuft im selben Gerät
    if (root.LokalesGehirn) return root.LokalesGehirn.verbinde(beiDaten, beiStatus);
    // Handy über den Vermittlungsdienst (Fernseher ist das Gehirn)
    if (root.FunkHandy) {
      return root.FunkHandy.verbinde(function () {
        var m = /token=([^&]*)/.exec(url());
        return m ? decodeURIComponent(m[1]) : '';
      }, beiDaten, beiStatus);
    }
    var es = null, zuletzt = 0, wachhund = null;
    function auf() {
      if (es) { try { es.close(); } catch (e) { /* egal */ } }
      es = new EventSource(url());
      es.onmessage = function (m) {
        zuletzt = Date.now();
        var d;
        try { d = JSON.parse(m.data); } catch (e) { return; }
        if (beiStatus) beiStatus(true);
        beiDaten(d);
      };
      es.onopen = function () { zuletzt = Date.now(); if (beiStatus) beiStatus(true); };
      es.onerror = function () { if (beiStatus) beiStatus(false); };
    }
    auf();
    // Handys schlafen ein: beim Aufwachen sofort neu verbinden
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') auf();
    });
    // Wenn 40 s nichts kam (Server schickt alle 15 s ein Lebenszeichen), neu verbinden
    wachhund = setInterval(function () { if (zuletzt && Date.now() - zuletzt > 40000) { zuletzt = Date.now(); auf(); } }, 5000);
    return { neu: auf, zu: function () { clearInterval(wachhund); if (es) es.close(); } };
  }

  function sende(pfad, daten) {
    if (root.FunkHandy) return root.FunkHandy.sende(pfad.replace(/^\/api\//, ''), daten || {});
    return fetch(pfad, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(daten || {}), cache: 'no-store'
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false, grund: 'netz' }; });
  }

  /* ---------- Darstellung ---------- */
  function el(tag, klasse, text) {
    var e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function zahl(n) {
    n = Math.round(+n || 0);
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  var FARBNAME = { S: 'Pik', H: 'Herz', D: 'Karo', C: 'Kreuz' };

  /* Karte: Vorder- und Rückseite, umdrehbar mit Klasse "offen" */
  // Fernseher: fertige PNG-Bilder statt SVG (viel weniger Arbeit beim Malen)
  var kartenPng = false;
  function kartenBild(k) { return kartenPng ? 'karten/P/' + k + '.png' : 'karten/A/' + k + '.svg'; }
  function nutzePngKarten() {
    kartenPng = true;
    try { document.documentElement.classList.add('karten-png'); } catch (e) { /* egal */ }
  }
  var vorrat = [];
  function karte(k, offen) {
    var e = el('div', 'karte' + (offen ? ' offen' : ''));
    var innen = el('div', 'innen');
    var vorne = el('div', 'seite vorne');
    var hinten = el('div', 'seite hinten');
    hinten.appendChild(el('div', 'muster'));
    innen.appendChild(vorne);
    innen.appendChild(hinten);
    e.appendChild(innen);
    if (k) setzeKarte(e, k);
    return e;
  }
  function setzeKarte(e, k) {
    if (e.dataset.karte === k) return;
    e.dataset.karte = k || '';
    var vorne = e.querySelector('.vorne');
    vorne.innerHTML = '';
    if (k) {
      var img = new Image();
      img.alt = k;
      img.draggable = false;
      img.src = kartenBild(k);
      vorne.appendChild(img);
    }
  }
  function vorladen() {
    var r = 'AKQJT98765432', f = 'SHDC';
    // Bilder behalten, damit sie fertig entpackt im Speicher bleiben
    for (var i = 0; i < 13; i++) for (var j = 0; j < 4; j++) { var im = new Image(); im.src = kartenBild(r[i] + f[j]); vorrat.push(im); }
    if (kartenPng) { var rk = new Image(); rk.src = 'karten/P/ruecken.png'; vorrat.push(rk); }
  }

  /* Chips: Stapel aus echten Werten (größter Wert zuerst) */
  var WERTE = [
    { w: 10000, f: 'c-10000' }, { w: 5000, f: 'c-5000' }, { w: 1000, f: 'c-1000' }, { w: 500, f: 'c-500' },
    { w: 100, f: 'c-100' }, { w: 25, f: 'c-25' }, { w: 5, f: 'c-5' }, { w: 1, f: 'c-1' }
  ];
  function zerlege(betrag) {
    var teile = [];
    for (var i = 0; i < WERTE.length && betrag > 0; i++) {
      var n = Math.floor(betrag / WERTE[i].w);
      if (n > 0) { teile.push({ f: WERTE[i].f, n: n }); betrag -= n * WERTE[i].w; }
    }
    return teile;
  }
  function chips(betrag, max) {
    var stapel = el('div', 'chipstapel');
    var teile = zerlege(betrag);
    var gesamt = 0, maxGesamt = max || 14;
    // Höchstens 3 Säulen, jede höchstens 7 Chips
    var saeulen = teile.slice(0, 3);
    for (var s = 0; s < saeulen.length; s++) {
      var saeule = el('div', 'saeule');
      var n = Math.min(saeulen[s].n, 7, maxGesamt - gesamt);
      for (var c = 0; c < n; c++) {
        var chip = el('div', 'chip ' + saeulen[s].f);
        chip.style.setProperty('--i', c);
        saeule.appendChild(chip);
      }
      gesamt += n;
      if (n > 0) stapel.appendChild(saeule);
    }
    return stapel;
  }

  function aktionText(l) {
    if (!l) return '';
    switch (l.art) {
      case 'check': return 'Check';
      case 'call': return 'Call';
      case 'bet': return 'Bet';
      case 'raise': return 'Raise';
      case 'allin': return 'All-in';
      case 'fold': return 'Fold';
      case 'sb': return 'Small Blind';
      case 'bb': return 'Big Blind';
    }
    return '';
  }

  function uhr(ms) {
    if (ms === null || ms === undefined) return '';
    var s = Math.ceil(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // Positionen eines Elements relativ zu einem Bezugselement (in dessen ungeskalierten Einheiten)
  function mitte(e, bezug, massstab) {
    var a = e.getBoundingClientRect(), b = bezug.getBoundingClientRect();
    var m = massstab || 1;
    return { x: (a.left + a.width / 2 - b.left) / m, y: (a.top + a.height / 2 - b.top) / m };
  }

  root.Poker = {
    verbinde: verbinde, sende: sende, el: el, zahl: zahl, karte: karte, setzeKarte: setzeKarte, vorladen: vorladen, nutzePngKarten: nutzePngKarten,
    chips: chips, zerlege: zerlege, aktionText: aktionText, uhr: uhr, mitte: mitte, FARBNAME: FARBNAME
  };
})(window);
