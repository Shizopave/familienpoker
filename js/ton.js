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

  var Ton = {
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
