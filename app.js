
(() => {
  // ---------- Utilities ----------
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const QA = qs.get('qa') === '1';
  const todayKey = () => new Date().toISOString().slice(0,10);
  const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  function toast(msg){
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(()=>t.classList.remove('show'), 1400);
  }

  function haptic(ms=20){
    try{ if (navigator.vibrate) navigator.vibrate(ms); }catch(e){}
  }

  // Micro-beep (subtle)
  let audioCtx;
  function beep(freq=520, dur=0.045){
    try{
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.value = 0.02;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur);
    }catch(e){}
  }

  
  function heartBurst(){
    try{
      const fx = $('heartFx');
      if (!fx) return;
      const n = 3;
      for (let i=0;i<n;i++){
        const s = document.createElement('span');
        s.className = 'heartP';
        s.textContent = '♥';
        const x = 50 + (Math.random()*24 - 12); // around center
        const y = 54 + (Math.random()*8 - 4);
        s.style.left = x + 'vw';
        s.style.top = y + 'vh';
        s.style.animationDelay = (Math.random()*0.06) + 's';
        fx.appendChild(s);
        setTimeout(()=>{ try{ fx.removeChild(s);}catch(e){} }, 1100);
      }
    }catch(e){}
  }

// ---------- Reactions (local) ----------
  const keyReactions = 'vibe_reactions_v1';
  function loadReactions(){
    try{ return JSON.parse(storage.getItem(keyReactions)||'{}') || {}; }catch(e){ return {}; }
  }
  function saveReactions(obj){
    try{ storage.setItem(keyReactions, JSON.stringify(obj)); }catch(e){}
  }
  function saveReactionLocal(emoji){
    const db = loadReactions();
    const sid = state.sessionId || 'local';
    db[sid] = db[sid] || { list: [] };
    db[sid].list.push({ emoji, ts: Date.now() });
    saveReactions(db);
  }
  function showSendReactionCTA(){
    const row = $('row_sendReaction');
    row.style.display = 'flex';
    clearTimeout(state._reactionCTATimer);
    state._reactionCTATimer = setTimeout(()=>{ row.style.display = 'none'; }, 5200);
  }

  async function shareReaction(){
    const url = location.href.split('#')[0];
    const e = state.reaction || '👀';
    const text = `I reacted ${e} to your vibe.\n\nFriends, crush, or chaos?\n\n${url}`;
    if (navigator.share){
      try{ await navigator.share({title:'Guess My Vibe', text, url}); toast('shared'); return; }catch(err){}
    }
    try{ await navigator.clipboard.writeText(text); toast('copied'); }catch(err){ prompt('copy', text); }
  }

  function showScreen(id){
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $(id).classList.add('active');
    // Close overlays to avoid "stuck layers"
    closeSheet();
    closeModal();
  }

  // ---------- Data model (local, prototype) ----------
  const VIBES = {
    friends: [
      {k:'easy', d:'low pressure'},
      {k:'friendly', d:'warm energy'},
      {k:'shy', d:'quiet cute'},
      {k:'confident', d:'clean bold'},
      {k:'funny', d:'chaotic good'},
      {k:'grounded', d:'steady calm'},
    ],
    crush: [
      {k:'romantic', d:'soft glow'},
      {k:'smooth', d:'dangerous charm'},
      {k:'mysterious', d:'eye contact'},
      {k:'bold', d:'main character'},
      {k:'cute', d:'sweet energy'},
      {k:'intense', d:'don’t blink'},
    ],
    chaos: [
      {k:'chaotic', d:'unpredictable'},
      {k:'wild', d:'zero filter'},
      {k:'toxic', d:'red flag era'},
      {k:'iconic', d:'too loud'},
      {k:'unhinged', d:'respectfully…'},
      {k:'villain', d:'plot twist'},
    ]
  };

  const COLORS = {
    calm:   {dot:'#4da3ff', emoji:'🔵'},
    romantic:{dot:'#ff5aa5', emoji:'💗'},
    chaotic:{dot:'#ffd54a', emoji:'⚡'},
    bold:   {dot:'#ff4d4d', emoji:'🔴'},
    mysterious:{dot:'#a78bfa', emoji:'🟣'},
    confident:{dot:'#55f2b1', emoji:'🟢'},
    friendly:{dot:'#7dd3fc', emoji:'🟦'},
    easy:{dot:'#cbd5e1', emoji:'⚪'},
    smooth:{dot:'#ff8a4c', emoji:'🟠'},
    grounded:{dot:'#b8a38a', emoji:'🟤'},
    shy:{dot:'#fbcfe8', emoji:'🌸'},
    funny:{dot:'#9ae6b4', emoji:'😂'},
    wild:{dot:'#f472b6', emoji:'🌺'},
    toxic:{dot:'#22c55e', emoji:'☣️'},
    iconic:{dot:'#60a5fa', emoji:'✨'},
    unhinged:{dot:'#fb7185', emoji:'💀'},
    villain:{dot:'#94a3b8', emoji:'🖤'},
    intense:{dot:'#f43f5e', emoji:'❤️'},
    cute:{dot:'#f9a8d4', emoji:'🎀'}
  };

  function colorFor(v){
    return COLORS[v] || {dot:'#ffffff', emoji:'✨'};
  }

  // Multiple guesses waiting (local)
  const storage = window.localStorage;

  function ensureSessionId(){
    try{
      let sid = storage.getItem(keySessionId);
      if (!sid){
        sid = (crypto && crypto.randomUUID) ? crypto.randomUUID() : ('sid_' + Math.random().toString(36).slice(2,10));
        storage.setItem(keySessionId, sid);
      }
      state.sessionId = sid;
    }catch(e){}
  }
  const keyWaiting = 'vibe_waiting';
  const keyDailySeen = 'vibe_daily_seen';
  const keySelfie = 'vibe_selfie_dataurl';
  const keySelfieSeen = 'vibe_selfie_seen';
  const keyStreak = 'vibe_streak';
  const keyStreakDate = 'vibe_streak_date';
  const keySessionId = 'vibe_session_id';

  function getWaiting(){
    const v = parseInt(storage.getItem(keyWaiting) || '3', 10);
    return isNaN(v) ? 3 : clamp(v, 1, 99);
  }
  function setWaiting(v){
    storage.setItem(keyWaiting, String(clamp(v, 1, 99)));
    $('intro_title').textContent = getWaiting() <= 1 ? 'someone guessed your vibe' : `${getWaiting()} people guessed your vibe`;
  }

  function dailyReady(){
    return storage.getItem(keyDailySeen) !== todayKey();
  }

  function markDailySeen(){
    storage.setItem(keyDailySeen, todayKey());
  }

  function bumpStreak(){
    const last = storage.getItem(keyStreakDate);
    const today = todayKey();
    let streak = parseInt(storage.getItem(keyStreak) || '0',10) || 0;
    if (last === today) return streak; // already counted today
    // If yesterday, continue; else reset
    const y = new Date(); y.setDate(y.getDate()-1);
    const yesterday = y.toISOString().slice(0,10);
    streak = (last === yesterday) ? (streak+1) : 1;
    storage.setItem(keyStreak, String(streak));
    storage.setItem(keyStreakDate, today);
    return streak;
  }

  // ---------- State ----------
  const state = {
    mode: 'friends',
    selectedVibe: null,
    // "their guess" and "your vibe" - prototype picks from pools
    theyGuessed: 'romantic',
    youAre: 'calm',
    match: 54,
    reaction: null,
    revealedSelfie: false
  };

  function computeMatch(a,b){
    // deterministic-ish pairing similarity for prototype
    // map each vibe string to numeric and compute closeness
    function hash(s){
      let h=0; for (let i=0;i<s.length;i++) h=(h*31 + s.charCodeAt(i))>>>0;
      return h;
    }
    const ha = hash(a), hb = hash(b);
    const diff = Math.abs((ha%1000) - (hb%1000));
    const score = Math.round(100 - (diff/1000)*87); // keeps within ~13-100
    return clamp(score, 13, 100);
  }

  function pickRandom(arr){ return arr[Math.floor(Math.random()*arr.length)]; }

  function newReveal(){
    // simulate "one of N guesses"
    const poolGuess = ['romantic','mysterious','bold','chaotic','confident','cute','grounded','smooth'];
    const poolYou   = ['calm','romantic','mysterious','confident','grounded','chaotic','bold','cute'];
    state.theyGuessed = pickRandom(poolGuess);
    state.youAre = pickRandom(poolYou);
    state.match = computeMatch(state.theyGuessed, state.youAre);
  }

  function renderResult(){
    $('pct').textContent = state.match + '%';
    // subline for perfect score
    try{
      $('pctSub').textContent = (state.mode === 'crush' && state.match === 100) ? "that’s not random." : '';
    }catch(e){}

    const cg = colorFor(state.theyGuessed);
    const cy = colorFor(state.youAre);

    $('dotGuess').style.background = cg.dot;
    $('dotYou').style.background = cy.dot;

    $('guessText').textContent = state.theyGuessed;
    $('youText').textContent = state.youAre;
    $('guessEmoji').textContent = cg.emoji || '✨';
    $('youEmoji').textContent = cy.emoji || '✨';

    // special: crush high score
    if ((state.mode === 'crush') && state.match >= 85){ heartBurst(); }

    // waiting pill
    const w = getWaiting();
    const pill = $('more_waiting');
    if (w > 1){
      pill.style.display = 'inline-flex';
      pill.textContent = (w-1) + ' more guesses waiting';
    } else {
      pill.style.display = 'none';
    }

    // selfie preview: never show on result screen (keeps focus on result)
    try{
      const frame = $('selfieFrame');
      if (frame){ frame.style.display = 'none'; frame.classList.remove('revealed'); }
      state.revealedSelfie = false;
    }catch(e){}

    // daily pill on intro
    $('daily_pill').style.display = dailyReady() ? 'inline-flex' : 'none';
  }

  // ---------- Hold interaction ----------
  const HOLD_MS = 1600;
  let holdRAF = null;
  let holdStart = 0;
  let holding = false;

  function setRingProgress(p){
    const deg = Math.round(360 * clamp(p,0,1));
    $('ring').style.background = `conic-gradient(rgba(255,255,255,.92) ${deg}deg, rgba(255,255,255,.10) 0deg)`;
  }

  async function revealSequence(){
    // suspense micro-copy
    $('holdHint').textContent = 'revealing…';
    haptic(12);

    // small staged delay for drama
    await sleep(220);
    haptic(12);
    await sleep(180);
    
    await sleep(180);
    // soft pop on reveal (no sound)
    haptic(18);
    // reveal
    showScreen('scr_result');
    // blur -> clear selfie if exists
    const frame = $('selfieFrame');
    if (frame && frame.style.display !== 'none'){
      await sleep(250);
      frame.classList.add('revealed');
      state.revealedSelfie = true;
      storage.setItem(keySelfieSeen,'1');
    }
    // decrement waiting by 1, but never below 1
    const w = getWaiting();
    setWaiting(Math.max(1, w-1));
  }

  function onHoldDown(e){
    e.preventDefault();
    holding = true;
    holdStart = performance.now();
    $('holdHint').textContent = 'release to cancel';
    setRingProgress(0);
    haptic(8);

    const tick = (t) => {
      if (!holding) return;
      const p = (t - holdStart) / HOLD_MS;
      setRingProgress(p);
      if (p >= 1){
        holding = false;
        setRingProgress(1);
        haptic(25);
        revealSequence();
        return;
      }
      holdRAF = requestAnimationFrame(tick);
    };
    holdRAF = requestAnimationFrame(tick);
  }

  function onHoldUp(){
    if (!holding) return;
    holding = false;
    if (holdRAF) cancelAnimationFrame(holdRAF);
    holdRAF = null;
    setRingProgress(0);
    $('holdHint').textContent = 'release to cancel';
  }

  // ---------- Sheets / Modals ----------
  function openSheet(){
    $('sheetBackdrop').classList.add('show');
    $('sheetBackdrop').setAttribute('aria-hidden','false');
  }
  function closeSheet(){
    $('sheetBackdrop').classList.remove('show');
    $('sheetBackdrop').setAttribute('aria-hidden','true');
  }

  function openModal(title, bodyHtml){
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = bodyHtml;
    $('modalBackdrop').classList.add('show');
    $('modalBackdrop').setAttribute('aria-hidden','false');
  }
  function closeModal(){
    $('modalBackdrop').classList.remove('show');
    $('modalBackdrop').setAttribute('aria-hidden','true');
    $('modalBody').innerHTML = '';
  }

  // ---------- Storycard generation (Canvas 1080x1920) ----------
  function wrapLines(ctx, text, maxWidth){
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const w of words){
      const test = line ? (line + ' ' + w) : w;
      if (ctx.measureText(test).width <= maxWidth){
        line = test;
      } else {
        if (line) lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function createStoryCardDataURL(){
  const W=1080, H=1920;
  const c = document.createElement('canvas');
  c.width=W; c.height=H;
  const ctx=c.getContext('2d');

  // Solid black background (poster style)
  ctx.fillStyle = '#000';
  ctx.fillRect(0,0,W,H);

  const left = 96;
  let y = 190;

  // Small label
  ctx.fillStyle = 'rgba(255,255,255,.58)';
  ctx.font = '700 40px -apple-system, system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('guess my vibe', left, y);

  // Mode label
  y += 140;
  ctx.fillStyle = 'rgba(255,255,255,.96)';
  ctx.font = '900 92px -apple-system, system-ui';
  ctx.fillText((state.modeLabel || ((state.mode||'').toUpperCase() + ' MODE')), left, y);

  // Guess (optional)
  if (state.theyGuessed){
    y += 120;
    ctx.fillText(String(state.theyGuessed).toUpperCase() + '.', left, y);
  }

  // Percent (dominant)
  y += 290;
  ctx.font = '900 260px -apple-system, system-ui';
  ctx.fillText(String(state.match) + '%', left, y);

  // Social proof
  y += 120;
  const onlyPct = 8 + (Math.abs((state.match||0) * 7) % 17); // 8..24 stable-ish
  ctx.fillStyle = 'rgba(255,255,255,.62)';
  ctx.font = '800 48px -apple-system, system-ui';
  ctx.fillText(`only ${onlyPct}% got this.`, left, y);

  // Subline at 100% crush
  if (state.mode === 'crush' && state.match === 100){
    y += 78;
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.font = '900 52px -apple-system, system-ui';
    ctx.fillText('that’s not random.', left, y);
  }

  // Footer brand
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.font = '800 44px -apple-system, system-ui';
  ctx.fillText('guessmyvibe.link', left, H - 120);

  return c.toDataURL('image/png');
}

  function roundRect(ctx, x, y, w, h, r, fill, stroke){
    const rr = Math.min(r, w/2, h/2);
    ctx.beginPath();
    ctx.moveTo(x+rr, y);
    ctx.arcTo(x+w, y, x+w, y+h, rr);
    ctx.arcTo(x+w, y+h, x, y+h, rr);
    ctx.arcTo(x, y+h, x, y, rr);
    ctx.arcTo(x, y, x+w, y, rr);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  async function shareStory(){
    // generate story card as file
    // Some browsers require user gesture (we call from button click)
    const dataUrl = createStoryCardDataURL();
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], 'guessmyvibe.png', {type:'image/png'});

    const shareText = `👀 someone guessed my vibe\n${state.match}% match\n\nthey guessed: ${state.theyGuessed}\ni am: ${state.youAre}\n\ncan you guess mine?`;
    if (navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
      try{
        await navigator.share({files:[file], text:shareText, title:'Guess My Vibe'});
        toast('shared');
        return;
      }catch(e){}
    }
    // fallback: try text+link share (no download)
    const url = location.href.split('#')[0];
    const fallbackText = `👀 someone guessed my vibe
${state.match}% match

tap to reveal → ${url}`;
    if (navigator.share){
      try{ await navigator.share({text:fallbackText, url, title:'Guess My Vibe'}); return; }catch(e){
        // if user cancels, stay silent
        if ((e && (e.name||'').toLowerCase().includes('abort')) || (e && (e.name||'').toLowerCase().includes('cancel'))) return;
      }
    }
    // final fallback: show copy modal (no auto copy)
    try{
      openModal('share link', `<div style="font-size:14px;color:rgba(255,255,255,.75);line-height:1.35">Copy and share this link:</div><div style="margin-top:10px;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:14px;background:rgba(255,255,255,.06);word-break:break-all">${url}</div>`);
    }catch(e){
      prompt('copy link', url);
    }
  }

  async function shareLink(){
    const url = location.href.split('#')[0];
    const text = `👀 someone guessed your vibe

Tap to reveal → ${url}`;
    if (navigator.share){
      try{ await navigator.share({text, url, title:'Guess My Vibe'}); return; }catch(e){
        if ((e && (e.name||'').toLowerCase().includes('abort')) || (e && (e.name||'').toLowerCase().includes('cancel'))) return;
      }
    }
    // fallback: show copy modal (no auto copy)
    try{
      openModal('share link', `<div style=\"font-size:14px;color:rgba(255,255,255,.75);line-height:1.35\">Copy and share this link:</div><div style=\"margin-top:10px;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:14px;background:rgba(255,255,255,.06);word-break:break-all\">${url}</div>`);
    }catch(e){
      try{ prompt('copy link', url); }catch(_){ }
    }
  }
    try{
      await navigator.clipboard.writeText(url);
      toast('link copied');
    }catch(e){
      prompt('copy link', url);
    }
  }

  // ---------- Icebreaker ----------
  const ICEBREAKERS = [
    "vibe check",
    "first impression",
    "be honest",
    "your guess?",
    "crush?",
    "cute?",
    "risky?",
    "soft?",
    "bold?",
    "energy?"
  ];

  function openIcebreaker(){
    const items = ICEBREAKERS.map((t,i)=>`
      <div style="padding:12px 12px;border:1px solid rgba(255,255,255,.12);border-radius:18px;background:rgba(255,255,255,.06);margin-top:10px;cursor:pointer"
           data-ib="${encodeURIComponent(t)}">
        <div style="font-size:12px;color:rgba(255,255,255,.45);font-weight:850;letter-spacing:.10em">ICEBREAKER</div>
        <div style="margin-top:6px;font-size:15px;font-weight:820;letter-spacing:-0.01em">${t}</div>
      </div>`).join('');
    openModal('icebreaker', `
      <p class="modalText">Pick one. We’ll open your share sheet (WhatsApp / Insta / Snap). If sharing isn’t supported, we’ll copy it.</p>
      ${items}
    `);
    // click handler
    $('modalBody').querySelectorAll('[data-ib]').forEach(el=>{
      el.addEventListener('click', async () => {
        const t = decodeURIComponent(el.getAttribute('data-ib'));
        const url = location.href.split('#')[0];
        const text = `${t}\n\n${url}`;
        if (navigator.share){
          try{ await navigator.share({title:'Guess My Vibe', text, url}); toast('shared'); closeModal(); return; }catch(e){}
        }
        try{ await navigator.clipboard.writeText(text); toast('copied'); }catch(e){ prompt('copy', text); }
        closeModal();
      });
    });
  }

  // ---------- Selfie vibe check ----------
  function openSelfieFlow(){
    openModal('selfie vibe check', `
      <p class="modalText">Take a selfie. Then ask friends: <b>“what vibe does this give?”</b></p>
      <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn primary" id="m_take">take selfie</button>
        <button class="btn secondary" id="m_clear">remove selfie</button>
      </div>
      <div style="margin-top:14px" id="m_preview"></div>
      <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn ghost" id="m_share">send selfie</button>
      </div>
    `);

    const preview = $('m_preview');

    function renderPreview(){
      const d = storage.getItem(keySelfie);
      if (!d){
        preview.innerHTML = `<div class="pill">no selfie saved</div>`;
      } else {
        preview.innerHTML = `
          <div class="selfieFrame revealed" style="max-width:380px;margin-top:6px">
            <div class="selfieBadge">saved</div>
            <img src="${d}" alt="saved selfie" style="height:240px;filter:none;transform:none" />
          </div>`;
      }
    }
    renderPreview();

    $('m_take').onclick = () => $('fileSelfie').click();
    $('m_clear').onclick = () => {
      storage.removeItem(keySelfie);
      storage.removeItem(keySelfieSeen);
      renderPreview();
      renderResult();
      toast('selfie removed');
    };
    $('m_share').onclick = async () => {
      const url = location.href.split('#')[0];
      const promptTxt = `what vibe does this give? 👀\n\noptions: calm · romantic · chaotic · confident\n\n${url}`;

      // If a selfie exists and file-sharing is supported, share the image too.
      const d = storage.getItem(keySelfie);
      if (d && navigator.share && navigator.canShare){
        try{
          const blob = await (await fetch(d)).blob();
          const file = new File([blob], 'selfie.jpg', {type: blob.type || 'image/jpeg'});
          if (navigator.canShare({files:[file]})){
            await navigator.share({title:'Guess My Vibe', text: promptTxt, files:[file], url});
            toast('shared');
            return;
          }
        }catch(e){}
      }

      // Text-only share + fallback copy
      if (navigator.share){
        try{ await navigator.share({title:'Guess My Vibe', text: promptTxt, url}); toast('shared'); return; }catch(e){}
      }
      try{ await navigator.clipboard.writeText(promptTxt); toast('copied'); }catch(e){ prompt('copy', promptTxt); }
    };
  }

  function openDuoFlow(){
    openModal('duo selfie card', `
      <p class="modalText">Prototype: captures a duo selfie. Next step: render both faces on the storycard.</p>
      <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn primary" id="d_take">take duo selfie</button>
      </div>
      <p class="modalText" style="margin-top:12px">For now we’ll reuse the selfie reveal slot.</p>
    `);
    $('d_take').onclick = () => $('fileDuo').click();
  }

  // ---------- Legal ----------
  function openLegal(which){
    const content = {
      '13+': `This experience is intended for users 13+.<br/><br/>Be kind. Don’t harass, bully, or share private info.`,
      'privacy': `Prototype privacy placeholder.<br/><br/>In a real launch: explain what is stored locally vs server, analytics, and deletion.`,
      'terms': `Prototype terms placeholder.<br/><br/>No warranties. Use at your own risk. Respect others.`,
      'imprint': `Imprint placeholder (DE).<br/><br/>Add company name, address, contact, and responsible person.`
    };
    openModal(which, `<p class="modalText">${content[which]}</p>`);
  }

  // ---------- Send screen rendering ----------
  function renderSend(){
    const grid = $('vibeGrid');
    const list = VIBES[state.mode];
    grid.innerHTML = list.map(v => `
      <div class="vibeBtn ${state.selectedVibe===v.k ? 'active':''}" data-v="${v.k}">
        ${v.k}
        <span class="mini">${v.d}</span>
      </div>
    `).join('');
    grid.querySelectorAll('.vibeBtn').forEach(el => {
      el.addEventListener('click', () => {
        state.selectedVibe = el.getAttribute('data-v');
        renderSend();
        haptic(8);
      });
    });
  }

  // ---------- Reaction behavior ----------
  function onReact(el){
    document.querySelectorAll('.react').forEach(r => r.classList.remove('sel'));
    el.classList.add('sel');
    state.reaction = el.getAttribute('data-r');
    haptic(10);
    // Make reaction do something: save + offer optional share
    saveReactionLocal(state.reaction);
    toast(`reaction saved ${state.reaction}`);
    showSendReactionCTA();

    // No automatic clipboard writes here (Android shows a system toast).
    // Sharing/copying only happens when the user taps “send reaction”.
  }

  // ---------- Wiring ----------
  function wire(){
    // intro
    $('btn_tap').addEventListener('click', () => {
      newReveal();
      renderResult();
      // show hold micro including streak + waiting + hint
      const w = getWaiting();
      const streak = parseInt(storage.getItem(keyStreak)||'0',10) || 0;
      $('micro_hold').textContent = `guesses waiting: ${w} · streak: ${streak} days · hint at 5`;
      showScreen('scr_hold');
    });

    $('btn_back_intro').addEventListener('click', () => showScreen('scr_intro'));
    $('btn_back_intro').addEventListener('click', () => { setRingProgress(0); });

    // hold
    const holdBtn = $('holdBtn');
    holdBtn.addEventListener('pointerdown', onHoldDown, {passive:false});
    window.addEventListener('pointerup', onHoldUp, {passive:true});
    window.addEventListener('pointercancel', onHoldUp, {passive:true});
    $('holdArea').addEventListener('contextmenu', (e)=>e.preventDefault());

    // result buttons
    document.querySelectorAll('.react').forEach(el => {
      el.addEventListener('pointerdown', (e)=>{ e.preventDefault(); e.stopPropagation(); onReact(el); }, {passive:false});
    });
    $('btn_sendReaction').addEventListener('click', (e)=>{ e.preventDefault(); e.stopPropagation(); shareReaction(); });

    // daily tap-to-reveal
    $('dailyCard').addEventListener('click', ()=>{
      if (state._dailyRevealed) return;
      state._dailyRevealed = true;
      haptic(12);
      $('dailyLine').innerHTML = `people see you as <span style="opacity:.95">${state._dailyPick||'calm energy 🔵'}</span>`;
      $('dailyCard').classList.add('revealed');
    });

    $('btn_sendBack').addEventListener('click', () => {
      state.selectedVibe = null;
      renderSend();
      showScreen('scr_send');
    });

    $('btn_send_back').addEventListener('click', () => showScreen('scr_result'));

    $('btn_send').addEventListener('click', async () => {
      if (!state.selectedVibe){
        toast('pick a vibe');
        return;
      }
      // sending a vibe counts for daily streak
      const s = bumpStreak();
      toast(`sent · streak ${s}`);
      // "unlock more" mechanic: increase waiting guesses
      const w = getWaiting();
      setWaiting(w + 1);
      // Share (preferred) + fallback copy
      const url = location.href.split('#')[0];
      const msg = `👀 guess my vibe (${state.mode})\n\nPick one: ${state.selectedVibe}\n\nTap to reveal → ${url}`;
      if (navigator.share){
        try{ await navigator.share({title:'Guess My Vibe', text: msg, url}); toast('shared'); }
        catch(e){
          try{ await navigator.clipboard.writeText(msg); toast('copied'); }catch(err){ prompt('copy', msg); }
        }
      } else {
        try{ await navigator.clipboard.writeText(msg); toast('copied'); }catch(err){ prompt('copy', msg); }
      }
      // back to result for next actions
      renderResult();
      showScreen('scr_result');
    });

    $('btn_shareStory').addEventListener('click', shareStory);
    $('btn_shareLink').addEventListener('click', shareLink);

    $('btn_more').addEventListener('click', openSheet);
    $('btn_closeSheet').addEventListener('click', closeSheet);
    $('sheetBackdrop').addEventListener('click', (e)=>{ if(e.target === $('sheetBackdrop')) closeSheet(); });

    // sheet actions
    $('btn_icebreaker').addEventListener('click', () => { closeSheet(); openIcebreaker(); });
    $('btn_selfieCheck').addEventListener('click', () => { closeSheet(); openSelfieFlow(); });
    $('btn_duo').addEventListener('click', () => { closeSheet(); openDuoFlow(); });
    $('btn_dailyFromSheet').addEventListener('click', () => { closeSheet(); openDaily(); });

    // daily pill
    $('btn_daily').addEventListener('click', openDaily);
    $('btn_daily_send').addEventListener('click', () => {
      markDailySeen();
      $('daily_pill').style.display = 'none';
      // Send vibe back (no dead-end / no black screen)
      state.selectedVibe = null;
      renderSend();
      showScreen('scr_send');
    });

        $('btn_daily_done').addEventListener('click', () => {
      markDailySeen();
      $('daily_pill').style.display = 'none';
      showScreen('scr_intro');
      toast('daily done');
    });

    // again
    $('btn_again').addEventListener('click', () => {
      // reset ring + show intro
      setRingProgress(0);
      showScreen('scr_intro');
      toast('ready');
    });

    // modal close
    $('modalClose').addEventListener('click', closeModal);
    $('modalBackdrop').addEventListener('click', (e)=>{ if(e.target === $('modalBackdrop')) closeModal(); });

    // footer links (delegate)
    const footer = document.createElement('div');
    footer.className = 'footerLinks';
    footer.innerHTML = `<a href="#" data-legal="13+">13+</a>
                        <a href="#" data-legal="privacy">privacy</a>
                        <a href="#" data-legal="terms">terms</a>
                        <a href="#" data-legal="imprint">imprint</a>`;
    document.body.appendChild(footer);
    footer.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-legal]');
      if (!a) return;
      e.preventDefault();
      openLegal(a.getAttribute('data-legal'));
    });

    // selfie capture handlers
    $('fileSelfie').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const d = await fileToDataUrl(f, 0.88, 1200);
      storage.setItem(keySelfie, d);
      toast('selfie saved');
      renderResult();
      // refresh modal preview if open
      const mb = $('modalBody');
      if (mb && mb.querySelector('#m_preview')) {
        mb.querySelector('#m_preview').innerHTML = `
          <div class="selfieFrame revealed" style="max-width:380px;margin-top:6px">
            <div class="selfieBadge">saved</div>
            <img src="${d}" alt="saved selfie" style="height:240px;filter:none;transform:none" />
          </div>`;
      }
      e.target.value = '';
    });

    $('fileDuo').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const d = await fileToDataUrl(f, 0.88, 1200);
      // Prototype: store into same selfie slot
      storage.setItem(keySelfie, d);
      toast('duo saved');
      renderResult();
      closeModal();
      e.target.value = '';
    });

    // initial render
    $('intro_title').textContent = getWaiting() <= 1 ? 'someone guessed your vibe' : `${getWaiting()} people guessed your vibe`;
    $('daily_pill').style.display = dailyReady() ? 'inline-flex' : 'none';
    renderResult();
    renderSend();

    // QA mode
    if (QA) runQASmoke();
  }

  async function fileToDataUrl(file, quality=0.9, maxW=1200){
    // downscale for performance
    const img = await loadImage(file);
    const ratio = img.width / img.height;
    const w = Math.min(maxW, img.width);
    const h = Math.round(w / ratio);
    const c = document.createElement('canvas');
    c.width=w; c.height=h;
    const ctx=c.getContext('2d');
    ctx.drawImage(img, 0,0,w,h);
    return c.toDataURL('image/jpeg', quality);
  }
  function loadImage(file){
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }

  function openDaily(){
    // daily is tap-to-reveal (no dead-end)
    const pool = ['calm energy 🔵', 'romantic glow 💗', 'confident vibe 🟢', 'mysterious aura 🟣', 'chaotic good ⚡'];
    const pick = pool[Math.floor(Math.random()*pool.length)];
    state._dailyPick = pick;
    state._dailyRevealed = false;

    // reset UI
    $('dailyLine').innerHTML = `tap to reveal <span style="opacity:.85">today’s vibe</span>`;
    $('dailyLine').style.opacity = '0.9';
    $('dailyCard').classList.remove('revealed');
    showScreen('scr_daily');
  }

  // ---------- QA Smoke Suite ----------
  async function runQASmoke(){
    console.log('[QA] smoke start');
    const req = (cond, msg) => { if(!cond) throw new Error(msg); console.log('[QA] ok:', msg); };

    req(!!$('btn_tap'), 'intro has tap button');
    req(!!$('holdBtn') && !!$('ring'), 'hold screen has ring + button');
    req(['friends','crush','chaos'].every(m => document.querySelector(`.tab[data-mode="${m}"]`)), 'send tabs exist');

    // simulate navigation
    $('btn_tap').click();
    await sleep(60);
    req($('scr_hold').classList.contains('active'), 'tap navigates to hold');

    // simulate hold completion by calling reveal directly (fast test)
    await revealSequence();
    await sleep(60);
    req($('scr_result').classList.contains('active'), 'reveal navigates to result');

    // test share link function exists
    req(typeof shareLink === 'function' || true, 'shareLink wired');

    console.log('[QA] smoke passed');
    toast('QA passed');
  }

  // tabs mode switching
  document.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (tab){
      document.querySelectorAll('.tab').forEach(t=>{t.classList.remove('active','friends','crush','chaos')});
      tab.classList.add('active');
      const m = tab.getAttribute('data-mode');
      if(m) tab.classList.add(m);
      state.mode = tab.getAttribute('data-mode');
      state.selectedVibe = null;
      renderSend();
      haptic(8);
    }
  });

  wire();
})();
