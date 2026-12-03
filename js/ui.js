/* Giao diện HTML: HUD, bảng chọn, cửa hàng, tủ đồ */
const UI = (() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stack = [];

  const recentToasts = new Map();
  let toastTimes = [];
  function toast(msg, ms = 2600) {
    // không hiện lại thông báo trùng trong 4 giây, giữa màn hình tối đa 2 thông báo
    const now = Date.now(), key = String(msg).replace(/[\d.,]+/g, '#').slice(0, 40);
    if (recentToasts.get(key) > now - 15000) return;
    // tối đa 4 thông báo / 6 giây — dồn dập quá thì bỏ bớt (thông báo dài, quan trọng vẫn hiện)
    toastTimes = toastTimes.filter((t) => t > now - 6000);
    if (toastTimes.length >= 4 && ms < 4500) return;
    toastTimes.push(now);
    recentToasts.set(key, now);
    if (recentToasts.size > 40) recentToasts.clear();
    const box = $('#toasts');
    while (box.children.length >= (window.innerWidth < 600 ? 1 : 2)) box.firstChild.remove();
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), ms - 300);
    setTimeout(() => t.remove(), ms);
  }

  function panel(title, body, opts = {}) {
    const back = document.createElement('div');
    back.className = 'panel-back';
    back.innerHTML = `
      <div class="panel ${opts.wide ? 'wide' : ''}">
        <header><h3>${title}</h3>${opts.locked ? '' : '<button class="x" aria-label="Đóng">✕</button>'}</header>
        <div class="panel-body">${body}</div>
      </div>`;
    $('#panels').appendChild(back);
    const p = { el: back.querySelector('.panel'), body: back.querySelector('.panel-body'), back, onClose: opts.onClose };
    p.close = () => {
      back.remove();
      const i = stack.indexOf(p);
      if (i >= 0) stack.splice(i, 1);
      p.onClose && p.onClose();
    };
    if (!opts.locked) {
      back.querySelector('.x').onclick = p.close;
      back.addEventListener('pointerdown', (e) => { if (e.target === back) p.close(); });
    }
    p.locked = !!opts.locked;
    stack.push(p);
    return p;
  }

  function closeTop() {
    const p = stack[stack.length - 1];
    if (p && !p.locked) p.close();
  }

  const isBlocking = () => stack.length > 0 || (typeof TABLE !== 'undefined' && TABLE.isOpen()) || (typeof CARDROOM !== 'undefined' && CARDROOM.isOpen()) || (typeof BIL !== 'undefined' && BIL.isOpen()) || (typeof RACE !== 'undefined' && RACE.isOpen()) || !!document.querySelector('#arcadeView.show');

  function confirm(text, okText, onOk) {
    const p = panel('Xác nhận', `<p class="confirm-text">${text}</p>
      <div class="row-end"><button class="btn ghost" data-no>Thôi</button><button class="btn" data-ok>${okText}</button></div>`);
    p.body.querySelector('[data-no]').onclick = p.close;
    p.body.querySelector('[data-ok]').onclick = () => { p.close(); onOk(); };
  }

  /* ---------- Vẽ preview nhân vật ---------- */
  function drawAvatar(canvas, look, { scale = 1.6, t = 0, bg = true, headOnly = false } = {}) {
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (bg) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#d0ebff'); g.addColorStop(1, '#b2f2bb');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.save();
    if (headOnly) { ctx.translate(w / 2, h / 2 + (ART.isPainted(look) ? 74 : 55) * scale - 2); }
    else ctx.translate(w / 2, h - 14 * scale / 1.6);
    ctx.scale(scale, scale);
    ART.character(ctx, 0, 0, look, { t, dir: 1 });
    ctx.restore();
  }

  /* ---------- HUD ---------- */
  function updateHud() {
    const S = AV.S;
    $('#hudName').textContent = S.name || 'Người chơi';
    $('#hudLv').textContent = S.level;
    $('#hudXp').style.width = Math.min(100, (S.xp / DATA.xpNeed(S.level)) * 100) + '%';
    $('#hudXpText').textContent = `${S.xp}/${DATA.xpNeed(S.level)} XP`;
    const en = Math.floor(AV.energy ? AV.energy() : 100), eb = $('#hudEn');
    if (eb) { eb.style.width = en + '%'; eb.parentElement.classList.toggle('low', en < 20); $('#hudEnText').textContent = `⚡ ${en}`; }
    $('#hudCoins').textContent = S.coins >= 1e9 ? (Math.floor(S.coins / 1e7) / 100).toLocaleString('vi-VN') + ' tỉ' : S.coins.toLocaleString('vi-VN');
    drawAvatar($('#hudAvatar'), S.look, { scale: 1, headOnly: true, bg: false });
  }

  function setLocation(name) {
    const el = $('#hudLoc');
    el.textContent = name;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  /* ---------- Tạo / sửa nhân vật ---------- */
  function swatches(key, colors, cur) {
    return `<div class="swatches">${colors.map((c) => `<button class="sw ${c === cur ? 'on' : ''}" data-k="${key}" data-v="${c}" style="background:${c}"></button>`).join('')}</div>`;
  }
  function chips(key, items, cur) {
    return `<div class="chips">${items.map((it) => `<button class="chip ${it.id === cur ? 'on' : ''}" data-k="${key}" data-v="${it.id}">${it.name}</button>`).join('')}</div>`;
  }

  function characterEditor(isNew) {
    const S = AV.S;
    const look = { ...S.look };
    let name = S.name;
    const p = panel(isNew ? '✨ Tạo nhân vật của bạn' : '👕 Tủ đồ', '', { wide: true, locked: isNew });
    if (!isNew && typeof WARDROBE !== 'undefined') p.el.querySelector('header h3').insertAdjacentHTML('afterend', '<button class="btn small wd-mine-btn" type="button">✨ Đồ của tôi</button>'), p.el.querySelector('.wd-mine-btn').onclick = () => { p.close(); WARDROBE.mine(); };
    if (!isNew && typeof CLOSET !== 'undefined') { p.el.querySelector('header h3').insertAdjacentHTML('afterend', '<button class="btn small cl-btn" type="button">🎒 Đồ đã mua</button>'); p.el.querySelector('.cl-btn').onclick = () => { p.close(); CLOSET.open(); }; }
    let timer;
    /** Chip chọn món pixel đã sở hữu (chỉ hiện khi đã mua ít nhất 1 món loại đó) */
    const pxChips = (key, label, ownKey, names, none) => {
      const own = (S.owned[ownKey] || []).filter((id) => names[id]);
      if (!own.length) return '';
      return `<label>${label}</label>${chips(key, [{ id: '', name: none }, ...own.map((id) => ({ id, name: names[id] }))], look[key] || '')}`;
    };
    const render = () => {
      const hats = DATA.HATS.filter((h) => S.owned.hats.includes(h.id));
      const accs = DATA.ACCS.filter((a) => (S.owned.accs || ['none']).includes(a.id));
      const styles = DATA.SHIRT_STYLES.filter((s) => S.owned.shirtStyles.includes(s.id));
      p.body.innerHTML = `
        <div class="editor">
          <div class="preview-col">
            <canvas class="preview" id="pv"></canvas>
            <input class="field" id="nameInput" maxlength="16" placeholder="Tên nhân vật" value="${esc(name)}">
            <div class="err" id="nameErr"></div>
          </div>
          <div class="opts">
            <label>Nhân vật</label>${chips('avatar', DATA.AVATARS, (ART.avatarOf(look) || { id: 'custom' }).id)}
            ${ART.avatarOf(look) && (DATA.PAINT_HAIRS[ART.avatarOf(look).id] || []).length > 1 ? `<label>Kiểu tóc (nhân vật vẽ)</label>${chips('phair', DATA.PAINT_HAIRS[ART.avatarOf(look).id], look.phair || '')}` : ''}
            <small class="muted">${ART.avatarOf(look) ? 'Nhân vật vẽ: quần áo ✨ Thời trang 4 mùa mặc được ngay. Mũ, trang sức, kiểu áo, bộ đồ đã mua chỉ hiện khi chọn 🎨 Tự phối đồ.' : 'Đang tự phối đồ: chỉnh màu da, tóc, áo, quần — đồ đã mua ở bên dưới'}</small>
            ${ART.avatarOf(look) && !isNew && ((S.owned.hats || []).length > 1 || (S.owned.accs || []).length > 1 || (S.owned.shirtStyles || []).length > 1 || (S.owned.outfits || []).length) ? `<div class="cl-own"><b>🎒 Bạn đã mua ${(S.owned.hats || []).length - 1 + Math.max(0, (S.owned.accs || []).length - 1) + (S.owned.shirtStyles || []).length - 1 + (S.owned.outfits || []).length} món mũ / trang sức / áo / bộ đồ</b><button class="btn small" type="button" data-tocustom>🎨 Mặc đồ đã mua</button></div>` : ''}
            <div class="vec-opts" ${ART.avatarOf(look) ? 'hidden' : ''}>
            <label>Màu da</label>${swatches('skin', DATA.SKINS, look.skin)}
            <label>Kiểu tóc</label>${chips('hair', DATA.HAIR_STYLES, look.hair)}
            <label>Màu tóc</label>${swatches('hairColor', DATA.HAIR_COLORS, look.hairColor)}
            <label>Màu áo</label>${swatches('shirt', DATA.SHIRT_COLORS, look.shirt)}
            <label>Kiểu áo ${isNew ? '' : '<small>(mua thêm ở Tiệm Thời Trang)</small>'}</label>${chips('shirtStyle', styles, look.shirtStyle)}
            <label>Màu quần</label>${swatches('pants', DATA.PANTS_COLORS, look.pants)}
            ${pxChips('top', 'Áo / váy (bộ đồ)', 'tops', DATA.PX_TOPS, 'Áo cơ bản')}
            ${pxChips('bottom', 'Quần / chân váy', 'bottoms', DATA.PX_BOTTOMS, 'Quần cơ bản')}
            ${pxChips('shoes', 'Giày', 'shoes', DATA.PX_SHOES, 'Giày cơ bản')}
            ${pxChips('back', 'Áo choàng', 'backs', DATA.PX_BACKS, 'Không')}
            <label>Mũ / phụ kiện</label>${chips('hat', hats, look.hat)}
            <label>Trang sức / kính ${isNew ? '' : '<small>(mua ở Tiệm Thời Trang)</small>'}</label>${chips('acc', accs, look.acc || 'none')}
            </div>
          </div>
        </div>
        <div class="row-end">
          ${isNew ? '<button class="btn ghost" data-random>🎲 Ngẫu nhiên</button>' : ''}
          <button class="btn" data-save>${isNew ? 'Bắt đầu chơi ▶' : 'Lưu'}</button>
        </div>`;
      const pv = p.body.querySelector('#pv');
      drawAvatar(pv, look);
      p.body.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => {
        look[b.dataset.k] = b.dataset.v;
        name = p.body.querySelector('#nameInput').value;
        render();
      });
      const tc = p.body.querySelector('[data-tocustom]');
      if (tc) tc.onclick = () => { look.avatar = 'custom'; name = p.body.querySelector('#nameInput').value; render(); };
      const rnd = p.body.querySelector('[data-random]');
      if (rnd) rnd.onclick = () => {
        const pick = (a) => a[Math.floor(Math.random() * a.length)];
        look.skin = pick(DATA.SKINS); look.hair = pick(DATA.HAIR_STYLES).id; look.hairColor = pick(DATA.HAIR_COLORS);
        look.shirt = pick(DATA.SHIRT_COLORS); look.pants = pick(DATA.PANTS_COLORS);
        name = p.body.querySelector('#nameInput').value;
        render();
      };
      p.body.querySelector('[data-save]').onclick = () => {
        const n = p.body.querySelector('#nameInput').value.trim().replace(/\s+/g, ' ');
        if (n.length < 2) { p.body.querySelector('#nameErr').textContent = 'Tên cần ít nhất 2 ký tự.'; return; }
        S.name = n;
        S.look = look;
        AV.markChanged();
        updateHud();
        NET.sendState(isNew ? 'hello' : 'state');
        p.close();
        if (isNew) {
          toast(`Chào mừng ${n} tới thành phố! 🌆`, 3500);
          setTimeout(() => cityMap('start'), 300);
        } else toast('Đã lưu trang phục ✨');
      };
    };
    render();
    let t = 0;
    timer = setInterval(() => { t += 0.05; const pv = p.body.querySelector('#pv'); if (pv) drawAvatar(pv, look, { t }); }, 50);
    p.onClose = () => clearInterval(timer);
    if (isNew) setTimeout(() => p.body.querySelector('#nameInput').focus(), 50);
  }

  /* ---------- Túi đồ ---------- */
  function inventory() {
    const S = AV.S;
    const entries = Object.entries(S.inv).filter(([, n]) => n > 0);
    const now = Date.now();
    const status = (st, cfg, label) => {
      if (!st.fedAt) return `${label}: <b>đói bụng</b> — cần ${cfg.feed} 🌾`;
      const left = Math.ceil(cfg.time - (now - st.fedAt) / 1000);
      return left > 0 ? `${label}: đang sản xuất, còn <b>${AV.fmtDur(left)}</b>` : `${label}: <b>đã sẵn sàng thu hoạch!</b>`;
    };
    const p = panel('🎒 Túi đồ', `
      <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Cấp ${S.level} · ⚡ Năng lượng ${Math.floor(AV.energy())}/100</div>
      <p class="muted small-note">🍽️ Bấm món có nhãn ⚡ để ăn hồi năng lượng. Ăn ở quán, ngủ trên giường cũng hồi sức.</p>
      ${entries.length ? `<div class="inv-grid">${entries.map(([id, n]) => {
        const it = DATA.ITEMS[id];
        const en = AV.edibleEnergy(id);
        return `<div class="inv-item ${en ? 'edible' : ''}" ${en ? `data-eat="${id}" title="Bấm để ăn (+${en} ⚡)"` : ''}><span class="ic">${it.icon}${it.sub ? `<small>${it.sub}</small>` : ''}</span><b>${n}</b><span>${it.name}</span>${en ? `<em>🍽️ +${en}⚡</em>` : ''}</div>`;
      }).join('')}</div>` : '<p class="muted">Túi trống trơn…</p>'}
      <div class="status">
        <div>🐔 ${status(S.coop, DATA.COOP, 'Chuồng gà')}</div>
        ${Object.entries(DATA.PENS).map(([k, P]) => `<div>${P.icon} ${status((S.pen || {})[k] || { fedAt: 0 }, P, P.name)}</div>`).join('')}
      </div>`);
    p.body.querySelectorAll('[data-eat]').forEach((b) => b.onclick = () => { if (AV.eatItem(b.dataset.eat)) { p.close(); inventory(); } });
    return p;
  }

  /* ---------- Chợ ---------- */
  function shop(tab = 'buy') {
    const S = AV.S;
    const p = panel('🛒 Chợ', '', { wide: true });
    const qty = {};

    /** Ô nhập số lượng: nút −/+, ô số, nút nhanh, nút xác nhận hiện tổng tiền */
    const qtyBox = (key, price, max, kind) => {
      const q = Math.max(1, Math.min(qty[key] || 1, Math.max(1, max)));
      qty[key] = q;
      const label = kind === 'buy' ? 'Mua' : 'Bán';
      return `<div class="qty" data-key="${key}" data-price="${price}" data-max="${max}" data-kind="${kind}">
        <div class="qty-row">
          <button class="qbtn" data-step="-1" aria-label="Bớt">−</button>
          <input class="qin" type="number" inputmode="numeric" min="1" max="${max}" value="${q}">
          <button class="qbtn" data-step="1" aria-label="Thêm">+</button>
          <button class="btn small ${kind === 'buy' ? '' : 'sell'}" data-go ${max < 1 ? 'disabled' : ''}>${label} · <span class="qtot">${kind === 'buy' ? '' : '+'}${(q * price).toLocaleString('vi-VN')}</span>💰</button>
        </div>
        <div class="qquick">${[10, 50].filter((n) => n < max).map((n) => `<button data-set="${n}">${n}</button>`).join('')}<button data-set="${max}">${kind === 'buy' ? 'Tối đa' : 'Tất cả'} (${max.toLocaleString('vi-VN')})</button></div>
      </div>`;
    };

    const render = () => {
      let list = '';
      if (tab === 'buy') {
        const afford = (price) => Math.max(0, Math.min(999, Math.floor(S.coins / price)));
        const crops = Object.entries(DATA.CROPS);
        const rows = (arr) => arr.map(([id, c]) => {
          const locked = S.level < c.lvl;
          const have = S.inv['seed_' + id] || 0;
          return `<div class="shop-row ${locked ? 'locked' : ''}">
            <span class="ic">${c.icon}</span>
            <div class="info"><b>Hạt ${c.name.toLowerCase()}</b><small>⏱ ${AV.fmtDur(c.time)} · thu ${c.yield} ${c.icon}/ô · ${c.seed} xu/hạt · đang có ${have}</small></div>
            ${locked ? `<span class="lock">🔒 Cấp ${c.lvl}</span>` : qtyBox('seed_' + id, c.seed, afford(c.seed), 'buy')}
          </div>`;
        }).join('');
        list = '<h4 class="shop-h">🥕 Hạt rau củ (trồng ở Khu Trồng Trọt)</h4>' + rows(crops.filter(([, c]) => c.kind !== 'flower'))
          + '<h4 class="shop-h">🌼 Hạt hoa (trồng ở Vườn Hoa)</h4>' + rows(crops.filter(([, c]) => c.kind === 'flower' || c.kind === 'both'))
          + `<h4 class="shop-h">🧪 Phân bón</h4><div class="shop-row">
            <span class="ic">🧪</span>
            <div class="info"><b>Phân bón</b><small>Cây nhanh hơn ${Math.round(DATA.FERT.cut * 100)}% · ${DATA.FERT.price} xu/gói · đang có ${S.inv.fertilizer || 0}</small></div>
            ${qtyBox('fertilizer', DATA.FERT.price, afford(DATA.FERT.price), 'buy')}
          </div>`;
      } else {
        const items = Object.entries(S.inv).filter(([id, n]) => n > 0 && DATA.ITEMS[id] && DATA.ITEMS[id].sell > 0);
        const total = items.reduce((t, [id, n]) => t + DATA.ITEMS[id].sell * n, 0);
        list = items.length ? items.map(([id, n]) => {
          const it = DATA.ITEMS[id];
          return `<div class="shop-row">
            <span class="ic">${it.icon}</span>
            <div class="info"><b>${it.name}</b><small>Đang có ${n} · ${it.sell} xu/cái</small></div>
            ${qtyBox(id, it.sell, n, 'sell')}
          </div>`;
        }).join('') + `<div class="row-end"><button class="btn" data-sellall>💰 Bán tất cả · +${total.toLocaleString('vi-VN')} xu</button></div>`
          : '<p class="muted">Chưa có nông sản để bán. Hãy thu hoạch ruộng và chuồng trại nhé!</p>';
      }
      const scroll = p.body.querySelector('.shop-list') ? p.body.querySelector('.shop-list').scrollTop : 0;
      p.body.innerHTML = `
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <div class="tabs"><button class="chip ${tab === 'buy' ? 'on' : ''}" data-tab="buy">🌱 Mua hạt giống</button><button class="chip ${tab === 'sell' ? 'on' : ''}" data-tab="sell">💰 Bán nông sản</button></div>
        <div class="shop-list">${list}</div>`;
      p.body.querySelector('.shop-list').scrollTop = scroll;
      p.body.querySelectorAll('[data-tab]').forEach((bt) => bt.onclick = () => { tab = bt.dataset.tab; render(); });

      p.body.querySelectorAll('.qty').forEach((box) => {
        const key = box.dataset.key, price = +box.dataset.price, max = +box.dataset.max, kind = box.dataset.kind;
        const inp = box.querySelector('.qin'), tot = box.querySelector('.qtot');
        const set = (v) => {
          const n = Math.max(1, Math.min(Math.floor(+v) || 1, Math.max(1, max)));
          qty[key] = n;
          inp.value = n;
          tot.textContent = (kind === 'buy' ? '' : '+') + (n * price).toLocaleString('vi-VN');
        };
        inp.oninput = () => { if (inp.value !== '') set(inp.value); };
        inp.onblur = () => set(inp.value);
        inp.onkeydown = (e) => { if (e.key === 'Enter') box.querySelector('[data-go]').click(); };
        box.querySelectorAll('[data-step]').forEach((bt) => bt.onclick = () => set((qty[key] || 1) + +bt.dataset.step));
        box.querySelectorAll('[data-set]').forEach((bt) => bt.onclick = () => set(bt.dataset.set));
        box.querySelector('[data-go]').onclick = () => {
          set(inp.value);
          const n = qty[key];
          if (kind === 'buy') {
            if (key === 'fertilizer') AV.buyFert(n); else AV.buySeed(key.slice(5), n);
          } else AV.sell(key, n);
          qty[key] = 1;
          render();
        };
      });
      const sa = p.body.querySelector('[data-sellall]');
      if (sa) sa.onclick = () => confirm('Bán toàn bộ nông sản trong túi?', 'Bán tất cả', () => { AV.sellAll(); render(); });
    };
    render();
  }

  /* ---------- Tiệm thời trang ---------- */
  function boutique() {
    const S = AV.S;
    const p = panel('👗 Tiệm Thời Trang', '', { wide: true });
    const TABS = [['wear', '✨ Thời trang 4 mùa'], ['set', '🧥 Bộ đồ'], ['shirt', '👗 Váy & áo'], ['hat', '🎩 Mũ'], ['acc', '💍 Trang sức']];
    const tabsHtml = () => `<div class="tabs">${TABS.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-btab="${k}">${l}</button>`).join('')}</div>`;
    /** Tab bộ đồ: mỗi bộ có độ hiếm (viền màu), xem trước trên nhân vật của bạn */
    const renderSets = () => {
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Cấp ${S.level}</div>${tabsHtml()}
        <div class="b-grid sets">${DATA.OUTFITS.map((o) => {
          const r = DATA.RARITY[o.rarity], own = AV.ownsOutfit(o.id), wearing = own && AV.wearingOutfit(o.id), locked = o.lvl && S.level < o.lvl;
          const btn = wearing ? '<button class="btn small ghost" disabled>Đang mặc</button>'
            : own ? `<button class="btn small" data-owear="${o.id}">Mặc bộ này</button>`
              : locked ? `<button class="btn small ghost" disabled>🔒 Cấp ${o.lvl}</button>`
                : `<button class="btn small" data-obuy="${o.id}">Mua · ${o.price.toLocaleString('vi-VN')}💰</button>`;
          return `<div class="b-card set-card" style="--rar:${r.color}"><span class="rar">${r.name}</span><canvas data-opv="${o.id}"></canvas><b>${esc(o.name)}</b><small>${esc(o.desc)}</small>${btn}</div>`;
        }).join('')}</div>
        <p class="muted small-note">Mua bộ nào thì từng món trong bộ cũng về Tủ đồ — phối áo, quần, giày tuỳ thích. Áo của bộ "Áo phông & Jeans" đổi theo màu áo bạn chọn.</p>`;
      p.body.querySelectorAll('[data-btab]').forEach((b) => b.onclick = () => { tab = b.dataset.btab; render(); });
      p.body.querySelectorAll('[data-opv]').forEach((c) => {
        const o = DATA.OUTFITS.find((x) => x.id === c.dataset.opv);
        drawAvatar(c, { ...AV.outfitLook(o), avatar: 'custom' }, { scale: 1.15 });
      });
      p.body.querySelectorAll('[data-obuy]').forEach((b) => b.onclick = () => { if (AV.buyOutfit(b.dataset.obuy)) render(); });
      p.body.querySelectorAll('[data-owear]').forEach((b) => b.onclick = () => { AV.wearOutfit(b.dataset.owear); render(); });
    };
    let tab = typeof WARDROBE !== 'undefined' ? 'wear' : 'set';
    const render = () => {
      if (tab === 'set') return renderSets();
      if (tab === 'wear') {
        p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>${tabsHtml()}<div class="wd-box"></div>`;
        p.body.querySelectorAll('[data-btab]').forEach((b) => b.onclick = () => { tab = b.dataset.btab; render(); });
        return WARDROBE.shop(p.body.querySelector('.wd-box'), render);
      }
      const card = (kind, it) => {
        const KEY = { hat: ['hats', 'hat'], shirt: ['shirtStyles', 'shirtStyle'], acc: ['accs', 'acc'] }[kind];
        const owned = (S.owned[KEY[0]] || ['none']).includes(it.id);
        const wearing = (S.look[KEY[1]] || 'none') === it.id;
        const locked = it.lvl && S.level < it.lvl;
        let btn;
        if (wearing) btn = '<button class="btn small ghost" disabled>Đang mặc</button>';
        else if (owned) btn = `<button class="btn small" data-wear="${kind}:${it.id}">Mặc thử</button>`;
        else if (locked) btn = `<button class="btn small ghost" disabled>🔒 Cấp ${it.lvl}</button>`;
        else btn = `<button class="btn small" data-buy="${kind}:${it.id}">Mua · ${it.price}💰</button>`;
        return `<div class="b-card"><canvas data-pv="${kind}:${it.id}"></canvas><b>${it.name}</b>${btn}</div>`;
      };
      p.body.innerHTML = `
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <div class="tabs">${TABS.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-btab="${k}">${l}</button>`).join('')}</div>
        <div class="b-grid">${tab === 'hat' ? DATA.HATS.filter((h) => h.id !== 'none' && !h.event && !h.set && !h.sky).map((h) => card('hat', h)).join('')
          : tab === 'acc' ? DATA.ACCS.filter((a) => a.id !== 'none' && !a.set && !a.sky).map((a) => card('acc', a)).join('')
            : DATA.SHIRT_STYLES.filter((s) => s.id !== 'plain' && !s.event).map((s) => card('shirt', s)).join('')}</div>
        <p class="muted small-note">Mua xong thay đổi tự do trong 👕 Tủ đồ. Hình xem trước dùng màu áo hiện tại của bạn.</p>`;
      p.body.querySelectorAll('[data-btab]').forEach((b) => b.onclick = () => { tab = b.dataset.btab; render(); });
      p.body.querySelectorAll('[data-pv]').forEach((c) => {
        const [kind, id] = c.dataset.pv.split(':');
        const look = { ...S.look, [{ hat: 'hat', shirt: 'shirtStyle', acc: 'acc' }[kind]]: id };
        drawAvatar(c, { ...look, avatar: 'custom' }, { scale: 1.15 });
      });
      p.body.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => {
        const [kind, id] = b.dataset.buy.split(':');
        AV.buyWear(kind, id);
        render();
      });
      p.body.querySelectorAll('[data-wear]').forEach((b) => b.onclick = () => {
        const [kind, id] = b.dataset.wear.split(':');
        AV.wear(kind, id);
        render();
      });
    };
    render();
  }

  /* ---------- Chọn hạt giống ---------- */
  function seedPicker(tileIndex) {
    const S = AV.S;
    const flowerBed = AV.isFlowerTile(tileIndex);
    const allSeeds = Object.keys(DATA.CROPS).filter((id) => (S.inv['seed_' + id] || 0) > 0 && AV.cropAllowed(tileIndex, id));
    const seeds = allSeeds.filter((id) => SEASON.inSeason(id)), offSeason = allSeeds.filter((id) => !SEASON.inSeason(id));
    const sn = SEASON.now();
    const empty = AV.emptyInBed(tileIndex);
    const p = panel(flowerBed ? '🌼 Trồng hoa' : '🌱 Gieo hạt', seeds.length
      ? `<p class="muted">${sn.icon} Đang là <b>mùa ${sn.name}</b> (ngày ${sn.day}/7). Luống này còn <b>${empty}</b> ô trống.${offSeason.length ? ` Hạt ngoài mùa (chưa gieo được): ${offSeason.map((id) => DATA.CROPS[id].icon).join(' ')}` : ''}</p>
        <div class="shop-list">${seeds.map((id) => {
        const c = DATA.CROPS[id];
        const have = S.inv['seed_' + id];
        return `<div class="shop-row"><span class="ic">${c.icon}</span>
          <div class="info"><b>${c.name}</b><small>⏱ ${AV.fmtDur(c.time)} · thu ${c.yield}/ô · còn ${have} hạt · bán ${c.sell} xu</small></div>
          <button class="btn small ghost" data-one="${id}">Gieo 1 ô</button>
          <button class="btn small" data-all="${id}">Cả luống (${Math.min(have, empty)})</button></div>`;
      }).join('')}</div>`
      : offSeason.length ? `<p class="muted">${sn.icon} Đang là <b>mùa ${sn.name}</b> — hạt bạn có (${offSeason.map((id) => DATA.CROPS[id].icon + ' ' + DATA.CROPS[id].name).join(', ')}) chưa đúng mùa. Mua hạt đúng mùa ở cửa hàng nhé.</p><div class="row-end"><button class="btn" data-shop>🌱 Mở cửa hàng hạt giống</button></div>`
      : `<p class="muted">Bạn chưa có ${flowerBed ? 'hạt giống hoa (cúc, tulip, hướng dương, dâm bụt, hồng)' : 'hạt giống rau củ'}! Ra <b>🌱 Cửa hàng hạt giống</b> ngay cổng nông trại để mua nhé.</p><div class="row-end"><button class="btn" data-shop>🌱 Mở cửa hàng hạt giống</button></div>`);
    const sb = p.body.querySelector('[data-shop]');
    if (sb) sb.onclick = () => { p.close(); seedShop(); };
    p.body.querySelectorAll('[data-one]').forEach((b) => b.onclick = () => { p.close(); AV.plant(tileIndex, b.dataset.one); });
    p.body.querySelectorAll('[data-all]').forEach((b) => b.onclick = () => { p.close(); AV.plantBed(tileIndex, b.dataset.all); });
  }

  /* ---------- Bản đồ thành phố ---------- */
  function drawCity(canvas) {
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const P = (px, py) => [px / 100 * w, py / 100 * h];
    ctx.fillStyle = '#8fd16a'; ctx.fillRect(0, 0, w, h);
    const r = ART.srand(7);
    for (let i = 0; i < 70; i++) { ctx.fillStyle = 'rgba(60,140,50,.25)'; ctx.beginPath(); ctx.arc(r() * w, r() * h, 6 + r() * 10, 0, Math.PI * 2); ctx.fill(); }
    // biển góc phải trên
    ctx.fillStyle = '#f3d9a4';
    ctx.beginPath(); ctx.moveTo(w * 0.7, 0); ctx.quadraticCurveTo(w * 0.82, h * 0.22, w, h * 0.3); ctx.lineTo(w, 0); ctx.fill();
    ctx.fillStyle = '#4dabf7';
    ctx.beginPath(); ctx.moveTo(w * 0.78, 0); ctx.quadraticCurveTo(w * 0.88, h * 0.14, w, h * 0.2); ctx.lineTo(w, 0); ctx.fill();
    // sông
    ctx.strokeStyle = '#4dabf7'; ctx.lineWidth = 22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-10, h * 0.45); ctx.bezierCurveTo(w * 0.2, h * 0.38, w * 0.32, h * 0.62, w * 0.42, h * 0.7); ctx.bezierCurveTo(w * 0.55, h * 0.8, w * 0.6, h * 0.95, w * 0.62, h + 10); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.stroke();
    // đường xe buýt nối các khu
    const hub = P(50, 52);
    ctx.strokeStyle = '#6c6c6c'; ctx.lineWidth = 12;
    DATA.ZONES.forEach((z) => { const p = P(z.x, z.y); ctx.beginPath(); ctx.moveTo(hub[0], hub[1]); ctx.lineTo(p[0], hub[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); });
    ctx.strokeStyle = '#f1e9da'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
    DATA.ZONES.forEach((z) => { const p = P(z.x, z.y); ctx.beginPath(); ctx.moveTo(hub[0], hub[1]); ctx.lineTo(p[0], hub[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); });
    ctx.setLineDash([]);
    // nhà cửa trang trí
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h;
      if (Math.abs(x - hub[0]) < 40 || DATA.ZONES.some((z) => Math.hypot(P(z.x, z.y)[0] - x, P(z.x, z.y)[1] - y) < 55)) continue;
      ctx.fillStyle = ['#fff4e0', '#ffe3e3', '#e7f5ff'][i % 3]; ctx.fillRect(x - 8, y - 6, 16, 12);
      ctx.fillStyle = ['#e8590c', '#c92a2a', '#1971c2'][i % 3];
      ctx.beginPath(); ctx.moveTo(x - 10, y - 6); ctx.lineTo(x, y - 14); ctx.lineTo(x + 10, y - 6); ctx.fill();
    }
    for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h; ctx.fillStyle = '#2f9e44'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
  }

  function cityMap(mode) {
    const fromStop = mode === true, start = mode === 'start';
    const p = panel(start ? '🌆 Bạn muốn đến đâu?' : '🗺️ Bản đồ thành phố', `
      <div class="citymap"><canvas></canvas><div class="zones"></div></div>
      ${start ? '' : '<div class="row-end"><button class="btn ghost small" data-friends>🏡 Thăm nông trại bạn bè</button></div>'}
      <p class="muted small-note">${start ? 'Chào mừng tới thành phố! Chọn khu bạn muốn bắt đầu — sau này đi lại bằng xe buýt 🚌' : fromStop ? 'Chọn nơi muốn đến — xe buýt sẽ tới đón bạn 🚌' : 'Chọn nơi muốn đến — nhân vật sẽ tự đi ra trạm xe buýt 🚌'}</p>`, { wide: true, locked: start });
    const box = p.body.querySelector('.citymap');
    const zones = p.body.querySelector('.zones');
    const render = () => {
      const counts = NET.zoneCounts();
      const cur = start ? null : AV.currentMap();
      zones.innerHTML = DATA.ZONES.map((z) => `
        <button class="zone ${z.id === cur ? 'here' : ''}" data-z="${z.id}" style="left:${z.x}%;top:${z.y}%">
          <span class="zi">${z.icon}</span>${typeof NEWS !== 'undefined' && NEWS.isNew(z.id) ? '<i class="zone-new">MỚI</i>' : ''}
          <b>${z.name}</b>
          <small>${z.id === cur ? '📍 Bạn ở đây' : z.desc}</small>
          ${counts[z.id] ? `<em>👥 ${counts[z.id]}</em>` : ''}
        </button>`).join('');
      zones.querySelectorAll('[data-z]').forEach((b) => b.onclick = () => { p.close(); if (start) AV.teleport(b.dataset.z, true); else rideChooser(b.dataset.z); });
      const fb = p.body.querySelector('[data-friends]');
      if (fb) fb.onclick = () => { p.close(); friendsPanel(); };
    };
    requestAnimationFrame(() => drawCity(box.querySelector('canvas')));
    render();
    const timer = setInterval(render, 2000);
    p.onClose = () => clearInterval(timer);
  }

  /* ---------- Đấu Trường MMA: bảng đặt cược ---------- */
  function arenaPanel() {
    const S = AV.S;
    let amt = 100;
    const p = panel('⚔️ Đấu Trường MMA · Đặt cược', '', { wide: true });
    let lastKey = '';
    const render = (force) => {
      const st = ARENA.state(), my = S.arenaBet && S.arenaBet.r === st.r ? S.arenaBet : null;
      const key = [st.r, st.phase, my && my.amt, S.coins].join('|');
      const tEl = p.body.querySelector('[data-time]');
      if (tEl) tEl.textContent = st.phase === 'bet' ? `🔔 Còn ${Math.ceil(st.left)} giây để đặt cược` : st.phase === 'fight' ? `🥊 Đang đấu hiệp ${st.ri + 1}/3 · tỉ số ${st.score[0]}-${st.score[1]}` : `🏆 ${st.fs[st.sim.win].name} thắng! Trận mới sau ${Math.ceil(st.left)}s`;
      if (!force && key === lastKey) return;
      lastKey = key;
      const card = (f, k) => `<div class="ar-card ${my && my.side === k ? 'mine' : ''}">
          <canvas data-fpv="${k}"></canvas>
          <b>${f.icon} ${f.name}</b>
          <small>❤️ ${f.hp} · ⚔️ ${f.atk.toFixed(1)} · 💨 ${f.spd}</small>
          <div class="ar-odds">x${st.odds[k]}</div>
          <button class="btn" data-side="${k}" ${st.phase !== 'bet' || (my && my.side !== k) ? 'disabled' : ''}>Cược ${f.name}</button>
        </div>`;
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <p class="ar-time" data-time></p>
        <div class="ar-vs">${card(st.fs[0], 0)}<div class="ar-x">VS</div>${card(st.fs[1], 1)}</div>
        <label class="muted">Số xu cược</label>
        <div class="chips">${[100, 500, 1000, 5000, 10000, 50000, 100000].map((v) => `<button class="chip ${amt === v ? 'on' : ''}" data-amt="${v}">${v.toLocaleString('vi-VN')}</button>`).join('')}<button class="chip" data-all>🔥 Tất tay</button></div>
        <input class="field" type="number" min="1" data-amtin value="${amt}" style="margin-top:8px">
        ${my ? `<p class="ar-mine">✅ Bạn đã cược <b>${my.amt.toLocaleString('vi-VN')} xu</b> cho ${st.fs[my.side].icon} ${st.fs[my.side].name} — thắng nhận <b>${Math.floor(my.amt * my.odds).toLocaleString('vi-VN')} xu</b>. Có thể cược thêm cùng bên.</p>` : ''}
        <p class="muted small-note">Mỗi trận Bo3: 20 giây đặt cược → tối đa 3 hiệp, thắng 2 hiệp là thắng trận → công bố kết quả. Thắng nhận xu × tỉ lệ, thua mất xu cược. Ra khỏi đấu trường vẫn được trả thưởng khi trận kết thúc.</p>
        ${(S.arenaLog || []).length ? `<div class="ar-log">${S.arenaLog.slice().reverse().map((l) => `<span class="${l.pay ? 'w' : 'l'}">${l.pay ? '🏆 +' + l.pay.toLocaleString('vi-VN') : '❌ −' + l.amt.toLocaleString('vi-VN')} · ${esc(l.f)}</span>`).join('')}</div>` : ''}`;
      st.fs.forEach((f, k) => {
        const cv = p.body.querySelector(`[data-fpv="${k}"]`), g = cv.getContext('2d'), d = Math.min(2, devicePixelRatio || 1);
        cv.width = 150 * d; cv.height = 110 * d; g.setTransform(d, 0, 0, d, 0, 0);
        g.translate(75, 100); g.scale(f.id === 'dog' || f.id === 'shepherd' ? 1.4 : 0.9, f.id === 'dog' || f.id === 'shepherd' ? 1.4 : 0.9);
        ART.guard(g, 0, 0, f.id, k ? -1 : 1, 0, false, false);
      });
      p.body.querySelectorAll('[data-amt]').forEach((b) => b.onclick = () => { amt = +b.dataset.amt; render(true); });
      p.body.querySelector('[data-all]').onclick = () => { amt = S.coins; render(true); };
      const inp = p.body.querySelector('[data-amtin]');
      inp.oninput = () => { amt = Math.max(0, Math.floor(+inp.value || 0)); };
      p.body.querySelectorAll('[data-side]').forEach((b) => b.onclick = () => { if (ARENA.placeBet(+b.dataset.side, amt)) render(true); });
      render(false);
    };
    render(true);
    const timer = setInterval(() => render(false), 400);
    p.onClose = () => clearInterval(timer);
  }

  /* ---------- Chọn cách đi: xe buýt / taxi Xanh SM / xe máy ---------- */
  function rideChooser(id) {
    const S = AV.S, cur = AV.currentMap();
    const inf = RIDE.canRide(cur, id) ? RIDE.info(cur, id) : null;
    if (!inf) return AV.travelTo(id);
    const z = DATA.ZONES.find((x) => x.id === id) || { icon: '📍', name: id };
    const bikes = (S.bikes || []).map((b) => DATA.BIKES.find((x) => x.id === b)).filter(Boolean);
    const cars = Object.keys(S.evs || {}).map((c) => (DATA.CARS || []).find((x) => x.id === c)).filter(Boolean);
    const ap = DATA.airportOf(id);
    const p = panel(`🚦 Đi tới ${z.icon} ${z.name}`, `
      <p class="ride-route">🛣️ ${inf.streets.map(esc).join(' → ')} <b>· ${inf.km}</b></p>
      <div class="ride-opts">
        ${AV.hasBusStop() ? '<button class="ride-opt" data-v="bus"><span>🚌</span><b>Xe buýt</b><small>Miễn phí · tới ngay</small></button>' : ''}
        <button class="ride-opt plane" data-v="plane"><span>✈️</span><b>Máy bay</b><small>100 xu · hạ cánh ${ap.code}</small></button>
        ${cars.map((c) => { const b = Math.round(S.evs[c.id].bat), need = RIDE.batNeed(c, inf.m); return `<button class="ride-opt bike car ${b < need ? 'lowbat' : ''}" data-v="${c.id}"><canvas data-pv="${c.id}"></canvas><b>${esc(c.name)}</b><small>${b < 20 ? '🪫' : '🔋'} ${b}% · cần ${need}%</small></button>`; }).join('')}
        <button class="ride-opt taxi" data-v="taxi"><span>🚕</span><b>Taxi Xanh SM</b><small>${inf.fare} xu · ngồi ngắm phố</small></button>
        ${bikes.map((b) => `<button class="ride-opt bike" data-v="${b.id}"><canvas data-pv="${b.id}"></canvas><b>${esc(b.name)}</b><small>Tự lái · miễn phí</small></button>`).join('')}
        <button class="ride-opt shop" data-shop><span>🏍️</span><b>${bikes.length ? 'Mua thêm xe' : 'Mua xe máy'}</b><small>Từ ${Math.min(...DATA.BIKES.map((b) => b.price)).toLocaleString('vi-VN')} xu</small></button>
      </div>
      <p class="muted small-note">Đi taxi hoặc xe máy sẽ chạy qua các con phố Hà Nội — có đèn xanh đỏ, quán vỉa hè, gặp người chơi khác trên đường.</p>`);
    p.body.querySelectorAll('[data-pv]').forEach((cv) => requestAnimationFrame(() => RIDE.preview(cv, cv.dataset.pv, S.look)));
    p.body.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => {
      const v = b.dataset.v;
      if (v === 'bus') { p.close(); AV.travelTo(id); return; }
      if (v === 'plane') { if (S.coins < 100) { toast('Không đủ xu mua vé máy bay 😢'); return; } p.close(); AV.spend(100); PLANE.fly(id, z.icon + ' ' + z.name); return; }
      const car = (DATA.CARS || []).find((c) => c.id === v);
      if (car) {
        const b = S.evs[v].bat, need = RIDE.batNeed(car, inf.m);
        if (b < need) {
          confirm(`🪫 <b>${esc(car.name)}</b> còn <b>${Math.round(b)}%</b> pin, quãng đường ${inf.km} cần khoảng <b>${need}%</b>.<br>Ra <b>trạm sạc QL-GREEN</b> trước cổng nông trại để sạc nhé. Vẫn đi? (hết pin giữa đường sẽ phải gọi cứu hộ 150 xu)`, 'Vẫn đi', () => { p.close(); AV.startRide(id, v); });
          return;
        }
        p.close(); AV.startRide(id, v); return;
      }
      if (v === 'taxi') { if (S.coins < inf.fare) { toast('Không đủ xu đi taxi 😢'); return; } p.close(); if (AV.startRide(id, 'taxi')) AV.spend(inf.fare); return; }
      p.close();
      S.bike = v;
      AV.startRide(id, v);
    });
    p.body.querySelector('[data-shop]').onclick = () => { p.close(); bikeShop(id); };
  }

  /** Cửa hàng xe máy */
  function bikeShop(backTo) {
    const S = AV.S;
    const p = panel('🏍️ Cửa hàng xe máy', '', { wide: true });
    const render = () => {
      const own = S.bikes || [];
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <div class="bike-grid">${DATA.BIKES.map((b) => `<div class="bike-card"><canvas data-pv="${b.id}"></canvas>
          <b>${esc(b.name)}</b><small>${esc(b.desc)}</small><small>⚡ Tối đa ${Math.round(b.max / 10)} km/h</small>
          ${own.includes(b.id) ? '<button class="btn small ghost" disabled>✅ Đã có</button>' : `<button class="btn small" data-buy="${b.id}">${b.price.toLocaleString('vi-VN')} xu</button>`}</div>`).join('')}</div>
        <p class="muted small-note">Mua 1 lần dùng mãi. Khi chọn khu trên bản đồ thành phố, chọn xe của bạn để tự lái qua phố.</p>
        ${backTo ? '<div class="row-end"><button class="btn ghost" data-back>⬅ Quay lại chọn xe</button></div>' : ''}`;
      p.body.querySelectorAll('[data-pv]').forEach((cv) => requestAnimationFrame(() => RIDE.preview(cv, cv.dataset.pv, S.look)));
      p.body.querySelectorAll('[data-buy]').forEach((bt) => bt.onclick = () => { if (AV.buyBike(bt.dataset.buy)) render(); });
      const bk = p.body.querySelector('[data-back]');
      if (bk) bk.onclick = () => { p.close(); rideChooser(backTo); };
    };
    render();
  }

  /* ---------- 🚗 Showroom Quang Lâm Fast ---------- */
  function carShop() {
    const S = AV.S;
    const p = panel('🚗 Quang Lâm Fast Showroom', '', { wide: true });
    const render = () => {
      const own = S.evs || {};
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <div class="bike-grid">${DATA.CARS.map((c) => `<div class="bike-card car-card"><canvas data-pv="${c.id}"></canvas>
          <b>${esc(c.name)}</b><small>${esc(c.desc)}</small><small>⚡ ${Math.round(c.max / 10)} km/h · 🔋 đầy pin đi ~${c.range} km</small>
          ${own[c.id] ? `<button class="btn small ghost" disabled>✅ Đã có · ${Math.round(own[c.id].bat)}%</button>` : `<button class="btn small" data-buy="${c.id}">${c.price.toLocaleString('vi-VN')} xu</button>`}</div>`).join('')}</div>
        <p class="muted small-note">Mua xong chọn khu trên 🗺️ bản đồ → chọn xe của bạn để tự lái qua phố Hà Nội. Xe chạy điện: hết pin thì sạc ở <b>trạm QL-GREEN</b> ngay bên cạnh.</p>`;
      p.body.querySelectorAll('[data-pv]').forEach((cv) => requestAnimationFrame(() => RIDE.preview(cv, cv.dataset.pv, S.look)));
      p.body.querySelectorAll('[data-buy]').forEach((bt) => bt.onclick = () => { const c = DATA.CARS.find((x) => x.id === bt.dataset.buy); confirm(`Mua <b>${esc(c.name)}</b> giá <b>${c.price.toLocaleString('vi-VN')} xu</b>?`, 'Mua xe', () => { if (AV.buyCar(c.id)) render(); }); });
    };
    render();
  }
  /** ❤️ Bảng NPC: tim thân thiết + tặng quà */
  function npcPanel(e) {
    const S = AV.S, L = AV.npcLove(e.name), h = AV.npcHearts(e.name), today = new Date().toDateString();
    const P = DATA.NPC_LIKES[e.name] || DATA.NPC_LIKES.default;
    const gifts = Object.entries(S.inv).filter(([id, n]) => n > 0 && DATA.ITEMS[id] && !id.startsWith('seed_') && !['ticket', 'fertilizer', 'pesticide', 'pet_med', 'pet_food'].includes(id));
    const gaveToday = L.gift && L.gift === AV.todayKeyPublic();
    const p = panel(`💬 ${esc(e.name)}`, `<div class="npc-hearts">${Array.from({ length: 10 }, (_, i) => `<span class="${i < h ? 'on' : ''}">${i < h ? '❤️' : '🤍'}</span>`).join('')}</div>
      <p class="muted">Thân thiết ${h}/10 tim · nói chuyện mỗi ngày +10, tặng quà 1 lần/ngày. Đủ 2 / 5 / 10 tim nhận quà lớn!</p>
      <p class="muted small-note">💡 ${esc(e.name)} rất thích: ${h >= 2 ? P.love.map((id) => (DATA.ITEMS[id] || { icon: '❔' }).icon).join(' ') : '??? (thân hơn sẽ biết)'}</p>
      ${gaveToday ? '<p class="game-msg">🎁 Hôm nay bạn đã tặng quà rồi</p>' : gifts.length ? `<div class="ss-grid gift-grid">${gifts.map(([id, n]) => `<button class="ss-cell" data-g="${id}" title="${esc(DATA.ITEMS[id].name)}"><span>${DATA.ITEMS[id].icon}</span><i>${n}</i></button>`).join('')}</div>` : '<p class="muted">Túi chưa có gì để tặng</p>'}`);
    p.body.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { p.close(); AV.npcGift(e, b.dataset.g); });
  }
  /** 📦 Thùng giao hàng */
  function shipBin() {
    const S = AV.S;
    const p = panel('📦 Thùng giao hàng', '');
    AV.shipPayout(); // mở thùng mà đã sang ngày mới → nhận tiền luôn
    const render = () => {
      const sell = Object.entries(S.inv).filter(([id, n]) => n > 0 && DATA.ITEMS[id] && DATA.ITEMS[id].sell > 0 && !id.startsWith('seed_'));
      const sh = S.ship && Object.keys(S.ship.items || {}).length ? S.ship : null;
      const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      const due = sh && sh.day !== today;
      const last = S.shipLast;
      p.body.innerHTML = `<p class="muted">Bỏ đồ vào thùng, <b>sáng hôm sau</b> thương lái thu mua với giá <b>cao hơn 10%</b> so với bán ngay.</p>
        ${last ? `<p class="muted" style="margin:4px 0 8px">✅ Lần nhận gần nhất: <b>+${last.v.toLocaleString('vi-VN')} xu</b> cho ${last.n.toLocaleString('vi-VN')} món · ${new Date(last.at).toLocaleString('vi-VN')}</p>` : ''}
        ${sh ? `<div class="bk-bal"><small>${due ? '⏳ Đã sang ngày mới — đang chờ tải xong tài khoản để nhận tiền' : `Trong thùng (bỏ ngày ${sh.day.split('-').reverse().join('/')} · nhận từ 0h ngày mai)`}</small><b>${AV.shipValue().toLocaleString('vi-VN')} xu</b><small>${Object.entries(sh.items).map(([id, n]) => `${n} ${DATA.ITEMS[id].icon}`).join(' ')}</small></div>` : ''}
        ${sell.length ? `<div class="shop-list">${sell.map(([id, n]) => `<div class="shop-row"><span class="ic">${DATA.ITEMS[id].icon}</span><div class="info"><b>${esc(DATA.ITEMS[id].name)}</b><small>Có ${n} · ~${Math.round(DATA.ITEMS[id].sell * 1.1)} xu/cái</small></div><button class="btn small" data-put="${id}">Bỏ vào</button></div>`).join('')}</div>
        <div class="row-end"><button class="btn" data-all>📦 Bỏ tất cả</button></div>` : '<p class="muted">Túi không có gì bán được</p>'}`;
      p.body.querySelectorAll('[data-put]').forEach((b) => b.onclick = () => { AV.shipPut([b.dataset.put]); render(); });
      const all = p.body.querySelector('[data-all]');
      if (all) all.onclick = () => { AV.shipPut(sell.map(([id]) => id)); render(); };
    };
    render();
  }

  /** 🧑‍🌾 Thuê giúp việc */
  /* ---------- 💊 Nhà thuốc Long Châu cạnh Bệnh viện Zeno: thuốc bổ (+XP, +⚡), thuốc cảm cúm ---------- */
  const PHARMA = [
    { id: 'vitc', icon: '🍊', name: 'Viên sủi Vitamin C', desc: '+40 XP · +10 ⚡', price: 500, xp: 40, en: 10, max: 5 },
    { id: 'ors', icon: '🧃', name: 'Oresol bù nước', desc: '+35 ⚡ năng lượng', price: 800, en: 35, max: 5 },
    { id: 'multi', icon: '💊', name: 'Thuốc bổ tổng hợp', desc: '+180 XP · +20 ⚡', price: 2000, xp: 180, en: 20, max: 4 },
    { id: 'omega', icon: '🐟', name: 'Dầu cá Omega-3 bổ não', desc: '+400 XP', price: 4500, xp: 400, max: 3 },
    { id: 'sam', icon: '🌿', name: 'Hồng sâm Hàn Quốc', desc: '+1.000 XP · +60 ⚡', price: 10000, xp: 1000, en: 60, max: 2 },
    { id: 'flu', icon: '🤧', name: 'Thuốc cảm cúm', desc: 'Đang ốm sốt: khỏi sau 5 phút, không cần khám', price: 3000, flu: true },
  ];
  function pharmacyPanel() {
    const p = panel('💊 Nhà thuốc Long Châu', '', { wide: true });
    const render = () => {
      const S = AV.S, day = AV.todayKeyPublic();
      if (!S.pharm || S.pharm.day !== day) S.pharm = { day, n: {} };
      const sick = AV.isSick();
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · ⚡ ${Math.round(AV.energy())}/100${sick ? ' · 🤒 <b>Đang ốm sốt</b>' : ''}</div>
        <p class="muted">Dược sĩ: "Thuốc bổ uống ngay tại quầy giúp tăng kinh nghiệm và sức khoẻ — mỗi loại có giới hạn trong ngày nhé!"</p>
        <div class="shop-list">${PHARMA.map((x) => {
          const used = S.pharm.n[x.id] || 0, full = x.max && used >= x.max;
          const btn = full ? '<button class="btn small ghost" disabled>Hết lượt hôm nay</button>' : `<button class="btn small" data-ph="${x.id}">${x.price.toLocaleString('vi-VN')} xu</button>`;
          return `<div class="shop-row"><span class="ic">${x.icon}</span><div class="info"><b>${x.name}</b><small>${x.desc}${x.max ? `<span class="ph-tag">${used}/${x.max} hôm nay</span>` : ''}</small></div>${btn}</div>`;
        }).join('')}</div>`;
      p.body.querySelectorAll('[data-ph]').forEach((b) => b.onclick = () => {
        const x = PHARMA.find((y) => y.id === b.dataset.ph);
        if (x.flu && !AV.isSick()) return toast('😊 Bạn đang khoẻ mà — chưa cần uống thuốc cảm');
        if (x.flu && S.sick.cureAt && S.sick.cureAt - Date.now() < 5 * 60000) return toast('💊 Bạn đã dùng thuốc rồi, sắp khỏi rồi đó');
        if (x.en && !x.xp && AV.energy() >= 100) return toast('⚡ Năng lượng đang đầy rồi');
        if (!AV.spend(x.price)) return;
        S.pharm.n[x.id] = (S.pharm.n[x.id] || 0) + 1;
        if (x.flu) { S.sick.cureAt = Date.now() + 5 * 60000; AV.sayMine('🤧 Uống thuốc cảm…'); toast('🤧 Đã uống thuốc cảm cúm — khỏi sốt sau 5 phút', 4500); }
        if (x.en) AV.addEnergy(x.en);
        if (x.xp) AV.earn(0, x.xp);
        if (!x.flu) { AV.sayMine(`${x.icon} Khoẻ ra hẳn!`); toast(`${x.icon} ${x.name}: ${x.desc}`); }
        render();
      });
    };
    render();
  }

  function helperPanel() {
    const S = AV.S, h = S.helper || {}, act = AV.helperActive(), st = h.stats || {};
    const leftH = act ? Math.ceil((h.until - Date.now()) / 3600000) : 0;
    const p = panel('🧑‍🌾 Thuê giúp việc', `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
      ${act ? `<p class="game-msg">✅ Cô giúp việc đang làm · còn <b>${leftH >= 24 ? Math.floor(leftH / 24) + ' ngày ' + (leftH % 24) + ' giờ' : leftH + ' giờ'}</b></p>` : ''}
      <div class="shop-row" data-auto style="cursor:pointer"><span class="ic">${h.auto ? '✅' : '⬜'}</span><div class="info"><b>🧺 Tự thu hoạch: ${h.auto ? 'ĐANG BẬT' : 'đang tắt'}</b><small>${h.auto ? 'Cô tự gặt luống chín, thu trứng / sữa / len, hái cây ăn quả — bạn bè gần như không trộm được nữa. Chạm để tắt.' : 'Bật để cô tự gặt luống chín, thu chuồng, hái cây ăn quả (bạn bè sẽ khó trộm). Chạm để bật.'}</small></div></div>
      <div class="shop-row" data-buyt style="cursor:pointer"><span class="ic">${h.buy ? '✅' : '⬜'}</span><div class="info"><b>🛒 Tự mua khi hết: ${h.buy ? 'ĐANG BẬT' : 'đang tắt'}</b><small>${h.buy ? 'Hết hạt thì cô mua đủ gieo kín ô trống, hết phân bón / thuốc trừ sâu thì mua thêm — trong hạn mức bên dưới. Chạm để tắt.' : 'Bật để cô tự mua hạt giống, phân bón, thuốc trừ sâu khi trong túi hết. Chạm để bật.'}</small></div></div>
      ${h.buy ? (() => {
        const mode = h.seedMode || 'last', pick = h.pick || {}, last = S.lastSown || {}, spent = h.spent && h.spent.day === new Date().toDateString() ? h.spent.n : 0, budget = h.budget == null ? 20000 : h.budget;
        const crops = (flower) => Object.entries(DATA.CROPS).filter(([, c]) => (flower ? c.kind === 'flower' || c.kind === 'both' : c.kind !== 'flower') && S.level >= (c.lvl || 1));
        const opt = (list, sel) => list.map(([id, c]) => `<option value="${id}" ${sel === id ? 'selected' : ''}>${c.icon} ${c.name} · ${c.seed} xu</option>`).join('');
        const nm = (id) => (id && DATA.CROPS[id] ? DATA.CROPS[id].icon + ' ' + DATA.CROPS[id].name : 'chưa có');
        const best = (fl) => { const id = AV.bestSeed(0, (c) => crops(fl).some(([k]) => k === c)); return nm(id); };
        return `<div class="hp-buy" style="display:grid;gap:8px;margin:6px 0 10px;padding:10px;border-radius:14px;background:rgba(255,212,59,.12)">
          <b>🌱 Hết hạt thì mua loại nào?</b>
          <div class="chips">${[['last', '🔁 Loại tôi gieo gần nhất'], ['best', '💰 Loại lời nhất'], ['pick', '✋ Tôi tự chọn']].map(([k, t]) => `<button class="chip ${mode === k ? 'on' : ''}" data-smode="${k}">${t}</button>`).join('')}</div>
          ${mode === 'last' ? `<small class="muted">Ruộng: <b>${nm(last.c)}</b> · Luống hoa: <b>${nm(last.f)}</b> (chưa gieo lần nào thì mua loại lời nhất)</small>` : ''}
          ${mode === 'best' ? `<small class="muted">Lời nhất theo cấp ${S.level} của bạn (${h.auto ? 'lãi mỗi giờ vì cô tự thu hoạch liên tục' : 'lãi mỗi lần gặt'}, cây phải đúng mùa): ruộng <b>${best(false)}</b> · luống hoa <b>${best(true)}</b></small>` : ''}
          ${mode === 'pick' ? `<label class="muted small-note">Ruộng</label><select class="field" data-pick="c">${opt(crops(false), pick.c)}</select><label class="muted small-note">Luống hoa</label><select class="field" data-pick="f">${opt(crops(true), pick.f)}</select><small class="muted">Loại chọn không đúng mùa thì cô mua loại lời nhất.</small>` : ''}
          <b>💰 Hạn mức chi mỗi ngày</b>
          <div class="bk-row"><input class="field" type="number" min="0" step="1000" data-budget value="${budget}"><button class="btn small" data-bsave>Lưu</button></div>
          <small class="muted">Hôm nay cô đã chi <b>${spent.toLocaleString('vi-VN')}</b> / ${(+budget).toLocaleString('vi-VN')} xu · lúa mì cho thú ăn lấy từ lúa thu hoạch (cửa hàng không bán).</small>
        </div>`;
      })() : ''}
      <p class="muted">Cô giúp việc luôn <b>chăm sóc</b>: <b>cho gà, bò, cừu, heo ăn</b> (bằng 🌾 lúa mì trong túi), <b>tưới nước</b>, <b>xịt sâu</b>, <b>bón phân</b> và <b>gieo hạt</b> vào ô trống — dùng 🌱 hạt giống, 🧪 phân bón, 🧴 thuốc trừ sâu <b>có sẵn trong túi của bạn</b>. Làm cả khi bạn ở khu khác (cần mở game).</p>
      <p class="muted small-note">Trong túi: 🌱 ${Object.keys(DATA.CROPS).reduce((a, c) => a + (S.inv['seed_' + c] || 0), 0)} hạt · 🧪 ${S.inv.fertilizer || 0} phân bón · 🧴 ${S.inv.pesticide || 0} thuốc · 🌾 ${S.inv.wheat || 0} lúa mì</p>
      <div class="shop-list">${DATA.HELPER_PLANS.map((pl, i) => `<div class="shop-row"><span class="ic">🧑‍🌾</span><div class="info"><b>Thuê ${pl.label}</b><small>${Math.round(pl.price / pl.days).toLocaleString('vi-VN')} xu/ngày</small></div><button class="btn small" data-plan="${i}">${act ? 'Gia hạn' : 'Thuê'} · ${pl.price.toLocaleString('vi-VN')} xu</button></div>`).join('')}</div>
      ${st.harvest || st.water || st.animal ? `<p class="muted small-note">Đã làm: cho ăn ${st.feed || 0} · thu chuồng ${st.animal || 0} · hái cây ${st.tree || 0} · thu ${st.harvest || 0} · tưới ${st.water || 0} · diệt sâu ${st.spray || 0} · bón phân ${st.fert || 0} · gieo ${st.plant || 0}${st.buy ? ` · đã mua đồ ${st.buy.toLocaleString('vi-VN')} xu` : ''}</p>` : ''}`);
    const reopen = () => { AV.markChanged(); p.close(); helperPanel(); };
    p.body.querySelector('[data-buyt]').onclick = () => { S.helper = { ...(S.helper || {}), buy: !h.buy }; toast(S.helper.buy ? '🛒 Đã bật tự mua — hạn mức ' + (S.helper.budget == null ? 20000 : S.helper.budget).toLocaleString('vi-VN') + ' xu/ngày' : '🛒 Đã tắt tự mua'); reopen(); if (S.helper.buy && act && AV.helperNow) AV.helperNow(); };
    p.body.querySelectorAll('[data-smode]').forEach((b) => b.onclick = () => { S.helper.seedMode = b.dataset.smode; if (b.dataset.smode === 'pick' && !S.helper.pick) { const sel = (fl) => { const o = Object.entries(DATA.CROPS).find(([, c]) => (fl ? c.kind === 'flower' || c.kind === 'both' : c.kind !== 'flower') && S.level >= (c.lvl || 1)); return o && o[0]; }; S.helper.pick = { c: (S.lastSown || {}).c || sel(false), f: (S.lastSown || {}).f || sel(true) }; } reopen(); });
    p.body.querySelectorAll('select[data-pick]').forEach((sl) => sl.onchange = () => { S.helper.pick = { ...(S.helper.pick || {}), [sl.dataset.pick]: sl.value }; AV.markChanged(); toast('🌱 Đã chọn ' + DATA.CROPS[sl.value].icon + ' ' + DATA.CROPS[sl.value].name); });
    const bs = p.body.querySelector('[data-bsave]');
    if (bs) bs.onclick = () => { const v = Math.max(0, Math.min(1e9, Math.floor(+p.body.querySelector('[data-budget]').value || 0))); S.helper.budget = v; toast(`💰 Hạn mức mới: ${v.toLocaleString('vi-VN')} xu/ngày`); reopen(); };
    p.body.querySelector('[data-auto]').onclick = () => { S.helper = { ...(S.helper || {}), auto: !h.auto }; AV.markChanged(); toast(S.helper.auto ? '🧺 Đã bật tự thu hoạch' + (act ? '' : ' — thuê cô giúp việc để cô bắt đầu làm') : '🧺 Đã tắt tự thu hoạch — cây chín để bạn tự hái'); p.close(); helperPanel(); if (S.helper.auto && act && AV.helperNow) AV.helperNow(); };
    p.body.querySelectorAll('[data-plan]').forEach((b) => b.onclick = () => { const pl = DATA.HELPER_PLANS[+b.dataset.plan]; confirm(`Thuê giúp việc <b>${pl.label}</b> giá <b>${pl.price.toLocaleString('vi-VN')} xu</b>?`, 'Thuê', () => { if (AV.hireHelper(pl)) { p.close(); helperPanel(); } }); });
  }

  /** 🏗️ Nâng cấp nhà */
  function houseUpgrade() {
    const S = AV.S, cur = AV.houseLv();
    /** tổng tiền xây từ cấp hiện tại lên cấp lv */
    const costTo = (lv) => DATA.HOUSE_LEVELS.filter((h) => h.lv > cur && h.lv <= lv).reduce((a, h) => a + h.price, 0);
    const p = panel('🏗️ Nâng cấp nhà', '');
    p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Nhà hiện tại: <b>${DATA.HOUSE_LEVELS[cur - 1].icon} ${DATA.HOUSE_LEVELS[cur - 1].name}</b></div>
      <div class="shop-list">${DATA.HOUSE_LEVELS.filter((h) => h.lv >= cur - 1).map((h) => `<div class="shop-row ${h.lv <= cur ? 'owned' : ''}"><span class="ic">${h.icon}</span><div class="info"><b>${h.name}</b><small>${h.desc}</small></div>
        ${h.lv <= cur ? '<button class="btn small ghost" disabled>✅ Đã có</button>' : h.lv === cur + 1 ? `<button class="btn small" data-to="${h.lv}">${h.price.toLocaleString('vi-VN')} xu</button>` : `<button class="btn small ${costTo(h.lv) <= S.coins ? '' : 'ghost'}" data-to="${h.lv}">⏩ ${costTo(h.lv).toLocaleString('vi-VN')}</button>`}</div>`).join('')}</div>
      <p class="muted small-note">Nhà xây được tối đa <b>50 tầng</b> (🗼 Siêu tháp). Bấm ⏩ ở cấp cao hơn để <b>xây vượt</b> một lần (trả tổng tiền các cấp). Lên tầng bằng 🪜 cầu thang (từ nhà 2 tầng) hoặc 🛗 thang máy (từ nhà phố 3 tầng) ở phòng cầu thang bên phải phòng bếp.</p>`;
    p.body.querySelectorAll('[data-to]').forEach((b) => b.onclick = () => {
      const to = +b.dataset.to, n = DATA.HOUSE_LEVELS[to - 1], cost = costTo(to);
      confirm(`${to > cur + 1 ? `⏩ Xây vượt <b>${to - cur} cấp</b> một lần<br>` : ''}Nâng cấp lên <b>${n.icon} ${n.name}</b> với tổng giá <b>${cost.toLocaleString('vi-VN')} xu</b>?`, '🏗️ Xây ngay', () => {
        if (S.coins < cost) return toast(`Không đủ xu 😢 — cần ${cost.toLocaleString('vi-VN')} xu`);
        while (AV.houseLv() < to) if (!AV.upgradeHouse()) break;
        p.close(); houseUpgrade();
      });
    });
  }
  /** 🛗 thang máy: chọn tầng */
  function elevator() {
    const f = AV.floor(), top = AV.houseLv();
    const p = panel('🛗 Thang máy', `<p class="muted">Bạn đang ở tầng <b>${f}</b>. Chọn tầng muốn tới:</p>
      <div class="lift-pad ${top > 6 ? 'many' : ''}">${Array.from({ length: top }, (_, i) => top - i).map((n) => `<button class="lift-btn ${n === f ? 'on' : ''}" data-f="${n}" ${n === f ? 'disabled' : ''}>${n}<small>${n <= 4 ? ['Tầng trệt', 'Phòng ngủ · làm việc', 'Karaoke · rạp phim · gym', 'Sân thượng · hồ bơi'][n - 1] : DATA.floorTheme(n).icon + ' ' + DATA.floorTheme(n).name}</small></button>`).join('')}</div>`);
    p.body.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { p.close(); AV.goFloor(+b.dataset.f, 'lift'); });
  }
  function stairsPick(f, top) {
    const p = panel('🪜 Cầu thang', `<div class="row-end" style="justify-content:center"><button class="btn" data-d>⬇️ Xuống tầng ${f - 1}</button><button class="btn" data-u>⬆️ Lên tầng ${f + 1}</button></div>`);
    p.body.querySelector('[data-d]').onclick = () => { p.close(); AV.goFloor(f - 1, 'stairs'); };
    p.body.querySelector('[data-u]').onclick = () => { p.close(); AV.goFloor(f + 1, 'stairs'); };
  }

  /** ✈️ Quầy vé ở sân bay: chọn khu muốn bay tới */
  function flightDesk() {
    const S = AV.S, here = (AV.debugMap() || {}).airport;
    const list = DATA.ZONES.filter((z) => z.id !== 'sky' && !(here && here.zones.includes(z.id)));
    const p = panel('✈️ QuangLam Air · Quầy bán vé', `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Vé: <b>100 xu</b></div>
      <div class="shop-list">${list.map((z) => { const a = DATA.airportOf(z.id); return `<div class="shop-row"><span class="ic">${z.icon}</span><div class="info"><b>${esc(z.name)}</b><small>Hạ cánh ${a.code} · ${esc(a.name)}</small></div><button class="btn small" data-fly="${z.id}">✈️ Bay</button></div>`; }).join('')}</div>`);
    p.body.querySelectorAll('[data-fly]').forEach((b) => b.onclick = () => {
      if (S.coins < 100) return toast('Không đủ xu mua vé máy bay 😢');
      const z = DATA.ZONES.find((x) => x.id === b.dataset.fly);
      p.close(); AV.spend(100); PLANE.fly(z.id, z.icon + ' ' + z.name);
    });
  }
  function chargeStation() {
    const S = AV.S;
    const p = panel('🔌 Trạm sạc QL-GREEN', '');
    const render = (msg) => {
      const own = Object.keys(S.evs || {}).map((id) => DATA.CARS.find((c) => c.id === id)).filter(Boolean);
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · ⚡ ${DATA.CHARGE_PRICE} xu / 1% pin</div>
        ${msg ? `<p class="game-msg">${msg}</p>` : ''}
        ${own.length ? `<div class="shop-list">${own.map((c) => { const b = Math.round(S.evs[c.id].bat); return `<div class="shop-row"><span class="ic">🚗</span><div class="info"><b>${esc(c.name)}</b>
          <div class="bat-bar ${b <= 20 ? 'low' : ''}"><i style="width:${b}%"></i><span>${b}%</span></div></div>
          <button class="btn small" data-ch="${c.id}" ${b >= 100 ? 'disabled' : ''}>🔌 Sạc đầy · ${Math.ceil(100 - b) * DATA.CHARGE_PRICE} xu</button></div>`; }).join('')}</div>`
          : '<p class="muted">Bạn chưa có ô tô điện. Ghé <b>Quang Lâm Fast Showroom</b> bên cạnh để mua xe nhé!</p>'}`;
      p.body.querySelectorAll('[data-ch]').forEach((bt) => bt.onclick = () => {
        const id = bt.dataset.ch, c = DATA.CARS.find((x) => x.id === id), from = S.evs[id].bat;
        if (S.coins < Math.ceil(100 - from) * DATA.CHARGE_PRICE) return render('⚠️ Không đủ xu để sạc');
        bt.disabled = true;
        const bar = bt.parentElement.querySelector('.bat-bar i'), lab = bt.parentElement.querySelector('.bat-bar span');
        let v = from;
        const iv = setInterval(() => {
          v = Math.min(100, v + 4);
          bar.style.width = v + '%'; lab.textContent = '⚡ ' + Math.round(v) + '%';
          if (v >= 100) { clearInterval(iv); const cost = AV.chargeCar(id); render(cost ? `✅ Đã sạc đầy ${esc(c.name)} · −${cost.toLocaleString('vi-VN')} xu` : ''); }
        }, 80);
      });
    };
    render();
  }

  /* ---------- Tiệm thú cưng ---------- */
  function petShop() {
    const S = AV.S;
    const p = panel('🐶 Tiệm Thú Cưng', '', { wide: true });
    const render = () => {
      p.body.innerHTML = `
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <p class="muted">Thú cưng sẽ đi theo bạn khắp thành phố — người chơi khác cũng nhìn thấy!</p>
        <div class="b-grid">${DATA.PETS.filter((pt) => !pt.event || S.owned.pets.includes(pt.id)).map((pt) => {
          const owned = S.owned.pets.includes(pt.id);
          const using = S.look.pet === pt.id;
          const btn = using ? '<button class="btn small ghost" disabled>Đang dẫn</button>'
            : owned ? `<button class="btn small" data-use="${pt.id}">${pt.id === 'none' ? 'Đi một mình' : 'Dẫn theo'}</button>`
              : `<button class="btn small" data-buy="${pt.id}">Mua · ${pt.price}💰</button>`;
          return `<div class="b-card"><canvas data-pet="${pt.id}"></canvas><b>${pt.name}</b>${btn}</div>`;
        }).join('')}</div>`;
      p.body.querySelectorAll('[data-pet]').forEach((c) => {
        const ctx = c.getContext('2d');
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const g = ctx.createLinearGradient(0, 0, 0, c.clientHeight);
        g.addColorStop(0, '#e6fcf5'); g.addColorStop(1, '#b2f2bb');
        ctx.fillStyle = g; ctx.fillRect(0, 0, c.clientWidth, c.clientHeight);
        if (c.dataset.pet === 'none') { ctx.font = '40px system-ui, "Segoe UI Emoji"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🚶', c.clientWidth / 2, c.clientHeight / 2); return; }
        ctx.save(); ctx.translate(c.clientWidth / 2 - 4, c.clientHeight - 22); ctx.scale(2.2, 2.2);
        ART.pet(ctx, 0, 0, c.dataset.pet, 1, 0, false);
        ctx.restore();
      });
      p.body.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => { AV.buyPet(b.dataset.buy); render(); });
      p.body.querySelectorAll('[data-use]').forEach((b) => b.onclick = () => { AV.wearPet(b.dataset.use); render(); });
    };
    render();
  }

  /* ---------- Bầu cua tôm cá ---------- */
  function bauCua() {
    const S = AV.S;
    const p = panel('🎲 Bầu Cua Tôm Cá', '', { wide: true });
    const BC_CHIPS = [10, 50, 100, 500, 1000, 5000, 10000];
    let chip = 100, bets = {}, lastBets = {}, rolling = false, dice = ['❔', '❔', '❔'], msg = 'Chọn mức cược rồi bấm vào ô để đặt. Ra mấy mặt ăn bấy nhiêu lần!';
    const total = () => Object.values(bets).reduce((a, b) => a + b, 0);
    /** Không đủ xu: báo rõ trên bàn + thông báo nhỏ */
    const enough = (need) => {
      if (S.coins >= need) return true;
      msg = `⚠️ Không đủ xu! Cần <b>${need.toLocaleString('vi-VN')} xu</b> nhưng bạn chỉ còn <b>${S.coins.toLocaleString('vi-VN')} xu</b> — chọn mức cược nhỏ hơn nhé`;
      toast(`Không đủ xu 😢 Cần ${need.toLocaleString('vi-VN')} xu, bạn còn ${S.coins.toLocaleString('vi-VN')} xu`, 3500);
      render();
      return false;
    };
    const render = () => {
      p.body.innerHTML = `
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Đang cược: ${total().toLocaleString('vi-VN')} xu</div>
        <div class="dice">${dice.map((d) => `<span class="die ${rolling ? 'roll' : ''}">${d}</span>`).join('')}</div>
        <p class="game-msg">${msg}</p>
        <div class="chips center">${BC_CHIPS.map((c) => `<button class="chip ${c === chip ? 'on' : ''} ${c > S.coins ? 'poor' : ''}" data-chip="${c}">🪙 ${c.toLocaleString('vi-VN')}</button>`).join('')}</div>
        <form class="bc-custom" data-custom><span>Mức cược khác:</span><input class="field" name="v" type="number" inputmode="numeric" min="1" placeholder="Nhập số xu" value="${BC_CHIPS.includes(chip) ? '' : chip}"><button class="btn small">Dùng</button></form>
        <div class="bc-board">${DATA.BAUCUA.map((s) => `
          <button class="bc-cell" data-bet="${s.id}" ${rolling ? 'disabled' : ''}>
            <span class="ic">${s.icon}</span><b>${s.name}</b>${bets[s.id] ? `<em>${bets[s.id].toLocaleString('vi-VN')}</em>` : ''}
          </button>`).join('')}</div>
        <div class="row-end">
          <button class="btn ghost" data-clear ${rolling || !total() ? 'disabled' : ''}>Huỷ cược</button>
          <button class="btn ghost" data-again ${rolling || total() || !Object.keys(lastBets).length ? 'disabled' : ''}>Cược lại</button>
          <button class="btn" data-roll ${rolling || !total() ? 'disabled' : ''}>🎲 Lắc!</button>
        </div>`;
      p.body.querySelectorAll('[data-chip]').forEach((b) => b.onclick = () => { chip = +b.dataset.chip; if (chip > S.coins) enough(chip); else render(); });
      const cf = p.body.querySelector('[data-custom]');
      cf.onsubmit = (e) => {
        e.preventDefault();
        const v = Math.floor(+cf.v.value);
        if (!v || v < 1) { msg = '⚠️ Nhập số xu muốn cược (từ 1 xu trở lên)'; return render(); }
        chip = v;
        if (!enough(v)) return;
        msg = `Mức cược: <b>${v.toLocaleString('vi-VN')} xu</b> mỗi lần bấm — chọn ô để đặt`;
        render();
      };
      p.body.querySelectorAll('[data-bet]').forEach((b) => b.onclick = () => {
        if (rolling || !enough(chip) || !AV.spend(chip)) return;
        bets[b.dataset.bet] = (bets[b.dataset.bet] || 0) + chip;
        render();
      });
      const clear = p.body.querySelector('[data-clear]');
      clear.onclick = () => { S.coins += total(); bets = {}; AV.saveNow(); updateHud(); render(); };
      p.body.querySelector('[data-again]').onclick = () => {
        const need = Object.values(lastBets).reduce((a, b) => a + b, 0);
        if (!enough(need) || !AV.spend(need)) return;
        bets = { ...lastBets };
        render();
      };
      p.body.querySelector('[data-roll]').onclick = roll;
    };
    const roll = () => {
      rolling = true;
      msg = 'Đang lắc… 🫨';
      let ticks = 0;
      const iv = setInterval(() => {
        dice = dice.map(() => DATA.BAUCUA[Math.floor(Math.random() * 6)].icon);
        render();
        if (++ticks >= 12) {
          clearInterval(iv);
          const res = [0, 1, 2].map(() => DATA.BAUCUA[Math.floor(Math.random() * 6)]);
          dice = res.map((r) => r.icon);
          let win = 0;
          const spent = total();
          for (const [id, b] of Object.entries(bets)) {
            const k = res.filter((r) => r.id === id).length;
            if (k) win += b + b * k;
          }
          const net = win - spent;
          msg = `Ra: <b>${res.map((r) => r.name).join(' · ')}</b> — ${net > 0 ? `🎉 Thắng <b>+${net}</b> xu!` : net === 0 ? 'Hoà vốn 😅' : `😢 Thua <b>${-net}</b> xu`}`;
          if (win) AV.earn(win, 1);
          if (net < 0) AV.houseLoss(-net, 'baucua');
          lastBets = bets;
          bets = {};
          rolling = false;
          render();
        }
      }, 110);
    };
    p.onClose = () => { if (total() && !rolling) { S.coins += total(); AV.saveNow(); updateHud(); } };
    render();
  }

  /* ---------- Bài cào 3 lá ---------- */
  function baiCao() {
    const S = AV.S;
    const p = panel('🃏 Bài Cào 3 Lá', '', { wide: true });
    const SUITS = ['♠', '♣', '♦', '♥'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    let bet = 20, me = [], dealer = [], reveal = false, busy = false, msg = 'Tổng điểm 3 lá lấy hàng đơn vị, cao hơn nhà cái là thắng. Ba Tây (J/Q/K) là to nhất!';
    const val = (c) => (c.r === 'A' ? 1 : ['10', 'J', 'Q', 'K'].includes(c.r) ? 0 : +c.r);
    const score = (h) => h.reduce((s, c) => s + val(c), 0) % 10;
    const baTay = (h) => h.every((c) => ['J', 'Q', 'K'].includes(c.r));
    const label = (h) => (baTay(h) ? 'Ba Tây 👑' : `${score(h)} nút`);
    const card = (c, hidden) => hidden
      ? '<span class="card back">🂠</span>'
      : `<span class="card ${'♦♥'.includes(c.s) ? 'red' : ''}"><b>${c.r}</b><i>${c.s}</i></span>`;
    const render = () => {
      p.body.innerHTML = `
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <div class="hand"><span class="who">Nhà cái ${dealer.length && reveal ? `· ${label(dealer)}` : ''}</span>${dealer.map((c) => card(c, !reveal)).join('') || '<span class="muted">—</span>'}</div>
        <div class="hand"><span class="who">Bạn ${me.length ? `· ${label(me)}` : ''}</span>${me.map((c) => card(c, false)).join('') || '<span class="muted">—</span>'}</div>
        <p class="game-msg">${msg}</p>
        <div class="chips center">${[10, 20, 50, 100].map((c) => `<button class="chip ${c === bet ? 'on' : ''}" data-b="${c}" ${busy ? 'disabled' : ''}>🪙 ${c}</button>`).join('')}</div>
        <div class="row-end"><button class="btn" data-deal ${busy ? 'disabled' : ''}>🃏 Chia bài (${bet} xu)</button></div>`;
      p.body.querySelectorAll('[data-b]').forEach((b) => b.onclick = () => { bet = +b.dataset.b; render(); });
      p.body.querySelector('[data-deal]').onclick = deal;
    };
    const deal = () => {
      if (busy || !AV.spend(bet)) return;
      const deck = [];
      SUITS.forEach((s) => RANKS.forEach((r) => deck.push({ r, s })));
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      me = deck.slice(0, 3); dealer = deck.slice(3, 6);
      reveal = false; busy = true; msg = 'Nhà cái đang lật bài… 🤫';
      render();
      setTimeout(() => {
        reveal = true; busy = false;
        const a = baTay(me), b = baTay(dealer);
        let result;
        if (a && !b) result = 1; else if (b && !a) result = -1; else if (a && b) result = 0;
        else result = Math.sign(score(me) - score(dealer));
        if (result > 0) {
          const win = a ? bet * 3 : bet * 2;
          AV.earn(win, 2);
          msg = `🎉 Bạn thắng <b>+${win - bet}</b> xu!${a ? ' Ba Tây ăn gấp đôi!' : ''}`;
        } else if (result === 0) {
          AV.earn(bet);
          msg = '🤝 Hoà — trả lại tiền cược.';
        } else msg = `😢 Nhà cái thắng, bạn mất ${bet} xu.`;
        render();
      }, 1000);
    };
    render();
  }

  /* ---------- Nhà bếp ---------- */
  function kitchen() {
    const S = AV.S;
    const p = panel('🍳 Nhà Bếp', '', { wide: true });
    const render = () => {
      p.body.innerHTML = `
        <p class="muted">Nấu món ăn từ nông sản để bán được giá cao hơn ở Chợ.</p>
        <div class="shop-list">${DATA.RECIPES.map((r) => {
          const ok = AV.canCook(r);
          const need = Object.entries(r.need).map(([id, n]) => {
            const have = S.inv[id] || 0;
            return `<span class="${have >= n ? 'ok' : 'lack'}">${DATA.ITEMS[id].icon} ${have}/${n}</span>`;
          }).join(' ');
          return `<div class="shop-row">
            <span class="ic">${r.icon}</span>
            <div class="info"><b>${r.name}</b><small class="need">${need} · bán ${r.sell} xu · +${r.xp} XP</small></div>
            <button class="btn small" data-cook="${r.id}" ${ok ? '' : 'disabled'}>🔥 Nấu</button>
          </div>`;
        }).join('')}</div>`;
      p.body.querySelectorAll('[data-cook]').forEach((b) => b.onclick = () => { AV.cook(b.dataset.cook); render(); });
    };
    render();
  }

  /* ---------- Lời mời chơi bài ---------- */
  function tableInvite(from) {
    const old = document.querySelector('.invite-card');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'invite-card';
    el.innerHTML = `<div>🃏 <b>${esc(from)}</b> mời bạn chơi <b>Tiến lên</b>!</div>
      <div class="row-end"><button class="btn ghost small" data-no>Để sau</button><button class="btn small" data-yes>Vào bàn</button></div>`;
    document.body.appendChild(el);
    el.querySelector('[data-no]').onclick = () => el.remove();
    el.querySelector('[data-yes]').onclick = () => { el.remove(); TABLE.openView(); };
    setTimeout(() => el.remove(), 15000);
  }

  /* ---------- Chăm sóc luống: tưới nước, bón phân ---------- */
  function careBed(bed) {
    const p = panel('🌱 Chăm sóc luống', '');
    const render = () => {
      const c = AV.bedCare(bed);
      if (!c.growing) { p.close(); return; }
      p.body.innerHTML = `
        <p class="muted">Luống có <b>${c.growing}</b> cây đang lớn · cây chín sớm nhất còn <b>${AV.fmtDur(c.soonest)}</b>.</p>
        <div class="shop-list">
          <div class="shop-row"><span class="ic">💧</span><div class="info"><b>Tưới nước</b><small>Miễn phí · nhanh hơn ${Math.round(DATA.WATER_CUT * 100)}% · ${c.dry ? c.dry + ' cây chưa tưới' : 'đã tưới hết'}</small></div>
            <button class="btn small" data-water ${c.dry ? '' : 'disabled'}>Tưới</button></div>
          <div class="shop-row"><span class="ic">🧪</span><div class="info"><b>Bón phân</b><small>1 gói/ô · nhanh hơn ${Math.round(DATA.FERT.cut * 100)}% · <b>không bón chỉ thu được ${Math.round(DATA.FERT.noFertYield * 100)}%</b> · ${c.unfert ? c.unfert + ' cây chưa bón' : 'đã bón hết'} · đang có <b>${c.fert}</b> gói</small></div>
            <button class="btn small" data-fert ${c.unfert && c.fert ? '' : 'disabled'}>Bón</button></div>
          <div class="shop-row ${c.pests ? 'quest ready' : ''}"><span class="ic">🧴</span><div class="info"><b>Xịt thuốc trừ sâu</b><small>1 chai/luống · ${c.pests ? '🐛 <b>' + c.pests + ' cây đang bị sâu — không lớn được!</b>' : c.unsprayed ? 'phun phòng trước khi sâu tới' : 'đã phun thuốc'} · đang có <b>${c.pesticide}</b> chai</small></div>
            <button class="btn small" data-spray ${c.unsprayed && c.pesticide ? '' : 'disabled'}>Xịt</button></div>
        </div>
        ${c.fert && c.pesticide ? '' : '<p class="muted small-note">Hết phân bón / thuốc trừ sâu? Mua ở 🌱 Cửa hàng hạt giống cạnh cổng nông trại.</p>'}`;
      p.body.querySelector('[data-water]').onclick = () => { AV.waterBed(bed); render(); };
      p.body.querySelector('[data-fert]').onclick = () => { AV.fertBed(bed); render(); };
      p.body.querySelector('[data-spray]').onclick = () => { AV.sprayBed(bed); render(); };
    };
    render();
  }

  /* ---------- Sự kiện Halloween ---------- */
  function halloweenPanel() {
    const S = AV.S;
    const p = panel('🎃 Lễ hội Halloween', '', { wide: true });
    const end = new Date(new Date().getFullYear(), 10, 1);
    const days = Math.max(0, Math.ceil((end - Date.now()) / 86400000));
    const render = () => {
      const candy = AV.hwCandy();
      const own = (it) => (S.owned[{ hat: 'hats', shirt: 'shirtStyles', pet: 'pets' }[it.kind]] || []).includes(it.id);
      p.body.innerHTML = `
        <div class="hw-head"><b>🍬 ${candy} kẹo</b><span>${AV.hw() ? `Sự kiện còn ${days} ngày` : 'Sự kiện đang tắt (bật trong Cài đặt)'}</span></div>
        <ul class="help hw-help">
          <li>👻 <b>Cho kẹo hay bị ghẹo:</b> bấm vào mọi NPC — mỗi người cho kẹo 1 lần mỗi ngày (Bà Phù Thuỷ cho nhiều nhất!).</li>
          <li>✨ <b>Bí ngô ma lấp lánh</b> giấu ở mọi khu — bấm vào để nhặt 2–4 kẹo, mỗi ngày nạp lại.</li>
        </ul>
        <h4>🧙 Đổi kẹo lấy đồ Halloween</h4>
        <div class="b-grid">${DATA.HALLOWEEN.shop.map((it, i) => `<div class="b-card"><canvas data-hwpv="${i}"></canvas><b>${it.icon} ${it.name}</b>
          ${own(it) ? '<button class="btn small ghost" disabled>Đã có</button>' : `<button class="btn small" data-hwbuy="${i}" ${candy < it.candy ? 'disabled' : ''}>Đổi · ${it.candy} 🍬</button>`}</div>`).join('')}</div>
        <div class="row-end"><button class="btn small ghost" data-ex="10" ${candy < 10 ? 'disabled' : ''}>Đổi 10 🍬 → ${10 * DATA.HALLOWEEN.candyToCoins} xu</button></div>`;
      p.body.querySelectorAll('[data-hwpv]').forEach((c) => {
        const it = DATA.HALLOWEEN.shop[+c.dataset.hwpv];
        const look = { ...S.look };
        if (it.kind === 'hat') look.hat = it.id; else if (it.kind === 'shirt') look.shirtStyle = it.id;
        drawAvatar(c, { ...look, avatar: 'custom' }, { scale: 1.15 });
        if (it.kind === 'pet') { const ctx = c.getContext('2d'); ctx.save(); ctx.translate(c.clientWidth / 2 + 30, c.clientHeight - 14); ctx.scale(1.4, 1.4); ART.pet(ctx, 0, 0, it.id, -1, performance.now() / 1000, false); ctx.restore(); }
      });
      p.body.querySelectorAll('[data-hwbuy]').forEach((b) => b.onclick = () => { AV.hwBuy(DATA.HALLOWEEN.shop[+b.dataset.hwbuy]); render(); });
      const ex = p.body.querySelector('[data-ex]');
      if (ex) ex.onclick = () => { AV.hwExchange(10); render(); };
    };
    render();
  }

  function updateEventBtn() {
    const b = $('#btnEvent');
    if (!b) return;
    const on = AV.hw();
    b.classList.toggle('hide', !on);
    b.dataset.n = AV.hwCandy();
  }

  /* ---------- Thẻ người chơi & thăm nông trại bạn bè ---------- */
  function playerCard(r) {
    const p = panel(`👤 ${esc(r.name)}`, `
      <div class="menu-head"><canvas class="menu-av"></canvas><div><b>${esc(r.name)}</b><small>Cấp ${r.level || 1}${r.user ? ' · @' + esc(r.user) : ' · chơi không tài khoản'}</small></div></div>
      <div class="row-end">
        <button class="btn ghost" data-wave>👋 Vẫy tay</button>
        ${r.id && r.kind === 'remote' ? '<button class="btn" data-rps>✊ Oẳn tù tì</button>' : ''}
        ${r.id && r.kind === 'remote' && typeof CARO !== 'undefined' ? '<button class="btn" data-caro>♟️ Mời chơi caro</button>' : ''}
        ${r.id && r.kind === 'remote' && typeof SPORTS !== 'undefined' && SPORTS.challenge ? '<button class="btn" data-sport>🏸 Mời chơi thể thao</button>' : ''}
        ${r.id && r.kind === 'remote' && typeof BOARD !== 'undefined' ? '<button class="btn" data-board>♟️ Mời chơi cờ</button>' : ''}
        ${r.id && r.kind === 'remote' && AV.currentMap() === 'boxing' ? '<button class="btn" data-box>🥊 Thách đấu võ đài</button>' : ''}
        ${r.user && CLOUD.user && r.user !== CLOUD.username ? (SOCIAL.isFriend(r.user) ? '<button class="btn" data-dm>💬 Nhắn tin</button>' : '<button class="btn" data-add>➕ Kết bạn</button>') + (typeof PHONE !== 'undefined' ? '<button class="btn ghost" data-phone>📱 Gửi số điện thoại</button>' : '') : ''}
        ${r.user ? '<button class="btn" data-visit>🏡 Thăm nông trại</button>' : ''}
      </div>
      ${r.user ? '' : '<p class="muted small-note">Người này chưa có tài khoản nên chưa thăm nông trại được.</p>'}`);
    drawAvatar(p.body.querySelector('.menu-av'), r.look || AV.S.look, { scale: 0.9 });
    p.body.querySelector('[data-wave]').onclick = () => { p.close(); AV.say(`👋 Chào ${r.name}!`); };
    const ad = p.body.querySelector('[data-add]');
    if (ad) ad.onclick = () => { p.close(); SOCIAL.addFriend(r.user); };
    const ph = p.body.querySelector('[data-phone]');
    if (ph) ph.onclick = () => {
      if (!PHONE.has()) return toast('📱 Bạn chưa có điện thoại — mua ở ZenoPhone / Thế Giới Dế Yêu cạnh Quang Lâm Fast');
      if (!PHONE.hasSim()) return toast('📶 Điện thoại chưa có SIM — mua SIM ở ZenoPhone / Thế Giới Dế Yêu để có số');
      p.close();
      if (SOCIAL.isFriend(r.user)) { SOCIAL.sendCard((AV.S.friends || []).find((f) => f.username === r.user)); return; }
      SOCIAL.addFriend(r.user, { phone: PHONE.myNum() });
      toast(`📱 Đã gửi số ${PHONE.pretty(PHONE.myNum())} cho ${r.name} — họ đồng ý là thành bạn bè, nhắn tin được ngay`, 5000);
    };
    const dm = p.body.querySelector('[data-dm]');
    if (dm) dm.onclick = () => { p.close(); SOCIAL.openChat((AV.S.friends || []).find((f) => f.username === r.user)); };
    const rp = p.body.querySelector('[data-rps]');
    if (rp) rp.onclick = () => { p.close(); RPS.challenge(r); };
    const cr = p.body.querySelector('[data-caro]');
    if (cr) cr.onclick = () => { p.close(); CARO.challenge(r); };
    const spb = p.body.querySelector('[data-sport]');
    if (spb) spb.onclick = () => { p.close(); SPORTS.challenge(r); };
    const bgb = p.body.querySelector('[data-board]');
    if (bgb) bgb.onclick = () => { p.close(); BOARD.challenge(r); };
    const bx = p.body.querySelector('[data-box]');
    if (bx) bx.onclick = () => { p.close(); BOX.challenge(r); };
    const v = p.body.querySelector('[data-visit]');
    if (v) v.onclick = () => { p.close(); AV.visitFarm(r.user); };
  }

  function friendsPanel() {
    const p = panel('🏡 Thăm nông trại bạn bè', '', { wide: true });
    if (!CLOUD.user) {
      p.body.innerHTML = `<p class="muted">Cần đăng nhập tài khoản để thăm nông trại của bạn bè và để bạn bè thăm nông trại của bạn.</p>
        <div class="row-end"><button class="btn" data-login>🔐 Đăng nhập / Tạo tài khoản</button></div>`;
      p.body.querySelector('[data-login]').onclick = () => { p.close(); authPanel(false); };
      return;
    }
    const visiting = AV.visiting();
    p.body.innerHTML = `
      <p class="muted">Gõ <b>tên đăng nhập</b> của bạn bè hoặc chọn trong danh sách. Ở nông trại bạn bè, bấm ô ruộng để <b>💧 tưới giúp</b> (mỗi ngày 1 lần mỗi bạn, cả hai đều được thưởng), hoặc bấm ô đã chín để <b>🥷 hái trộm</b> (tối đa 3 ô/ngày — coi chừng thú giữ nhà cắn bị phạt xu!). Tên đăng nhập của bạn: <b>@${esc(CLOUD.username)}</b></p>
      <form class="fsearch"><input class="field" name="u" placeholder="Tên đăng nhập của bạn bè" maxlength="20" autocomplete="off"><button class="btn">🔍 Thăm</button></form>
      ${visiting ? '<div class="row-end"><button class="btn ghost" data-home>🌾 Về nông trại của mình</button></div>' : ''}
      <h4>Người chơi gần đây</h4>
      <div class="shop-list" id="flist"><p class="muted">⏳ Đang tải…</p></div>`;
    const f = p.body.querySelector('form');
    f.onsubmit = (e) => { e.preventDefault(); const u = f.u.value.trim(); if (u) { p.close(); AV.visitFarm(u); } };
    const h = p.body.querySelector('[data-home]');
    if (h) h.onclick = () => { p.close(); AV.goHomeFarm(); };
    CLOUD.recentFarms().then((rows) => {
      const list = p.body.querySelector('#flist');
      if (!list) return;
      const ago = (t) => { const m = Math.floor((Date.now() - new Date(t).getTime()) / 60000); return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.floor(m / 60) + ' giờ trước' : Math.floor(m / 1440) + ' ngày trước'; };
      const others = (rows || []).filter((r) => r.username && r.username !== CLOUD.username);
      list.innerHTML = others.length ? others.map((r) => `<div class="shop-row"><span class="ic">🏡</span>
        <div class="info"><b>${esc(r.name)}</b><small>@${esc(r.username)} · Cấp ${r.level} · chơi ${ago(r.updated_at)}</small></div>
        <button class="btn small" data-v="${esc(r.username)}">🏡 Thăm</button></div>`).join('') : '<p class="muted">Chưa có người chơi nào khác.</p>';
      list.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { p.close(); AV.visitFarm(b.dataset.v); });
    }).catch((e) => { const list = p.body.querySelector('#flist'); if (list) list.innerHTML = `<p class="muted">⚠️ ${esc(e.message)}</p>`; });
    setTimeout(() => f.u.focus(), 60);
  }

  function updateVisitBar(v) {
    const bar = $('#visitBar');
    if (!bar) return;
    bar.classList.toggle('show', !!v);
    if (v) {
      bar.innerHTML = `🏡 Đang thăm nông trại của <b>${esc(v.data.name)}</b> <small>· bấm ô ruộng để 💧 tưới giúp, ô chín để 🥷 hái trộm</small><button data-home>🌾 Về nhà mình</button>`;
      bar.querySelector('[data-home]').onclick = () => AV.goHomeFarm();
    }
  }

  /* ---------- Máy game (chơi trong khung, không rời khỏi Avatar) ---------- */
  function arcade(id) {
    const g = DATA.ARCADE.find((x) => x.id === id);
    if (!g) return;
    if (g.native) return typeof ARCADE2 !== 'undefined' ? ARCADE2.play(id) : toast('Máy game đang khởi động, tải lại trang nhé');
    try { localStorage.setItem('gh_name', JSON.stringify(AV.S.name || 'Khách')); } catch (e) { /* bỏ qua */ }
    const v = $('#arcadeView');
    v.innerHTML = `<div class="arc-bar"><b>${g.icon} ${g.name}</b><span>Điểm càng cao thưởng càng nhiều xu (tối đa 40 xu/ván)</span><button class="tv-x" data-close>✕ Thoát</button></div>
      <iframe src="arcade/games/${id}.html" title="${g.name}"></iframe>`;
    v.classList.add('show');
    v.querySelector('[data-close]').onclick = closeArcade;
  }
  /** 🏎️ Đua xe 3D (game Babylon.js nhúng trong khung) */
  function race3d() {
    const v = $('#arcadeView');
    v.innerHTML = `<div class="arc-bar"><b>🏎️ Đua Xe 3D</b><span>Về nhất được nhiều xu nhất · độ khó & số vòng càng cao thưởng càng lớn</span><button class="tv-x" data-close>✕ Thoát</button></div>
      <iframe src="arcade/games/race3d.html?v=${Date.now().toString(36)}" title="Đua Xe 3D" allow="autoplay; fullscreen"></iframe>`;
    v.classList.add('show');
    v.querySelector('[data-close]').onclick = closeArcade;
    setTimeout(() => { const f = v.querySelector('iframe'); if (f) f.focus(); }, 300);
  }
  /** cổng xuất phát: vào thẳng đua 3D */
  function raceStart() { race3d(); }
  /** 🏆 Bảng Vàng: thành tích đua 3D */
  function race3dStats() {
    const S = AV.S, t = S.race3dBest;
    const p = panel('🏆 Bảng Vàng Đua Xe', `<div class="bk-bal"><small>Số lần về nhất</small><b>🏆 ${S.race3dWins || 0}</b><small>⏱️ Thời gian về đích nhanh nhất: ${t ? Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0') : 'chưa có'}</small></div>
      <p class="muted">Thưởng mỗi ván theo thứ hạng × độ khó × số vòng: về nhất mức Vừa 3 vòng được 100 xu, mức Khó 5 vòng ~270 xu.</p>
      <div class="row-end"><button class="btn" data-go>🏎️ Vào đua ngay</button></div>`);
    p.body.querySelector('[data-go]').onclick = () => { p.close(); race3d(); };
  }
  function closeArcade() {
    const v = $('#arcadeView');
    v.classList.remove('show');
    v.innerHTML = '';
  }
  const arcadeOpen = () => $('#arcadeView').classList.contains('show');

  /* ---------- Gara xe ---------- */
  function garage() {
    const S = AV.S;
    const p = panel('🔧 Gara xe', '', { wide: true });
    const render = () => {
      S.cars = S.cars || ['basic'];
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Kỷ lục đua: <b>${S.bestRace ? S.bestRace.toFixed(1) + 's' : 'chưa có'}</b></div>
        <div class="shop-list">${RACE.CARS.map((c) => {
          const owned = S.cars.includes(c.id), using = (S.car || 'basic') === c.id, locked = c.lvl && S.level < c.lvl;
          const btn = using ? '<button class="btn small ghost" disabled>Đang dùng</button>'
            : owned ? `<button class="btn small" data-use="${c.id}">Dùng xe này</button>`
              : locked ? `<span class="lock">🔒 Cấp ${c.lvl}</span>` : `<button class="btn small" data-buy="${c.id}">Mua · ${c.price}💰</button>`;
          return `<div class="shop-row"><span class="ic">🏎️</span><div class="info"><b>${c.name}</b><small>Tốc độ ×${c.speed}${c.price ? '' : ' · miễn phí'}</small></div>${btn}</div>`;
        }).join('')}</div>
        <p class="muted small-note">Màu xe chọn ngay trước khi đua ở cổng xuất phát.</p>`;
      p.body.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => { RACE.buyCar(b.dataset.buy); render(); });
      p.body.querySelectorAll('[data-use]').forEach((b) => b.onclick = () => { S.car = b.dataset.use; AV.saveNow(); render(); });
    };
    render();
  }

  /* ---------- Rương cất đồ trong nhà ---------- */
  function storage() {
    const S = AV.S;
    const p = panel('📦 Rương cất đồ', '', { wide: true });
    const list = (obj, toChest) => {
      const items = Object.entries(obj || {}).filter(([id, n]) => n > 0 && DATA.ITEMS[id]);
      return items.length ? items.map(([id, n]) => `<div class="shop-row"><span class="ic">${DATA.ITEMS[id].icon}</span>
        <div class="info"><b>${DATA.ITEMS[id].name}</b><small>× ${n}</small></div>
        <button class="btn small ${toChest ? '' : 'ghost'}" data-move="${id}" data-to="${toChest ? 1 : 0}">${toChest ? 'Cất vào rương →' : '← Lấy ra túi'}</button></div>`).join('')
        : '<p class="muted">Trống</p>';
    };
    const render = () => {
      p.body.innerHTML = `<p class="muted">Đồ cất trong rương được giữ an toàn, không bị bán nhầm ở Chợ. Muốn bán thì lấy ra túi trước.</p>
        <div class="store-cols"><div><h4>🎒 Túi đồ</h4><div class="shop-list">${list(S.inv, true)}</div></div>
        <div><h4>📦 Rương</h4><div class="shop-list">${list(S.storage, false)}</div></div></div>`;
      p.body.querySelectorAll('[data-move]').forEach((b) => b.onclick = () => { AV.storeItem(b.dataset.move, b.dataset.to === '1'); render(); });
    };
    render();
  }

  /* ---------- Chuồng thú giữ nhà ---------- */
  function guardShop() {
    const S = AV.S;
    const p = panel('🐕 Chuồng Thú Giữ Nhà', '', { wide: true });
    const paint = (c, id) => {
      const ctx = c.getContext('2d');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gr = ctx.createLinearGradient(0, 0, 0, c.clientHeight);
      gr.addColorStop(0, '#fff4e6'); gr.addColorStop(1, '#b2f2bb');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, c.clientWidth, c.clientHeight);
      const sc = ({ dog: 1.6, shepherd: 1.4, tiger: 1.2, lion: 1.15, trex: 1.0, dragon: 0.95 }[id] || 1.3) * c.clientHeight / 120;
      ctx.save(); ctx.translate(c.clientWidth / 2 - 8 * sc, c.clientHeight - 16 * c.clientHeight / 120); ctx.scale(sc, sc);
      ART.guard(ctx, 0, 0, id, 1, 0, false, false);
      ctx.restore();
    };
    const render = () => {
      const team = S.guard || [], full = team.length >= DATA.GUARD_MAX;
      const safe = team.reduce((pr, id) => pr * (1 - DATA.GUARDS.find((g) => g.id === id).bite), 1);
      const maxFine = Math.min(1000, team.reduce((sum, id) => sum + DATA.GUARDS.find((g) => g.id === id).fine, 0));
      p.body.innerHTML = `
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <p class="muted">Nuôi tối đa <b>${DATA.GUARD_MAX} con</b> cùng canh nông trại (mua trùng loại cũng được). Bạn bè sang <b>hái trộm</b> ô đã chín có thể bị <b>nhiều con cắn cùng lúc</b> — tiền phạt cộng dồn và về túi bạn!</p>
        <h4>🛡️ Đội canh nhà của bạn (${team.length}/${DATA.GUARD_MAX})</h4>
        ${team.length ? `<div class="guard-team">${team.map((id, k) => { const g = DATA.GUARDS.find((x) => x.id === id); const H = AV.guardHurtList(), hv = H[k], hurt = AV.hurtOf(H, k), healing = hurt && typeof hv === 'number' && hv > 1;
          const sick = hv >= AV.SICK, exp = (S.guardExp || [])[k] || 0, dLeft = Math.max(0, Math.ceil((exp - Date.now()) / 86400000));
          return `<div class="g-slot ${hurt ? 'hurt' : ''}"><canvas data-team="${id}"></canvas><b>${g.name}</b>${sick ? `<small class="hurt-tag">🤒 Bị ốm — không canh nhà! Cho uống 💊 thuốc, quá ${DATA.GUARD_LEAVE_DAYS} ngày sẽ bỏ đi</small><div class="row-end"><button class="btn small" data-med="${k}">💊 Thuốc (${S.inv.pet_med || 0})</button></div>` : !hurt ? `<small>💚 Khoẻ · còn ${dLeft} ngày (sau đó cần thuốc)</small>` : ''}${hurt && !sick ? (`<small class="hurt-tag">🤕 Bị thương — không canh nhà${healing ? ` · tự khỏi sau ${Math.ceil((hv - Date.now()) / 60000)} phút` : ''}</small><div class="row-end"><button class="btn small" data-med="${k}">💊 Thuốc (${S.inv.pet_med || 0})</button><button class="btn small ghost" data-food="${k}">🦴 Cho ăn (${S.inv.pet_food || 0})</button></div>`) : ''}<button class="btn small ghost" data-sell="${k}">Bán · ${Math.floor(g.price / 2).toLocaleString('vi-VN')}💰</button></div>`; }).join('')}</div>
          <p class="muted small-note">Kẻ trộm có <b>${Math.min(99, Math.round((1 - safe) * 100))}%</b> bị cắn, bị phạt tới <b>${maxFine} xu</b> mỗi lần.</p>`
          : '<p class="muted">Chưa có con nào canh nhà — bạn bè hái trộm thoải mái đó 😅</p>'}
        <h4>🛒 Mua thêm</h4>
        <div class="b-grid">${DATA.GUARDS.filter((g) => g.id !== 'none').map((g) => {
          const n = team.filter((id) => id === g.id).length;
          const btn = full ? '<button class="btn small ghost" disabled>Đã đủ 5 con</button>' : `<button class="btn small" data-buy="${g.id}">Mua · ${g.price.toLocaleString('vi-VN')}💰</button>`;
          return `<div class="b-card"><canvas data-guard="${g.id}"></canvas><b>${g.icon} ${g.name}${n ? ` <small>× ${n}</small>` : ''}</b><small>🦷 Cắn ${Math.round(g.bite * 100)}% · phạt ${g.fine} xu</small>${btn}</div>`;
        }).join('')}</div>`;
      p.body.querySelectorAll('[data-guard]').forEach((c) => paint(c, c.dataset.guard));
      p.body.querySelectorAll('[data-team]').forEach((c) => paint(c, c.dataset.team));
      p.body.querySelectorAll('[data-buy]').forEach((bt) => bt.onclick = () => { AV.buyGuard(bt.dataset.buy); render(); });
      p.body.querySelectorAll('[data-med]').forEach((bt) => bt.onclick = () => { AV.healGuard(+bt.dataset.med, 'med'); render(); });
      p.body.querySelectorAll('[data-food]').forEach((bt) => bt.onclick = () => { AV.healGuard(+bt.dataset.food, 'food'); render(); });
      p.body.querySelectorAll('[data-sell]').forEach((bt) => bt.onclick = () => {
        const g = DATA.GUARDS.find((x) => x.id === team[+bt.dataset.sell]);
        confirm(`Bán ${g.icon} ${g.name} và nhận lại <b>${Math.floor(g.price / 2).toLocaleString('vi-VN')} xu</b>?`, 'Bán', () => { AV.sellGuard(+bt.dataset.sell); render(); });
      });
    };
    render();
  }

  /* ---------- Trộm: gọi thú nhà mình tới đánh thú giữ nhà ---------- */
  function petFightPick(defIds, mine) {
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (done) return; done = true; resolve(v); };
      const G = (id) => DATA.GUARDS.find((g) => g.id === id);
      const p = panel('🐾 Nhà này có thú canh!', `
        <p>Đang canh: <b>${defIds.map((id) => G(id).icon + ' ' + G(id).name).join(', ')}</b></p>
        <p class="muted">Gọi thú nhà bạn tới đánh nhau — <b>thắng</b> thì trộm thoải mái và thú nhà kia bị thương; <b>thua</b> thì thú bạn bị thương và bạn bị cắn phạt xu.</p>
        <div class="pf-pick">${mine.map((x) => `<button class="btn" data-pk="${x.k}">${G(x.id).icon} Gọi ${G(x.id).name}</button>`).join('')}</div>
        <div class="row-end"><button class="btn ghost" data-solo>🥷 Trộm liều (không gọi)</button><button class="btn ghost" data-no>Thôi</button></div>`);
      p.onClose = () => fin('cancel');
      p.body.querySelectorAll('[data-pk]').forEach((b) => b.onclick = () => { fin(+b.dataset.pk); p.close(); });
      p.body.querySelector('[data-solo]').onclick = () => { fin('steal'); p.close(); };
      p.body.querySelector('[data-no]').onclick = () => { fin('cancel'); p.close(); };
    });
  }
  function petFight(attId, defId, win, owner) {
    return new Promise((resolve) => {
      const G = (id) => DATA.GUARDS.find((g) => g.id === id);
      const p = panel('⚔️ Thú đánh nhau!', `<canvas class="pf-cv"></canvas><p class="pf-res"></p>`, { locked: true });
      const cv = p.body.querySelector('canvas'), ctx = cv.getContext('2d'), d = Math.min(2, devicePixelRatio || 1);
      const Wc = cv.clientWidth || 360, Hc = 220; cv.width = Wc * d; cv.height = Hc * d;
      const sc = (id) => ({ dog: 1.4, shepherd: 1.25, tiger: 1.05, lion: 1, trex: 0.85, dragon: 0.8 }[id] || 1);
      const t0 = performance.now(), DUR = 3600;
      let hpA = 1, hpD = 1;
      const step = () => {
        const e = performance.now() - t0, t = e / 1000, u = Math.min(1, e / DUR);
        // máu giảm dần, bên thua về 0
        hpA = Math.max(win ? 0.35 : 0, 1 - u * (win ? 0.65 : 1) * (0.9 + 0.1 * Math.sin(t * 9)));
        hpD = Math.max(win ? 0 : 0.3, 1 - u * (win ? 1 : 0.7) * (0.9 + 0.1 * Math.cos(t * 8)));
        ctx.setTransform(d, 0, 0, d, 0, 0);
        const bg = ctx.createLinearGradient(0, 0, 0, Hc); bg.addColorStop(0, '#d0ebff'); bg.addColorStop(1, '#8ce99a');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, Wc, Hc);
        const lunge = Math.max(0, Math.sin(t * 7)) * 30;
        [[Wc * 0.25 + lunge, attId, 1, hpA], [Wc * 0.75 - Math.max(0, Math.sin(t * 7 + 1.6)) * 30, defId, -1, hpD]].forEach(([x, id, dir, hp], i) => {
          const lost = u >= 1 && ((i === 0 && !win) || (i === 1 && win));
          ctx.save(); ctx.translate(x, 185); if (lost) ctx.rotate(dir * 0.9); ctx.scale(sc(id), sc(id));
          ART.guard(ctx, 0, 0, id, dir, t * 2, !lost, !lost);
          ctx.restore();
          ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 50, 18, 100, 12);
          ctx.fillStyle = hp > 0.5 ? '#51cf66' : hp > 0.25 ? '#fcc419' : '#ff6b6b'; ctx.fillRect(x - 49, 19, 98 * hp, 10);
          ctx.fillStyle = '#1b2f48'; ctx.font = '800 13px "Be Vietnam Pro", system-ui'; ctx.textAlign = 'center'; ctx.fillText(`${i ? '🏠 ' : '🐾 '}${G(id).name}`, x, 46);
        });
        if (u < 1 && Math.sin(t * 7) > 0.85) { ctx.font = '30px system-ui'; ctx.fillText('💥', Wc / 2, 120); }
        if (u < 1 && !ended) requestAnimationFrame(step);
      };
      // kết thúc theo đồng hồ (kể cả khi tab bị ẩn, khung hình không vẽ) → không bao giờ kẹt
      let ended = false;
      setTimeout(() => {
        ended = true;
        p.body.querySelector('.pf-res').innerHTML = win ? `🏆 <b>${G(attId).name}</b> thắng! Thú nhà ${esc(owner)} bị thương — trộm thôi! 🥷` : `😵 <b>${G(attId).name}</b> thua rồi, bị thương 🤕 — bạn bị cắn!`;
        setTimeout(() => { p.close(); resolve(); }, 1600);
      }, DUR + 50);
      requestAnimationFrame(step);
    });
  }

  /* ---------- Vòng quay may mắn ---------- */
  function wheelPanel() {
    const P = DATA.WHEEL.prizes, seg = 360 / P.length;
    const p = panel('🎡 Vòng Quay May Mắn', '', { wide: true });
    const grad = P.map((z, i) => `${z.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(', ');
    p.body.innerHTML = `
      <div class="wheel-wrap">
        <div class="wheel-pin"></div>
        <div class="wheel" style="background: conic-gradient(${grad})">
          ${P.map((z, i) => `<span style="transform: rotate(${(i + 0.5) * seg}deg)"><b>${z.icon}<br>${z.label}</b></span>`).join('')}
        </div>
        <button class="wheel-go" data-spin>QUAY</button>
      </div>
      <div class="wheel-info"></div>`;
    const wheel = p.body.querySelector('.wheel'), go = p.body.querySelector('[data-spin]'), info = p.body.querySelector('.wheel-info');
    let rot = 0, spinning = false;
    const renderInfo = () => {
      const w = AV.wheel(), left = AV.wheelSpins(), full = w.earned.length >= DATA.WHEEL.maxPerDay;
      go.disabled = spinning || left < 1;
      go.textContent = left > 0 ? `QUAY (${left})` : 'HẾT LƯỢT';
      info.innerHTML = `
        <p class="muted">Làm nhiệm vụ bên dưới để nhận lượt quay — <b>tối đa ${DATA.WHEEL.maxPerDay} lượt mỗi ngày</b>. Hôm nay đã nhận <b>${w.earned.length}/${DATA.WHEEL.maxPerDay}</b> lượt, đã quay <b>${w.used}</b>.</p>
        <div class="shop-list">${DATA.WHEEL.tasks.map((t) => {
          const prog = Math.min(t.n, w.prog[t.id] || 0), got = w.earned.includes(t.id);
          const tag = got ? '<button class="btn small ghost" disabled>✅ +1 lượt</button>'
            : full ? '<button class="btn small ghost" disabled>Đủ lượt hôm nay</button>'
              : `<button class="btn small ghost" disabled>${prog}/${t.n}</button>`;
          return `<div class="shop-row quest"><span class="ic">${t.icon}</span><div class="info"><b>${t.text.replace('{n}', t.n)}</b>
            <div class="qbar"><i style="width:${prog / t.n * 100}%"></i></div><small>Thưởng: 1 lượt quay 🎡</small></div>${tag}</div>`;
        }).join('')}</div>`;
    };
    go.onclick = () => {
      if (spinning) return;
      const idx = AV.spinWheel();
      if (idx < 0) return renderInfo();
      spinning = true;
      renderInfo();
      const target = -(idx + 0.5) * seg + (Math.random() - 0.5) * seg * 0.6;
      const cur = ((rot % 360) + 360) % 360;
      rot += 360 * 6 + ((((target - cur) % 360) + 360) % 360);
      wheel.style.transform = `rotate(${rot}deg)`;
      setTimeout(() => {
        spinning = false;
        const z = P[idx];
        toast(`🎉 Vòng quay trúng: ${z.icon} ${z.label}!`, 4000);
        AV.sayMine(`🎡 Trúng ${z.icon} ${z.label}!`);
        if (p.el.isConnected) renderInfo();
      }, 4300);
    };
    renderInfo();
  }

  /* ---------- Cửa hàng hạt giống ở cổng nông trại (kiểu Avatar: lưới ô + thông tin + Mua) ---------- */
  function seedShop(tab = 'seed') {
    const S = AV.S;
    const p = panel('🌱 Cửa hàng nông trại', '', { wide: true });
    p.el.classList.add('ss3d'); // quầy gỗ: gói hạt giống trên kệ, thùng gỗ đựng đồ
    let sel = null, qty = 1;
    const tabs = [['seed', 'Giống'], ['item', 'Vật Phẩm'], ['store', '💰 Bán đồ'], ['seeds', 'Kho Giống']];
    const entries = () => {
      if (tab === 'seed') return Object.entries(DATA.CROPS).map(([id, c]) => ({ id, icon: c.icon, kind: 'seed', c, price: c.seed, locked: S.level < (c.lvl || 1) }));
      if (tab === 'item') return [DATA.FERT, DATA.PEST, DATA.PETMED, DATA.PETFOOD].map((P) => ({ id: P.id || (P === DATA.FERT ? 'fertilizer' : 'pesticide'), icon: P.icon, kind: 'item', price: P.price }));
      if (tab === 'store') return Object.entries(S.inv).filter(([id, n]) => n > 0 && DATA.ITEMS[id] && DATA.ITEMS[id].sell > 0 && !id.startsWith('seed_')).map(([id, n]) => ({ id, icon: DATA.ITEMS[id].icon, kind: 'sell', n }));
      return Object.entries(S.inv).filter(([id, n]) => n > 0 && (id.startsWith('seed_') || id === 'fertilizer' || id === 'pesticide' || id === 'pet_med' || id === 'pet_food')).map(([id, n]) => ({ id, icon: id.startsWith('seed_') ? DATA.CROPS[id.slice(5)].icon : DATA.ITEMS[id].icon, kind: 'own', n }));
    };
    const detail = (e) => {
      if (!e) return tab === 'store' ? '<p class="muted">Chọn món muốn bán — hoặc bấm <b>Bán tất cả</b> bên dưới. Thu mua mọi thứ: nông sản, trái cây, trứng, sữa, len, thịt, cá, vỏ sò, món nấu.</p>' : '<p class="muted">Chọn một ô để xem thông tin.</p>';
      if (e.kind === 'seed') {
        const c = e.c, low = Math.max(1, Math.round(c.yield * DATA.FERT.noFertYield));
        return `<b>${c.name} (${AV.fmtDur(c.time)})</b><span>Giá: ${c.seed} xu / hạt</span><span>Cấp độ: ${c.lvl || 1}${e.locked ? ' 🔒' : ''}</span>
          <span>Sản lượng: ${c.yield} ${c.name.toLowerCase()} / ô (có bón phân) · ${low} nếu không bón</span><span>Bán: ${c.sell} xu · ${c.kind === 'flower' ? 'trồng ở luống hoa' : c.kind === 'both' ? 'trồng được cả 2 loại luống' : 'trồng ở luống ruộng'}</span>`;
      }
      if (e.kind === 'item') {
        const P = ({ fertilizer: DATA.FERT, pesticide: DATA.PEST, pet_med: DATA.PETMED, pet_food: DATA.PETFOOD })[e.id];
        if (P.desc) return `<b>${P.icon} ${P.name}</b><span>Giá: ${P.price} xu</span><span>${P.desc} (dùng ở 🐕 Chuồng Thú Giữ Nhà)</span><span>Đang có: ${S.inv[e.id] || 0}</span>`;
        return `<b>${P.icon} ${P.name}</b><span>Giá: ${P.price} xu</span><span>${e.id === 'fertilizer' ? `1 gói / ô · cây nhanh hơn ${Math.round(DATA.FERT.cut * 100)}% và <b>thu đủ sản lượng</b> (không bón chỉ được ${Math.round(DATA.FERT.noFertYield * 100)}%)` : '1 chai / luống · cây bị 🐛 sâu cắn sẽ đứng không lớn — xịt thuốc để cây lớn tiếp (xịt sớm để phòng sâu)'}</span><span>Đang có: ${S.inv[e.id] || 0}</span>`;
      }
      const it = DATA.ITEMS[e.id];
      return `<b>${it.icon} ${it.name}</b><span>Đang có: ${e.n}</span>${e.kind === 'sell' ? `<span>Giá thu mua: ${it.sell} xu / cái · bán hết được <b>${(it.sell * e.n).toLocaleString('vi-VN')} xu</b></span>` : '<span>Dùng khi gieo hạt / chăm sóc luống</span>'}`;
    };
    const render = () => {
      const list = entries();
      if (sel && !list.find((e) => e.id === sel)) sel = null;
      const e = list.find((x) => x.id === sel);
      const canAct = e && (e.kind === 'seed' ? !e.locked : e.kind === 'item' || e.kind === 'sell');
      const price = e ? (e.kind === 'seed' ? e.c.seed : e.kind === 'item' ? ({ fertilizer: DATA.FERT.price, pesticide: DATA.PEST.price, pet_med: DATA.PETMED.price, pet_food: DATA.PETFOOD.price })[e.id] : e.kind === 'sell' ? DATA.ITEMS[e.id].sell : 0) : 0;
      const max = e && e.kind === 'sell' ? e.n : 99;
      qty = Math.max(1, Math.min(qty, max));
      p.body.innerHTML = `<div class="ss-tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="ss-box">
          <div class="ss-grid">${list.length ? list.map((x) => `<button class="ss-cell ${x.kind === 'sell' || x.kind === 'own' ? 'crate' : 'pack'} ${x.id === sel ? 'sel' : ''} ${x.locked ? 'locked' : ''}" data-id="${x.id}"><span>${x.icon}</span>${x.price ? `<b class="pt">${x.price.toLocaleString('vi-VN')} xu</b>` : ''}${x.n ? `<i>${x.n}</i>` : ''}${x.locked ? '<em>🔒</em>' : ''}</button>`).join('') : '<p class="muted">Trống</p>'}</div>
          <div class="ss-info"><div class="ss-text">${detail(e)}</div>
            ${canAct ? `<div class="ss-buy"><div class="qty-row"><button class="qbtn" data-q="-1">−</button><input class="qin" type="number" min="1" max="${max}" value="${qty}"><button class="qbtn" data-q="1">+</button></div>
              <button class="btn ss-go" data-go>${e.kind === 'sell' ? 'Bán' : 'Mua'} · ${(price * qty).toLocaleString('vi-VN')} xu</button>
              ${e.kind === 'sell' && e.n > 1 ? `<button class="btn small ghost" data-sellone>Bán hết món này (${e.n})</button>` : ''}</div>` : ''}
          </div>
        </div>
        ${tab === 'store' && list.length ? `<div class="row-end"><button class="btn" data-sellall>💰 Bán tất cả · +${list.reduce((a, x) => a + DATA.ITEMS[x.id].sell * x.n, 0).toLocaleString('vi-VN')} xu</button></div>` : ''}
        <div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Cấp ${S.level}</div>`;
      const one = p.body.querySelector('[data-sellone]');
      if (one) one.onclick = () => { AV.sell(e.id, e.n); render(); };
      const all = p.body.querySelector('[data-sellall]');
      if (all) all.onclick = () => confirm('Bán toàn bộ đồ trong túi cho cửa hàng? (hạt giống, phân bón, thuốc không bị bán)', 'Bán tất cả', () => { AV.sellAll(); render(); });
      p.body.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; sel = null; qty = 1; render(); });
      p.body.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => { sel = b.dataset.id; qty = 1; render(); });
      p.body.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => { qty = Math.max(1, Math.min(max, qty + +b.dataset.q)); render(); });
      const qi = p.body.querySelector('.qin');
      if (qi) qi.onchange = () => { qty = Math.max(1, Math.min(max, Math.floor(+qi.value) || 1)); render(); };
      const go = p.body.querySelector('[data-go]');
      if (go) go.onclick = () => {
        if (e.kind === 'seed') AV.buySeed(e.id, qty);
        else if (e.kind === 'item') AV.buyItem(e.id, qty);
        else if (e.kind === 'sell') AV.sell(e.id, qty);
        render();
      };
    };
    render();
  }

  /* ---------- Điểm danh hằng ngày + đổi quà sự kiện ---------- */
  function dailyPanel() {
    const S = AV.S;
    const p = panel('📅 Điểm danh & Đổi quà', '', { wide: true });
    const label = (r) => [r.coins ? `💰 ${r.coins}` : '', r.item ? `${DATA.ITEMS[r.item].icon} ×${r.n}` : '', r.ticket ? `🎟️ ×${r.ticket}` : ''].filter(Boolean).join('<br>');
    const render = () => {
      const today = AV.checkinDay(), done = AV.checkedToday();
      p.body.innerHTML = `<p class="muted">Đăng nhập mỗi ngày để nhận quà — đủ <b>7 ngày liên tiếp</b> quà càng to, bỏ 1 ngày thì tính lại từ ngày 1. Gom 🎟️ vé để đổi quà bên dưới.</p>
        <div class="ck-row">${DATA.CHECKIN.map((r, i) => `<div class="ck-day ${i < today || (done && i === today) ? 'got' : ''} ${i === today && !done ? 'now' : ''}"><small>Ngày ${i + 1}</small><b>${label(r)}</b>${i < today || (done && i === today) ? '<i>✅</i>' : ''}</div>`).join('')}</div>
        <div class="row-end"><button class="btn" data-ck ${done ? 'disabled' : ''}>${done ? '✅ Hôm nay đã điểm danh' : '📅 Điểm danh nhận quà'}</button></div>
        <h4>🎁 Đổi quà sự kiện · bạn có <b>${S.inv.ticket || 0} 🎟️</b></h4>
        <div class="shop-list">${DATA.EXCHANGE.map((x) => {
          const owned = x.kind === 'pet' && S.owned.pets.includes(x.pet);
          return `<div class="shop-row"><span class="ic">${x.icon}</span><div class="info"><b>${x.name}</b><small>${x.cost} 🎟️</small></div>
            <button class="btn small" data-ex="${x.id}" ${owned || (S.inv.ticket || 0) < x.cost ? 'disabled' : ''}>${owned ? 'Đã có' : 'Đổi'}</button></div>`;
        }).join('')}</div>`;
      p.body.querySelector('[data-ck]').onclick = () => { AV.doCheckin(); render(); };
      p.body.querySelectorAll('[data-ex]').forEach((b) => b.onclick = () => { AV.exchange(b.dataset.ex); render(); });
    };
    render();
  }
  function updateDailyDot() {
    const b = $('#btnDaily');
    if (b) b.classList.toggle('dot', !AV.checkedToday());
  }

  /* ---------- Đổi tên nhân vật ---------- */
  function renamePanel() {
    const S = AV.S;
    const p = panel('✏️ Đổi tên nhân vật', `<p class="muted">Tên mới hiện trên đầu nhân vật và trong nông trại của bạn (2–16 ký tự).</p>
      <form class="fsearch" data-rn><input class="field" name="n" maxlength="16" value="${esc(S.name)}" autocomplete="off"><button class="btn">Đổi tên</button></form>`);
    const f = p.body.querySelector('[data-rn]');
    f.onsubmit = (e) => { e.preventDefault(); if (AV.rename(f.n.value)) { p.close(); updateHud(); } };
    setTimeout(() => { f.n.focus(); f.n.select(); }, 60);
  }

  /* ---------- Quán ăn uống ---------- */
  function eateryPanel(id) {
    const e = [...DATA.EATERIES, ...(DATA.STREET_FOOD || []), ...(DATA.CLUB_MENU || []), ...(DATA.CAMP_MENU || []), ...(DATA.CGV_MENU || []), ...(DATA.TEA_MENU || [])].find((x) => x.id === id);
    if (!e) return;
    const S = AV.S;
    const p = panel(`${e.logo} ${e.name}`, '', { wide: true });
    const render = () => {
      const b = AV.belly(), full = !AV.canEat();
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Cấp ${S.level}</div>
        <div class="belly"><span>🍽️ No bụng</span><div class="qbar"><i style="width:${Math.min(100, b / DATA.BELLY.max * 100)}%;background:${full ? '#e03131' : '#40c057'}"></i></div><small>${full ? 'No rồi, đợi tiêu bớt' : b >= DATA.BELLY.max ? 'No nhưng đang đói sức — vẫn ăn được' : 'Còn ăn được'}</small></div>
        <div class="shop-list">${e.menu.map((it) => `<div class="shop-row"><span class="ic">${it.icon}</span>
          <div class="info"><b>${it.name}</b><small>+${it.xp} XP</small></div>
          <button class="btn small" data-eat="${it.id}" ${full ? 'disabled' : ''}>${it.price} xu</button></div>`).join('')}</div>
        <p class="muted small-note">Ăn uống tốn xu nhưng được XP để lên cấp nhanh hơn. Ăn nhiều sẽ no — cứ ${DATA.BELLY.digestMin} phút tiêu bớt một phần.</p>`;
      p.body.querySelectorAll('[data-eat]').forEach((bt) => bt.onclick = () => { AV.eat(e.id, bt.dataset.eat); render(); });
    };
    render();
  }

  /* ---------- Bảng tin nông trại ---------- */
  function farmLogPanel() {
    const list = AV.farmLog(), seen = AV.S.farmLogSeen || 0;
    const ago = (t) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.floor(m / 60) + ' giờ trước' : Math.floor(m / 1440) + ' ngày trước'; };
    const today = list.filter((e) => Date.now() - e.at < 86400000);
    const stolen = today.filter((e) => e.type === 'steal').length, bites = today.filter((e) => e.type === 'bite'), fines = bites.reduce((a, e) => a + (e.fine || 0), 0);
    const row = (e) => {
      const it = e.item && DATA.ITEMS[e.item] ? DATA.ITEMS[e.item] : null;
      const what = it ? `${e.qty ? e.qty + ' ' : ''}${it.icon} ${it.name.toLowerCase()}` : '';
      const isNew = e.at > seen ? '<span class="lnew">MỚI</span>' : '';
      if (e.type === 'help') return `<div class="shop-row log-help"><span class="ic">💧</span><div class="info"><b>${esc(e.who)} tưới giúp ruộng ${isNew}</b><small>${ago(e.at)}</small></div></div>`;
      if (e.type === 'bite') return `<div class="shop-row log-bite"><span class="ic">🦷</span><div class="info"><b>${esc(e.who)} định trộm ${what ? what + ' ở ' : ''}${esc(e.place || '')} ${isNew}</b><small>${ago(e.at)} · ✅ Bị thú giữ nhà cắn · bị phạt <b>${e.fine || 0} xu</b> → về túi bạn</small></div></div>`;
      return `<div class="shop-row log-steal"><span class="ic">🥷</span><div class="info"><b>${esc(e.who)} đã trộm ${what} ở ${esc(e.place || '')} ${isNew}</b><small>${ago(e.at)} · ❌ Không bị cắn · không bị phạt${e.fight && e.fight[0] === 'w' ? ` · 🐾 họ gọi ${(DATA.GUARDS.find((g) => g.id === e.fight.split(':')[2]) || { name: 'thú' }).name} tới đánh thắng thú nhà bạn` : ''}</small></div></div>`;
    };
    panel('📋 Bảng tin nông trại', `
      <div class="log-sum"><div><b>${stolen}</b><small>lần bị trộm hôm nay</small></div><div><b>${bites.length}</b><small>kẻ trộm bị cắn</small></div><div><b>${fines}</b><small>xu tiền phạt nhận được</small></div></div>
      <div class="shop-list">${list.length ? list.map(row).join('') : '<p class="muted">Chưa có ai ghé nông trại của bạn. Yên bình quá 🌾</p>'}</div>
      <p class="muted small-note">Tin được cập nhật khi bạn online (khoảng 1 phút/lần, hoặc ngay khi có người trộm). ${(AV.S.guard || []).length ? '' : 'Chưa có thú giữ nhà — mua ở Chuồng Thú góc phải nông trại để kẻ trộm bị cắn và bị phạt!'}</p>`, { wide: true });
    AV.seeFarmLog();
  }

  /* ---------- Catalog đồ nội thất ---------- */
  function furnitureShop() {
    const S = AV.S;
    const p = panel('🛋️ Đồ Nội Thất', '', { wide: true });
    const render = () => {
      const n = (S.furniture || []).length;
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu · Đã có ${n}/${DATA.FURNITURE.length} món</div>
        <p class="muted">Mua xong đồ hiện ngay trong nhà. Một số món bấm vào để chơi: đàn piano, bể cá, máy game, gấu bông, đồng hồ.</p>
        <div class="shop-list">${DATA.FURNITURE.map((f) => {
          const has = AV.hasFurn(f.id);
          return `<div class="shop-row"><span class="ic">${f.icon}</span><div class="info"><b>${f.name}</b><small>${f.room} · ${f.desc}</small></div>
            ${has ? '<button class="btn small ghost" disabled>✅ Đã có</button>' : `<button class="btn small" data-furn="${f.id}">Mua · ${f.price.toLocaleString('vi-VN')}💰</button>`}</div>`;
        }).join('')}</div>`;
      p.body.querySelectorAll('[data-furn]').forEach((b) => b.onclick = () => { AV.buyFurn(b.dataset.furn); render(); });
    };
    render();
  }

  /* ---------- Bệ bắn pháo hoa ---------- */
  function fireworksPanel() {
    const S = AV.S;
    const p = panel('🎆 Bắn Pháo Hoa', '', { wide: true });
    const render = () => {
      p.body.innerHTML = `<div class="coins-line">💰 ${S.coins.toLocaleString('vi-VN')} xu</div>
        <p class="muted">Mọi người đang ở nông trại này đều thấy pháo hoa của bạn. Đẹp nhất vào buổi tối! Mỗi lần bắn +5 XP.</p>
        <div class="shop-list">${DATA.FIREWORKS.map((f) => `<div class="shop-row"><span class="ic">${f.icon}</span>
          <div class="info"><b>${f.name}</b><small>${f.desc}</small></div>
          <button class="btn small" data-fw="${f.id}">Bắn · ${f.price}💰</button></div>`).join('')}</div>`;
      p.body.querySelectorAll('[data-fw]').forEach((b) => b.onclick = () => { p.close(); AV.firework(b.dataset.fw); });
    };
    render();
  }

  /* ---------- Nhạc nền ---------- */
  function setMusic(v) {
    const S = AV.S;
    S.settings = { ...(S.settings || {}), music: v };
    MUSIC.setOn(v);
    AV.markChanged();
    updateMusicBtn();
    toast(v ? '🎵 Đã bật nhạc nền' : '🔇 Đã tắt nhạc nền');
  }
  function updateMusicBtn() {
    const b = $('#btnMusic');
    if (b) { b.textContent = MUSIC.on ? '🎵' : '🔇'; b.title = MUSIC.on ? 'Tắt nhạc nền' : 'Bật nhạc nền'; }
  }

  function updateWheelDot() {
    const b = $('#btnWheel');
    if (!b) return;
    const n = AV.wheelSpins();
    b.classList.toggle('dot', n > 0);
  }

  /* ---------- Nhiệm vụ hằng ngày ---------- */
  function questsPanel() {
    const p = panel('📜 Nhiệm vụ hôm nay', '', { wide: true });
    const render = () => {
      const list = AV.quests();
      p.body.innerHTML = `
        <p class="muted">Nhiệm vụ đổi mới mỗi ngày. Hoàn thành rồi bấm <b>Nhận thưởng</b> nhé!</p>
        <div class="shop-list">${list.map((q) => {
          const d = DATA.QUESTS.find((x) => x.id === q.id);
          const done = q.prog >= q.n;
          const btn = q.claimed ? '<button class="btn small ghost" disabled>✅ Đã nhận</button>'
            : done ? `<button class="btn small" data-claim="${q.id}">🎁 Nhận thưởng</button>`
              : `<button class="btn small ghost" disabled>${q.prog}/${q.n}</button>`;
          return `<div class="shop-row quest ${done && !q.claimed ? 'ready' : ''}"><span class="ic">${d.icon}</span>
            <div class="info"><b>${d.text.replace('{n}', q.n)}</b>
              <div class="qbar"><i style="width:${Math.min(100, q.prog / q.n * 100)}%"></i></div>
              <small>Thưởng: ${d.coins} xu · ${d.xp} XP</small></div>${btn}</div>`;
        }).join('')}</div>${typeof EVENTS !== 'undefined' ? EVENTS.questChestHtml() : ''}`;
      p.body.querySelectorAll('[data-claim]').forEach((b) => b.onclick = () => { AV.claimQuest(b.dataset.claim); render(); });
      const qc = p.body.querySelector('[data-qchest]');
      if (qc) qc.onclick = () => { EVENTS.openQuestChest(); render(); };
    };
    render();
  }

  function updateQuestDot() {
    const btn = $('#btnQuest');
    if (!btn) return;
    const ready = AV.quests().some((q) => q.prog >= q.n && !q.claimed);
    btn.classList.toggle('dot', ready);
  }

  /* ---------- Hướng dẫn & cài đặt ---------- */
  function help() {
    const p = panel('❓ Cách chơi', `
      <ul class="help">
        <li>👆 <b>Chạm / click</b> để đi tới, <b>kéo</b> để trượt xem bản đồ, <b>chụm 2 ngón / lăn chuột</b> để phóng to thu nhỏ, nút <b>📍</b> để về chỗ nhân vật. Máy tính dùng thêm <b>phím mũi tên / WASD</b>.</li>
        <li>🌾 Bấm <b>ô ruộng</b> để gieo hạt (gieo 1 ô hoặc cả luống). Bấm luống đang lớn để <b>💧 tưới nước</b> (nhanh hơn 10%) và <b>🧪 bón phân</b> (nhanh hơn 30%). Cây khát 😟 thì phải tưới mới lớn tiếp.</li>
        <li>🐔 Cho <b>gà</b> ăn 3 lúa mì → có 5 trứng. 🐄 Cho <b>gia súc</b> ăn 4 lúa mì → có sữa & len.</li>
        <li>🃏 Ở <b>Khu giải trí</b>, bấm bàn <b>Tiến lên</b> để ngồi, mời bạn bè cùng chơi (thiếu người có máy chơi thay).</li>
        <li>🏫 Tới <b>Trường học</b>: cô giáo ra câu đố tiếng Anh mỗi 20 giây, gõ đáp án vào chat (hoặc bấm nút A/B/C/D). Ai đúng đầu tiên được thưởng nhiều nhất!</li>
        <li>📜 Bấm nút <b>📜</b> xem nhiệm vụ hằng ngày để nhận thêm xu.</li>
        <li>🌼 <b>Vườn Hoa</b> trồng hoa cúc, tulip, hướng dương, dâm bụt, hồng — bán lấy tiền hoặc gói <b>💐 Bó hoa</b> ở Nhà bếp. 🎠 <b>Sân Chơi</b> cạnh vườn hoa có xích đu và vọng lâu.</li>
        <li>🏡 Mỗi người có <b>nông trại riêng</b>. Bấm vào người chơi khác → <b>Thăm nông trại</b>, hoặc MENU → <b>Thăm bạn bè</b>. Ở nông trại bạn, bấm ô ruộng để <b>💧 tưới giúp</b>.</li>
        <li>🕹️ <b>Khu Game</b> trong Khu giải trí: máy chơi Pikachu, Flappy Bird, Đào Vàng, Bắt Bò — điểm cao được thưởng xu.</li>
        <li>🏎️ <b>Khu Đua Xe</b>: bấm cổng xuất phát để đua 3 vòng (đua một mình với máy hoặc với người chơi khác cùng lúc), về nhất được thưởng. Mua xe nhanh hơn ở Gara.</li>
        <li>🍊 <b>Vườn Cây</b> trong nông trại tự ra quả (cam, táo, xoài, đào) — không cần trồng, quả chín để lâu không hỏng, ghé hái rồi đem bán.</li>
        <li>🍳 Vào <b>Nhà Bếp</b> ở Nông trại nấu bánh, súp, khăn len… bán được giá cao hơn nhiều.</li>
        <li>🗺️ Ra <b>trạm xe buýt</b> hoặc bấm <b>Bản đồ</b> để đi 6 khu: Nông trại, Quảng trường, Khu mua sắm, Khu giải trí, Công viên, Bãi biển.</li>
        <li>🛍️ <b>Khu mua sắm</b>: Chợ, Tiệm Thời Trang, Tiệm Thú Cưng. 🎡 <b>Khu giải trí</b>: Bầu cua, Bài cào, sân khấu, vòng quay.</li>
        <li>🎣 Câu cá ở <b>Công viên</b>, 🐚 nhặt vỏ sò ở <b>Bãi biển</b> rồi đem bán ở Chợ.</li>
        <li>💬 Gõ chat ở thanh dưới cùng — người chơi khác cùng khu vực sẽ thấy, NPC trong thị trấn cũng trả lời!</li>
        <li>👥 Bấm ô <b>🟢 online</b> trên cùng để xem ai đang ở cùng khu vực với bạn.</li>
        <li>🏠 Bấm vào <b>nhà</b> để vào trong: phòng khách (xem TV), bếp (nấu ăn), phòng ngủ (ngủ, tủ quần áo), phòng tắm, kho (rương cất đồ).</li>
        <li>⏱ Cây và vật nuôi vẫn lớn khi bạn tắt game.</li>
      </ul>
      <div class="row-end"><button class="btn" data-ok>Đã hiểu!</button></div>`);
    p.body.querySelector('[data-ok]').onclick = p.close;
  }

  /** Cài game lên điện thoại như app: Android/PC bấm là cài, iPhone thì hướng dẫn */
  function installApp() {
    const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
    if (standalone) { toast('✅ Bạn đang chơi trong app rồi!'); return; }
    const ev = window.__installPrompt;
    if (ev) {
      ev.prompt();
      ev.userChoice.then((c) => { window.__installPrompt = null; if (c.outcome === 'accepted') toast('📲 Đã cài! Tìm icon Nông Trại trên màn hình chính.'); });
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const p = panel('📲 Cài game như app', ios ? `
      <p>Trên iPhone/iPad (mở bằng <b>Safari</b>):</p>
      <ol class="install-steps"><li>Bấm nút <b>Chia sẻ</b> <span class="ios-share">⬆️</span> ở thanh dưới</li><li>Chọn <b>Thêm vào MH chính</b> ➕</li><li>Bấm <b>Thêm</b> — icon Nông Trại hiện ra, mở là toàn màn hình</li></ol>
      <div class="row-end"><button class="btn" data-ok>Đã hiểu!</button></div>` : `
      <p>Trên Android (Chrome):</p>
      <ol class="install-steps"><li>Bấm nút <b>⋮</b> góc trên bên phải</li><li>Chọn <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào màn hình chính</b></li><li>Mở icon Nông Trại — chơi toàn màn hình như app</li></ol>
      <p class="muted">Nếu không thấy, hãy tải lại trang (F5) rồi thử lại.</p>
      <div class="row-end"><button class="btn" data-ok>Đã hiểu!</button></div>`);
    p.body.querySelector('[data-ok]').onclick = p.close;
  }

  function menu() {
    const S = AV.S;
    const items = [
      ['bag', '🎒', 'Túi đồ', inventory],
      ['wear', '👕', 'Tủ đồ', () => characterEditor(false)],
      ['closet', '🎒', 'Đồ đã mua', () => (typeof CLOSET !== 'undefined' ? CLOSET.open() : characterEditor(false))],
      ['mywear', '✨', 'Đồ của tôi', () => WARDROBE.mine()],
      ['map', '🗺️', 'Bản đồ', () => cityMap(false)],
      ['quest', '📜', 'Nhiệm vụ', questsPanel],
      ['social', '👥', 'Bạn bè', () => SOCIAL.open()],
      ['friends', '🏡', 'Thăm nông trại', friendsPanel],
      ['daily', '📅', 'Điểm danh', () => dailyPanel()],
      ['rename', '✏️', 'Đổi tên', renamePanel],
      ['people', '👥', 'Người chơi', playersPanel],
      ['help', '❓', 'Cách chơi', help],
      ['set', '⚙️', 'Cài đặt', settings],
      ['app', '📲', 'Cài app', installApp],
      ['bank', '🏦', 'Ngân hàng', () => BANK.panel('app')],
      ['house', '🏗️', 'Nâng cấp nhà', houseUpgrade],
    ];
    if (typeof TREASURE !== 'undefined' && TREASURE.season()) items.push(['treasure', '🏴‍☠️', 'Săn rương', () => TREASURE.popup()]);
    if (AV.isHouse()) items.push(['house', '💼', 'Két', housePanel]);
    const p = panel('☰ MENU', `
      <div class="menu-head"><canvas class="menu-av"></canvas><div><b>${esc(S.name)}</b><small>Cấp ${S.level} · 💰 ${S.coins.toLocaleString('vi-VN')} xu</small></div></div>
      <div class="menu-grid">${items.map(([id, ic, label]) => `<button class="menu-item" data-m="${id}"><span>${ic}</span>${label}</button>`).join('')}</div>`);
    drawAvatar(p.body.querySelector('.menu-av'), S.look, { scale: 0.9 });
    p.body.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => {
      const it = items.find((x) => x[0] === b.dataset.m);
      p.close();
      it[3]();
    });
  }

  /** 💼 Két nhà cái — chỉ chủ game thấy */
  function housePanel() {
    const S = AV.S, log = S.houseLog || [];
    const today = new Date().toDateString();
    const sumToday = log.filter((x) => new Date(x.t).toDateString() === today).reduce((a, x) => a + x.a, 0);
    const sumAll = log.reduce((a, x) => a + x.a, 0);
    const p = panel('💼 Két', `
      <p><b>Hôm nay:</b> +${sumToday.toLocaleString('vi-VN')} xu · <b>200 lượt gần nhất:</b> +${sumAll.toLocaleString('vi-VN')} xu</p>
      <button class="btn small" data-pull>🔄 Gom ngay</button>
      <div class="farm-log">${log.length ? log.map((x) => `<div class="log-row"><b>${esc(x.n || 'Ai đó')}</b> thua 🎲 bầu cua <b>+${x.a.toLocaleString('vi-VN')} xu</b><small>${new Date(x.t).toLocaleString('vi-VN')}</small></div>`).join('') : '<p class="muted">Chưa có ai thua 😅</p>'}</div>`);
    p.body.querySelector('[data-pull]').onclick = async () => { await AV.receiveHouse(); p.close(); housePanel(); };
  }

  /* ---------- Chọn bản lưu khi 2 máy khác nhau ---------- */
  function chooseSave(local, cloud, done) {
    const when = (t) => (t ? new Date(t).toLocaleString('vi-VN') : 'không rõ');
    const card = (k, d, title) => `<button class="save-pick" data-pick="${k}"><b>${title}</b>
      <span>👤 ${esc(d.name)} · Cấp ${d.level}</span><span>💰 ${d.coins.toLocaleString('vi-VN')} xu · 🌱 ${d.beds} luống</span><small>Thay đổi lần cuối: ${when(d.at)}</small></button>`;
    const p = panel('☁️ Chọn bản lưu muốn giữ', `
      <p class="muted">Máy này và tài khoản đang có 2 bản lưu khác nhau. Chọn bản bạn muốn tiếp tục chơi — bản còn lại vẫn được cất làm bản sao để khôi phục sau.</p>
      <div class="save-picks">${card('local', local, '📱 Bản trên máy này')}${card('cloud', cloud, '☁️ Bản trên tài khoản')}</div>`, { locked: true });
    p.body.querySelectorAll('[data-pick]').forEach((b) => b.onclick = () => { p.close(); done(b.dataset.pick); });
  }

  /* ---------- Khôi phục bản lưu cũ ---------- */
  function restorePanel() {
    const p = panel('🕘 Khôi phục bản lưu', '', { wide: true });
    const row = (d, when, attr) => `<div class="shop-row"><span class="ic">💾</span>
      <div class="info"><b>${esc(d.name || '?')} · Cấp ${d.level || 1} · 💰 ${(d.coins || 0).toLocaleString('vi-VN')} xu · 🌱 ${(d.beds || []).filter(Boolean).length} luống</b><small>${when}</small></div>
      <button class="btn small" ${attr}>Khôi phục</button></div>`;
    const locals = AV.localBackups();
    p.body.innerHTML = `<p class="muted">Chọn một bản lưu cũ để quay lại. Bản hiện tại sẽ được cất làm bản sao trước khi khôi phục.</p>
      <h4>☁️ Trên tài khoản</h4><div class="shop-list" id="cloudHist">${CLOUD.user ? '<p class="muted">⏳ Đang tải…</p>' : '<p class="muted">Cần đăng nhập tài khoản.</p>'}</div>
      <h4>📱 Bản sao trên máy này</h4><div class="shop-list">${locals.length ? locals.map((b, i) => row(b.data, new Date(b.at).toLocaleString('vi-VN') + ' · ' + esc(b.reason), `data-local="${i}"`)).join('') : '<p class="muted">Chưa có bản sao nào.</p>'}</div>`;
    p.body.querySelectorAll('[data-local]').forEach((b) => b.onclick = () => confirm('Khôi phục bản sao này?', 'Khôi phục', () => { p.close(); AV.restoreSave(locals[+b.dataset.local].data, 'bản sao trên máy'); }));
    if (CLOUD.user) {
      CLOUD.history().then((rows) => {
        const box = p.body.querySelector('#cloudHist');
        if (!box) return;
        box.innerHTML = rows.length ? rows.map((r, i) => row(r.data, new Date(r.saved_at).toLocaleString('vi-VN'), `data-cloud="${i}"`)).join('') : '<p class="muted">Chưa có bản lưu cũ nào (lịch sử bắt đầu được ghi từ khi bật tính năng).</p>';
        box.querySelectorAll('[data-cloud]').forEach((b) => b.onclick = () => confirm('Khôi phục bản lưu này? Tiến trình hiện tại sẽ được cất làm bản sao.', 'Khôi phục', () => { p.close(); AV.restoreSave(rows[+b.dataset.cloud].data, 'bản lưu lúc ' + new Date(rows[+b.dataset.cloud].saved_at).toLocaleString('vi-VN')); }));
      }).catch((e) => { const box = p.body.querySelector('#cloudHist'); if (box) box.innerHTML = `<p class="muted">⚠️ ${esc(e.message)}</p>`; });
    }
  }

  /* ---------- Đăng nhập / đăng ký ---------- */
  function authPanel(first) {
    let tab = 'login';
    const p = panel('🔐 Tài khoản', '', { locked: first });
    const render = (err = '') => {
      p.body.innerHTML = `
        <p class="muted">Đăng nhập để lưu nhân vật lên mạng — chơi trên điện thoại hay máy tính đều ra đúng nhân vật của bạn.</p>
        <div class="tabs"><button class="chip ${tab === 'login' ? 'on' : ''}" data-tab="login">Đăng nhập</button><button class="chip ${tab === 'signup' ? 'on' : ''}" data-tab="signup">Tạo tài khoản mới</button></div>
        <form class="auth-form" autocomplete="on">
          <input class="field" name="u" autocomplete="username" placeholder="Tên đăng nhập (vd: lam_2024)" maxlength="20">
          <input class="field" name="pw" type="password" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" placeholder="Mật khẩu (ít nhất 6 ký tự)">
          ${tab === 'signup' ? '<input class="field" name="pw2" type="password" autocomplete="new-password" placeholder="Nhập lại mật khẩu">' : ''}
          <div class="err">${esc(err)}</div>
          <button class="btn big" type="submit">${tab === 'login' ? '▶ Đăng nhập' : '✨ Tạo tài khoản'}</button>
        </form>
        ${tab === 'signup' && AV.S.name ? `<p class="muted small-note">Nhân vật <b>${esc(AV.S.name)}</b> đang chơi trên máy này sẽ được chuyển vào tài khoản mới.</p>` : ''}
        ${first ? '<div class="row-end"><button class="btn ghost small" data-guest>Chơi thử không cần tài khoản (chỉ lưu trên máy này)</button></div>' : ''}`;
      p.body.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; render(); });
      const g = p.body.querySelector('[data-guest]');
      if (g) g.onclick = () => { p.close(); AV.playAsGuest(); };
      const f = p.body.querySelector('form');
      setTimeout(() => f.u.focus(), 50);
      f.onsubmit = async (e) => {
        e.preventDefault();
        const btn = f.querySelector('[type=submit]');
        const u = f.u.value, pw = f.pw.value;
        if (tab === 'signup' && pw !== f.pw2.value) return render('Hai mật khẩu không giống nhau');
        btn.disabled = true; btn.textContent = '⏳ Đang xử lý…';
        try {
          if (tab === 'login') await CLOUD.signIn(u, pw); else await CLOUD.signUp(u, pw);
          p.close();
          await AV.afterLogin();
        } catch (er) {
          const keepU = u;
          render(er.message);
          p.body.querySelector('form').u.value = keepU;
        }
      };
    };
    render();
  }

  function settings() {
    const S = AV.S;
    const account = CLOUD.user
      ? `<div class="acct">👤 Tài khoản: <b>${esc(CLOUD.username)}</b><small>☁️ Tiến trình tự lưu lên mạng${CLOUD.lastPush ? ' · lần cuối ' + new Date(CLOUD.lastPush).toLocaleTimeString('vi-VN') : ''}</small>
          <div class="row-end"><button class="btn small ghost" data-cloudsave>☁️ Lưu ngay</button><button class="btn small ghost" data-logout>🚪 Đăng xuất</button></div></div>`
      : CLOUD.available ? '<div class="acct warn">⚠️ Bạn đang chơi không tài khoản — tiến trình chỉ lưu trên máy này.<div class="row-end"><button class="btn small" data-login>🔐 Đăng nhập / Tạo tài khoản</button></div></div>' : '';
    const p = panel('⚙️ Cài đặt', `${account}
      <label class="toggle">🎃 Halloween <select data-hw><option value="auto">Tự động (tháng 10)</option><option value="on">Luôn bật</option><option value="off">Tắt</option></select></label>
      <label class="toggle">🌙 Ngày / đêm <select data-time><option value="real">Theo giờ thật</option><option value="day">Luôn ban ngày</option><option value="night">Luôn ban đêm</option></select></label>
      <label class="toggle">🌧️ Thời tiết <select data-weather><option value="auto">☀️ Nắng, thỉnh thoảng mưa (mặc định)</option><option value="season">🍂 Theo mùa (xuân hoa đào, thu lá vàng, đông tuyết)</option><option value="rain">🌧️ Luôn mưa</option><option value="snow">❄️ Tuyết rơi</option><option value="petals">🌸 Hoa đào rơi</option><option value="leaves">🍁 Lá vàng rơi</option><option value="off">🌤️ Trời quang (không mưa)</option></select></label>
      <label class="toggle">🧊 Kiểu hình <select data-r3d><option value="2d">🖼️ 2D</option><option value="3d">🧊 3D (thử nghiệm · Nông trại)</option></select></label>
      <label class="toggle">📱 Đồ hoạ <select data-gfx><option value="auto">Tự động (điện thoại: tiết kiệm pin)</option><option value="saver">Tiết kiệm pin — mát máy</option><option value="high">Đẹp nhất — nét, mượt hơn</option></select></label>
      <label class="toggle"><input type="checkbox" data-music ${MUSIC.on ? 'checked' : ''}> 🎵 Nhạc nền <input type="range" data-vol min="0" max="100" value="${Math.round(MUSIC.volume * 100)}" style="flex:1;min-width:90px"></label>
      <label class="toggle"><input type="checkbox" data-sfx ${!(S.settings && S.settings.sfx === false) ? "checked" : ""}> 🔔 Âm thanh game (chuông, tin nhắn, hiệu ứng)</label><p class="muted small-note" style="margin:-4px 0 6px">Tắt 🎵 nhạc nền vẫn nghe chuông điện thoại, tin nhắn, tiếng game.</p>
      <div class="music-src">
        <small>Đang phát: <b>${{ chill: '🎶 Nhạc chill tự tạo', yt: '▶️ YouTube', file: '🎧 File nhạc' }[MUSIC.source.kind]}</b>${(S.settings && S.settings.musicUrl !== undefined) ? ' (bạn tự chọn)' : ' (mặc định của game)'}</small>
        <form class="fsearch" data-murl><input class="field" name="u" placeholder="🎵 Dán link YouTube (bài / playlist) hoặc link .mp3" autocomplete="off" value="${esc(MUSIC.source.url || '')}"><button class="btn small">Dùng</button></form>
        <div class="row-end"><button class="btn small ghost" data-mdef>⭐ Nhạc mặc định</button><button class="btn small ghost" data-chill>🎶 Nhạc chill tự tạo</button></div>
      </div>
      <label class="toggle"><input type="checkbox" data-pixel ${S.settings && S.settings.pixelArt ? 'checked' : ''}> Hiệu ứng ô vuông pixel (nét to hơn, hơi nhoè)</label>
      <form class="fsearch" data-gift><input class="field" name="code" placeholder="🎁 Nhập mã quà tặng" maxlength="20" autocomplete="off"><button class="btn small">Nhận</button></form>
      <div class="row-end"><button class="btn small ghost" data-restore>🕘 Khôi phục bản lưu cũ</button></div>
      <p class="muted">Dữ liệu được lưu tự động trên trình duyệt này.</p>
      <div class="row-end"><button class="btn danger" data-reset>🗑 Chơi lại từ đầu</button></div>`);
    const r3 = p.body.querySelector('[data-r3d]');
    if (typeof R3D === 'undefined') r3.closest('label').remove();
    else { r3.value = R3D.wanted() ? '3d' : '2d'; r3.onchange = () => { if ((r3.value === '3d') !== R3D.wanted()) R3D.cycle(); }; }
    const hs = p.body.querySelector('[data-hw]');
    hs.value = (S.settings && S.settings.halloween) || 'auto';
    hs.onchange = () => { S.settings = { ...(S.settings || {}), halloween: hs.value }; AV.markChanged(); updateEventBtn(); };
    const ts = p.body.querySelector('[data-time]');
    ts.value = (S.settings && S.settings.time) || 'real';
    ts.onchange = () => { S.settings = { ...(S.settings || {}), time: ts.value }; AV.markChanged(); };
    p.body.querySelector('[data-music]').onchange = (e) => setMusic(e.target.checked);
    p.body.querySelector('[data-sfx]').onchange = (e) => { S.settings = { ...(S.settings || {}), sfx: e.target.checked }; AV.markChanged(); toast(e.target.checked ? '🔔 Đã bật âm thanh game' : '🔕 Đã tắt âm thanh game'); };
    p.body.querySelector('[data-vol]').oninput = (e) => { const v = e.target.value / 100; MUSIC.setVolume(v); S.settings = { ...(S.settings || {}), musicVol: v }; AV.markChanged(); };
    const setUrl = (v, label) => {
      if (v !== undefined && !MUSIC.setSource(v)) return toast('Link chưa đúng — dán link YouTube (youtu.be/… hoặc youtube.com/watch?v=…) hoặc link file .mp3', 4500);
      if (v === undefined) MUSIC.setSource(MUSIC.defaultUrl);
      const st = { ...(S.settings || {}) };
      if (v === undefined) delete st.musicUrl; else st.musicUrl = v;
      S.settings = st;
      if (!MUSIC.on) setMusic(true); else AV.markChanged();
      toast(label, 3000);
      p.close(); settings();
    };
    const mf = p.body.querySelector('[data-murl]');
    mf.onsubmit = (e) => { e.preventDefault(); const v = mf.u.value.trim(); if (v) setUrl(v, '🎵 Đã đổi nhạc nền'); };
    p.body.querySelector('[data-mdef]').onclick = () => setUrl(undefined, '⭐ Dùng nhạc mặc định của game');
    p.body.querySelector('[data-chill]').onclick = () => setUrl('chill', '🎶 Dùng nhạc chill tự tạo');
    const wx = p.body.querySelector('[data-weather]');
    wx.value = (S.settings && S.settings.weather) || 'auto';
    wx.onchange = () => { S.settings = { ...(S.settings || {}), weather: wx.value }; AV.markChanged(); toast('✅ Đã lưu thời tiết: ' + wx.options[wx.selectedIndex].text); };
    const gx = p.body.querySelector('[data-gfx]');
    gx.value = (S.settings && S.settings.gfx) || 'auto';
    gx.onchange = () => { S.settings = { ...(S.settings || {}), gfx: gx.value }; AV.markChanged(); AV.applyGfx(); toast(AV.saverOn() ? '🔋 Đang tiết kiệm pin' : '✨ Đồ hoạ đẹp nhất'); };
    const q = (sel) => p.body.querySelector(sel);
    if (q('[data-cloudsave]')) q('[data-cloudsave]').onclick = () => AV.cloudSaveNow();
    if (q('[data-logout]')) q('[data-logout]').onclick = () => { p.close(); confirm('Đăng xuất khỏi tài khoản? Tiến trình đã được lưu lên mạng.', 'Đăng xuất', () => AV.logout()); };
    if (q('[data-login]')) q('[data-login]').onclick = () => { p.close(); authPanel(false); };
    q('[data-restore]').onclick = () => { p.close(); restorePanel(); };
    const gf = q('[data-gift]');
    gf.onsubmit = (e) => { e.preventDefault(); AV.redeem(gf.code.value); gf.code.value = ''; };
    p.body.querySelector('[data-pixel]').onchange = (e) => {
      S.settings = { ...(S.settings || {}), pixelArt: e.target.checked };
      AV.saveNow();
    };
    p.body.querySelector('[data-reset]').onclick = () => {
      p.close();
      confirm('Xoá toàn bộ tiến trình và tạo nhân vật mới?', 'Xoá hết', () => AV.resetGame());
    };
  }

  /* ---------- Chat & người chơi online ---------- */
  function chatLog(name, text, mine, sys) {
    const box = $('#chatLog');
    const row = document.createElement('div');
    row.className = 'msg' + (mine ? ' mine' : '') + (sys ? ' sys' : '');
    if (!sys) {
      const b = document.createElement('b');
      b.textContent = name + ': ';
      row.appendChild(b);
    }
    if (typeof CHATIMG !== 'undefined' && CHATIMG.isImg(text)) {
      const im = document.createElement('img');
      im.className = 'chat-img'; im.src = CHATIMG.url(text); im.alt = 'ảnh'; im.loading = 'lazy';
      im.onclick = () => CHATIMG.view(text);
      im.onload = () => { box.scrollTop = box.scrollHeight; };
      row.appendChild(im);
    } else row.appendChild(document.createTextNode(text));
    box.appendChild(row);
    while (box.children.length > 30) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
    // không tự bật khung chat (tin nhắn đã hiện bong bóng trên đầu người nói) — bấm vào ô chat mới mở lịch sử
    if (!chatLog.hooked) {
      chatLog.hooked = true;
      const inp = document.getElementById('chatInput');
      if (inp) {
        inp.addEventListener('focus', () => { clearTimeout(chatLog.timer); box.classList.add('active'); box.scrollTop = box.scrollHeight; });
        inp.addEventListener('blur', () => { chatLog.timer = setTimeout(() => box.classList.remove('active'), 3000); });
      }
    }
  }

  function playersPanel() {
    const S = AV.S;
    const list = NET.players();
    const modeNote = {
      online: 'Đang kết nối máy chủ — mọi người ở cùng khu vực sẽ thấy nhau.',
      local: 'Chế độ thử: chỉ thấy nhau giữa các tab trên cùng máy. Điền Supabase trong <b>js/config.js</b> để chơi online thật.',
      offline: 'Không có kết nối nhiều người.',
    }[NET.mode];
    const row = (name, lvl, me) => `<div class="shop-row"><span class="ic">${me ? '⭐' : '👤'}</span><div class="info"><b>${esc(name)}${me ? ' (bạn)' : ''}</b><small>Cấp ${lvl}</small></div></div>`;
    panel('👥 Người chơi trong khu vực', `
      <p class="muted">${modeNote}</p>
      <div class="shop-list">${row(S.name, S.level, true)}${list.map((r) => row(r.name, r.level, false)).join('')}</div>`);
  }

  /** Thêm nút 👁 hiện / ẩn mật khẩu vào mọi ô type=password (tự áp dụng cho ô mới xuất hiện) */
  function addEyes(root) {
    root.querySelectorAll('input[type="password"]:not([data-eye])').forEach((inp) => {
      inp.dataset.eye = '1';
      const wrap = document.createElement('span');
      wrap.className = 'pw-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      if (inp.style.marginTop) { wrap.style.marginTop = inp.style.marginTop; inp.style.marginTop = ''; }
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pw-eye'; b.textContent = '👁'; b.title = 'Hiện mật khẩu';
      b.onclick = () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.textContent = show ? '🙈' : '👁'; b.title = show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';
        inp.focus();
      };
      wrap.appendChild(b);
    });
  }

  function init() {
    setTimeout(() => chatLog.hooked || (() => { const box = $('#chatLog'); const n = box.children.length; chatLog('', '', false, true); if (box.children.length > n) box.lastChild.remove(); })(), 0);
    addEyes(document);
    new MutationObserver(() => addEyes(document)).observe(document.body, { childList: true, subtree: true });
    $('#netStatus').onclick = playersPanel;
    $('#chatLog').onclick = () => $('#chatLog').classList.toggle('active');
    $('#btnMenu').onclick = menu;
    $('#btnEvent').onclick = halloweenPanel;
    updateEventBtn();
    setInterval(updateEventBtn, 5000);
    $('#recenterBtn').onclick = () => AV.recenter();
    $('#btnQuest').onclick = questsPanel;
    updateQuestDot();
    $('#btnWheel').onclick = wheelPanel;
    $('#btnDaily').onclick = () => dailyPanel();
    updateDailyDot();
    $('#btnMusic').onclick = () => setMusic(!MUSIC.on);
    MUSIC.onToggle = (v) => { AV.S.settings = { ...(AV.S.settings || {}), music: v }; AV.markChanged(); updateMusicBtn(); };
    updateWheelDot();
    $('#btnMap').onclick = () => cityMap(false);
    $('#btnChat').onclick = () => (typeof PHONE !== 'undefined' ? PHONE.open() : ($('#chatLog').classList.add('active'), $('#chatInput').focus()));
    const emo = $('#emotes');
    emo.innerHTML = (typeof BOOTH !== 'undefined' ? `<div class="gest-row">${BOOTH.POSES.map((p) => `<button data-g="${p.id}" title="${p.name}">${p.icon}<small>${p.name}</small></button>`).join('')}</div>` : '') + DATA.EMOTES.map((e) => `<button data-e="${e}">${e}</button>`).join('');
    emo.querySelectorAll('[data-e]').forEach((b) => b.onclick = () => AV.say(b.dataset.e));
    emo.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { AV.gesture(b.dataset.g); emo.classList.remove('open'); });
    $('#emoToggle').onclick = () => emo.classList.toggle('open');
    $('#chatForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#chatInput').value.trim();
      if (v) AV.say(v);
      $('#chatInput').value = '';
      $('#chatInput').blur();
    };
    // 📷 gửi ảnh: nút máy ảnh hoặc dán ảnh (Ctrl+V) vào ô chat
    if (typeof CHATIMG !== 'undefined') CHATIMG.attach($('#chatInput'), $('#imgBtn'), (u) => AV.sayImage(u), '📷 Gửi ảnh vào chat khu vực');
    else if ($('#imgBtn')) $('#imgBtn').hidden = true;
  }

  /** 🎬 Rạp QL Cinema: dán link YouTube để tự xem phim (chỉ mình bạn thấy) */
  function moviePicker() {
    const p = panel('🎬 Chọn phim của bạn', `
      <p class="muted">Dán link YouTube để màn chiếu phát phim bạn muốn. <b>Chỉ mình bạn thấy</b>, người khác trong rạp vẫn xem phim mặc định. Ra khỏi rạp thì lần sau vào lại sẽ chiếu phim mặc định.</p>
      <div class="row" style="display:flex;gap:8px"><input class="mv-url" type="url" placeholder="https://youtu.be/..." style="flex:1;min-width:0"><button class="btn mv-go">▶ Chiếu</button></div>
      <p class="mv-err" style="color:#e03131;font-weight:800;min-height:1.2em"></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
        <button class="btn ghost" data-c="back">⏪ 10s</button><button class="btn ghost" data-c="toggle">⏯ Dừng / Tiếp</button><button class="btn ghost" data-c="fwd">10s ⏩</button>
        <button class="btn ghost mv-def">🎞️ Về phim mặc định</button>
      </div>
      <p class="muted small-note">Lưu ý: một số phim có bản quyền bị chủ kênh chặn phát ngoài YouTube nên không chiếu được trong game.</p>`);
    const q = (x) => p.body.querySelector(x), err = q('.mv-err'), inp = q('.mv-url');
    if (CONCERT.ownVideo()) inp.value = 'https://youtu.be/' + CONCERT.ownVideo();
    q('.mv-go').onclick = () => {
      const id = CONCERT.ytId(inp.value);
      if (!id) { err.textContent = 'Link YouTube không hợp lệ 😅'; return; }
      CONCERT.playOwn(id, (code) => toast(code === 101 || code === 150 ? '🚫 Video này bị chủ kênh chặn phát ngoài YouTube — đã quay về phim mặc định' : '⚠️ Không phát được video này — đã quay về phim mặc định', 5000));
      p.close(); toast('🎬 Đang chiếu phim của bạn');
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') q('.mv-go').click(); };
    p.body.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => CONCERT.control(b.dataset.c));
    q('.mv-def').onclick = () => { CONCERT.playDefault(); p.close(); toast('🎞️ Đã về phim mặc định'); };
  }

  return { pharmacyPanel, helperPanel, npcPanel, shipBin, race3d, raceStart, race3dStats, houseUpgrade, elevator, stairsPick, flightDesk, carShop, chargeStation, moviePicker, toast, panel, closeTop, isBlocking, confirm, updateHud, setLocation, characterEditor, inventory, shop, boutique, seedPicker, help, settings, init, drawAvatar, chatLog, playersPanel, cityMap, petShop, bauCua, baiCao, menu, kitchen, questsPanel, updateQuestDot, tableInvite, authPanel, storage, careBed, garage, arcade, closeArcade, arcadeOpen, playerCard, friendsPanel, updateVisitBar, chooseSave, restorePanel, halloweenPanel, updateEventBtn, guardShop, wheelPanel, updateWheelDot, updateMusicBtn, fireworksPanel, furnitureShop, farmLogPanel, eateryPanel, seedShop, dailyPanel, updateDailyDot, renamePanel, arenaPanel, petFightPick, petFight };
})();
