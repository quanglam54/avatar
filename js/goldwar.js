/* ⛏️ ĐÀO VÀNG ĐẠI CHIẾN — đào vàng nhiều người chung một mỏ. Cổng hầm mỏ ở cuối Khu giải trí.
 * Game chạy trong khung (arcade/games/goldwar.html); tin nhắn đi qua kênh của Khu giải trí (NET.sendGold).
 * Hết trận game gửi về số xu thưởng (vàng cuối trận đổi ra xu, tối đa 500 xu/trận). */
const GOLDWAR = (() => {
  let sess = null; // { sid, paid, room }
  const S = () => AV.S;
  const GX = 6480, GY = 780;
  const cleanRoom = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const frame = () => document.querySelector('#arcadeView iframe');
  const post = (d) => { const f = frame(); if (f && f.contentWindow) f.contentWindow.postMessage(d, '*'); };

  function play(room) {
    room = cleanRoom(room);
    sess = { sid: Date.now().toString(36), paid: 0, room };
    const v = document.getElementById('arcadeView');
    v.innerHTML = `<div class="arc-bar"><b>⛏️ Đào Vàng Đại Chiến</b><span>Cùng thả móc chung một mỏ · ai gắp trước người đó được · mời bạn bè vào phòng</span><button class="tv-x" data-close>✕ Thoát</button></div>
      <iframe src="arcade/games/goldwar.html?sid=${sess.sid}&pid=${encodeURIComponent(NET.pid || '')}&name=${encodeURIComponent(S().name || 'Bạn')}&room=${room}&v=${Date.now().toString(36)}" title="Đào Vàng Đại Chiến" allow="autoplay; fullscreen"></iframe>`;
    v.classList.add('show');
    v.querySelector('[data-close]').onclick = () => { finish(); UI.closeArcade(); };
    setTimeout(() => { const f = frame(); if (f) f.focus(); }, 300);
    if (NET.mode === 'offline') UI.toast('⚠️ Đang offline — chỉ chơi được với bot', 4000);
  }

  function finish() {
    if (!sess) return;
    NET.sendGold({ k: 'bye', u: NET.pid, rm: sess.room });
    sess = null;
  }

  function reward(m) {
    if (!sess || m.sid !== sess.sid) return;
    if (sess.paid >= 30) return; // chặn gửi thưởng dồn dập
    sess.paid++;
    const coins = Math.max(0, Math.min(500, m.coins | 0));
    if (!coins) return;
    S().coins += coins;
    UI.updateHud();
    AV.markChanged();
    if (AV.quest) AV.quest('arcade');
    const rank = m.rank | 0;
    UI.toast(`⛏️ Đào Vàng Đại Chiến: ${rank ? `hạng ${rank}/${m.players | 0}` : 'xong trận'} · ${(m.gold | 0).toLocaleString('vi-VN')}$ → +${coins} xu`, 4500);
    if (rank === 1 && (m.players | 0) > 1 && NET.sendNews) NET.sendNews(`⛏️ ${S().name} vừa vô địch một trận Đào Vàng Đại Chiến!`);
  }

  window.addEventListener('message', (e) => {
    const m = e.data || {};
    if (m.type === 'gold-net' && sess && m.d && typeof m.d === 'object') NET.sendGold(m.d);
    else if (m.type === 'gold-reward') reward(m);
    else if (m.type === 'gold-room' && sess) sess.room = cleanRoom(m.room);
    else if (m.type === 'gold-friends' && sess) sendFriends();
    else if (m.type === 'gold-invite' && sess) invite(m);
    else if (m.type === 'arcade-close' && sess) finish();
  });

  /** tin của người khác → chuyển vào game đang mở */
  function onNet(m) { if (sess) post({ type: 'gold-in', d: m }); }

  /* ---------- mời bạn bè ---------- */
  function sendFriends() {
    const me = typeof CLOUD !== 'undefined' ? CLOUD.username : '';
    const friends = (S().friends || []).filter((f) => f.username && f.username !== me)
      .map((f) => ({ u: f.username, n: f.name || f.username, on: !!NET.onlineUser(f.username) }))
      .sort((a, b) => b.on - a.on);
    const fu = new Set(friends.map((f) => f.u));
    const near = NET.players().filter((r) => !r.user || !fu.has(r.user)).map((r) => ({ p: r.id, n: r.name }));
    post({ type: 'gold-friends-list', friends, near, me: !!me });
  }
  function invite(m) {
    const to = String(m.to || '').slice(0, 30), toPid = String(m.toPid || '').slice(0, 40);
    if (!to && !toPid) return;
    NET.sendGoldInv({ to, toPid, room: cleanRoom(m.room) });
  }
  function onInvite(m) {
    const me = typeof CLOUD !== 'undefined' ? CLOUD.username : '';
    if (!((m.to && me && m.to === me) || (m.toPid && m.toPid === NET.pid))) return;
    const room = cleanRoom(m.room), who = String(m.name || 'Một người bạn').slice(0, 20);
    if (sess && sess.room === room) return;
    document.querySelectorAll('.invite-card').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'invite-card';
    el.innerHTML = `<div>⛏️ <b>${UI.esc ? UI.esc(who) : who.replace(/[<>&"]/g, '')}</b> rủ bạn chơi <b>Đào Vàng Đại Chiến</b>${room ? ` · phòng riêng <b>${room}</b>` : ''}!</div>
      <div class="row-end"><button class="btn ghost small" data-no>Để sau</button><button class="btn small" data-yes>⛏️ Vào chơi</button></div>`;
    document.body.appendChild(el);
    el.querySelector('[data-no]').onclick = () => el.remove();
    el.querySelector('[data-yes]').onclick = () => { el.remove(); go(room); };
    setTimeout(() => el.remove(), 25000);
  }
  function go(room) {
    if (sess) { finish(); UI.closeArcade(); }
    if (typeof HIDE !== 'undefined' && document.querySelector('#arcadeView.show iframe[src*="hide.html"]')) UI.closeArcade();
    if (AV.currentMap() === 'fun') return play(room);
    AV.teleport('fun', false, GX, GY + 70, '⛏️ Tới Đào Vàng Đại Chiến…');
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (AV.currentMap() === 'fun') { clearInterval(iv); setTimeout(() => play(room), 1200); } else if (Date.now() - t0 > 15000) clearInterval(iv);
    }, 300);
  }

  /** cổng hầm mỏ: núi đá, khung gỗ, xe goòng chở vàng, biển tên */
  function building(c, x, y, t) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(x, y + 4, 250, 24, 0, 0, Math.PI * 2); c.fill();
    // núi đá
    const g = c.createLinearGradient(0, y - 300, 0, y); g.addColorStop(0, '#9c7a5b'); g.addColorStop(1, '#5e4330');
    c.fillStyle = g; c.beginPath();
    c.moveTo(x - 240, y); c.lineTo(x - 210, y - 150); c.lineTo(x - 150, y - 230); c.lineTo(x - 70, y - 290); c.lineTo(x + 10, y - 270);
    c.lineTo(x + 90, y - 300); c.lineTo(x + 170, y - 220); c.lineTo(x + 225, y - 140); c.lineTo(x + 245, y); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.08)';
    c.beginPath(); c.moveTo(x - 70, y - 290); c.lineTo(x + 10, y - 270); c.lineTo(x - 40, y - 200); c.lineTo(x - 120, y - 210); c.closePath(); c.fill();
    // đá nhỏ + vân vàng lấp lánh
    [[-170, -90, 22], [150, -70, 26], [-120, -170, 16], [120, -180, 18], [-20, -230, 14]].forEach(([dx, dy, r], i) => {
      c.fillStyle = '#4b3526'; c.beginPath(); c.arc(x + dx, y + dy, r, 0, Math.PI * 2); c.fill();
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
      c.fillStyle = `rgba(255,212,59,${0.55 + tw * 0.45})`; c.beginPath(); c.arc(x + dx + r * 0.3, y + dy - r * 0.2, r * 0.38, 0, Math.PI * 2); c.fill();
      c.fillStyle = `rgba(255,255,255,${tw})`; c.fillRect(x + dx + r * 0.3 - 1, y + dy - r * 0.2 - 6, 2, 12); c.fillRect(x + dx + r * 0.3 - 6, y + dy - r * 0.2 - 1, 12, 2);
    });
    // miệng hầm
    c.fillStyle = '#1a120c'; c.beginPath(); c.moveTo(x - 66, y); c.lineTo(x - 66, y - 110); c.quadraticCurveTo(x, y - 160, x + 66, y - 110); c.lineTo(x + 66, y); c.fill();
    // khung gỗ
    c.fillStyle = '#8a5a2b'; c.fillRect(x - 80, y - 132, 16, 132); c.fillRect(x + 64, y - 132, 16, 132); c.fillRect(x - 92, y - 146, 184, 20);
    c.fillStyle = '#6b4220'; c.fillRect(x - 92, y - 130, 184, 4);
    // đèn lồng
    const fl = 0.75 + 0.25 * Math.sin(t * 9);
    c.fillStyle = `rgba(255,190,70,${0.25 * fl})`; c.beginPath(); c.arc(x - 72, y - 110, 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd43b'; c.fillRect(x - 78, y - 118, 12, 14);
    // biển tên
    c.fillStyle = '#5c3a1c'; c.beginPath(); c.roundRect(x - 150, y - 228, 300, 62, 10); c.fill();
    c.strokeStyle = '#ffd43b'; c.lineWidth = 3; c.stroke();
    c.font = '900 26px "Be Vietnam Pro", system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 6; c.strokeStyle = '#2b1a0c'; c.strokeText('ĐÀO VÀNG', x, y - 207);
    c.fillStyle = '#ffd43b'; c.fillText('ĐÀO VÀNG', x, y - 207);
    c.font = '800 13px "Be Vietnam Pro", system-ui'; c.fillStyle = '#fff3bf'; c.fillText('ĐẠI CHIẾN · NHIỀU NGƯỜI', x, y - 182);
    // đường ray + xe goòng chở vàng
    c.strokeStyle = '#495057'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(x - 40, y - 4); c.lineTo(x + 230, y - 4); c.moveTo(x - 40, y + 6); c.lineTo(x + 230, y + 6); c.stroke();
    const cx = x + 150 + Math.sin(t * 0.8) * 30;
    c.fillStyle = '#495057'; c.beginPath(); c.moveTo(cx - 40, y - 46); c.lineTo(cx + 40, y - 46); c.lineTo(cx + 32, y - 10); c.lineTo(cx - 32, y - 10); c.closePath(); c.fill();
    c.fillStyle = '#ffd43b'; [[-20, -50, 13], [0, -56, 15], [20, -50, 12]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(cx + dx, y + dy, r, Math.PI, 0); c.fill(); });
    c.fillStyle = '#212529'; [[-22], [22]].forEach(([dx]) => { c.beginPath(); c.arc(cx + dx, y - 8, 8, 0, Math.PI * 2); c.fill(); });
    // chữ vào chơi
    c.fillStyle = (Math.floor(t * 2) % 2) ? '#ffd43b' : '#fab005'; c.font = '900 15px "Be Vietnam Pro", system-ui';
    c.font = '900 14px "Be Vietnam Pro", system-ui'; c.fillText('⛏️ VÀO CHƠI', x, y - 78);
    c.restore();
  }

  return { play, onNet, onInvite, building, GX, GY };
})();
