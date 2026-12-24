/* 코드 법정 화면 — 판정은 core.js(CourtCore)에 맡기고, 여기서는 보여 주기만 한다 */
(function () {
  "use strict";
  const Core = window.CourtCore;
  const Fx = window.CourtFx;
  const Sound = Fx.Sound;
  const Music = Fx.Music;
  const HL = window.CourtHighlight;
  const $ = id => document.getElementById(id);
  const REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DEV = location.hash === "#dev";   // #dev면 개발용(test) 팩도 보인다

  let packs = [];        // packs/index.json 목록
  let pack = null;       // 지금 연 팩
  let C = null;          // 지금 사건
  let S = null;          // 지금 사건의 진행 상태
  let P = {};            // 지금 사건의 등장인물
  let screen = "home";
  let lang = null;       // 홈에서 고른 언어 탭
  const LANG_KEY = "court:lang";
  const FEEDBACK_URL = "https://forms.gle/Ym5zNLmMVWrHjkL76";   // 의견 남기기 (구글 폼, 익명)
  // 익명 이벤트 수 세기 (GoatCounter). 스크립트가 막혀 있거나 아직 안 왔으면 아무 일도 안 한다
  function track(path, title) {
    try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path, title, event: true }); } catch (e) {}
  }
  // 사건 안에서 어디까지 갔는지(증언·선택·조합 도착, 틀림, 신뢰도 바닥)를 단계 번호로 센다.
  // 같은 탭에서 같은 단계는 한 번만 보낸다 → "시작은 많은데 해결은 적다"가 어느 장면 때문인지 보인다
  const sentSteps = new Set();
  function trackStep(what, label) {
    if (!pack || !C || !S) return;
    const p = `${what}/${pack.id}/${C.id}/${S.i}`;
    if (sentSteps.has(p)) return;
    sentSteps.add(p);
    track(p, `${label}: ${pack.title} · ${C.title} · 단계 ${S.i}`);
  }
  const COACH_KEY = "court:coached";   // 증언에서 한 번 이기면 조작 안내를 그만 보여 준다
  const langOf = p => p.test ? "개발용" : (p.language || "기타");

  /* ---------- 저장 (기기 안에만) ---------- */
  function store(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  function fetchKey(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
  const progKey = (p, c) => `court:${p.id}:${c.id}`;
  const solvedKey = p => `court:${p.id}:solved`;
  function save() { if (pack && C) store(progKey(pack, C), S); }

  /* ---------- 글자 다루기 ---------- */
  function esc(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  // 대사 꾸밈은 <b>와 <code>만 살린다. 나머지 태그는 글자 그대로 보인다
  function rich(s) { return esc(s).replace(/&lt;(\/?)(b|code)&gt;/g, "<$1$2>"); }
  // 피셔-예이츠 섞기 (새 배열을 돌려준다)
  function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* ---------- 홈: 코스(팩) 목록 ---------- */
  function showHome() {
    screen = "home"; pack = null; C = null;
    document.body.classList.remove("boss-mode");
    Music.mood("court");
    showMenuChrome("코드 법정", "코드 법정", false);
    $("lead").textContent = "증언에서 모순을 찾아 증거를 제시하세요. 코드가 정말 그렇게 동작하는지, 반례와 실행 결과로 반박하는 재판이에요.";
    const visible = packs.filter(p => DEV || !p.test);
    const langs = [...new Set(visible.map(langOf))];
    if (!langs.includes(lang)) lang = fetchKey(LANG_KEY);
    if (!langs.includes(lang)) lang = langs[0];
    drawTabs(visible, langs);
    drawCourses(visible);
  }

  /* 언어 탭: 고른 언어는 기기에 기억해 둔다 */
  function drawTabs(visible, langs) {
    const tabs = $("tabs"); tabs.innerHTML = ""; tabs.hidden = !langs.length;
    langs.forEach((name, k) => {
      const list = visible.filter(p => langOf(p) === name);
      const open = list.filter(p => !p.soon).length;
      const b = document.createElement("button");
      b.className = "tab"; b.type = "button"; b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(name === lang));
      b.setAttribute("aria-controls", "cases");
      b.tabIndex = name === lang ? 0 : -1;
      b.innerHTML = `${esc(name)}<small>${open ? `챕터 ${open}개` : "준비 중"}</small>`;
      const pick = () => { lang = name; store(LANG_KEY, name); drawTabs(visible, langs); drawCourses(visible); tabs.children[k].focus(); };
      b.addEventListener("click", pick);
      b.addEventListener("keydown", e => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (d) { e.preventDefault(); tabs.children[(k + d + langs.length) % langs.length].click(); }
      });
      tabs.appendChild(b);
    });
  }

  function drawCourses(visible) {
    const box = $("cases"); box.innerHTML = "";
    box.setAttribute("role", "tabpanel");
    // 챕터는 배우는 순서다. 번호순으로 놓고, 번호와 주제를 배지로 크게 보여 준다
    visible.filter(p => langOf(p) === lang)
      .sort((a, b) => (a.chapter || 99) - (b.chapter || 99))
      .forEach(p => {
        const solved = Object.keys(fetchKey(`court:${p.id}:solved`) || {}).length;
        box.appendChild(card({
          ep: p.test ? "개발용 팩" : (p.language || "코스"), title: p.title, blurb: p.blurb || "",
          chapter: p.chapter ? [p.chapter, p.topic] : null,
          state: p.soon ? ["", "준비 중"] : solved ? ["going", `${solved}개 해결`] : ["", "열기"], soon: p.soon,
          on: () => openPack(p)
        }));
      });
    if (!box.children.length) box.innerHTML = `<p class="note">아직 열린 코스가 없어요.</p>`;
  }

  async function openPack(entry) {
    try {
      // no-cache: 캐시가 있어도 서버에 바뀌었는지 먼저 물어본다 (안 바뀌었으면 304로 빠르게 끝남)
      const res = await fetch(entry.file, { cache: "no-cache" });
      if (!res.ok) throw new Error(res.status);
      pack = await res.json();
      showPack();
    } catch (e) {
      $("cases").innerHTML = `<p class="note">코스를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>`;
    }
  }

  /* ---------- 팩: 사건 목록 ---------- */
  function showPack() {
    screen = "pack"; C = null;
    document.body.classList.remove("boss-mode");
    Music.mood("court");
    showMenuChrome(pack.title, pack.title, true);
    $("tabs").hidden = true; $("cases").removeAttribute("role");
    $("lead").textContent = pack.lead || "증언에서 모순을 찾아 증거를 제시하세요.";
    const solved = fetchKey(solvedKey(pack)) || {};
    const box = $("cases"); box.innerHTML = "";
    pack.cases.forEach(c => {
      const prog = !c.soon && fetchKey(progKey(pack, c));
      const state = c.soon ? ["", "준비 중"] : solved[c.id] ? ["done", "해결"] : prog && prog.i > 0 ? ["going", "진행 중"] : ["", "새 사건"];
      box.appendChild(card({ ep: c.ep, title: c.title, blurb: c.blurb, state, soon: c.soon, boss: c.boss, on: () => openCase(c) }));
    });
  }

  function card({ ep, title, blurb, state, soon, boss, chapter, on }) {
    const b = document.createElement("button");
    b.className = "case" + (soon ? " soon" : "") + (boss ? " boss" : "");
    b.disabled = !!soon;
    const chap = chapter ? `<span class="chap">${esc(chapter[0])}챕터${chapter[1] ? `<small>${esc(chapter[1])}</small>` : ""}</span>` : `<span class="ep">${esc(ep)}</span>`;
    b.innerHTML = `<div class="row">${chap}<span class="state ${state[0]}">${esc(state[1])}</span></div><h2>${esc(title)}</h2><p>${esc(blurb)}</p>`;
    if (!soon) b.addEventListener("click", () => { Sound.click(); on(); });
    return b;
  }

  function showMenuChrome(ep, title, back) {
    $("menu").hidden = false; $("stage").hidden = true;
    $("hearts").hidden = true; $("trustLabel").hidden = true; $("homeBtn").hidden = true;
    $("backBtn").hidden = !back;
    $("ep").textContent = ep; $("caseTitle").textContent = title;
  }

  /* ---------- 사건 ---------- */
  function openCase(c) {
    C = c; P = Core.characters(pack, c); Fx.preload(P);
    S = Core.restore(c, fetchKey(progKey(pack, c)));
    screen = "case";
    document.body.classList.toggle("boss-mode", !!c.boss);
    $("menu").hidden = true; $("stage").hidden = false;
    $("hearts").hidden = false; $("trustLabel").hidden = false; $("homeBtn").hidden = false;
    $("ep").textContent = c.ep; $("caseTitle").textContent = c.title;
    lastSpeaker = null;
    Sound.gavel(c.boss ? 3 : 1);
    track(`start/${pack.id}/${c.id}`, `사건 시작: ${pack.title} · ${c.title}`);
    render();
  }

  function hearts() {
    $("hearts").innerHTML = Array.from({ length: Core.maxTrust(C) }, (_, k) => `<i class="${k < S.trust ? "" : "lost"}"></i>`).join("");
  }
  /* 말하는 사람: 그림(없으면 실루엣) + 대화창의 이름. 사람이 바뀔 때만 등장 연출을 한다 */
  let lastSpeaker = null, pitch = 260;
  function setSpeaker(key, mood) {
    const [face, name] = P[key] || ["❔", key];
    const base = key.replace(/Sweat$/, "");
    $("portrait").innerHTML = Fx.portrait(key, name, face, mood);
    const fig = $("portrait").firstElementChild;
    // 그림을 못 받으면(오프라인 등) 예전 실루엣으로 대신한다
    fig.addEventListener("error", () => { if (fig.isConnected) $("portrait").innerHTML = Fx.silhouette(key, name, face); });
    if (base !== lastSpeaker) fig.classList.add("enter");
    lastSpeaker = base;
    pitch = Fx.voice(key);
    const w = $("who");
    w.textContent = name;
    w.className = "who" + (key === "me" ? " me" : key === "judge" ? " judge" : "");
  }

  /* 대사는 한 글자씩 찍힌다. 대화창이나 '다음'을 누르면 바로 끝까지 보여 준다 */
  let typing = null;
  function typeIn(el) {
    if (typing) typing.finish();
    if (REDUCED) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; let n;
    while ((n = walker.nextNode())) { nodes.push([n, n.data]); n.data = ""; }
    let ni = 0, ci = 0, count = 0;
    const box = $("box");
    box.classList.add("typing");
    const finish = () => {
      nodes.forEach(([node, full]) => { node.data = full; });
      clearInterval(timer); typing = null; box.classList.remove("typing");
    };
    const timer = setInterval(() => {
      for (let k = 0; k < 2; k++) {
        if (ni >= nodes.length) { finish(); return; }
        const [node, full] = nodes[ni];
        const ch = full[ci];
        node.data = full.slice(0, ++ci);
        if (ci >= full.length) { ni++; ci = 0; }
        if (ch && ch.trim() && count++ % 3 === 0) Sound.blip(pitch);
      }
    }, 26);
    typing = { finish };
  }
  function setText(t, testimony) {
    $("text").innerHTML = rich(t);
    $("box").classList.toggle("testimony", !!testimony);
    typeIn($("text"));
  }
  function setTag(t) { $("tagline").innerHTML = t ? `<span class="tag">${esc(t)}</span>` : ""; }

  let primaryAction = null;
  function actions(list) {
    const a = $("actions"); a.innerHTML = ""; primaryAction = null;
    list.forEach(b => {
      if (b === "|") { const s = document.createElement("span"); s.className = "spacer"; a.appendChild(s); return; }
      const el = document.createElement("button");
      el.className = "btn " + (b.cls || ""); el.textContent = b.label; el.disabled = !!b.disabled;
      if (b.news) { const n = document.createElement("span"); n.className = "newcount"; n.textContent = `새 증거 ${b.news}`; el.appendChild(n); }
      // 대사가 아직 찍히는 중이면 '다음'은 먼저 대사를 끝까지 보여 준다
      el.addEventListener("click", e => {
        if (typing && b.cls === "primary") { typing.finish(); return; }
        if (typing) typing.finish();
        if (b.cls !== "present") Sound.click();
        b.on(e);
      });
      a.appendChild(el);
      if (b.cls === "primary" && !b.disabled) primaryAction = b.on;
    });
  }
  function restart(el) { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; }
  function quake() { if (REDUCED) return; const w = $("wrap"); w.classList.remove("quake"); void w.offsetWidth; w.classList.add("quake"); }
  let shoutTimer = null;
  function shout(text, hold) {
    const s = $("shout"); $("shoutText").textContent = text; s.classList.toggle("hold", !!hold);
    const flying = s.classList.contains("evonly");
    s.classList.remove("evonly");
    if (!flying) $("evFly").hidden = true;
    s.hidden = false;
    s.querySelectorAll(".flash, .lines, #shoutText").forEach(restart);
    if (hold) Sound.hold(); else { Sound.objection(); quake(); }
    Music.duck(1.6);
    clearTimeout(shoutTimer);
    shoutTimer = setTimeout(() => { s.hidden = true; $("evFly").hidden = true; }, 900);
  }
  // 증거 카드가 아래에서 날아오른 뒤 then()을 부른다
  function flyEvidence(e, then) {
    const s = $("shout"), f = $("evFly");
    clearTimeout(shoutTimer);
    s.classList.add("evonly");
    f.textContent = `${e.ic} ${e.name}`;
    f.hidden = false; s.hidden = false; restart(f);
    Sound.whoosh();
    setTimeout(then, REDUCED ? 0 : 520);
  }
  function shake() { const p = $("portrait"); p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); }

  /* 대사 내용에 맞는 표정. won: 증언을 깼거나 옳은 답을 고른 뒤의 대사 */
  function moodOf(who, t, won) {
    if (who === "me") return won ? "win" : "";
    if (who === "judge") return won === "cross" && !/자백/.test(t) ? "shock" : "";
    if (/으아+악/.test(t)) return "defeat";
    return won ? "sweat" : "";
  }
  function playLines(lines, done, won) {
    let k = 0;
    const step = () => {
      if (k >= lines.length) { done(); return; }
      const [who, t] = lines[k++];
      setSpeaker(who, moodOf(who, t, won)); setText(t); setTag("");
      if (who.endsWith("Sweat")) shake();
      actions(["|", { label: "다음 ▶", cls: "primary", on: step }]);
    };
    step();
  }

  function next() { Core.next(C, S); save(); render(); }
  function recordBtn() { return { label: "법정 기록", news: S.fresh.length, on: () => openSheet("view") }; }
  /* 방금 받은 증거를 대화창 아래에 카드로 보여 준다. 누르면 법정 기록에서 바로 그 증거가 열린다 */
  function showGained(ids) {
    const area = $("choiceArea"); area.className = "gained"; area.innerHTML = "";
    ids.forEach((id, k) => {
      const e = C.evidence[id], b = document.createElement("button");
      b.className = "gain-card"; b.style.animationDelay = `${k * 90}ms`;
      b.innerHTML = `<span class="newtag">NEW</span><span class="k">${esc(e.ic)} ${esc(e.k)}</span><strong>${esc(e.name)}</strong>`;
      b.addEventListener("click", () => { if (typing) typing.finish(); Sound.click(); openSheet("view", id); });
      area.appendChild(b);
    });
  }

  function render() {
    hearts();
    $("choiceArea").innerHTML = "";
    if (S.trust <= 0) return gameOver();
    const st = Core.enter(C, S);
    const k = Core.kind(st);
    if (k === "gain") { save(); Sound.gain(); }
    if (k === "cross") trackStep("reach", "증언 도착");
    else if (k === "choice") trackStep("reach", "선택 도착");
    else if (k === "combine") trackStep("reach", "조합 도착");
    // 증언 장면은 renderCross가 'cross'로, 판결은 음악을 멈춘다. 나머지는 대화 음악
    if (k === "verdict") Music.mood("rest"); else if (k !== "cross") Music.mood("court");

    if (k === "say") {
      setSpeaker(st.say); setText(st.t); setTag("");
      actions([recordBtn(), "|", { label: "다음 ▶", cls: "primary", on: next }]);
    } else if (k === "gain") {
      setSpeaker("me"); setText(st.t); setTag("");
      showGained(st.gain);
      actions([recordBtn(), "|", { label: "다음 ▶", cls: "primary", on: next }]);
    } else if (k === "cross") {
      renderCross(st);
    } else if (k === "combine") {
      setSpeaker("me", "think"); setText(st.t); setTag("");
      actions(["|", { label: "법정 기록 열고 조합하기", cls: "primary", on: () => openSheet("combine") }]);
    } else if (k === "choice") {
      setSpeaker(st.choice); setText(st.t); setTag("");
      actions([recordBtn()]);
      const area = $("choiceArea"); area.className = "choices";
      // 정답 위치로 찍지 못하게 그릴 때마다 순서를 섞는다. 판정은 원래 번호(idx)로 한다
      shuffled(st.options.map((o, idx) => ({ o, idx }))).forEach(({ o, idx }) => {
        const b = document.createElement("button"); b.className = "choice" + (o.code ? " code" : "");
        if (o.code) b.innerHTML = HL.highlight(o.t, pack.language); else b.textContent = o.t;
        b.addEventListener("click", () => {
          const r = Core.choose(C, S, idx);
          if (r.ok) { area.innerHTML = ""; shout("이의 있음!"); setTimeout(() => playLines(r.lines, next, "choice"), 650); }
          else penalty(r.fb, r.gameOver);
        });
        area.appendChild(b);
      });
    } else if (k === "verdict") {
      renderVerdict();
    }
  }

  function renderCross(st) {
    const ln = st.lines[S.line];
    Music.mood("cross");
    setSpeaker(st.who);
    setTag(`${st.title} · ${S.line + 1}/${st.lines.length}`);
    setText(ln.t, true);
    // 처음 하는 사람은 버튼 네 개만 보고는 무엇을 할지 모른다 → 증언에서 한 번 이길 때까지 조작 안내
    const area = $("choiceArea");
    if (!fetchKey(COACH_KEY)) {
      area.className = "";
      area.innerHTML = `<p class="coach"><b>증언 읽는 법</b> ◀ ▶로 증언을 한 줄씩 넘겨 읽어요. 궁금한 줄은 <b>추궁하기</b>로 더 캐물을 수 있어요 (감점 없음). 사실과 다른 줄을 찾았으면, 그 줄을 띄운 채로 <b>증거 제시</b>를 눌러 모순되는 증거를 내밀어요. 틀린 증거를 내면 신뢰도가 하나 줄어요.</p>`;
    } else area.innerHTML = "";
    actions([
      { label: "◀", disabled: S.line === 0, on: () => { Core.moveLine(C, S, -1); save(); renderCross(st); } },
      { label: "추궁하기", on: () => playLines(ln.press, () => renderCross(st)) },
      { label: "증거 제시", cls: "present", news: S.fresh.length, on: () => openSheet("present") },
      { label: "▶", on: () => { Core.moveLine(C, S, +1); save(); renderCross(st); } },
    ]);
  }

  function penalty(msg, gameOverNow) {
    trackStep("miss", "틀림");
    save(); hearts(); shake(); quake(); Sound.wrong(); Music.duck(1.2);
    setSpeaker("judge"); setTag("");
    setText((msg ? msg + "\n" : "") + (S.trust > 0 ? `<b>재판장 신뢰도 −1</b> (남은 신뢰도 ${S.trust})` : ""));
    $("choiceArea").innerHTML = "";
    if (gameOverNow || S.trust <= 0) { actions(["|", { label: "다음 ▶", cls: "primary", on: gameOver }]); return; }
    actions(["|", { label: "다시 생각하기", cls: "primary", on: render }]);
  }

  function present(evId) {
    closeSheet();
    const st = Core.step(C, S);
    const r = Core.present(C, S, evId);
    if (r.result === "win") {
      store(COACH_KEY, true);
      $("choiceArea").innerHTML = "";
      flyEvidence(C.evidence[evId], () => { shout("이의 있음!"); setTimeout(() => playLines(r.lines, next, "cross"), 650); });
    }
    else if (r.result === "line") {
      trackStep("line", "줄만 다름");
      shout("잠깐!", true);
      setTimeout(() => playLines([["judge", `증거(${r.evName})는 제대로 고른 것 같군요. 그런데 지금 증언과는 부딪치지 않습니다.\n<b>이 증거와 어긋나는 증언</b>이 어느 줄인지 다시 찾아보세요. (신뢰도는 그대로예요)`]], () => renderCross(st)), 650);
    }
    else if (r.result === "alt") { shout("잠깐!", true); setTimeout(() => playLines(r.lines, () => renderCross(st)), 650); }
    else penalty(`변호인, 그 증거(${r.evName})가 지금 증언과 어떻게 모순된다는 거죠?` + (r.hint ? `\n💡 ${r.hint}` : ""), r.gameOver);
  }

  /* ---------- 법정 기록 시트 ---------- */
  let sheetMode = "view", picked = [];
  function openSheet(mode, focusId) {
    sheetMode = mode; picked = focusId ? [focusId] : [];
    $("sheetBg").hidden = false; $("sheet").hidden = false; $("sheetScroll").scrollTop = 0;
    $("sheetTitle").textContent = mode === "present" ? "제시할 증거 고르기" : mode === "combine" ? "증거 조합" : "법정 기록";
    $("sheetHint").textContent = mode === "present" ? "지금 보고 있는 증언과 모순되는 증거를 골라 ‘이걸 제시!’를 누르세요."
      : mode === "combine" ? "증거 두 개를 고른 뒤 ‘조합하기’를 누르세요. 카드를 누르면 내용을 볼 수 있어요."
      : "카드를 누르면 내용을 볼 수 있어요. NEW는 새로 받아서 아직 안 읽은 증거예요.";
    drawSheet(focusId || null);
    setTimeout(() => { const f = $("evList").querySelector("button"); if (f) f.focus(); }, 0);
  }
  function closeSheet() { $("sheetBg").hidden = true; $("sheet").hidden = true; if (S) refreshNewCount(); }
  // 증거를 읽고 닫으면 버튼에 붙은 '새 증거 n'도 바로 줄어든다
  function refreshNewCount() {
    document.querySelectorAll("#actions .newcount").forEach(n => { if (S.fresh.length) n.textContent = `새 증거 ${S.fresh.length}`; else n.remove(); });
    document.querySelectorAll("#choiceArea .gain-card").forEach(b => b.classList.toggle("read", !S.fresh.some(id => C.evidence[id].name === b.querySelector("strong").textContent)));
  }
  function drawSheet(focusId) {
    if (focusId && S.fresh.includes(focusId)) { S.fresh = S.fresh.filter(x => x !== focusId); save(); }
    const list = $("evList"); list.innerHTML = "";
    // 받은 순서 그대로면 정답 증거가 늘 비슷한 자리에 온다. 사건마다 정해진 순서로 섞는다 (열 때마다 바뀌지는 않게)
    const rank = id => { let h = 2166136261; for (const ch of C.id + ":" + id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
    S.have.slice().sort((a, b) => rank(a) - rank(b)).forEach(id => {
      const e = C.evidence[id];
      const b = document.createElement("button");
      b.className = "ev" + (picked.includes(id) ? " sel" : "") + (S.fresh.includes(id) ? " new" : "");
      b.innerHTML = `${S.fresh.includes(id) ? `<span class="newtag">NEW</span>` : ""}<span class="ic">${esc(e.ic)}</span><span class="k">${esc(e.k)}</span><strong>${esc(e.name)}</strong>`;
      b.addEventListener("click", () => {
        if (sheetMode === "combine") picked = picked.includes(id) ? picked.filter(x => x !== id) : picked.concat(id).slice(-2);
        else picked = [id];
        drawSheet(id);
      });
      list.appendChild(b);
    });
    const d = $("evDetail");
    if (focusId) {
      const e = C.evidence[focusId];
      d.hidden = false;
      d.innerHTML = `<h3>${esc(e.ic)} ${esc(e.name)}</h3><p>${esc(e.desc)}</p><pre><code></code></pre>`;
      // 코드·실행 결과 카드만 색을 입힌다 (명세 요약·추리는 글이라 그대로)
      if (e.k === "실행 결과") d.querySelector("code").innerHTML = HL.highlightRun(e.code, pack.language);
      else if (e.k === "코드") d.querySelector("code").innerHTML = HL.highlight(e.code, pack.language);
      else d.querySelector("code").textContent = e.code;
      // 카드가 많아 내용이 화면 아래로 밀리면, 내용 윗부분이 보일 만큼만 올린다
      const box = $("sheetScroll");
      const hiddenBy = d.getBoundingClientRect().top + Math.min(d.offsetHeight, 180) - box.getBoundingClientRect().bottom;
      if (hiddenBy > 0) box.scrollTop += hiddenBy;
    } else d.hidden = true;

    const acts = $("sheetActions"); acts.innerHTML = "";
    const mk = (label, cls, on, dis) => { const b = document.createElement("button"); b.className = "btn " + cls; b.textContent = label; b.disabled = !!dis; b.addEventListener("click", on); acts.appendChild(b); };
    mk("닫기", "", closeSheet);
    if (sheetMode === "present") mk("이걸 제시!", "present", () => present(picked[0]), picked.length !== 1);
    if (sheetMode === "combine") mk(`조합하기 (${picked.length}/2)`, "primary", doCombine, picked.length !== 2);
  }
  function doCombine() {
    const chosen = picked.slice();
    closeSheet();
    const r = Core.combine(C, S, chosen);
    save();
    if (r.ok) {
      shout("알았다!", true);
      setTimeout(() => {
        setSpeaker("me", "win"); setText(r.got); setTag("");
        showGained([r.result]);
        actions([recordBtn(), "|", { label: "다음 ▶", cls: "primary", on: next }]);
      }, 650);
    } else penalty(r.msg, r.gameOver);
  }

  /* ---------- 결말 ---------- */
  function gameOver() {
    trackStep("over", "신뢰도 바닥");
    Music.mood("rest");
    setSpeaker("judge"); setTag("");
    const ads = window.CourtAds && window.CourtAds.available();
    setText("변호인의 주장은 근거가 부족하군요. 오늘은 여기까지 하겠습니다.\n<b>신뢰도가 바닥났어요.</b> "
      + (ads ? "광고를 보면 신뢰도 1칸으로 지금 자리에서 이어 갈 수 있어요." : "이번 장면을 처음부터 다시 해 볼까요?"));
    const retry = { label: "다시 하기", cls: ads ? "" : "primary", on: () => { Core.retry(C, S); save(); render(); } };
    const revive = { label: "광고 보고 이어하기", cls: "primary", on: async () => {
      actions([]);
      const ok = await window.CourtAds.showRewarded();   // 끝까지 봤을 때만 보상
      if (ok) { Core.revive(C, S, 1); save(); render(); }
      else gameOver();
    } };
    actions(ads ? [retry, "|", revive] : ["|", retry]);
  }
  function renderVerdict() {
    const v = C.verdict;
    const solved = fetchKey(solvedKey(pack)) || {};
    if (!solved[C.id]) track(`solve/${pack.id}/${C.id}`, `사건 해결: ${pack.title} · ${C.title}`);   // 처음 풀었을 때만
    solved[C.id] = true; store(solvedKey(pack), solved);
    Sound.gavel(3); setTimeout(() => Sound.solve(), 700);
    setSpeaker("judge"); setTag("");
    setText(v.say);
    const area = $("choiceArea"); area.className = "";
    area.innerHTML = `<div class="verdict">
      <h3>사건 해결 · 핵심 정리</h3>
      <blockquote>“${rich(v.quote)}”</blockquote>
      <strong>이번 사건에서 모은 단서</strong>
      <ul>${v.clues.map(c => `<li>${rich(c)}</li>`).join("")}</ul>
      <span>남은 신뢰도: ${S.trust} / ${Core.maxTrust(C)}</span>
      <a class="feedback-inline" href="${FEEDBACK_URL}" target="_blank" rel="noopener">이 사건 어땠나요? 의견 남기기 ↗</a>
    </div>`;
    actions([recordBtn(), "|",
      { label: "이 사건 다시", on: () => { S = Core.fresh(C); save(); render(); } },
      { label: "사건 목록으로", cls: "primary", on: showPack }]);
  }

  /* ---------- 연결 ---------- */
  $("homeBtn").addEventListener("click", () => { closeSheet(); showPack(); });
  $("backBtn").addEventListener("click", showHome);
  $("sheetBg").addEventListener("click", closeSheet);
  // 대화창을 누르면: 찍히는 중이면 끝까지, 아니면 '다음'
  $("box").addEventListener("click", () => {
    if (typing) { typing.finish(); return; }
    if (primaryAction) { Sound.click(); primaryAction(); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !$("sheet").hidden) { closeSheet(); return; }
    if (e.key === "Enter" && screen === "case" && $("sheet").hidden && document.activeElement?.tagName !== "BUTTON") {
      if (typing) typing.finish(); else if (primaryAction) primaryAction();
    }
  });

  /* 효과음 켜기·끄기 */
  function drawSound() {
    const b = $("soundBtn"), m = $("musicBtn");
    b.textContent = Sound.on ? "효과음 켬" : "효과음 끔";
    b.setAttribute("aria-pressed", String(Sound.on));
    m.textContent = Music.on ? "음악 켬" : "음악 끔";
    m.setAttribute("aria-pressed", String(Music.on));
  }
  $("soundBtn").addEventListener("click", () => { Sound.toggle(); drawSound(); });
  $("musicBtn").addEventListener("click", () => { Music.toggle(); drawSound(); });
  drawSound();

  /* 타이틀 화면 */
  $("startBtn").addEventListener("click", () => {
    Sound.unlock(); Sound.start();
    setTimeout(() => Music.start(), 1100);   // 시작 종소리가 울린 뒤 음악이 천천히 들어온다
    const t = $("title");
    t.classList.add("out");
    setTimeout(() => { t.hidden = true; }, REDUCED ? 0 : 600);
  });
  setTimeout(() => $("startBtn").focus(), 0);

  // 오프라인에서도 열리게 서비스 워커 등록 (지원하지 않는 브라우저에서는 그냥 넘어간다)
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
  }

  async function start() {
    try {
      const res = await fetch("packs/index.json", { cache: "no-cache" });
      packs = (await res.json()).packs || [];
    } catch (e) { packs = []; }
    showHome();
  }
  start();
})();
