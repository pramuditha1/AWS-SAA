/* Practice questions: turns every .quiz block into an interactive multiple-choice question.
 *
 * Source markup (written in tools/chapters/*.html):
 *   <div class="case quiz" id="q-<chapter>-<n>" data-task="2.1">
 *     <h3>...</h3> <p class="stem">...</p>
 *     <div class="opt win|lose"><p class="choice">...</p><p class="why">...</p></div> ...
 *     <div class="q-note">...</div>          (optional, shown after answering)
 *   </div>
 * One .win option = pick one; several = "choose N" with a Check button.
 * Without JavaScript the block stays fully visible with answers marked.
 *
 * Exam pace: the real exam gives 130 minutes for 65 questions, so 2 minutes each.
 * With the timer on, each question counts down from 2:00 once it is on screen and
 * keeps counting past zero, so you see how far over you went.
 */
(function () {
  "use strict";

  var STORE_KEY = "saa-quiz-v1";
  var PACE_KEY = "saa-quiz-pace";
  var PACE_SECONDS = 120;
  var LETTERS = "ABCDEFGH";

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* private mode: keep it for this visit only */ }
  }

  var store = readJSON(STORE_KEY, {}) || {};
  var paceOn = readJSON(PACE_KEY, true) !== false;

  function saveResult(id, ok, secs) {
    store[id] = { ok: ok, t: Date.now() };
    if (secs != null) store[id].s = secs;
    writeJSON(STORE_KEY, store);
  }

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function clock(secs) {
    var s = Math.abs(secs);
    return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }

  var quizzes = [];

  function setup(quiz) {
    var opts = Array.prototype.slice.call(quiz.querySelectorAll(":scope > .opt"));
    if (opts.length < 2) return;
    var need = opts.filter(function (o) { return o.classList.contains("win"); }).length;
    if (!need) return;

    var anchor = quiz.querySelector(":scope > .q-note");
    var result = el("div", "q-result");
    result.setAttribute("aria-live", "polite");
    var actions = el("div", "q-actions");
    var check = el("button", "q-btn q-check", "Check answer");
    var retry = el("button", "q-btn q-retry", "Try again");
    check.type = retry.type = "button";
    if (need > 1) actions.appendChild(check);
    actions.appendChild(retry);
    quiz.insertBefore(result, anchor);
    quiz.insertBefore(actions, anchor);

    var stem = quiz.querySelector(":scope > .stem");
    if (stem && need > 1 && !/\b(choose|select) (two|three|four)\b/i.test(stem.textContent)) {
      stem.appendChild(document.createTextNode(" "));
      stem.appendChild(el("strong", "q-choose", "(Choose " + ["", "", "two", "three", "four"][need] + ".)"));
    }

    var head = quiz.querySelector(".q-head") || quiz.querySelector("h3");
    var timer = el("span", "q-timer");
    timer.setAttribute("aria-label", "Time left for this question");
    if (head) head.appendChild(timer);

    var state = {
      quiz: quiz, opts: opts, need: need, picked: [], done: false,
      result: result, check: check, timer: timer, start: null, spent: null
    };

    opts.forEach(function (opt) {
      opt.setAttribute("role", need > 1 ? "checkbox" : "radio");
      opt.setAttribute("tabindex", "0");
      opt.setAttribute("aria-checked", "false");
      var letter = el("span", "opt-letter");
      letter.setAttribute("aria-hidden", "true");
      opt.insertBefore(letter, opt.firstChild);
      var why = opt.querySelector(".why");
      if (why) {
        var verdict = el("strong", "why-verdict", opt.classList.contains("win") ? "Correct. " : "Wrong. ");
        why.insertBefore(verdict, why.firstChild);
      }
      opt.addEventListener("click", function () { choose(state, opt); });
      opt.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(state, opt); }
      });
    });
    check.addEventListener("click", function () { reveal(state); });
    retry.addEventListener("click", function () {
      reset(state);
      state.opts[0].focus();
      if (onScreen(quiz)) startTimer(state);
    });

    quiz.setAttribute("role", "group");
    quiz.classList.add("quiz-ready");
    reset(state);
    showLast(state);
    quizzes.push(state);
  }

  function showLast(state) {
    var head = state.quiz.querySelector(".q-head") || state.quiz.querySelector("h3");
    if (!head) return;
    var old = head.querySelector(".q-last");
    if (old) old.remove();
    var rec = store[state.quiz.id];
    if (!rec) return;
    var text = rec.ok ? "Last try: right" : "Last try: missed";
    if (rec.s != null) text += " in " + clock(rec.s);
    var chip = el("span", "q-last " + (rec.ok ? "ok" : "miss"), text);
    head.insertBefore(chip, state.timer);
  }

  /* ---------- exam-pace timer ---------- */

  function onScreen(node) {
    var r = node.getBoundingClientRect();
    var h = window.innerHeight || document.documentElement.clientHeight;
    return !node.hidden && r.top < h * 0.75 && r.bottom > h * 0.25;
  }

  function startTimer(state) {
    if (!paceOn || state.done || state.start !== null || state.quiz.hidden) return;
    state.start = Date.now();
    paintTimer(state);
  }

  function elapsed(state) {
    return state.start === null ? 0 : Math.round((Date.now() - state.start) / 1000);
  }

  function paintTimer(state) {
    var t = state.timer;
    if (!paceOn) { t.hidden = true; return; }
    t.hidden = false;
    var used = state.done ? state.spent : elapsed(state);
    if (state.start === null && !state.done) {
      t.textContent = "⏱ 2:00";
      t.className = "q-timer idle";
      return;
    }
    if (used == null) { t.hidden = true; return; }
    var left = PACE_SECONDS - used;
    if (state.done) {
      t.textContent = "⏱ " + clock(used) + (left < 0 ? " (" + clock(left) + " over)" : "");
      t.className = "q-timer final " + (left < 0 ? "over" : "ok");
    } else {
      t.textContent = left >= 0 ? "⏱ " + clock(left) : "⏱ +" + clock(left) + " over";
      t.className = "q-timer " + (left < 0 ? "over" : left <= 30 ? "warn" : "run");
    }
  }

  function tick() {
    quizzes.forEach(function (s) {
      if (s.start !== null && !s.done) paintTimer(s);
    });
  }

  function watchVisibility() {
    if (!("IntersectionObserver" in window)) {
      quizzes.forEach(startTimer);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      var h = window.innerHeight || document.documentElement.clientHeight;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        // Half the question visible, or (for tall questions on phones) most of the screen.
        if (entry.intersectionRatio < 0.5 && entry.intersectionRect.height < h * 0.6) return;
        var s = quizzes.filter(function (q) { return q.quiz === entry.target; })[0];
        if (s) startTimer(s);
      });
    }, { threshold: [0, 0.1, 0.25, 0.5, 0.75] });
    quizzes.forEach(function (s) { io.observe(s.quiz); });
    setInterval(tick, 1000);
  }

  function setPace(on) {
    paceOn = on;
    writeJSON(PACE_KEY, on);
    quizzes.forEach(function (s) {
      if (!on && !s.done) s.start = null;
      if (on && !s.done && onScreen(s.quiz)) startTimer(s);
      paintTimer(s);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".q-pace"), function (b) {
      b.textContent = on ? "⏱ 2-minute timer: on" : "⏱ 2-minute timer: off";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function paceButton() {
    var b = el("button", "q-btn q-pace");
    b.type = "button";
    b.title = "The exam gives 130 minutes for 65 questions: about 2 minutes each.";
    b.addEventListener("click", function () { setPace(!paceOn); });
    return b;
  }

  /* ---------- answering ---------- */

  function reset(state) {
    state.done = false;
    state.picked = [];
    state.start = null;
    state.spent = null;
    state.quiz.classList.remove("answered", "got-it", "missed-it");
    var anchor = state.quiz.querySelector(":scope > .q-result");
    shuffle(state.opts.slice()).forEach(function (opt, i) {
      opt.classList.remove("picked", "is-right", "is-wrong");
      opt.setAttribute("aria-checked", "false");
      opt.setAttribute("tabindex", "0");
      opt.querySelector(".opt-letter").textContent = LETTERS[i];
      state.quiz.insertBefore(opt, anchor);
    });
    state.opts.sort(function (a, b) {
      return a.querySelector(".opt-letter").textContent < b.querySelector(".opt-letter").textContent ? -1 : 1;
    });
    state.result.textContent = "";
    state.result.className = "q-result";
    state.check.disabled = true;
    paintTimer(state);
    updateScore();
  }

  function choose(state, opt) {
    if (state.done) return;
    startTimer(state);
    if (state.need === 1) {
      state.picked = [opt];
      reveal(state);
      return;
    }
    var at = state.picked.indexOf(opt);
    if (at >= 0) state.picked.splice(at, 1);
    else if (state.picked.length < state.need) state.picked.push(opt);
    state.opts.forEach(function (o) {
      var on = state.picked.indexOf(o) >= 0;
      o.classList.toggle("picked", on);
      o.setAttribute("aria-checked", on ? "true" : "false");
    });
    state.check.disabled = state.picked.length !== state.need;
  }

  function reveal(state) {
    if (state.done || state.picked.length !== state.need) return;
    state.spent = paceOn && state.start !== null ? elapsed(state) : null;
    state.done = true;
    var ok = state.picked.every(function (o) { return o.classList.contains("win"); });
    var right = [];
    state.opts.forEach(function (o) {
      var win = o.classList.contains("win");
      var picked = state.picked.indexOf(o) >= 0;
      o.classList.toggle("picked", picked);
      o.setAttribute("aria-checked", picked ? "true" : "false");
      if (win) { o.classList.add("is-right"); right.push(o.querySelector(".opt-letter").textContent); }
      else if (picked) o.classList.add("is-wrong");
      o.setAttribute("tabindex", "-1");
    });
    state.quiz.classList.add("answered", ok ? "got-it" : "missed-it");
    state.result.className = "q-result " + (ok ? "ok" : "miss");
    var text = ok
      ? "Correct. Each option now shows why it’s right or wrong."
      : "Not quite. The answer is " + right.join(" and ") + ". Each option now shows why it’s right or wrong.";
    if (state.spent !== null) {
      text += state.spent <= PACE_SECONDS
        ? " Answered in " + clock(state.spent) + ", within exam pace."
        : " Answered in " + clock(state.spent) + ", " + clock(state.spent - PACE_SECONDS) + " over exam pace.";
    }
    state.result.textContent = text;
    state.check.disabled = true;
    saveResult(state.quiz.id, ok, state.spent);
    paintTimer(state);
    showLast(state);
    updateScore();
  }

  /* ---------- score line ---------- */

  var scoreBox = null;
  function updateScore() {
    if (!scoreBox) return;
    var visible = quizzes.filter(function (s) { return !s.quiz.hidden; });
    var answered = visible.filter(function (s) { return s.done; });
    var right = answered.filter(function (s) { return s.quiz.classList.contains("got-it"); });
    var timed = answered.filter(function (s) { return s.spent !== null; });
    var text = answered.length
      ? "This visit: " + right.length + " of " + answered.length + " right · " + (visible.length - answered.length) + " left"
      : visible.length + " question" + (visible.length === 1 ? "" : "s") + " · pick an answer to start";
    if (timed.length) {
      var avg = Math.round(timed.reduce(function (a, s) { return a + s.spent; }, 0) / timed.length);
      text += " · average " + clock(avg) + " per question";
    }
    scoreBox.querySelector(".score-text").textContent = text;
  }

  function buildScore() {
    var host = document.getElementById("quiz-score");
    if (!host) {
      var last = quizzes[quizzes.length - 1].quiz;
      host = el("div", "quiz-score");
      host.id = "quiz-score";
      last.parentNode.insertBefore(host, last.nextSibling);
    }
    host.innerHTML = "";
    host.appendChild(el("span", "score-text"));
    var again = el("button", "q-btn", "Reset all");
    again.type = "button";
    again.addEventListener("click", function () {
      quizzes.forEach(function (s) { if (!s.quiz.hidden) reset(s); });
      quizzes.forEach(function (s) { if (onScreen(s.quiz)) startTimer(s); });
    });
    host.appendChild(again);
    scoreBox = host;
    updateScore();
  }

  function placePaceToggle() {
    var bar = document.querySelector("#practice-filters .filters-row");
    var intro = document.querySelector(".quiz-intro");
    if (bar) bar.appendChild(paceButton());
    else if (intro) {
      var row = el("div", "q-pace-row");
      row.appendChild(paceButton());
      intro.parentNode.insertBefore(row, intro.nextSibling);
    }
    setPace(paceOn);
  }

  /* ---------- practice page filters ---------- */

  function practiceFilters() {
    var bar = document.getElementById("practice-filters");
    if (!bar) return;
    var domain = bar.querySelector("[name=domain]");
    var chapter = bar.querySelector("[name=chapter]");
    var status = bar.querySelector("[name=status]");
    var count = document.getElementById("practice-count");
    var list = document.getElementById("practice-list");

    var params = new URLSearchParams(location.search);
    if (params.get("domain")) domain.value = params.get("domain");
    if (params.get("task")) domain.value = params.get("task");
    if (params.get("chapter")) chapter.value = params.get("chapter");

    function apply() {
      var shown = 0;
      quizzes.forEach(function (s) {
        var q = s.quiz;
        var task = q.getAttribute("data-task") || "";
        var rec = store[q.id];
        var d = domain.value;
        var okDomain = d === "all" || (d.indexOf(".") > 0 ? task === d : task.charAt(0) === d);
        var okChapter = chapter.value === "all" || q.getAttribute("data-chapter") === chapter.value;
        var okStatus = status.value === "all" ||
          (status.value === "new" && !rec) ||
          (status.value === "missed" && rec && !rec.ok) ||
          (status.value === "slow" && rec && rec.s != null && rec.s > PACE_SECONDS);
        q.hidden = !(okDomain && okChapter && okStatus);
        if (!q.hidden) shown++;
      });
      count.textContent = shown + " of " + quizzes.length + " questions";
      var empty = document.getElementById("practice-empty");
      if (empty) empty.hidden = shown > 0;
      updateScore();
    }
    [domain, chapter, status].forEach(function (s) { s.addEventListener("change", apply); });
    var mix = document.getElementById("practice-shuffle");
    if (mix) mix.addEventListener("click", function () {
      shuffle(quizzes.slice()).forEach(function (s) { list.appendChild(s.quiz); });
    });
    apply();
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll(".quiz"), setup);
    if (!quizzes.length) return;
    buildScore();
    practiceFilters();
    placePaceToggle();
    watchVisibility();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
