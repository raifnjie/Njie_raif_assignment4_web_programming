"use strict";

// ----- Configuration -----
const ANIMALS = ["Lion", "Elephant", "Giraffe", "Zebra", "Tiger", "Monkey",
                 "Panda", "Penguin", "Koala", "Fox", "Owl", "Rhino"];
const IMAGE_FOLDER = "images/";
const IMAGE_EXT = ".png";                         // change to ".jpg" if your images are JPGs
const TIME_LIMITS = { 8: 120, 10: 150, 12: 180 }; // seconds per pair count
const COLUMNS = { 8: 4, 10: 5, 12: 6 };
const DIFFICULTIES = { 3: "Easy", 5: "Medium", 8: "Hard" };
const POINTS_PER_PAIR = 100;
const TIME_BONUS = 1;        // per full second left
const WRONG_PENALTY = 10;    // per incorrect attempt
const OVERTIME_PENALTY = 1;  // per full second in overtime
const FLIP_BACK_MS = 800;
const LB_KEY = "memoryLeaderboard.v1";
const LB_SIZE = 5;
const PHASE_LABELS = { setup: "Setup", memorize: "Memorize", playing: "Playing", over: "Finished" };

// ----- DOM references -----
const setupForm = document.getElementById("setupForm");
const nameInput = document.getElementById("playerName");
const difficultySelect = document.getElementById("difficulty");
const pairsSelect = document.getElementById("pairs");
const startBtn = document.getElementById("startBtn");
const quitBtn = document.getElementById("quitBtn");
const board = document.getElementById("board");
const phaseEl = document.getElementById("phase");
const timerEl = document.getElementById("timer");
const matchesEl = document.getElementById("matches");
const wrongEl = document.getElementById("wrong");
const statusEl = document.getElementById("status");
const resultPanel = document.getElementById("resultPanel");
const resultText = document.getElementById("resultText");
const breakdownList = document.getElementById("scoreBreakdown");
const lbBody = document.getElementById("leaderboardBody");
const clearLbBtn = document.getElementById("clearLeaderboard");

// ----- Game state (single source of truth) -----
const state = {
  phase: "setup",          // setup -> memorize -> playing -> over
  pairs: 8,
  memorizeSeconds: 3,
  limit: 120,
  player: "Anonymous",
  deck: [],
  first: null,             // first card of the current attempt
  locked: false,           // true while a mismatched pair is showing
  matches: 0,
  wrong: 0,
  startTime: 0,
  overtimeAnnounced: false,
  tickId: null,
  memorizeId: null,
  flipBackId: null
};

// ----- Helpers -----
function shuffle(items) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {        // Fisher–Yates shuffle
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function cleanName(raw) {
  const name = raw.trim().replace(/\s+/g, " ").slice(0, 20);
  return name || "Anonymous";
}

function setStatus(text, type = "") {
  statusEl.textContent = text;
  statusEl.className = "message " + type;
}

function clearTimers() {
  clearInterval(state.tickId);
  clearInterval(state.memorizeId);
  clearTimeout(state.flipBackId);
  state.tickId = state.memorizeId = state.flipBackId = null;
}

function elapsedSeconds() {
  return Math.floor((performance.now() - state.startTime) / 1000);
}

// ----- Board -----
function buildDeck(pairs) {
  const chosen = shuffle(ANIMALS).slice(0, pairs);
  const cards = chosen.flatMap(animal => [
    { animal, matched: false, el: null },
    { animal, matched: false, el: null }
  ]);
  return shuffle(cards);
}

function setFaceUp(card, up) {
  const n = Number(card.el.dataset.index) + 1;
  card.el.classList.toggle("face-up", up);
  let label = `Card ${n}: face down`;
  if (card.matched) label = `Card ${n}: ${card.animal}, matched`;
  else if (up) label = `Card ${n}: ${card.animal}`;
  card.el.setAttribute("aria-label", label);
}

function renderBoard() {
  board.textContent = "";
  board.className = "board cols-" + COLUMNS[state.pairs];

  state.deck.forEach((card, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "card";
    btn.dataset.index = String(i);

    const back = document.createElement("span");
    back.className = "back";
    back.textContent = String(i + 1);              // numbered card backs

    const front = document.createElement("span");
    front.className = "front";
    const img = document.createElement("img");
    img.alt = "";                                   // caption below already names the animal
    img.addEventListener("error", () => {           // missing image: show the name instead
      img.remove();
      front.classList.add("no-image");
    });
    img.src = IMAGE_FOLDER + card.animal.toLowerCase() + IMAGE_EXT;
    const caption = document.createElement("span");
    caption.className = "caption";
    caption.textContent = card.animal;
    front.append(img, caption);

    btn.append(back, front);
    card.el = btn;
    board.append(btn);
    setFaceUp(card, false);
  });
}

function updateDisplay() {
  phaseEl.textContent = PHASE_LABELS[state.phase];
  matchesEl.textContent = `${state.matches} / ${state.phase === "setup" ? 0 : state.pairs}`;
  wrongEl.textContent = String(state.wrong);

  const running = state.phase === "memorize" || state.phase === "playing";
  startBtn.disabled = running;
  quitBtn.disabled = !running;
  [nameInput, difficultySelect, pairsSelect].forEach(el => { el.disabled = running; });
  startBtn.textContent = state.phase === "over" ? "Play Again" : "Start Game";
}

// ----- Game flow -----
function startGame(event) {
  event.preventDefault();
  if (state.phase === "memorize" || state.phase === "playing") return; // block double start

  const pairs = Number(pairsSelect.value);
  const seconds = Number(difficultySelect.value);
  if (!TIME_LIMITS[pairs] || !DIFFICULTIES[seconds]) {
    setStatus("Please choose a valid difficulty and number of pairs.", "error");
    return;
  }

  clearTimers();
  Object.assign(state, {
    pairs,
    memorizeSeconds: seconds,
    limit: TIME_LIMITS[pairs],
    player: cleanName(nameInput.value),
    deck: buildDeck(pairs),
    first: null,
    locked: false,
    matches: 0,
    wrong: 0,
    startTime: 0,
    overtimeAnnounced: false
  });

  resultPanel.hidden = true;
  renderBoard();
  beginMemorize();
}

function beginMemorize() {
  state.phase = "memorize";
  state.deck.forEach(card => setFaceUp(card, true));
  timerEl.textContent = formatTime(state.limit);
  timerEl.classList.remove("overtime");

  let left = state.memorizeSeconds;
  setStatus(`Memorize the cards! They hide in ${left} s.`, "hint");
  updateDisplay();

  state.memorizeId = setInterval(() => {
    left -= 1;
    if (left > 0) {
      setStatus(`Memorize the cards! They hide in ${left} s.`, "hint");
    } else {
      clearInterval(state.memorizeId);
      state.memorizeId = null;
      beginPlay();
    }
  }, 1000);
}

function beginPlay() {
  state.phase = "playing";
  state.deck.forEach(card => setFaceUp(card, false));
  state.startTime = performance.now();
  setStatus(`Go! Find all ${state.pairs} pairs. Click two cards to compare them.`);
  GameSound.play("hint");
  updateDisplay();
  tick();
  state.tickId = setInterval(tick, 250);   // checks often; display uses real elapsed time
}

function tick() {
  const elapsed = elapsedSeconds();
  const remaining = state.limit - elapsed;

  if (remaining > 0) {
    timerEl.textContent = formatTime(remaining);
    timerEl.classList.remove("overtime");
    return;
  }

  const over = elapsed - state.limit;
  timerEl.textContent = `OT +${over}s`;
  timerEl.classList.add("overtime");
  if (!state.overtimeAnnounced) {
    state.overtimeAnnounced = true;
    setStatus("Time's up! Overtime: keep going, but you lose 1 point for every full second until you finish.", "error");
    GameSound.play("warning");
  }
}

function handleBoardClick(event) {
  const btn = event.target.closest(".card");
  if (!btn || state.phase !== "playing" || state.locked) return;

  const card = state.deck[Number(btn.dataset.index)];
  if (!card || card.matched || card === state.first) return;   // ignore matched / same card twice

  setFaceUp(card, true);
  GameSound.play("flip");

  if (!state.first) {
    state.first = card;
    return;
  }

  const a = state.first;
  const b = card;
  state.first = null;

  if (a.animal === b.animal) {
    [a, b].forEach(c => {
      c.matched = true;
      c.el.classList.add("matched");
      c.el.disabled = true;
      setFaceUp(c, true);
    });
    state.matches += 1;
    GameSound.play("match");
    if (state.matches === state.pairs) {
      finishGame();
      return;
    }
    if (!state.overtimeAnnounced) setStatus(`Match! ${a.animal} found.`, "success");
  } else {
    state.wrong += 1;
    state.locked = true;               // block a third click while the mismatch is shown
    GameSound.play("miss");
    if (!state.overtimeAnnounced) setStatus(`No match (−${WRONG_PENALTY} points).`, "error");
    state.flipBackId = setTimeout(() => {
      setFaceUp(a, false);
      setFaceUp(b, false);
      state.locked = false;
      state.flipBackId = null;
    }, FLIP_BACK_MS);
  }
  updateDisplay();
}

function computeScore(elapsed) {
  const timeLeft = Math.max(0, state.limit - elapsed);
  const overtime = Math.max(0, elapsed - state.limit);
  const base = state.pairs * POINTS_PER_PAIR;
  const bonus = timeLeft * TIME_BONUS;
  const wrongPenalty = state.wrong * WRONG_PENALTY;
  const overtimePenalty = overtime * OVERTIME_PENALTY;
  const score = Math.max(0, base + bonus - wrongPenalty - overtimePenalty);
  return { base, bonus, wrongPenalty, overtimePenalty, overtime, score };
}

function finishGame() {
  tick();                                         // freeze the display at the final time
  const elapsed = elapsedSeconds();
  clearTimers();                                  // stop the timer on the last match
  state.phase = "over";

  const result = computeScore(elapsed);
  const entry = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: state.player,
    score: result.score,
    pairs: state.pairs,
    difficulty: DIFFICULTIES[state.memorizeSeconds],
    time: elapsed,
    wrong: state.wrong,
    date: new Date().toISOString()
  };

  const { rank, list } = saveScore(entry);
  renderLeaderboard(list, entry.id);

  resultText.textContent =
    `Well done, ${state.player}! You matched all ${state.pairs} pairs in ${formatTime(elapsed)}. ` +
    (rank ? `You placed #${rank} on the leaderboard.` : "Not in the top 5 this time.");
  breakdownList.textContent = "";
  [
    `Pairs: ${state.pairs} × ${POINTS_PER_PAIR} = +${result.base}`,
    `Time bonus: +${result.bonus}`,
    `Incorrect attempts: ${state.wrong} × ${WRONG_PENALTY} = −${result.wrongPenalty}`,
    `Overtime: ${result.overtime} s × ${OVERTIME_PENALTY} = −${result.overtimePenalty}`,
    `Final score: ${result.score}`
  ].forEach(text => {
    const li = document.createElement("li");
    li.textContent = text;
    breakdownList.append(li);
  });
  resultPanel.hidden = false;

  setStatus(`Game complete! Final score: ${result.score}.`, "success");
  GameSound.play("win");
  updateDisplay();
}

function quitGame() {
  clearTimers();
  state.phase = "setup";
  state.first = null;
  state.locked = false;
  state.matches = 0;
  state.wrong = 0;
  board.textContent = "";
  timerEl.textContent = "--";
  timerEl.classList.remove("overtime");
  setStatus("Game cancelled. Choose settings and press Start Game.");
  updateDisplay();
}

// ----- Leaderboard (localStorage) -----
function isValidEntry(e) {
  return e !== null && typeof e === "object" && typeof e.name === "string" &&
         Number.isFinite(e.score) && Number.isFinite(e.time);
}

function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(LB_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data.filter(isValidEntry) : [];
  } catch (err) {
    return [];                     // corrupted data or storage blocked
  }
}

function sortEntries(list) {
  return list.sort((a, b) =>
    b.score - a.score ||                             // higher score first
    a.time - b.time ||                               // then faster time
    String(a.date).localeCompare(String(b.date))     // then earlier date
  );
}

function saveScore(entry) {
  const list = sortEntries(loadLeaderboard().concat(entry)).slice(0, LB_SIZE);
  try {
    localStorage.setItem(LB_KEY, JSON.stringify(list));
  } catch (err) {
    setStatus("Your browser blocked saving scores, so the leaderboard won't persist.", "error");
  }
  const index = list.findIndex(e => e.id === entry.id);
  return { rank: index === -1 ? 0 : index + 1, list };
}

function renderLeaderboard(list, highlightId = null) {
  lbBody.textContent = "";
  if (!list.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 8;
    td.textContent = "No scores yet. Play a game!";
    tr.append(td);
    lbBody.append(tr);
    return;
  }
  list.forEach((e, i) => {
    const tr = document.createElement("tr");
    if (e.id === highlightId) tr.className = "highlight";
    const date = new Date(e.date);
    const cells = [
      i + 1, e.name, e.score, e.pairs ?? "–", e.difficulty ?? "–",
      formatTime(e.time), e.wrong ?? "–",
      isNaN(date) ? "–" : date.toLocaleDateString()
    ];
    cells.forEach(value => {
      const td = document.createElement("td");
      td.textContent = String(value);              // textContent prevents HTML injection via names
      tr.append(td);
    });
    lbBody.append(tr);
  });
}

function clearLeaderboard() {
  if (!confirm("Clear all leaderboard scores?")) return;
  try { localStorage.removeItem(LB_KEY); } catch (err) { /* ignore */ }
  renderLeaderboard([]);
}

// ----- Event wiring -----
setupForm.addEventListener("submit", startGame);
quitBtn.addEventListener("click", quitGame);
board.addEventListener("click", handleBoardClick);   // one listener for all cards (event delegation)
clearLbBtn.addEventListener("click", clearLeaderboard);
GameSound.bindToggle(document.getElementById("soundToggle"));

renderLeaderboard(loadLeaderboard());
updateDisplay();