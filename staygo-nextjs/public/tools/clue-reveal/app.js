// Guess from clues: the host writes an answer plus any number of clues per round,
// then reveals the clue cards one at a time on a big screen. Scoring is up to the players.
(function () {
  const $ = (id) => document.getElementById(id);
  const sfx = (n) => window.SFX?.play(n);
  const KEY = 'staygo-clue-reveal';
  const store = {
    get(d) { try { return JSON.parse(localStorage.getItem(KEY)) ?? d; } catch { return d; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
  };
  const blankRound = () => ({ q: '', answer: '', clues: ['', '', ''] });
  let data = store.get(null);
  if (!data || !Array.isArray(data.rounds) || !data.rounds.length) data = { rounds: [blankRound()], shuffle: false };
  const save = () => store.set(data);

  const SAMPLE = [
    { q: 'สัตว์ชนิดนี้คืออะไร?', answer: 'ช้าง', clues: ['เป็นสัตว์เลี้ยงลูกด้วยนม', 'ตัวใหญ่มาก', 'มีงา', 'เป็นสัตว์ประจำชาติไทย', 'ใช้จมูกหยิบของได้'] },
    { q: 'อาหารนี้คืออะไร?', answer: 'ส้มตำ', clues: ['เป็นอาหารอีสาน', 'ใช้ครกกับสาก', 'มีรสเปรี้ยว เค็ม หวาน เผ็ด', 'วัตถุดิบหลักคือมะละกอ'] },
    { q: 'บอร์ดเกมนี้คืออะไร?', answer: 'UNO', clues: ['เล่นด้วยไพ่', 'มีไพ่ 4 สี', 'มีการ์ด +4', 'ต้องตะโกนตอนเหลือไพ่ใบเดียว'] },
  ];

  // ---------- setup editor ----------
  const isPlayable = (r) => r.answer.trim() && r.clues.some((c) => c.trim());
  function renderEditor() {
    const wrap = $('rounds');
    wrap.innerHTML = '';
    data.rounds.forEach((r, ri) => {
      const p = document.createElement('div');
      p.className = 'sg-panel tl-stack cr-round';
      p.innerHTML = `
        <div class="cr-roundhead"><b>ข้อ ${ri + 1}</b><button class="cr-x" data-del aria-label="ลบข้อนี้">✕</button></div>
        <label><span class="tl-label">โจทย์</span><input class="sg-input" data-f="q" maxlength="80" placeholder="เช่น คุณสมบัตินี้คือใคร?" /></label>
        <label><span class="tl-label">คำเฉลย</span><input class="sg-input" data-f="answer" maxlength="60" placeholder="เช่น มายด์" /></label>
        <div><span class="tl-label">คุณสมบัติ (ป้ายใบ้)</span><div class="cr-clues"></div></div>
        <button class="sg-btn small" data-addclue>＋ เพิ่มคุณสมบัติ</button>`;
      p.querySelector('[data-f="q"]').value = r.q;
      p.querySelector('[data-f="answer"]').value = r.answer;
      p.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener('input', () => { r[inp.dataset.f] = inp.value; save(); updateStart(); }));
      const list = p.querySelector('.cr-clues');
      r.clues.forEach((c, ci) => list.appendChild(clueRow(r, ri, ci)));
      p.querySelector('[data-addclue]').addEventListener('click', () => addClue(ri, r.clues.length));
      p.querySelector('[data-del]').addEventListener('click', () => {
        const filled = r.q.trim() || r.answer.trim() || r.clues.some((c) => c.trim());
        if (filled && !p.classList.contains('armed')) { armDelete(p); return; }
        data.rounds.splice(ri, 1);
        if (!data.rounds.length) data.rounds.push(blankRound());
        save(); sfx('back'); renderEditor();
      });
      wrap.appendChild(p);
    });
    $('shuffleClues').checked = !!data.shuffle;
    updateStart();
  }
  // a filled round needs a second tap on ✕ (confirm() is blocked in many in-app browsers)
  function armDelete(p) {
    p.classList.add('armed');
    const x = p.querySelector('[data-del]');
    x.textContent = 'กดอีกครั้งเพื่อลบ';
    sfx('notify');
    setTimeout(() => { p.classList.remove('armed'); x.textContent = '✕'; }, 3000);
  }
  function clueRow(r, ri, ci) {
    const row = document.createElement('div');
    row.className = 'cr-cluerow';
    row.innerHTML = `<span class="cr-num">${ci + 1}</span><input class="sg-input" maxlength="120" placeholder="เช่น เป็นผู้ชาย" /><button class="cr-x" aria-label="ลบคุณสมบัตินี้">✕</button>`;
    const inp = row.querySelector('input');
    inp.value = r.clues[ci];
    inp.addEventListener('input', () => { r.clues[ci] = inp.value; save(); updateStart(); });
    // Enter jumps to the next clue, adding one at the end
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (ci === r.clues.length - 1) addClue(ri, ci + 1);
      else focusClue(ri, ci + 1);
    });
    row.querySelector('button').addEventListener('click', () => {
      r.clues.splice(ci, 1);
      if (!r.clues.length) r.clues.push('');
      save(); sfx('back'); renderEditor();
    });
    return row;
  }
  function focusClue(ri, ci) {
    $('rounds').children[ri]?.querySelectorAll('.cr-cluerow input')[ci]?.focus();
  }
  function addClue(ri, at) {
    data.rounds[ri].clues.splice(at, 0, '');
    save(); sfx('pop'); renderEditor(); focusClue(ri, at);
  }
  function updateStart() {
    const n = data.rounds.filter(isPlayable).length;
    const skipped = data.rounds.length - n;
    $('startBtn').disabled = !n;
    $('startNote').textContent = !n
      ? 'ใส่คำเฉลยและคุณสมบัติอย่างน้อย 1 ข้อก่อนเริ่มเกม'
      : skipped ? `จะเล่น ${n} ข้อ (ข้าม ${skipped} ข้อที่ยังไม่มีคำเฉลยหรือคุณสมบัติ)` : `พร้อมเล่น ${n} ข้อ`;
  }
  $('addRound').addEventListener('click', () => {
    data.rounds.push(blankRound()); save(); sfx('pop'); renderEditor();
    $('rounds').lastElementChild?.querySelector('[data-f="q"]')?.focus();
  });
  $('sample').addEventListener('click', () => {
    const empty = data.rounds.every((r) => !r.q.trim() && !r.answer.trim() && !r.clues.some((c) => c.trim()));
    const copy = SAMPLE.map((r) => ({ ...r, clues: r.clues.slice() }));
    data.rounds = empty ? copy : data.rounds.concat(copy);
    save(); sfx('sparkle'); renderEditor();
  });
  $('shuffleClues').addEventListener('change', (e) => { data.shuffle = e.target.checked; save(); });

  // ---------- AI: copy a prompt, paste the reply back ----------
  const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  function aiPrompt() {
    const en = window.STAYGO_I18N?.lang === 'en';
    const topic = $('aiTopic').value.trim() || (en ? '[your topic]' : '[ใส่หัวข้อ]');
    const n = clampInt($('aiRounds').value, 1, 50, 10);
    const k = clampInt($('aiClues').value, 1, 12, 5);
    const example = JSON.stringify([
      en
        ? { q: 'What animal is this?', answer: 'Elephant', clues: ['Is a mammal', 'Is very big', 'Has tusks'] }
        : { q: 'สัตว์ชนิดนี้คืออะไร?', answer: 'ช้าง', clues: ['เป็นสัตว์เลี้ยงลูกด้วยนม', 'ตัวใหญ่มาก', 'มีงา'] },
    ], null, 2);
    return en
      ? `Create questions for a "guess from clues" party game.
Topic: ${topic}
Make ${n} rounds. Each round has a hidden answer and ${k} clues that players reveal one at a time.

Rules:
- Order clues from vaguest to most obvious; the first clue should be hard, the last one nearly gives it away
- Never put the answer itself in a clue
- Each clue is short (under 120 characters), the question under 80, the answer under 60
- Answers should be well known and not repeat

Reply with only a JSON array in a code block, no other text, in this shape:
${example}`
      : `ช่วยคิดโจทย์เกม "ทายจากคุณสมบัติ" (เปิดป้ายใบ้ทีละข้อให้ผู้เล่นทาย)
หัวข้อ: ${topic}
ขอ ${n} ข้อ แต่ละข้อมีคำเฉลย 1 คำ และคุณสมบัติ (ป้ายใบ้) ${k} ข้อ

กติกา:
- เรียงคุณสมบัติจากกว้างไปเจาะจง ข้อแรกทายยาก ข้อสุดท้ายเกือบเฉลย
- ห้ามมีคำเฉลยอยู่ในคุณสมบัติ
- คุณสมบัติแต่ละข้อสั้น ไม่เกิน 120 ตัวอักษร โจทย์ไม่เกิน 80 คำเฉลยไม่เกิน 60
- คำเฉลยควรเป็นสิ่งที่คนส่วนใหญ่รู้จัก และไม่ซ้ำกัน

ตอบเป็น JSON array ใน code block อย่างเดียว ไม่ต้องมีข้อความอื่น ตามรูปแบบนี้:
${example}`;
  }
  function aiNote(msg, err, warn) {
    const el = $('aiNote');
    el.hidden = !msg;
    el.textContent = msg;
    el.classList.toggle('err', !!err);
    if (warn) { // its own element so the language switch translates each line separately
      const w = document.createElement('span');
      w.className = 'cr-warn';
      w.textContent = warn;
      el.append(document.createElement('br'), w);
    }
  }
  $('aiCopy').addEventListener('click', async () => {
    const text = aiPrompt();
    const btn = $('aiCopy');
    try {
      await navigator.clipboard.writeText(text);
      sfx('sparkle');
      btn.textContent = '✅ คัดลอกแล้ว ไปวางใน AI ได้เลย';
      setTimeout(() => { btn.textContent = '📋 คัดลอกคำสั่งสำหรับ AI'; }, 2000);
    } catch {
      prompt('คัดลอกข้อความนี้', text); // clipboard is blocked in some in-app browsers
    }
  });

  const pick = (o, keys) => { for (const key of keys) if (o[key] != null) return o[key]; return ''; };
  const cut = (s, n) => String(s ?? '').trim().slice(0, n);
  function normRound(o) {
    if (!o || typeof o !== 'object') return null;
    let clues = pick(o, ['clues', 'hints', 'traits', 'คุณสมบัติ', 'ใบ้']);
    if (typeof clues === 'string') clues = clues.split(/\n|\s*[,;|]\s*/);
    if (!Array.isArray(clues)) clues = [];
    const r = {
      q: cut(pick(o, ['q', 'question', 'prompt', 'โจทย์']), 80),
      answer: cut(pick(o, ['answer', 'a', 'solution', 'เฉลย', 'คำเฉลย']), 60),
      clues: clues.map((c) => cut(c, 120)).filter(Boolean),
    };
    return r.answer && r.clues.length ? r : null;
  }
  // the balanced [...] or {...} that starts at i, skipping brackets inside strings.
  // '' = the text ended before it closed (a cut-off reply), null = brackets don't match
  function balancedAt(s, i) {
    const stack = [];
    let str = false;
    for (let j = i; j < s.length; j++) {
      const ch = s[j];
      if (str) { if (ch === '\\') j++; else if (ch === '"') str = false; continue; }
      if (ch === '"') str = true;
      else if (ch === '[' || ch === '{') stack.push(ch === '[' ? ']' : '}');
      else if (ch === ']' || ch === '}') { if (stack.pop() !== ch) return null; if (!stack.length) return s.slice(i, j + 1); }
    }
    return '';
  }
  // try every JSON value in the reply (chat text around it may hold brackets too) and keep the one with the most rounds.
  // Loose objects are gathered too, so a reply cut off mid-array still gives back every round that was finished.
  function parseJSON(text) {
    const s = text.replace(/```[a-z]*/gi, '\n');
    const lists = [];
    const loose = [];
    let cut = false;
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== '[' && s[i] !== '{') continue;
      const chunk = balancedAt(s, i);
      if (chunk === '') cut = true;
      if (!chunk) continue;
      let v;
      try { v = JSON.parse(chunk); } catch { continue; }
      if (!Array.isArray(v) && Array.isArray(v?.rounds ?? v?.questions)) v = v.rounds ?? v.questions;
      if (Array.isArray(v)) lists.push(v.filter((o) => o && typeof o === 'object' && !Array.isArray(o)));
      else if (v && typeof v === 'object') loose.push(v);
      i += chunk.length - 1; // anything nested inside holds no more rounds than this
    }
    const items = [loose, ...lists].reduce((a, b) => (b.length > a.length ? b : a), []);
    if (!items.length) return null;
    return { items, rounds: items.map(normRound).filter(Boolean), cut: cut && items === loose };
  }
  // fallback for plain-text replies: "โจทย์: …" / "เฉลย: …" / "- clue" lines, rounds split by a new question or a blank line
  function parseText(text) {
    const out = [];
    let cur = null;
    const flush = () => { const r = cur && normRound(cur); if (r) out.push(r); cur = null; };
    const get = () => (cur ||= { q: '', answer: '', clues: [] });
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.replace(/\*\*/g, '').trim();
      if (!line || /^-{3,}$/.test(line)) { if (cur?.answer && cur.clues.length) flush(); continue; }
      let m;
      if ((m = line.match(/^(?:ข้อ\s*\d+\s*[:.)-]?\s*)?(?:โจทย์|question|q)\s*[:：]\s*(.*)$/i))) { if (cur?.q || cur?.answer || cur?.clues.length) flush(); get().q = m[1]; }
      else if ((m = line.match(/^(?:คำ)?(?:เฉลย|answer|a)\s*[:：]\s*(.*)$/i))) { if (cur?.answer && cur.clues.length) flush(); get().answer = m[1]; }
      else if ((m = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/))) get().clues.push(m[1]);
      else if (/^(?:คุณสมบัติ|ป้ายใบ้|clues?|hints?)\s*[:：]?\s*$/i.test(line)) continue;
    }
    flush();
    return out;
  }
  let armTimer = 0;
  const REPLACE_LABEL = '⬇️ นำเข้า (แทนที่โจทย์เดิม)';
  function disarmReplace() {
    clearTimeout(armTimer);
    $('aiReplace').classList.remove('armed');
    $('aiReplace').textContent = REPLACE_LABEL;
  }
  function importAI(append) {
    const text = $('aiPaste').value;
    if (!text.trim()) { disarmReplace(); aiNote('วางคำตอบจาก AI ก่อน แล้วค่อยกดนำเข้า', true); sfx('notify'); return; }
    const parsed = parseJSON(text);
    const rounds = parsed?.rounds.length ? parsed.rounds : parseText(text);
    const skipped = parsed?.rounds.length ? parsed.items.length - rounds.length : 0;
    if (!rounds.length) { disarmReplace(); aiNote('อ่านคำตอบไม่ออก ลองให้ AI ตอบเป็น JSON ตามคำสั่งอีกครั้ง', true); sfx('notify'); return; }
    const empty = data.rounds.every((r) => !r.q.trim() && !r.answer.trim() && !r.clues.some((c) => c.trim()));
    // replacing filled rounds needs a second tap, same as deleting a round
    const btn = $('aiReplace');
    if (!append && !empty && !btn.classList.contains('armed')) {
      btn.classList.add('armed');
      btn.textContent = `กดอีกครั้งเพื่อแทนที่ ${data.rounds.length} ข้อเดิมด้วย ${rounds.length} ข้อใหม่`;
      sfx('notify');
      clearTimeout(armTimer);
      armTimer = setTimeout(disarmReplace, 4000);
      return;
    }
    disarmReplace();
    data.rounds = append && !empty ? data.rounds.concat(rounds) : rounds;
    save(); sfx('sparkle'); renderEditor();
    $('aiPaste').value = '';
    aiNote((skipped ? `นำเข้าแล้ว ${rounds.length} ข้อ (ข้าม ${skipped} ข้อที่ไม่มีคำเฉลยหรือคุณสมบัติ)` : `นำเข้าแล้ว ${rounds.length} ข้อ`)
, false, parsed?.cut ? 'คำตอบที่วางขาดตอนท้าย ข้อสุดท้ายที่ไม่ครบเลยไม่ได้นำเข้า ถ้าอยากได้ครบ ให้ AI ทำต่อหรือคัดลอกคำตอบให้ครบ' : '');
  }
  // editing the pasted text cancels a pending replace, so the second tap always imports what is in the box
  $('aiPaste').addEventListener('input', disarmReplace);
  $('aiReplace').addEventListener('click', () => importAI(false));
  $('aiAppend').addEventListener('click', () => importAI(true));

  // ---------- play ----------
  let game = null; // { rounds, idx, opened:Set, revealed }
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function show(scr) {
    ['scrSetup', 'scrPlay', 'scrEnd'].forEach((s) => { $(s).hidden = s !== scr; });
    $('hero').hidden = scr === 'scrPlay';
    window.scrollTo(0, 0);
  }
  function startGame() {
    const rounds = data.rounds.filter(isPlayable).map((r) => {
      const clues = r.clues.map((c) => c.trim()).filter(Boolean);
      return { q: r.q.trim(), own: !!r.q.trim(), answer: r.answer.trim(), clues: data.shuffle ? shuffle(clues) : clues };
    });
    if (!rounds.length) return;
    game = { rounds, idx: 0 };
    sfx('go');
    show('scrPlay');
    loadRound();
  }
  function loadRound() {
    const r = game.rounds[game.idx];
    game.opened = new Set();
    game.revealed = false;
    $('roundNo').textContent = `ข้อ ${game.idx + 1}/${game.rounds.length}`;
    // the host's own text stays as written; only the default question gets translated
    $('qText').textContent = r.q || 'คุณสมบัตินี้คืออะไร?';
    $('qText').toggleAttribute('data-i18n-skip', r.own);
    const cards = $('cards');
    cards.innerHTML = '';
    cards.classList.toggle('few', r.clues.length <= 4);
    r.clues.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cr-card';
      b.style.animationDelay = i * 0.05 + 's';
      b.innerHTML = `<span class="cr-inner"><span class="cr-front"><b>${i + 1}</b><small>แตะเพื่อเปิด</small></span><span class="cr-back"><i>${i + 1}</i><span class="cr-text" data-i18n-skip></span></span></span><span class="cr-size cr-text" aria-hidden="true" data-i18n-skip></span>`;
      b.querySelector('.cr-text').textContent = c;
      b.querySelector('.cr-size').textContent = c; // invisible copy that sets the card height for long clues
      b.setAttribute('aria-label', `ป้ายที่ ${i + 1}`);
      b.addEventListener('click', () => openCard(i));
      cards.appendChild(b);
    });
    $('answer').textContent = '❓❓❓';
    $('answerBox').classList.remove('shown');
    $('nextBtn').textContent = game.idx === game.rounds.length - 1 ? 'จบเกม 🏁' : 'ข้อต่อไป ▶';
    updateCounts();
  }
  function openCard(i, quiet) {
    if (!game || game.opened.has(i)) return;
    const b = $('cards').children[i];
    if (!b) return;
    game.opened.add(i);
    b.classList.add('open');
    b.setAttribute('aria-label', `ป้ายที่ ${i + 1}: ${game.rounds[game.idx].clues[i]}`);
    if (!quiet) sfx('flip');
    updateCounts();
  }
  function updateCounts() {
    const total = game.rounds[game.idx].clues.length;
    $('opened').textContent = `เปิดแล้ว ${game.opened.size}/${total} ป้าย`;
    $('openAll').disabled = game.opened.size >= total;
  }
  function openAll() {
    const total = game.rounds[game.idx].clues.length;
    let k = 0;
    for (let i = 0; i < total; i++) {
      if (game.opened.has(i)) continue;
      const delay = k++ * 90;
      setTimeout(() => openCard(i, true), delay);
    }
    if (k) sfx('deal');
  }
  function reveal() {
    if (game.revealed) return;
    game.revealed = true;
    $('answer').textContent = game.rounds[game.idx].answer;
    const box = $('answerBox');
    box.classList.remove('shown'); void box.offsetWidth; box.classList.add('shown');
    sfx('reveal');
    setTimeout(() => sfx('fanfare'), 120);
  }
  function next() {
    if (game.idx >= game.rounds.length - 1) { sfx('win'); show('scrEnd'); return; }
    game.idx++;
    sfx('whoosh');
    loadRound();
    window.scrollTo(0, 0);
  }

  $('startBtn').addEventListener('click', startGame);
  $('openAll').addEventListener('click', openAll);
  $('revealBtn').addEventListener('click', reveal);
  $('nextBtn').addEventListener('click', next);
  $('editBtn').addEventListener('click', () => { sfx('back'); show('scrSetup'); renderEditor(); });
  $('backEdit').addEventListener('click', () => { sfx('back'); show('scrSetup'); renderEditor(); });
  $('againBtn').addEventListener('click', startGame);
  addEventListener('keydown', (e) => {
    if ($('scrPlay').hidden || e.target.closest?.('input, textarea')) return;
    if (/^[1-9]$/.test(e.key)) openCard(+e.key - 1);
    else if (e.key === 'a' || e.key === 'A') openAll();
    else if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); reveal(); }
    else if (e.key === 'ArrowRight') next();
  });

  renderEditor();
})();
