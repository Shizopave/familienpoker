/* Familien-Poker – Töne
 * Alle Geräusche werden im Browser gerechnet (keine Tondateien nötig).
 * Wenn der Browser keinen Ton erlaubt, bleibt einfach alles still.
 */
(function (root) {
  'use strict';

  var ctx = null, rauschen = null, an = true, haupt = null;

  function bereit() {
    if (!an) return false;
    try {
      if (!ctx) {
        var K = root.AudioContext || root.webkitAudioContext;
        if (!K) return false;
        ctx = new K();
        haupt = ctx.createGain();
        haupt.gain.value = 0.5;
        haupt.connect(ctx.destination);
        var laenge = Math.floor(ctx.sampleRate * 0.4);
        rauschen = ctx.createBuffer(1, laenge, ctx.sampleRate);
        var daten = rauschen.getChannelData(0);
        for (var i = 0; i < laenge; i++) daten[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx.state !== 'closed';
    } catch (e) { return false; }
  }

  function sicher(fn) { return function () { try { if (bereit()) fn.apply(null, arguments); } catch (e) { /* still bleiben */ } }; }

  function zisch(start, dauer, vonHz, bisHz, laut) {
    var q = ctx.createBufferSource(); q.buffer = rauschen;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(vonHz, start);
    f.frequency.exponentialRampToValueAtTime(bisHz, start + dauer);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(laut, start + dauer * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
    q.connect(f); f.connect(g); g.connect(haupt);
    q.start(start, Math.random() * 0.2); q.stop(start + dauer + 0.02);
  }

  function klang(start, hz, dauer, laut, form) {
    var o = ctx.createOscillator(); o.type = form || 'sine'; o.frequency.setValueAtTime(hz, start);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(laut, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
    o.connect(g); g.connect(haupt);
    o.start(start); o.stop(start + dauer + 0.02);
  }

  /* Ton, der von einer Höhe zur anderen gleitet (Hupe, Pfeife, Furz …) */
  function gleit(start, vonHz, bisHz, dauer, laut, form) {
    var o = ctx.createOscillator(); o.type = form || 'sine';
    o.frequency.setValueAtTime(vonHz, start);
    o.frequency.exponentialRampToValueAtTime(bisHz, start + dauer);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(laut, start + 0.02);
    g.gain.setValueAtTime(laut, start + dauer * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
    o.connect(g); g.connect(haupt);
    o.start(start); o.stop(start + dauer + 0.02);
  }

  /* Ein eigener kurzer Ton je Emoji */
  var EMOJI_TON = {
    lachen: function (t) { [520, 600, 520, 640].forEach(function (hz, i) { klang(t + i * 0.1, hz, 0.08, 0.12, 'triangle'); }); },
    schreck: function (t) { gleit(t, 300, 1300, 0.25, 0.07, 'square'); zisch(t, 0.2, 3000, 6000, 0.15); },
    klatschen: function (t) { for (var i = 0; i < 9; i++) zisch(t + i * 0.07 + Math.random() * 0.02, 0.05, 2200, 1400, 0.3); },
    cool: function (t) { klang(t, 392, 0.2, 0.12, 'triangle'); klang(t + 0.16, 523, 0.35, 0.12, 'triangle'); },
    denken: function (t) { gleit(t, 230, 180, 0.7, 0.12, 'sine'); },
    weinen: function (t) { gleit(t, 640, 360, 0.5, 0.08, 'triangle'); gleit(t + 0.5, 560, 300, 0.6, 0.08, 'triangle'); },
    clown: function (t) { klang(t, 330, 0.18, 0.09, 'square'); klang(t + 0.22, 262, 0.3, 0.09, 'square'); },
    huhn: function (t) { for (var i = 0; i < 3; i++) gleit(t + i * 0.12, 620, 450, 0.08, 0.06, 'square'); gleit(t + 0.4, 760, 480, 0.3, 0.06, 'square'); },
    kacke: function (t) { gleit(t, 120, 70, 0.55, 0.09, 'sawtooth'); zisch(t, 0.5, 300, 90, 0.35); },
    feuer: function (t) { zisch(t, 0.7, 700, 5000, 0.28); },
    affe: function (t) { for (var i = 0; i < 3; i++) gleit(t + i * 0.11, 1200, 1700, 0.08, 0.08, 'triangle'); },
    geld: function (t) { klang(t, 1318.5, 0.1, 0.12, 'triangle'); klang(t + 0.09, 1760, 0.6, 0.12, 'triangle'); for (var i = 0; i < 4; i++) klang(t + 0.05 + i * 0.04, 2600 + Math.random() * 1200, 0.045, 0.07, 'triangle'); },
    schlafen: function (t) { gleit(t, 85, 125, 0.9, 0.06, 'sawtooth'); zisch(t + 0.9, 0.6, 500, 300, 0.12); },
    augen: function (t) { klang(t, 880, 0.08, 0.1, 'sine'); klang(t + 0.14, 1175, 0.12, 0.1, 'sine'); },
    finger: function (t) { klang(t, 196, 0.12, 0.12, 'square'); klang(t + 0.14, 147, 0.35, 0.12, 'square'); zisch(t + 0.1, 0.3, 1500, 400, 0.2); },
    party: function (t) { zisch(t, 0.12, 4000, 1500, 0.35); [523.25, 659.25, 783.99, 1046.5].forEach(function (hz, i) { klang(t + 0.1 + i * 0.08, hz, 0.4, 0.1, 'triangle'); }); }
  };

  var KLATSCH = { tomate: 1, torte: 1, ei: 1, kacke: 1 };
  var Ton = {
    /* Werfen: Zischen durch die Luft */
    wurf: sicher(function () { zisch(ctx.currentTime, 0.5, 500, 2600, 0.22); }),
    /* Treffer, je nach Wurfgeschoss */
    treffer: sicher(function (ding, gross) {
      var t = ctx.currentTime, f = gross ? 1.4 : 1;
      if (KLATSCH[ding]) { zisch(t, 0.3 * f, 1300, 180, 0.6); klang(t, 85, 0.18 * f, 0.35, 'sine'); if (ding === 'ei') klang(t, 2200, 0.03, 0.15, 'square'); }
      else if (ding === 'wasser') { zisch(t, 0.5 * f, 3200, 700, 0.5); gleit(t + 0.05, 900, 300, 0.25, 0.06, 'sine'); }
      else if (ding === 'schnee') { zisch(t, 0.18 * f, 4200, 1800, 0.45); }
      else { zisch(t, 0.07, 3200, 1500, 0.8); klang(t, 210, 0.09, 0.3, 'square'); gleit(t + 0.08, 300, 650, 0.25, 0.08, 'triangle'); }
    }),
    /* Herzschlag für das All-in-Drama: laut und tief */
    herz: sicher(function () {
      var t = ctx.currentTime;
      klang(t, 62, 0.22, 0.75, 'sine'); klang(t, 124, 0.12, 0.3, 'sine'); zisch(t, 0.09, 220, 70, 0.6);
      klang(t + 0.24, 55, 0.25, 0.6, 'sine'); klang(t + 0.24, 110, 0.12, 0.22, 'sine'); zisch(t + 0.24, 0.1, 200, 60, 0.45);
    }),
    /* Trommelwirbel beim All-in */
    trommel: sicher(function () {
      var t = ctx.currentTime;
      for (var i = 0; i < 22; i++) zisch(t + i * 0.045, 0.05, 1800, 900, 0.18 + i * 0.012);
      klang(t + 1.0, 70, 0.4, 0.5, 'sine'); zisch(t + 1.0, 0.5, 6000, 3000, 0.35);
    }),
    /* Trauriges Posaunen-„wah wah wah wahhh“ */
    wahwah: sicher(function () {
      var t = ctx.currentTime;
      gleit(t, 311, 294, 0.35, 0.09, 'sawtooth'); gleit(t + 0.4, 294, 277, 0.35, 0.09, 'sawtooth');
      gleit(t + 0.8, 277, 262, 0.35, 0.09, 'sawtooth'); gleit(t + 1.2, 262, 233, 0.9, 0.09, 'sawtooth');
    }),
    emoji: sicher(function (name) { var f = EMOJI_TON[name]; if (f) f(ctx.currentTime); }),
    setze: function (wert) { an = !!wert; },
    istAn: function () { return an; },
    /* Nach dem ersten Klick aufrufen, damit der Browser Ton erlaubt */
    wecken: function () { bereit(); },
    /* Karte gleitet über den Filz. verz = Sekunden bis zum Geräusch */
    karte: sicher(function (verz) { zisch(ctx.currentTime + (verz || 0), 0.13, 5200, 1500, 0.32); }),
    /* Karte wird umgedreht */
    drehen: sicher(function (verz) {
      var t = ctx.currentTime + (verz || 0);
      zisch(t, 0.07, 3000, 6500, 0.22);
      klang(t + 0.05, 190, 0.07, 0.12, 'triangle');
    }),
    klick: sicher(function () { klang(ctx.currentTime, 420, 0.05, 0.18, 'triangle'); zisch(ctx.currentTime, 0.03, 2500, 2000, 0.12); }),
    erhoeht: sicher(function () { var t = ctx.currentTime; klang(t, 523, 0.12, 0.16, 'triangle'); klang(t + 0.08, 784, 0.18, 0.16, 'triangle'); }),
    /* Chips klackern: n = wie viele */
    chips: sicher(function (n, verz) {
      var t = ctx.currentTime + (verz || 0);
      n = Math.max(1, Math.min(n || 3, 6));
      for (var i = 0; i < n; i++) {
        var s = t + i * (0.035 + Math.random() * 0.03);
        klang(s, 2400 + Math.random() * 1400, 0.045, 0.09, 'triangle');
        zisch(s, 0.03, 6000, 4000, 0.12);
      }
    }),
    fold: sicher(function () { zisch(ctx.currentTime, 0.28, 2600, 500, 0.3); }),
    dran: sicher(function () { var t = ctx.currentTime; klang(t, 880, 0.35, 0.1, 'sine'); klang(t, 1760, 0.2, 0.03, 'sine'); }),
    /* Antreiben: drei laute Pieptöne „Du bist dran!“ */
    antreiben: sicher(function () {
      var t = ctx.currentTime;
      for (var i = 0; i < 3; i++) { klang(t + i * 0.16, 1046.5, 0.11, 0.2, 'square'); klang(t + i * 0.16, 1568, 0.09, 0.08, 'triangle'); }
    }),
    falsch: sicher(function () { klang(ctx.currentTime, 150, 0.14, 0.14, 'square'); }),
    stufe: sicher(function () { var t = ctx.currentTime; klang(t, 659, 0.5, 0.14, 'sine'); klang(t + 0.22, 880, 0.7, 0.14, 'sine'); }),
    gewinn: sicher(function () {
      var t = ctx.currentTime, toene = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < toene.length; i++) { klang(t + i * 0.09, toene[i], 0.9, 0.13, 'triangle'); klang(t + i * 0.09, toene[i] * 2, 0.5, 0.035, 'sine'); }
      klang(t + 0.5, 1567.98, 1.4, 0.08, 'sine');
    })
  };

  root.PokerTon = Ton;
})(typeof self !== 'undefined' ? self : this);
