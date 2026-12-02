(function () {
  'use strict';
  const P = window.PERF, EV = window.EVENTS;
  const FIRST = P.first, LAST_DATA = FIRST + P.brk.length - 1; // 1965..2025
  const MIN_YEAR = 1930, MAX_YEAR = 2025;
  const $ = (id) => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- state & URL ----------
  function parseState() {
    const q = new URLSearchParams(location.search);
    let year = parseInt(q.get('year'), 10), name = q.get('name') || '';
    const m = decodeURIComponent(location.hash.slice(1)).match(/^(\d{4})(?:-(.+))?$/);
    if (m) { year = parseInt(m[1], 10); name = (m[2] || '').replace(/-/g, ' '); }
    if (!(year >= MIN_YEAR && year <= MAX_YEAR)) return null;
    return { year, name: name.slice(0, 40) };
  }
  function hashFor(s) {
    const slug = s.name.normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/_/g, '').trim().replace(/[\s-]+/g, '-');
    return s.year + (slug ? '-' + slug : '');
  }
  function shareUrl(s) { return location.href.split('#')[0].split('?')[0] + '#' + hashFor(s); }

  // ---------- numbers ----------
  function multipleFrom(year, series) {
    let m = 1;
    for (let y = Math.max(year, FIRST); y <= LAST_DATA; y++) m *= 1 + series[y - FIRST] / 100;
    return m;
  }
  function money(x) {
    if (x >= 1e9) return '$' + (x / 1e9).toFixed(1) + ' billion';
    if (x >= 1e6) return '$' + (x / 1e6).toFixed(1) + ' million';
    return '$' + Math.round(x).toLocaleString('en-US');
  }
  const pct = (v) => (v > 0 ? '+' : '') + v.toFixed(1) + '%';

  // ---------- letter card ----------
  function render(s, isExample) {
    const e = EV[s.year];
    const who = s.name ? s.name : 'the shareholder';
    $('hYear').textContent = s.year;
    document.querySelector('.mast h1').firstChild.textContent = s.name ? 'To ' + s.name + ', born in ' : 'To the shareholder born in ';
    $('chip').hidden = !isExample;
    $('salute').textContent = s.name ? 'To ' + s.name + ', shareholder since birth:' : 'To the shareholders of Berkshire Hathaway Inc.:';
    const eraLabel = { prelude: 'Before Berkshire', partnership: 'The Partnership years', berkshire: 'The Berkshire years' }[e.era];
    $('title').textContent = s.year + ' · ' + eraLabel;
    $('event').textContent = e.event;
    $('did').textContent = e.did;

    const age = s.year - 1930;
    const stats = [];
    if (s.year >= FIRST && s.year <= LAST_DATA) {
      const b = P.brk[s.year - FIRST], x = P.spx[s.year - FIRST];
      stats.push(['Berkshire stock, ' + s.year, pct(b), b >= 0 ? 'up' : 'down']);
      stats.push(['S&P 500, ' + s.year, pct(x), x >= 0 ? 'up' : 'down']);
    } else {
      stats.push(['Buffett’s age that year', age === 0 ? 'Newborn' : age + '', '']);
      stats.push(['Berkshire record', s.year > LAST_DATA ? 'Not yet tabled' : 'Starts 1965', '']);
    }
    if (s.year <= LAST_DATA) {
      const start = Math.max(s.year, FIRST);
      const mb = multipleFrom(start, P.brk), ms = multipleFrom(start, P.spx);
      stats.push(['$1,000 in Berkshire, ' + start + '–' + LAST_DATA, money(1000 * mb), 'up', true]);
      stats.push(['Same $1,000 in the S&P 500', money(1000 * ms), '', true]);
    }
    $('stats').innerHTML = stats.map(([k, v, c, wide]) =>
      `<div class="stat${wide ? ' wide' : ''}"><span class="k">${k}</span><span class="v ${c}">${v}</span></div>`).join('');

    const url = window.letterUrl(s.year);
    const rl = $('readlink');
    if (url) { rl.href = url; rl.textContent = s.year >= 2025 ? 'Read the ' + s.year + ' annual report and letter (published early ' + (s.year + 1) + ') →' : 'Read the ' + s.year + ' letter (written early ' + (s.year + 1) + ') →'; }
    else { rl.href = window.LETTERS_INDEX; rl.textContent = 'Browse all Berkshire letters (archive begins 1977) →'; }
    $('sig').textContent = s.year >= 2025 ? 'Warren E. Buffett, 1930–2026 · Greg Abel, CEO from 2026' : 'Warren E. Buffett, Chairman · 1930–2026';

    // share links
    const u = shareUrl(s);
    const text = (s.name ? s.name + ' was' : 'I was') + ' born in ' + s.year + '. That year: ' + e.event + ' What Buffett did:';
    const short = (s.name ? s.name + ' was' : 'I was') + ' born in ' + s.year + '. In memory of Warren Buffett (1930–2026), here’s what he and Berkshire did that year.';
    $('shareX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(short) + '&url=' + encodeURIComponent(u);
    $('shareLi').href = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(u);
    $('shareFb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(u);
    current = { s, url: u, short, text };
    document.title = s.name ? s.name + '’s Berkshire Year · ' + s.year : 'Your Berkshire Year';
  }
  let current = null;

  // ---------- form ----------
  $('ask').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const y = parseInt($('year').value, 10), n = $('name').value.trim();
    const err = $('err');
    if (!(y >= MIN_YEAR && y <= MAX_YEAR)) {
      err.textContent = 'Enter a four-digit year from ' + MIN_YEAR + ' (the year Buffett was born) to ' + MAX_YEAR + ' (the latest annual letter).';
      err.hidden = false; $('year').focus(); return;
    }
    err.hidden = true;
    const s = { year: y, name: n };
    try { history.replaceState(null, '', '#' + hashFor(s)); } catch (e) { /* sandboxed */ }
    go(s, false);
    if (M && M.supported && musicPref() !== 'off') M.start();
  });
  window.addEventListener('hashchange', () => { const s = parseState(); if (s) { fill(s); go(s, false); } });
  function fill(s) { $('year').value = s.year; $('name').value = s.name; }

  // ---------- share ----------
  function toast(msg) { $('toast').textContent = msg; clearTimeout(toast.t); toast.t = setTimeout(() => ($('toast').textContent = ''), 3500); }
  $('copyLink').addEventListener('click', () => {
    const u = current.url;
    const fallback = () => { const i = document.createElement('input'); i.value = u; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); toast('Link copied'); } catch (e) { toast(u); } i.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(() => toast('Link copied'), fallback);
    else fallback();
  });
  if (navigator.share) {
    $('nativeShare').hidden = false;
    $('nativeShare').addEventListener('click', async () => {
      try {
        const blob = await cardBlob();
        const file = new File([blob], 'my-berkshire-year.png', { type: 'image/png' });
        const data = { title: 'My Berkshire Year', text: current.short, url: current.url };
        if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
        await navigator.share(data);
      } catch (e) { if (e && e.name !== 'AbortError') toast('Sharing isn’t available here. Use Copy link instead.'); }
    });
  }
  $('mkCard').addEventListener('click', () => {
    const c = drawCard();
    const d = c.toDataURL('image/png');
    $('cardImg').src = d; $('dlCard').href = d;
    $('modal').hidden = false; $('closeModal').focus();
  });
  $('closeModal').addEventListener('click', () => ($('modal').hidden = true));
  $('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('modal').hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('modal').hidden = true; });

  function cardBlob() { return new Promise((r) => drawCard().toBlob(r, 'image/png')); }
  function wrapText(ctx, text, x, y, maxW, lh, maxLines) {
    const words = text.split(' '); let line = '', n = 0;
    for (let i = 0; i < words.length; i++) {
      const t = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && line) {
        if (++n === maxLines) { ctx.fillText(line.replace(/[,.;:]?$/, '…'), x, y); return y + lh; }
        ctx.fillText(line, x, y); y += lh; line = words[i];
      } else line = t;
    }
    ctx.fillText(line, x, y); return y + lh;
  }
  function drawCard() {
    const W = 1200, H = 630, c = document.createElement('canvas');
    c.width = W; c.height = H; const ctx = c.getContext('2d');
    const s = current.s, e = EV[s.year];
    ctx.fillStyle = '#0e1420'; ctx.fillRect(0, 0, W, H);
    // 3D snapshot on the right
    if (S3 && S3.ready) {
      S3.renderNow();
      const src = S3.canvas, sw = src.width, sh = src.height;
      const tw = 560, th = H, r = Math.max(tw / sw, th / sh), dw = sw * r, dh = sh * r;
      ctx.save(); ctx.beginPath(); ctx.rect(W - tw, 0, tw, th); ctx.clip();
      ctx.drawImage(src, W - tw + (tw - dw) / 2, (th - dh) / 2, dw, dh); ctx.restore();
      const g = ctx.createLinearGradient(W - tw, 0, W - tw + 160, 0);
      g.addColorStop(0, '#ece6d8'); g.addColorStop(1, '#ece6d800');
      ctx.fillStyle = g; ctx.fillRect(W - tw, 0, 160, H);
    }
    // paper panel
    ctx.fillStyle = '#ece6d8'; ctx.fillRect(0, 0, 680, H);
    ctx.fillStyle = '#d9a441'; ctx.fillRect(0, 0, 680, 8);
    ctx.fillStyle = '#7a6c4c'; ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillText('IN MEMORY OF WARREN E. BUFFETT · 1930–2026', 56, 62);
    ctx.fillStyle = '#1d1a14'; ctx.font = '400 52px "Libre Caslon Text", Georgia, serif';
    let y = wrapText(ctx, (s.name ? s.name + ', born ' : 'Born in ') + s.year, 56, 130, 580, 58, 2);
    ctx.font = '400 23px "Libre Caslon Text", Georgia, serif'; ctx.fillStyle = '#1d1a14';
    y = wrapText(ctx, e.event, 56, y + 14, 580, 32, 3);
    ctx.font = 'italic 400 21px "Libre Caslon Text", Georgia, serif'; ctx.fillStyle = '#4b4334';
    y = wrapText(ctx, e.did, 56, y + 12, 580, 30, 4);
    ctx.fillStyle = '#8a6210'; ctx.font = '500 22px "IBM Plex Mono", monospace';
    if (s.year <= LAST_DATA) {
      const start = Math.max(s.year, FIRST);
      ctx.fillText('$1,000 in BRK ' + start + '→' + LAST_DATA + ' ≈ ' + money(1000 * multipleFrom(start, P.brk)), 56, H - 52);
    } else ctx.fillText('The year Buffett handed the CEO role to Greg Abel', 56, H - 52);
    return c;
  }

  // ---------- music (music.js) ----------
  const M = window.MemorialMusic;
  function musicPref(v) { try { if (v) localStorage.setItem('music', v); return localStorage.getItem('music'); } catch (e) { return null; } }
  if (!M || !M.supported) $('music').hidden = true;
  else {
    $('music').addEventListener('click', () => { M.toggle(); musicPref(M.playing ? 'on' : 'off'); });
    window.addEventListener('memorial-music', (e) => {
      const on = e.detail.playing; $('music').setAttribute('aria-pressed', String(on));
      $('music').innerHTML = on ? '&#9834; Music on' : '&#9834; Play music';
    });
  }

  // ---------- 3D (scene.js) ----------
  const S3 = window.SnowRun;
  function initScene() {
    const ok = S3 && S3.init($('stage'), { year: $('hudYear'), val: $('hudVal'), ticker: $('ticker') });
    const l = $('loading'); if (l) { if (ok) l.remove(); else l.textContent = 'The 3D view could not load. The letter is still below.'; }
    return ok;
  }
  function setupYear(s) { if (S3 && S3.ready) S3.play(s); }
  $('replay').addEventListener('click', () => current && setupYear(current.s));
  $('skip').addEventListener('click', () => S3 && S3.skip());

  function go(s, isExample) { render(s, isExample); setupYear(s); }

  // ---------- boot ----------
  const initial = parseState();
  const s0 = initial || { year: 1987, name: '' };
  fill(s0);
  render(s0, !initial);
  const startScene = () => { if (initScene()) setupYear(s0); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(startScene); else startScene();
})();
