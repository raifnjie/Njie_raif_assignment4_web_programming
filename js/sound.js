"use strict";

// Shared sound effects built with the Web Audio API (no audio files needed).
// The on/off preference is saved in localStorage so it carries between pages.
const GameSound = (() => {
  const KEY = "gameSoundOn";
  let enabled = true;
  let ctx = null;

  try { enabled = localStorage.getItem(KEY) !== "off"; } catch (err) { /* storage blocked: default on */ }

  function getContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;            // very old browser: silently skip sound
    if (!ctx) ctx = new AudioCtx();        // created on first user action (autoplay rules)
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, delay, duration, type = "sine", volume = 0.15) {
    const c = ctx;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const t = c.currentTime + delay;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  const sounds = {
    hint:    () => tone(440, 0, 0.15, "triangle"),
    error:   () => tone(160, 0, 0.25, "square", 0.08),
    flip:    () => tone(700, 0, 0.06, "triangle", 0.1),
    match:   () => { tone(660, 0, 0.12); tone(880, 0.1, 0.15); },
    miss:    () => { tone(300, 0, 0.12, "sawtooth", 0.06); tone(220, 0.12, 0.18, "sawtooth", 0.06); },
    warning: () => { tone(880, 0, 0.15, "square", 0.08); tone(880, 0.25, 0.15, "square", 0.08); },
    win:     () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.18, "triangle")),
    lose:    () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.18, 0.25, "sawtooth", 0.07))
  };

  function play(name) {
    if (!enabled || !sounds[name]) return;
    if (!getContext()) return;
    sounds[name]();
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch (err) { /* ignore */ }
  }

  function bindToggle(button) {
    const render = () => {
      button.textContent = "Sound: " + (enabled ? "On" : "Off");
      button.setAttribute("aria-pressed", String(enabled));
    };
    render();
    button.addEventListener("click", () => {
      setEnabled(!enabled);
      render();
      play("hint");
    });
  }

  return { play, bindToggle, isEnabled: () => enabled };
})();