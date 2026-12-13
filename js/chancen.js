/* Pokertisch – Chancen für das eigene Handy
 * Outs (Karten, die die eigene Hand verbessern), Wahrscheinlichkeit dafür
 * und geschätzte Gewinnchance gegen zufällige Hände der Mitspieler.
 * Rechnet nur mit dem, was das Handy sowieso kennt: eigene Karten + Mittelkarten.
 * Läuft im Browser (Handy) und in Node (Tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./auswertung'));
  else root.PokerChancen = factory(root.PokerAuswertung);
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';

  var RAENGE = '23456789TJQKA';
  var NAMEN = ['Höchste Karte', 'Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];

  /* ---------- Schnelle Bewertung von 5 bis 7 Karten als eine Zahl (größer = besser) ---------- */
  var RW = {}, FW = { S: 0, H: 1, D: 2, C: 3 };
  for (var r = 0; r < 13; r++) RW[RAENGE[r]] = r + 2;

  function hoechsteStrasse(maske) {
    // maske: Bit w gesetzt, wenn Rang w (2..14) vorhanden; Ass zählt auch als 1
    if (maske & (1 << 14)) maske |= 2;
    for (var o = 14; o >= 5; o--) {
      var m = 31 << (o - 4);
      if ((maske & m) === m) return o;
    }
    return 0;
  }
  function packe(kat, w) {
    var z = kat;
    for (var i = 0; i < 5; i++) z = z * 16 + (w[i] || 0);
    return z;
  }
  function staerke(karten) {
    var zahl = new Array(15), farbeZahl = [0, 0, 0, 0], farbMaske = [0, 0, 0, 0], maske = 0, i, w, f;
    for (i = 2; i < 15; i++) zahl[i] = 0;
    for (i = 0; i < karten.length; i++) {
      w = RW[karten[i][0]]; f = FW[karten[i][1]];
      zahl[w]++; farbeZahl[f]++; farbMaske[f] |= 1 << w; maske |= 1 << w;
    }
    for (f = 0; f < 4; f++) if (farbeZahl[f] >= 5) {
      var sf = hoechsteStrasse(farbMaske[f]);
      if (sf) return packe(8, [sf]);
    }
    var vier = 0, drei = [], zwei = [], eins = [];
    for (w = 14; w >= 2; w--) {
      if (zahl[w] === 4) vier = w;
      else if (zahl[w] === 3) drei.push(w);
      else if (zahl[w] === 2) zwei.push(w);
      else if (zahl[w] === 1) eins.push(w);
    }
    if (vier) {
      var beis = 0;
      for (w = 14; w >= 2; w--) if (w !== vier && zahl[w]) { beis = w; break; }
      return packe(7, [vier, beis]);
    }
    if (drei.length && (drei.length > 1 || zwei.length)) {
      var paarFH = drei.length > 1 ? Math.max(drei[1], zwei[0] || 0) : zwei[0];
      return packe(6, [drei[0], paarFH]);
    }
    for (f = 0; f < 4; f++) if (farbeZahl[f] >= 5) {
      var fl = [];
      for (w = 14; w >= 2 && fl.length < 5; w--) if (farbMaske[f] & (1 << w)) fl.push(w);
      return packe(5, fl);
    }
    var st = hoechsteStrasse(maske);
    if (st) return packe(4, [st]);
    var rest;
    if (drei.length) { rest = eins.concat(zwei).sort(desc); return packe(3, [drei[0], rest[0], rest[1]]); }
    if (zwei.length >= 2) { rest = eins.concat(zwei.slice(2)).sort(desc); return packe(2, [zwei[0], zwei[1], rest[0]]); }
    if (zwei.length) return packe(1, [zwei[0], eins[0], eins[1], eins[2]]);
    return packe(0, eins.slice(0, 5));
  }
  function desc(a, b) { return b - a; }
  function kategorie(z) { return Math.floor(z / 1048576); } // 16^5

  /* Kategorie nur der Mittelkarten (auch bei 3 oder 4 Karten: nur Paar/Drilling/Vierling möglich) */
  function boardKat(board) {
    if (board.length >= 5) return kategorie(staerke(board));
    var zahl = {}, paare = 0, drei = 0, vier = 0;
    board.forEach(function (k) { zahl[k[0]] = (zahl[k[0]] || 0) + 1; });
    Object.keys(zahl).forEach(function (r) { if (zahl[r] === 2) paare++; else if (zahl[r] === 3) drei++; else if (zahl[r] === 4) vier++; });
    if (vier) return 7;
    if (drei) return 3;
    if (paare >= 2) return 2;
    if (paare) return 1;
    return 0;
  }

  function restDeck(bekannt) {
    var weg = {};
    bekannt.forEach(function (k) { weg[k] = 1; });
    return A.neuesDeck().filter(function (k) { return !weg[k]; });
  }

  /* Outs: Karten, die die eigene Hand in eine bessere Kategorie bringen.
   * Verbesserungen, die nur die Mittelkarten allen schenken (z. B. Board wird zum Paar), zählen nicht. */
  function outs(karten, board) {
    if (karten.length !== 2 || (board.length !== 3 && board.length !== 4)) return null;
    var jetzt = kategorie(staerke(karten.concat(board)));
    var bJetzt = boardKat(board);
    var deck = restDeck(karten.concat(board));
    var liste = [], nachKat = {};
    deck.forEach(function (c) {
      var neu = kategorie(staerke(karten.concat(board, [c])));
      if (neu > jetzt && neu - jetzt > boardKat(board.concat([c])) - bJetzt) {
        liste.push(c);
        nachKat[neu] = (nachKat[neu] || 0) + 1;
      }
    });
    var ziele = Object.keys(nachKat).map(Number).sort(function (a, b) { return nachKat[b] - nachKat[a] || b - a; });
    var n = deck.length, o = liste.length, chance;
    if (board.length === 3) chance = 1 - ((n - o) * (n - o - 1)) / (n * (n - 1)); // Turn oder River
    else chance = o / n;                                                       // nur noch River
    return {
      anzahl: o,
      karten: liste,
      ziele: ziele.map(function (k) { return { kat: k, name: NAMEN[k], anzahl: nachKat[k] }; }),
      chance: chance,                         // bis zum River
      naechste: o / n,                        // schon mit der nächsten Karte
      bisRiver: board.length === 3
    };
  }

  /* Gewinnchance gegen 'gegner' zufällige Hände (Simulation). Unentschieden zählt anteilig. */
  function gewinnchance(karten, board, gegner, durchlaeufe, zufall) {
    if (karten.length !== 2 || gegner < 1) return null;
    zufall = zufall || Math.random;
    durchlaeufe = durchlaeufe || 2000;
    var deck = restDeck(karten.concat(board));
    var fehlt = 5 - board.length, brauche = fehlt + 2 * gegner;
    var summe = 0, i, j, t;
    for (var d = 0; d < durchlaeufe; d++) {
      // die ersten 'brauche' Karten zufällig mischen
      for (i = 0; i < brauche; i++) { j = i + Math.floor(zufall() * (deck.length - i)); t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
      var b = board.concat(deck.slice(0, fehlt));
      var ich = staerke(karten.concat(b)), besser = false, gleich = 0;
      for (var g = 0; g < gegner && !besser; g++) {
        var s = staerke([deck[fehlt + 2 * g], deck[fehlt + 2 * g + 1]].concat(b));
        if (s > ich) besser = true;
        else if (s === ich) gleich++;
      }
      if (!besser) summe += 1 / (gleich + 1);
    }
    return summe / durchlaeufe;
  }

  return { staerke: staerke, outs: outs, gewinnchance: gewinnchance, boardKat: boardKat, NAMEN: NAMEN };
});
