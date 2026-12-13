/* Pokertisch – Hand-Auswertung (Texas Hold'em)
 * Reine Logik ohne Bildschirm. Läuft im Browser und in Node (später auf dem Pi).
 * Karte = 2 Zeichen: Rang (2-9, T, J, Q, K, A) + Farbe (S Pik, H Herz, D Karo, C Kreuz), z. B. "AS", "TH".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PokerAuswertung = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RAENGE = '23456789TJQKA';
  var FARBEN = 'SHDC';
  var EINZAHL = { 14: 'Ass', 13: 'König', 12: 'Dame', 11: 'Bube', 10: 'Zehn', 9: 'Neun', 8: 'Acht', 7: 'Sieben', 6: 'Sechs', 5: 'Fünf', 4: 'Vier', 3: 'Drei', 2: 'Zwei' };
  var MEHRZAHL = { 14: 'Asse', 13: 'Könige', 12: 'Damen', 11: 'Buben', 10: 'Zehnen', 9: 'Neunen', 8: 'Achten', 7: 'Siebenen', 6: 'Sechsen', 5: 'Fünfen', 4: 'Vieren', 3: 'Dreien', 2: 'Zweien' };
  var KATEGORIEN = ['Höchste Karte', 'Ein Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];

  function wert(karte) { return RAENGE.indexOf(karte[0]) + 2; }

  function neuesDeck() {
    var d = [];
    for (var f = 0; f < 4; f++) for (var r = 0; r < 13; r++) d.push(RAENGE[r] + FARBEN[f]);
    return d;
  }

  /* Bewertet genau 5 Karten. Ergebnis: kat (0-8) und werte (Reihenfolge für den Vergleich). */
  function bewerte5(k) {
    var w = [wert(k[0]), wert(k[1]), wert(k[2]), wert(k[3]), wert(k[4])].sort(function (a, b) { return b - a; });
    var flush = k[0][1] === k[1][1] && k[0][1] === k[2][1] && k[0][1] === k[3][1] && k[0][1] === k[4][1];
    var zahl = {};
    for (var i = 0; i < 5; i++) zahl[w[i]] = (zahl[w[i]] || 0) + 1;
    var gruppen = Object.keys(zahl).map(Number).sort(function (a, b) { return zahl[b] - zahl[a] || b - a; });
    var strasse = 0;
    if (gruppen.length === 5) {
      if (w[0] - w[4] === 4) strasse = w[0];
      else if (w[0] === 14 && w[1] === 5) strasse = 5; // A-2-3-4-5
    }
    var kat;
    if (strasse && flush) kat = 8;
    else if (zahl[gruppen[0]] === 4) kat = 7;
    else if (zahl[gruppen[0]] === 3 && zahl[gruppen[1]] === 2) kat = 6;
    else if (flush) kat = 5;
    else if (strasse) kat = 4;
    else if (zahl[gruppen[0]] === 3) kat = 3;
    else if (zahl[gruppen[0]] === 2 && zahl[gruppen[1]] === 2) kat = 2;
    else if (zahl[gruppen[0]] === 2) kat = 1;
    else kat = 0;
    return { kat: kat, werte: strasse ? [strasse] : gruppen };
  }

  /* > 0: a ist besser, < 0: b ist besser, 0: gleich */
  function vergleiche(a, b) {
    if (a.kat !== b.kat) return a.kat - b.kat;
    for (var i = 0; i < a.werte.length; i++) {
      if (a.werte[i] !== b.werte[i]) return a.werte[i] - b.werte[i];
    }
    return 0;
  }

  function benenne(h) {
    var w = h.werte;
    switch (h.kat) {
      case 8: return w[0] === 14 ? 'Royal Flush' : 'Straight Flush bis ' + EINZAHL[w[0]];
      case 7: return 'Vierling – ' + MEHRZAHL[w[0]];
      case 6: return 'Full House – ' + MEHRZAHL[w[0]] + ' und ' + MEHRZAHL[w[1]];
      case 5: return 'Flush – ' + EINZAHL[w[0]] + ' hoch';
      case 4: return 'Straße bis ' + EINZAHL[w[0]];
      case 3: return 'Drilling – ' + MEHRZAHL[w[0]];
      case 2: return 'Zwei Paare – ' + MEHRZAHL[w[0]] + ' und ' + MEHRZAHL[w[1]];
      case 1: return 'Ein Paar – ' + MEHRZAHL[w[0]];
      default: return 'Höchste Karte – ' + EINZAHL[w[0]];
    }
  }

  /* Sortiert die 5 Karten so, wie man die Hand vorliest (Paare zuerst, Straße von oben nach unten). */
  function ordne(k, h) {
    var strasse = h.kat === 4 || h.kat === 8;
    var rang = function (c) {
      var v = wert(c);
      if (strasse) return (h.werte[0] === 5 && v === 14) ? 99 : 50 - v; // Ass zählt in A-2-3-4-5 als Eins
      return h.werte.indexOf(v); // Gruppen zuerst (Paar, Drilling ...), dann Beikarten von hoch nach tief
    };
    return k.slice().sort(function (a, b) { return rang(a) - rang(b) || FARBEN.indexOf(a[1]) - FARBEN.indexOf(b[1]); });
  }

  /* Beste 5 aus 5 bis 7 Karten. */
  function besteHand(karten) {
    var n = karten.length;
    if (n < 5) throw new Error('besteHand braucht mindestens 5 Karten');
    var beste = null, besteKarten = null;
    for (var a = 0; a < n - 4; a++) for (var b = a + 1; b < n - 3; b++) for (var c = b + 1; c < n - 2; c++)
      for (var d = c + 1; d < n - 1; d++) for (var e = d + 1; e < n; e++) {
        var k = [karten[a], karten[b], karten[c], karten[d], karten[e]];
        var h = bewerte5(k);
        if (!beste || vergleiche(h, beste) > 0) { beste = h; besteKarten = k; }
      }
    return {
      kat: beste.kat,
      werte: beste.werte,
      karten: ordne(besteKarten, beste),
      name: benenne(beste),
      kurz: beste.kat === 8 && beste.werte[0] === 14 ? 'Royal Flush' : KATEGORIEN[beste.kat]
    };
  }

  return {
    RAENGE: RAENGE, FARBEN: FARBEN, EINZAHL: EINZAHL, MEHRZAHL: MEHRZAHL, KATEGORIEN: KATEGORIEN,
    wert: wert, neuesDeck: neuesDeck, bewerte5: bewerte5, vergleiche: vergleiche, besteHand: besteHand
  };
});
