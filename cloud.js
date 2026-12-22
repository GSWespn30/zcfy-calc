/* 中超风云1 · 云同步（Supabase）+ 账号 + 阵容广场 */
(function () {
  'use strict';
  const GD = window.GD, Z = window.ZCalc, App = window.App, K = window.LineupKit;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CFG = window.ZCFY_CLOUD || {};

  let sb = null, user = null, syncedFor = null, pushTimer = null, pushing = false;
  let sqRows = [];
  let profile = { nickname: '', is_public: true };
  try { Object.assign(profile, JSON.parse(localStorage.getItem('zcfy:profile') || '{}')); } catch (e) {}
  const saveProfile = () => { try { localStorage.setItem('zcfy:profile', JSON.stringify(profile)); } catch (e) {} };
  const nick = () => (profile.nickname || '').trim() || '匿名教练';

  function cloudReady() { return !!(window.supabase && window.supabase.createClient && CFG.url && CFG.key); }

  /* ---------- 本地存档 打包 / 下发 ---------- */
  function collectLocal() {
    const calc = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      const m = /^zcfy:(\d+)$/.exec(k);
      if (m) { try { calc[m[1]] = JSON.parse(localStorage.getItem(k)); } catch (e) {} }
    }
    return { wh: Z.Wh.load(), lineup: Z.Ln.load(), calc };
  }
  function localEmpty(d) {
    if (d.wh && d.wh.length) return false;
    const ln = d.lineup || {};
    return !(ln.starters || []).some(Boolean) && !(ln.bench || []).some(Boolean);
  }
  function applyLocal(data) {
    if (!data || typeof data !== 'object') return;
    try {
      const wh = Array.isArray(data.wh) ? data.wh.filter(e => e && e.wid && e.st && Z.IDX.member[e.st.mid]) : [];
      const l0 = data.lineup || {};
      const pad = (a, n) => { a = Array.isArray(a) ? a.slice(0, n) : []; while (a.length < n) a.push(null); return a; };
      localStorage.setItem('zcfy:wh:v1', JSON.stringify(wh));
      localStorage.setItem('zcfy:lineup:v1', JSON.stringify({ fi: String(l0.fi || '24'), starters: pad(l0.starters, 11), bench: pad(l0.bench, 12) }));
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i) || '';
        if (/^zcfy:\d+$/.test(k)) localStorage.removeItem(k);
      }
      if (data.calc && typeof data.calc === 'object') {
        Object.keys(data.calc).forEach(mid => {
          if (Z.IDX.member[mid]) localStorage.setItem('zcfy:' + mid, JSON.stringify(data.calc[mid]));
        });
      }
    } catch (e) { console.warn('applyLocal', e); }
  }

  function computeSummary(data) {
    const wh = data.wh || [], ln = data.lineup || {};
    const whMap = {}; wh.forEach(e => whMap[e.wid] = e);
    const f = K.formationById(String(ln.fi || '24'));
    const starters = Array.isArray(ln.starters) ? ln.starters : [];
    const bench = Array.isArray(ln.bench) ? ln.bench : [];
    const pool = [...starters, ...bench].filter(w => whMap[w]);
    const chem = Z.chemEval(pool.map(w => { const m = Z.IDX.member[whMap[w].st.mid]; return m.cm || m.id; }));
    let power = 0; const names = [];
    starters.forEach(w => {
      const e = whMap[w]; if (!e) return;
      const m = Z.IDX.member[e.st.mid]; if (!m) return;
      const pct = chem.pct[m.cm || m.id] || 0;
      power += Z.calc(m, e.st, pct).power;
      names.push(m.name);
    });
    return { power, fi: f.id, fiName: f.name, chem: chem.active.length, whN: wh.length, starters: names };
  }

  /* ---------- 上传 / 下载 ---------- */
  async function pushNow() {
    if (!sb || !user || pushing) return false;
    pushing = true;
    try {
      const data = collectLocal();
      const summary = computeSummary(data);
      const ts = new Date().toISOString();
      const payload = { user_id: user.id, nickname: nick(), is_public: profile.is_public !== false, summary, data, updated_at: ts };
      const r = await sb.from('saves').upsert(payload, { onConflict: 'user_id' });
      if (r.error) throw r.error;
      localStorage.setItem('zcfy:localTs', String(Date.parse(ts)));
      const sv = $('#accSaved'); if (sv) sv.textContent = '上次云端保存：' + fmtTime(ts);
      return true;
    } catch (e) {
      App.toast('☁ 上传失败：' + (e.message || e));
      return false;
    } finally { pushing = false; }
  }
  function pushSoon() {
    if (!sb || !user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushNow(); }, 1200);
  }

  async function syncAfterLogin() {
    if (!sb || !user) return;
    try {
      const { data: rows, error } = await sb.from('saves').select('*').eq('user_id', user.id).limit(1);
      if (error) throw error;
      const cloud = rows && rows[0];
      if (cloud) {
        if (cloud.nickname && !profile.nickname) { profile.nickname = cloud.nickname; saveProfile(); }
        profile.is_public = cloud.is_public !== false;
        saveProfile();
      }
      const local = collectLocal();
      const localTs = +(localStorage.getItem('zcfy:localTs') || 0);
      const cloudTs = cloud ? Date.parse(cloud.updated_at) : 0;
      const hasLocal = !localEmpty(local);
      if (!cloud) {
        if (hasLocal) { await pushNow(); App.toast('☁ 已把本机存档上传到云端'); }
        return;
      }
      if (!hasLocal) {
        applyLocal(cloud.data);
        localStorage.setItem('zcfy:localTs', String(cloudTs));
        App.refreshAll();
        App.toast('☁ 已从云端同步存档');
        return;
      }
      if (Math.abs(localTs - cloudTs) < 5000) return;   // 本来就是同步过的状态
      if (localTs > cloudTs) {
        await pushNow();
        App.toast('☁ 已把本机存档上传到云端');
      } else {
        applyLocal(cloud.data);
        localStorage.setItem('zcfy:localTs', String(cloudTs));
        App.refreshAll();
        App.toast('☁ 已从云端同步存档');
      }
    } catch (e) {
      App.toast('云同步失败：' + (e.message || e));
    }
    updateAccUI();
  }

  /* ---------- 账号 UI ---------- */
  function fmtTime(iso) {
    const d = new Date(iso); if (isNaN(d)) return '';
    const p = x => String(x).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function updateAccUI() {
    const b = $('#navAcc'); if (!b) return;
    if (!cloudReady()) { b.textContent = '☁ 云未配置'; b.classList.remove('on'); return; }
    if (user) {
      const nm = (profile.nickname || '').trim() || (user.is_anonymous ? '游客' : ((user.email || '').split('@')[0] || '已登录'));
      b.textContent = '☁ ' + nm;
      b.classList.add('on');
    } else { b.textContent = '☁ 登录 / 同步'; b.classList.remove('on'); }
  }

  function openAccModal() {
    if (!cloudReady()) {
      App.modal('账号 / 云同步', '<div class="more-tip">云功能没配置好（config.js 或 SDK 缺失），本机功能一切照常。</div>', null);
      return;
    }
    if (!user) {
      const whN = Z.Wh.load().length;
      const html = `<div class="stat-line">用<b>邮箱验证码</b>登录：填邮箱 → 收到数字验证码 → 输进来点登录。登录后「我的球员仓库 + 阵容 + 球员状态」自动同步到云端；公开的阵容会出现在「阵容广场」。` +
        (whN ? `本机现有 <b>${whN}</b> 张仓库卡，登录后自动传上去。` : '') + `</div>` +
        `<div class="acc-row"><input type="email" id="accEmail" placeholder="你的邮箱，如 123456@qq.com"><button class="btn primary" id="accSend">发送验证码</button></div>` +
        `<div class="acc-row"><input type="text" id="accCode" inputmode="numeric" maxlength="10" placeholder="邮件里的数字验证码" style="max-width:170px;flex:none"><button class="btn primary" id="accVerify">登录</button></div>` +
        `<div class="acc-note" id="accNote">没收到？看看垃圾箱 / 订阅邮件，或者等 60 秒后再点一次发送。</div>`;
      App.modal('账号 / 云同步', html, null);
      const setNote = t => { const n = $('#accNote'); if (n) n.textContent = t; };
      $('#accSend').onclick = async () => {
        const em = ($('#accEmail').value || '').trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { App.toast('邮箱格式不对'); return; }
        $('#accSend').disabled = true;
        const { error } = await sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: true } });
        $('#accSend').disabled = false;
        if (error) setNote('发送失败：' + (error.message || error));
        else { setNote('验证码已发到 ' + em + '，请查收（可能在垃圾箱）。'); App.toast('验证码已发送 ✓'); }
      };
      $('#accVerify').onclick = async () => {
        const em = ($('#accEmail').value || '').trim();
        const code = ($('#accCode').value || '').trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { App.toast('先填邮箱'); return; }
        if (!/^\d{6,10}$/.test(code)) { App.toast('请输入邮件里的数字验证码（6~10 位）'); return; }
        $('#accVerify').disabled = true;
        const { error } = await sb.auth.verifyOtp({ email: em, token: code, type: 'email' });
        $('#accVerify').disabled = false;
        if (error) setNote('登录失败：' + (error.message || '验证码不对或已过期'));
        else App.closeModal();   // 登录成功 → onAuthStateChange → 自动同步
      };
      return;
    }
    const isAnon = !!user.is_anonymous;
    const html = `<div class="stat-line">当前身份：<b>${isAnon ? '游客（匿名登录）' : esc(user.email || '')}</b>` +
      (isAnon ? ' · 换设备/清缓存前建议绑定邮箱' : '') + `</div>` +
      `<div class="acc-row"><label>昵称</label><input type="text" id="accNick" maxlength="16" value="${esc(profile.nickname || '')}" placeholder="广场上显示的名字"></div>` +
      `<div class="acc-row"><label><input type="checkbox" id="accPub" ${profile.is_public !== false ? 'checked' : ''}> 把我的阵容公开到「阵容广场」</label></div>` +
      `<div class="mlist">` +
      `<div class="mrow" data-act="push"><span class="t">⬆ 立即上传本机存档到云端</span></div>` +
      `<div class="mrow" data-act="pull"><span class="t">⬇ 从云端拉取存档（覆盖本机）</span></div>` +
      (isAnon ? `<div class="mrow" data-act="bind"><span class="t">📧 绑定邮箱（之后可在别的设备用邮箱登录）</span></div>` : '') +
      `<div class="mrow" data-act="logout"><span class="t">🚪 退出登录（本机数据保留）</span></div>` +
      `</div><div class="acc-note" id="accSaved"></div>`;
    App.modal('账号 / 云同步', html, null);
    const saveNick = () => {
      profile.nickname = ($('#accNick').value || '').trim().slice(0, 16);
      profile.is_public = $('#accPub').checked;
      saveProfile();
      updateAccUI();
      clearTimeout(pushTimer);
      pushTimer = setTimeout(() => pushNow(), 400);
    };
    $('#accNick').onchange = saveNick;
    $('#accPub').onchange = saveNick;
    document.querySelectorAll('#mBody .mrow').forEach(row => row.onclick = async () => {
      const act = row.dataset.act;
      if (act === 'push') {
        saveNick();
        const ok = await pushNow();
        if (ok) App.toast('☁ 已上传到云端 ✓');
      } else if (act === 'pull') {
        const { data: rows, error } = await sb.from('saves').select('*').eq('user_id', user.id).limit(1);
        if (error) { App.toast('拉取失败：' + error.message); return; }
        if (!rows || !rows[0]) { App.toast('云端还没有存档'); return; }
        applyLocal(rows[0].data);
        localStorage.setItem('zcfy:localTs', String(Date.parse(rows[0].updated_at)));
        App.closeModal();
        App.refreshAll();
        App.toast('☁ 已从云端拉取存档');
      } else if (act === 'bind') {
        const box = document.createElement('div');
        box.className = 'acc-row';
        box.innerHTML = `<input type="email" id="accBindEmail" placeholder="要绑定的邮箱"><button class="btn primary" id="accBindBtn">发送确认邮件</button>`;
        row.replaceWith(box);
        $('#accBindBtn').onclick = async () => {
          const em = ($('#accBindEmail').value || '').trim();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { App.toast('邮箱格式不对'); return; }
          const { error } = await sb.auth.updateUser({ email: em });
          if (error) App.toast('绑定失败：' + error.message);
          else { App.toast('确认邮件已发到 ' + em + '，点开确认即绑定成功'); App.closeModal(); }
        };
      } else if (act === 'logout') {
        await sb.auth.signOut();
        user = null; syncedFor = null;
        App.closeModal();
        updateAccUI();
        App.toast('已退出登录（本机数据保留）');
      }
    });
  }

  /* ---------- 阵容广场 ---------- */
  async function renderSquare() {
    const box = $('#sqList'); if (!box) return;
    if (!cloudReady() || !sb) { box.innerHTML = '<div class="more-tip">云功能没配置好，广场暂时不可用（本机功能一切照常）。</div>'; return; }
    box.innerHTML = '<div class="more-tip">加载中…</div>';
    try {
      const { data, error } = await sb.from('saves')
        .select('user_id,nickname,summary,data,updated_at')
        .eq('is_public', true).order('updated_at', { ascending: false }).limit(200);
      if (error) throw error;
      sqRows = (data || []).filter(r => r.summary && (r.summary.power || 0) > 0);
      sqRows.sort((a, b) => (b.summary.power || 0) - (a.summary.power || 0));
      if (!sqRows.length) {
        box.innerHTML = '<div class="more-tip">广场上还没有人公开阵容 —— 登录后把你的阵容公开出来，抢个第一名。</div>';
        return;
      }
      box.innerHTML = sqRows.map((r, i) => {
        const s = r.summary || {};
        const mine = user && user.id === r.user_id;
        return `<div class="sq-card" data-i="${i}"><span class="sq-rank">${i + 1}</span>` +
          `<div class="sq-main"><div class="sq-nm">${esc(r.nickname || '匿名教练')}${mine ? ' <span class="wtag">我</span>' : ''}</div>` +
          `<div class="sq-sub">${esc(s.fiName || '')} · 仓库 ${s.whN || 0} 张 · 化学反应 ${s.chem || 0} 条 · ${fmtTime(r.updated_at)}</div></div>` +
          `<div class="sq-pw">${s.power || 0}</div></div>`;
      }).join('');
    } catch (e) {
      box.innerHTML = `<div class="more-tip">加载失败：${esc(e.message || e)}</div>`;
    }
  }

  function openSquareDetail(r) {
    if (!r || !r.data) return;
    const d = r.data;
    const wh = (d.wh || []).filter(e => e && e.wid && e.st && Z.IDX.member[e.st.mid]);
    const whMap = {}; wh.forEach(e => whMap[e.wid] = e);
    const l0 = d.lineup || {};
    const f = K.formationById(String(l0.fi || '24'));
    const starters = Array.isArray(l0.starters) ? l0.starters : [];
    const bench = Array.isArray(l0.bench) ? l0.bench : [];
    const pool = [...starters, ...bench].filter(w => whMap[w]);
    const chem = Z.chemEval(pool.map(w => { const m = Z.IDX.member[whMap[w].st.mid]; return m.cm || m.id; }));
    let power = 0, cnt = 0, ph = K.PITCH_SVG;
    f.pos.forEach((p, i) => {
      const role = K.roleOfSlot(f, i);
      const { left, top } = K.slotPos(f, p);
      const e = starters[i] ? whMap[starters[i]] : null;
      if (e) {
        const m = Z.IDX.member[e.st.mid];
        const pct = chem.pct[m.cm || m.id] || 0;
        const r0 = Z.calc(m, e.st, pct);
        power += r0.power; cnt++;
        const ok = m.pos.includes(role);
        ph += `<div class="fslot${ok ? '' : ' mis'}" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%">` +
          `<div class="fav qb${K.bidxOf(m)}"><img loading="lazy" decoding="async" src="img/t/${m.pic}.webp" onerror="this.remove()"></div>` +
          `<div class="fsn">${esc(m.name)}</div><div class="fsm">Lv${e.st.lvl} · ${r0.power}</div>` +
          (pct ? `<span class="fchem">+${pct}%</span>` : '') + (ok ? '' : `<span class="fmis">错位</span>`) + `</div>`;
      } else {
        ph += `<div class="fslot empty" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%"><div class="fav">＋</div><div class="fsn">${K.POS_CN[role] || role}</div></div>`;
      }
    });
    let bh = '';
    bench.forEach(wid => {
      const e = whMap[wid]; if (!e) return;
      const m = Z.IDX.member[e.st.mid];
      const pct = chem.pct[m.cm || m.id] || 0;
      const rr = Z.calc(m, e.st, pct);
      bh += `<div class="lline" style="cursor:default">${K.cardThumb(m)}` +
        `<div class="ll-main"><div class="ll-nm">${esc(m.name)} <span class="qtag ${K.qcls(m)}">${K.tierName(m)}</span>` +
        (pct ? `<span class="wtag">+${pct}%</span>` : '') + `</div>` +
        `<div class="ll-sub">${esc(K.posCn(m))} · Lv${e.st.lvl} · 战力 ${rr.power}</div></div></div>`;
    });
    const act = chem.active.map(ci => {
      const c = GD.chemCombos[ci];
      return `<div class="chem-item"><span class="cn">${esc(c.n)}</span><span class="cb">全属性+${c.b}%</span><span class="cm">${esc(c.names.join('、'))}</span></div>`;
    }).join('');
    const html = `<div class="stat-line">${esc(f.name)} · 首发 ${cnt}/11 · 球队战力 <b>${power}</b> · 化学反应 ${chem.active.length} 条 · 仓库 ${wh.length} 张</div>` +
      `<div class="pitch ro" style="max-width:400px">${ph}</div>` +
      `<h3>替补</h3>${bh || '<div class="more-tip">没排替补</div>'}` +
      `<h3>化学反应</h3><div class="chem-box">${act ? `<div class="chem-group">${act}</div>` : '<div class="more-tip">没有激活的化学反应</div>'}</div>`;
    App.modal(`${r.nickname || '匿名教练'} 的阵容 · 战力 ${power}`, html, null);
  }

  /* ---------- 问题反馈（自由文本 → public.feedback） ---------- */
  async function submitFeedback(text) {
    if (!sb) { App.toast('云未配置，无法提交'); return false; }
    try {
      const r = await sb.from('feedback').insert({ content: String(text).slice(0, 1000), page: (location.hash || '#teamset').slice(0, 60) });
      if (r.error) throw r.error;
      return true;
    } catch (e) {
      App.toast('反馈提交失败：' + (e.message || e));
      return false;
    }
  }

  /* ---------- 链接导入：#import=<json> ---------- */
  function handleImportHash() {
    const h = location.hash || '';
    const m = /[#&]import=([^&]+)/.exec(h);
    if (!m) return;
    let obj = null;
    try { obj = JSON.parse(decodeURIComponent(m[1])); } catch (e) {}
    try { history.replaceState(null, '', '#lineup'); } catch (e) {}
    if (!obj || typeof obj !== 'object') { App.toast('导入链接格式不对'); return; }
    let list = null;
    if (Array.isArray(obj.players)) list = obj.players;
    else if (typeof obj.p === 'string') {   // 紧凑格式 "mid:lvl,mid:lvl,…"
      list = obj.p.split(',').map(s => { const a = s.split(':'); return { mid: a[0], lvl: +a[1] || 1 }; });
    }
    if (!list) { App.toast('导入链接格式不对'); return; }
    if (obj.replace) {            // 先清空本机仓库和阵容，再导入
      Z.Wh.save([]);
      Z.Ln.save(Z.Ln.default());
    }
    let n = 0;
    list.forEach(p => {
      const mid = String(p.mid);
      if (!Z.IDX.member[mid]) return;
      const st = Z.defaultState(mid);
      st.lvl = Math.max(1, Math.min(GD.levelMax, parseInt(p.lvl, 10) || 1));
      st.ascend = Math.max(0, Math.min(GD.ascendMax, parseInt(p.ascend, 10) || 0));
      Z.Wh.add(st); n++;
    });
    if (obj.formation && K.formationById(String(obj.formation))) {
      const l = Z.Ln.load(); l.fi = String(obj.formation); Z.Ln.save(l);
    }
    if (obj.auto && K.autoFill) K.autoFill();
    App.showPage(obj.auto ? 'lineup' : 'wh', true);
    App.toast(`已导入 ${n} 名球员${obj.auto ? '并自动上阵' : '到我的球员仓库'} ✓`);
  }

  /* ---------- 启动 ---------- */
  function init() {
    const acc = $('#navAcc'); if (acc) acc.onclick = openAccModal;
    const rf = $('#sqRefresh'); if (rf) rf.onclick = renderSquare;
    const lst = $('#sqList');
    if (lst) lst.onclick = e => {
      const c = e.target.closest('.sq-card');
      if (c && sqRows[+c.dataset.i]) openSquareDetail(sqRows[+c.dataset.i]);
    };
    updateAccUI();
    if (cloudReady()) {
      try {
        sb = window.supabase.createClient(CFG.url, CFG.key);
        Z.onLocalChange(() => pushSoon());
        sb.auth.onAuthStateChange((evt, session) => {
          const prev = user;
          user = session && session.user ? session.user : null;
          if (user && (!prev || prev.id !== user.id) && syncedFor !== user.id) { syncedFor = user.id; syncAfterLogin(); }
          if (!user) syncedFor = null;
          updateAccUI();
        });
      } catch (e) { console.warn('supabase init', e); }
    }
  }

  window.SquareUI = { render: renderSquare };
  window.AppCloud = { openAccModal, pushNow, renderSquare, submitFeedback };

  init();
  App.start();
  handleImportHash();
})();
