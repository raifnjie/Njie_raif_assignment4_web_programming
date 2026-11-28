"use strict";

// ----- Settings -----
const MIN = 1;
const MAX = 100;
const MAX_GUESSES = 10;

// ----- DOM references -----
const form = document.getElementById("guessForm");
const input = document.getElementById("guessInput");
const messageEl = document.getElementById("message");
const guessesLeftEl = document.getElementById("guessesLeft");
const winsEl = document.getElementById("wins");
const roundsEl = document.getElementById("rounds");
const historyEl = document.getElementById("history");
const clockEl = document.getElementById("clock");
const newRoundBtn = document.getElementById("newRoundBtn");

// ----- Game state -----
let secret = 0;
let guessesLeft = MAX_GUESSES;
let history = [];
let wins = 0;
let rounds = 0;   // number of completed rounds (won, lost, or given up)

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function startRound() {
  secret = randomInt(MIN, MAX);
  guessesLeft = MAX_GUESSES;
  history = [];
  updateStats();
}

function updateStats() {
  guessesLeftEl.textContent = String(guessesLeft);
  winsEl.textContent = String(wins);
  roundsEl.textContent = String(rounds);
  historyEl.textContent = history.length ? history.join(", ") : "none yet";
}

function showMessage(text, type = "") {
  messageEl.textContent = text;
  messageEl.className = "message " + type;
}

// Returns { ok: true, value } or { ok: false, error }. Invalid input never uses a guess.
function validateGuess(raw) {
  const text = raw.trim();
  if (text === "") {
    return { ok: false, error: "Please enter a number before guessing. (No guess used.)" };
  }
  if (!/^[+-]?\d+$/.test(text)) {
    return { ok: false, error: `"${text}" is not a whole number. Enter a whole number from ${MIN} to ${MAX}. (No guess used.)` };
  }
  const value = Number(text);
  if (value < MIN || value > MAX) {
    return { ok: false, error: `${value} is out of range. Enter a number from ${MIN} to ${MAX}. (No guess used.)` };
  }
  return { ok: true, value };
}

function handleGuess(event) {
  event.preventDefault();               // stop the form from reloading the page
  const result = validateGuess(input.value);

  if (!result.ok) {
    showMessage(result.error, "error");
    GameSound.play("error");
    input.select();
    return;
  }

  const guess = result.value;
  const repeated = history.includes(guess);
  guessesLeft -= 1;                     // every valid guess counts, including repeats
  history.push(guess);
  const repeatNote = repeated ? " You already tried that number, and it still counts." : "";

  if (guess === secret) {
    wins += 1;
    rounds += 1;
    const used = MAX_GUESSES - guessesLeft;
    showMessage(`Correct! ${secret} was the number (${used} guess${used === 1 ? "" : "es"}). New round started with a new secret number.`, "success");
    GameSound.play("win");
    startRound();
  } else if (guessesLeft === 0) {
    rounds += 1;
    showMessage(`Out of guesses! The secret number was ${secret}. New round started with a new secret number.`, "error");
    GameSound.play("lose");
    startRound();
  } else {
    const direction = guess > secret ? "too high" : "too low";
    showMessage(`${guess} is ${direction}. ${guessesLeft} guess${guessesLeft === 1 ? "" : "es"} left.${repeatNote}`, "hint");
    GameSound.play("hint");
    updateStats();
  }

  input.value = "";
  input.focus();
}

function giveUp() {
  rounds += 1;
  showMessage(`Round ended. The secret number was ${secret}. New round started with a new secret number.`, "");
  GameSound.play("lose");
  startRound();
  input.value = "";
  input.focus();
}

// ----- Clock -----
function pad(n) { return String(n).padStart(2, "0"); }
function updateClock() {
  const now = new Date();
  clockEl.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

// ----- Event wiring -----
form.addEventListener("submit", handleGuess);
newRoundBtn.addEventListener("click", giveUp);
GameSound.bindToggle(document.getElementById("soundToggle"));

updateClock();
setInterval(updateClock, 1000);
startRound();
input.focus();