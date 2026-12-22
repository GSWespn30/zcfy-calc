/* 中超风云1 · 我的球员仓库 + 阵容（阵型 / 首发 / 替补 / 候补 / 化学反应） */
(function () {
  'use strict';
  const GD = window.GD, Z = window.ZCalc, App = window.App;
  const QN = GD.qualityNames;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const POS_CN = {
    GK: '门将', DL: '左后卫', DC: '中后卫', DR: '右后卫', DMC: '后腰',
    MC: '中前卫', ML: '左前卫', MR: '右前卫', AMC: '前腰', FL: '左边锋', FR: '右边锋', FC: '中锋'
  };
  const POS_GROUP = { '前锋': ['FC', 'FL', 'FR'], '中场': ['MC', 'ML', 'MR', 'AMC', 'DMC'], '后卫': ['DL', 'DC', 'DR'], '门将': ['GK'] };
  const CAT_NAMES = { 1: '四后卫系', 2: '单/双后腰系', 3: '4-3-3 系', 4: '三/五后卫系', 5: '特殊阵' };

  const CANON_NAME = {};
  GD.members.forEach(m => { const c = m.cm || m.id; if (!(c in CANON_NAME)) CANON_NAME[c] = m.name; });

  const tierName = m => m.qi === 51 ? '银' : (QN[m.q] || m.q);
  const qcls = m => m.qi === 51 ? 'q51' : ('q' + m.q);
  const bidxOf = m => m.qi === 51 ? 51 : m.q;
  const posCn = m => (m.pos || []).map(p => POS_CN[p] || p).join(' ');
  const cardThumb = (m, cls) => `<span class="pcard ${cls || ''}" style="background-image:url('img/boards/quality_board${bidxOf(m)}.png')">` +
    `<img loading="lazy" decoding="async" src="img/t/${m.pic}.webp" onerror="this.remove()"></span>`;

  const mOf = e => Z.IDX.member[e.st.mid];
  const canonOf = e => { const m = mOf(e); return (m.cm || m.id) || e.st.mid; };
  const formationById = id => GD.formations.find(f => f.id === id) || GD.formations.find(f => f.id === '24') || GD.formations[0];
  const roleOfSlot = (f, i) => GD.posRole[String(f.pos[i])] || '';

  /* ================= 我的球员仓库 ================= */
  let whFilter = '', whSort = 'power';

  function slotTagOf(wid, ln) {
    const si = ln.starters.indexOf(wid);
    if (si >= 0) return '首发';
    if (ln.bench.indexOf(wid) >= 0) return '替补';
    return '';
  }

  function renderWh() {
    const wh = Z.Wh.load();
    // 清理阵容里已不存在的仓库引用
    const ln = Z.Ln.load();
    const valid = new Set(wh.map(e => e.wid));
    const s2 = ln.starters.map(w => (w && valid.has(w)) ? w : null);
    const b2 = ln.bench.map(w => (w && valid.has(w)) ? w : null);
    if (JSON.stringify(s2) !== JSON.stringify(ln.starters) || JSON.stringify(b2) !== JSON.stringify(ln.bench)) {
      ln.starters = s2; ln.bench = b2; Z.Ln.save(ln);
    }
    $('#whSub').textContent = `共 ${wh.length} 张卡 · 同名卡可存多张`;
    let items = wh.map(e => ({ e, m: mOf(e), r: Z.calc(mOf(e), e.st) }));
    if (whFilter) {
      const g = POS_GROUP[whFilter];
      items = items.filter(x => x.m.pos.some(p => g.includes(p)));
    }
    if (whSort === 'power') items.sort((a, b) => b.r.power - a.r.power);
    else if (whSort === 'lvl') items.sort((a, b) => b.e.st.lvl - a.e.st.lvl || b.r.power - a.r.power);
    // 按加入顺序：保持原数组顺序（sort 是稳定的，这里不排）

    const grid = $('#whGrid');
    if (!wh.length) {
      grid.innerHTML = `<div class="more-tip">我的球员仓库还是空的 —— 点右上角「去卡池选球员」（或顶部「属性计算器」），调好等级/装备/贴纸/技能后点「存入我的球员仓库」。</div>`;
    } else if (!items.length) {
      grid.innerHTML = `<div class="more-tip">这个位置分类下没有球员。</div>`;
    } else {
      grid.innerHTML = items.map(({ e, m, r }) => {
        const tag = slotTagOf(e.wid, ln);
        return `<div class="wcard" data-wid="${e.wid}">` +
          cardThumb(m) +
          `<div class="wmain"><div class="wnm">${esc(m.name)} <span class="qtag ${qcls(m)}">${tierName(m)}</span>` +
          (tag ? `<span class="wtag${tag === '替补' ? ' bslot' : ''}">${tag}</span>` : '') + `</div>` +
          `<div class="wsub">${esc(posCn(m))}</div>` +
          `<div class="wsub">Lv ${e.st.lvl} · ${e.st.ascend} 转 · 战力 <b>${r.power}</b></div></div>` +
          `<button class="wdel" data-del="${e.wid}" title="移出仓库">✕</button></div>`;
      }).join('');
    }
    App.updateNavBadge();
  }

  /* ================= 阵容 ================= */
  let ln = Z.Ln.load();

  const PITCH_SVG = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <g fill="none" stroke="rgba(255,255,255,.72)" stroke-width="1.2">
      <rect x="2" y="1.5" width="96" height="97"/>
      <line x1="2" y1="50" x2="98" y2="50"/>
      <circle cx="50" cy="50" r="14"/>
      <rect x="24" y="1.5" width="52" height="14"/>
      <rect x="37" y="1.5" width="26" height="5"/>
      <rect x="24" y="84.5" width="52" height="14"/>
      <rect x="37" y="93.5" width="26" height="5"/>
    </g></svg>`;

  function slotPos(f, p) {
    const r = Math.floor((p - 1) / 5);            // 0..5（1-5 前锋线 … 21-25 后卫线，26 门将）
    const row = f.rows[r] || f.rows[0];
    const col = (p - 1) % 5;
    const xp = r < 5 ? row[1] + (row[2] - row[1]) * col / 4 : 0;
    const left = 50 + (xp / 410) * 40;            // 10% ~ 90%
    const top = 86 - (row[0] + 190) * (74 / 430); // posY 240→12%，-190→86%
    return { left, top };
  }

  function buildFormationSelect() {
    const sel = $('#lnFormation');
    const cats = {};
    GD.formations.forEach(f => (cats[f.cat] = cats[f.cat] || []).push(f));
    let h = '';
    Object.keys(cats).map(Number).sort((a, b) => a - b).forEach(c => {
      h += `<optgroup label="${esc(CAT_NAMES[c] || ('类别 ' + c))}">`;
      cats[c].slice().sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10))
        .forEach(f => { h += `<option value="${f.id}">${esc(f.name)}</option>`; });
      h += `</optgroup>`;
    });
    sel.innerHTML = h;
  }

  function renderLineup() {
    const wh = Z.Wh.load();
    const whMap = {};
    wh.forEach(e => whMap[e.wid] = e);
    ln = Z.Ln.load();
    ln.starters = ln.starters.map(w => (w && whMap[w]) ? w : null);
    ln.bench = ln.bench.map(w => (w && whMap[w]) ? w : null);
    const f = formationById(ln.fi);
    const sel = $('#lnFormation');
    if (sel.value !== f.id) sel.value = f.id;

    // 化学反应池 = 首发 11 + 替补 12（候补不算）
    const poolW = [...ln.starters, ...ln.bench].filter(Boolean);
    const chem = Z.chemEval(poolW.map(w => canonOf(whMap[w])));

    // 球场
    let ph = PITCH_SVG;
    let teamPower = 0, teamBase = 0, cntS = 0;
    f.pos.forEach((p, i) => {
      const role = roleOfSlot(f, i);
      const { left, top } = slotPos(f, p);
      const wid = ln.starters[i];
      if (wid && whMap[wid]) {
        const e = whMap[wid], m = mOf(e);
        const pct = chem.pct[canonOf(e)] || 0;
        const r0 = Z.calc(m, e.st);
        const r = pct ? Z.calc(m, e.st, pct) : r0;
        teamPower += r.power; teamBase += r0.power; cntS++;
        const okPos = m.pos.includes(role);
        ph += `<div class="fslot${okPos ? '' : ' mis'}" data-kind="starters" data-i="${i}" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%">` +
          `<div class="fav qb${bidxOf(m)}"><img loading="lazy" decoding="async" src="img/t/${m.pic}.webp" onerror="this.remove()"></div>` +
          `<div class="fsn">${esc(m.name)}</div>` +
          `<div class="fsm">Lv${e.st.lvl} · ${r.power}</div>` +
          (pct ? `<span class="fchem">+${pct}%</span>` : '') +
          (okPos ? '' : `<span class="fmis">错位</span>`) + `</div>`;
      } else {
        ph += `<div class="fslot empty" data-kind="starters" data-i="${i}" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%">` +
          `<div class="fav">＋</div><div class="fsn">${POS_CN[role] || role}</div></div>`;
      }
    });
    $('#pitch').innerHTML = ph;

    $('#lnPower').textContent = teamPower;
    $('#lnPowerNote').textContent = teamPower > teamBase ? `含化学反应 +${teamPower - teamBase}` : '';
    $('#lnTeamNote').textContent = `首发 ${cntS}/11 · 替补 ${ln.bench.filter(Boolean).length}/${ln.bench.length} · 个人战力之和`;

    // 替补
    $('#lnBench').innerHTML = ln.bench.map((wid, k) => {
      if (wid && whMap[wid]) {
        const e = whMap[wid], m = mOf(e);
        const pct = chem.pct[canonOf(e)] || 0;
        const r = Z.calc(m, e.st, pct);
        return `<div class="lline" data-kind="bench" data-i="${k}">` + cardThumb(m) +
          `<div class="ll-main"><div class="ll-nm">${esc(m.name)} <span class="qtag ${qcls(m)}">${tierName(m)}</span>` +
          (pct ? `<span class="wtag">+${pct}%</span>` : '') + `</div>` +
          `<div class="ll-sub">${esc(posCn(m))} · Lv${e.st.lvl} · 战力 ${r.power}</div></div></div>`;
      }
      return `<div class="lline empty" data-kind="bench" data-i="${k}"><div>＋ 替补 ${k + 1}</div></div>`;
    }).join('');

    // 候补（仓库里没上阵的）
    const used = new Set([...ln.starters, ...ln.bench].filter(Boolean));
    const cands = wh.filter(e => !used.has(e.wid))
      .map(e => ({ e, m: mOf(e), r: Z.calc(mOf(e), e.st) }))
      .sort((a, b) => b.r.power - a.r.power);
    $('#lnCand').innerHTML = cands.length ? cands.map(({ e, m, r }) =>
      `<div class="lline" data-kind="cand" data-wid="${e.wid}">` + cardThumb(m) +
      `<div class="ll-main"><div class="ll-nm">${esc(m.name)} <span class="qtag ${qcls(m)}">${tierName(m)}</span></div>` +
      `<div class="ll-sub">${esc(posCn(m))} · Lv${e.st.lvl} · 战力 ${r.power}</div></div></div>`).join('')
      : `<div class="more-tip">${wh.length ? '仓库里的球员都上阵/进替补了。' : '仓库还是空的 —— 先去「属性计算器」选球员并存入仓库。'}</div>`;

    renderChem(chem, whMap);
    App.updateNavBadge();
  }

  function renderChem(chem, whMap) {
    const box = $('#lnChem');
    const pool = [...ln.starters, ...ln.bench].filter(Boolean);
    const startCanon = new Set(ln.starters.filter(Boolean).map(w => canonOf(whMap[w])));
    const active = chem.active.map(ci => GD.chemCombos[ci]);
    $('#chemSum').textContent = pool.length
      ? `在场 ${pool.length} 人（首发+替补）· 激活 ${active.length} 条`
      : '';
    if (!pool.length) {
      box.innerHTML = `<div class="more-tip">阵容还是空的。化学反应按「首发 11 + 替补 12」的在场球员判定：把有组合的球员放进首发或替补即自动激活；下面还会列出「还差几个人凑齐」的组合，按差的人数从少到多排。</div>`;
      return;
    }
    let h = '';
    const actHtml = chem.active.map(ci => {
      const c = GD.chemCombos[ci];
      const mem = c.ids.map((id, k) => {
        const nm = c.names[k] || CANON_NAME[id] || id;
        const onField = startCanon.has(id);
        return `${esc(nm)}<span class="ctag${onField ? '' : ' b'}">${onField ? '首' : '替'}</span>`;
      }).join('、');
      return `<div class="chem-item"><span class="cn">${esc(c.n)}</span><span class="cb">全属性+${c.b}%</span><span class="cm">${mem}</span></div>`;
    }).join('');
    const chips = Object.entries(chem.pct)
      .sort((a, b) => b[1] - a[1])
      .map(([id, pct]) => `<span class="chip">${esc(CANON_NAME[id] || id)} 全属性+${pct}%</span>`).join('');
    h += `<div class="chem-group"><h4>已激活 ${active.length} 条</h4>` +
      (actHtml || '<div class="more-tip">当前在场球员没有凑成任何组合</div>') +
      (chips ? `<div class="chips">${chips}</div>` : '') + `</div>`;
    if (chem.near.length) {
      const show = chem.near.slice(0, 60);
      let nh = show.map(({ ci, missN, misses }) => {
        const c = GD.chemCombos[ci];
        const missNames = misses.map(id => {
          const k = c.ids.indexOf(id);
          return (k >= 0 && c.names[k]) ? c.names[k] : (CANON_NAME[id] || id);
        }).join('、');
        return `<div class="chem-item"><span class="cn">${esc(c.n)}</span><span class="cb">全属性+${c.b}%</span>` +
          `<span class="cm">差 <b>${missN}</b> 人（已有 ${c.ids.length - missN}/${c.ids.length}）· 还差：<b>${esc(missNames)}</b></span></div>`;
      }).join('');
      if (chem.near.length > show.length) nh += `<div class="more-tip">…还有 ${chem.near.length - show.length} 条（排在后面的差人更多）。</div>`;
      // 小统计：几种「还差人数」各多少条
      const byMiss = {};
      chem.near.forEach(x => byMiss[x.missN] = (byMiss[x.missN] || 0) + 1);
      const stat = Object.keys(byMiss).map(Number).sort((a, b) => a - b)
        .map(n => `差${n}人 ${byMiss[n]}条`).join(' · ');
      h += `<details class="chem-group"><summary>还凑不齐的组合（${stat}）—— 点击展开</summary>${nh}</details>`;
    }
    box.innerHTML = h;
  }

  /* ---------- 阵容交互 ---------- */
  function assign(kind, i, wid) {
    ln.starters = ln.starters.map(w => w === wid ? null : w);
    ln.bench = ln.bench.map(w => w === wid ? null : w);
    if (kind === 'starters') ln.starters[i] = wid; else ln.bench[i] = wid;
    Z.Ln.save(ln);
    renderLineup();
  }

  function pickerBody(role) {
    const wh = Z.Wh.load();
    if (!wh.length) return `<div class="more-tip">我的球员仓库还是空的。先去「属性计算器」挑球员、调好属性，点「存入我的球员仓库」。</div>`;
    const used = new Set([...ln.starters, ...ln.bench].filter(Boolean));
    const f = formationById(ln.fi);
    const rows = wh.map(e => {
      const m = mOf(e), r = Z.calc(m, e.st);
      const fit = role ? m.pos.includes(role) : true;
      let where = '';
      if (used.has(e.wid)) {
        const si = ln.starters.indexOf(e.wid);
        where = si >= 0 ? ('首发 · ' + (POS_CN[roleOfSlot(f, si)] || '')) : '替补';
      }
      return { e, m, r, fit, where };
    });
    rows.sort((a, b) => (b.fit ? 1 : 0) - (a.fit ? 1 : 0) || b.r.power - a.r.power);
    return rows.map(x => `<div class="mrow" data-act="assign" data-wid="${x.e.wid}">` + cardThumb(x.m) +
      `<span class="t">${esc(x.m.name)} <span class="qtag ${qcls(x.m)}">${tierName(x.m)}</span></span>` +
      `<span class="d">${esc(posCn(x.m))} · Lv${x.e.st.lvl} · 战力 ${x.r.power}` +
      (role ? (x.fit ? ' · <b style="color:#2e7d32">位置适配</b>' : ' · <span style="color:#c62828">错位</span>') : '') +
      (x.where ? ` · 当前：${x.where}` : '') + `</span></div>`).join('');
  }

  function openPicker(kind, i) {
    const f = formationById(ln.fi);
    let title, role = null;
    if (kind === 'starters') {
      role = roleOfSlot(f, i);
      title = `上阵 · ${POS_CN[role] || role}`;
    } else title = `替补 ${i + 1}`;
    App.modal(title, pickerBody(role), null);
    document.querySelectorAll('#mBody .mrow[data-act="assign"]').forEach(r => r.onclick = () => {
      App.closeModal();
      assign(kind, i, r.dataset.wid);
    });
  }

  function openSlotMenu(kind, i, wid) {
    const e = Z.Wh.get(wid); if (!e) return;
    const m = mOf(e), r = Z.calc(m, e.st);
    const f = formationById(ln.fi);
    const role = kind === 'starters' ? roleOfSlot(f, i) : null;
    const need = role ? `（该位置：${POS_CN[role] || role}）` : '';
    const busted = role && !m.pos.includes(role) ? `<div class="warn" style="margin-top:4px">位置不对口：这个位置需要「${POS_CN[role] || role}」，该球员可打 ${esc(posCn(m))}。</div>` : '';
    const html = `<div class="stat-line"><b>${esc(m.name)}</b> · ${esc(posCn(m))} · Lv ${e.st.lvl} · ${e.st.ascend} 转 · 战力 <b>${r.power}</b> ${need}</div>${busted}` +
      `<div class="mlist">` +
      `<div class="mrow" data-act="open"><span class="t">📝 调整属性（打开属性面板）</span></div>` +
      `<div class="mrow" data-act="swap"><span class="t">🔄 更换球员</span></div>` +
      `<div class="mrow" data-act="remove"><span class="t">🚪 移出阵容</span></div>` +
      `</div>`;
    App.modal((kind === 'starters' ? '首发 · ' : '替补 · ') + m.name, html, null);
    document.querySelectorAll('#mBody .mrow').forEach(row => row.onclick = () => {
      const act = row.dataset.act;
      App.closeModal();
      if (act === 'open') App.openPlayer(m.id, wid, 'lineup');
      else if (act === 'swap') openPicker(kind, i);
      else if (act === 'remove') { ln[kind][i] = null; Z.Ln.save(ln); renderLineup(); }
    });
  }

  function openCandMenu(wid) {
    const e = Z.Wh.get(wid); if (!e) return;
    const m = mOf(e), r = Z.calc(m, e.st);
    const f = formationById(ln.fi);
    const whMap = {}; Z.Wh.load().forEach(x => whMap[x.wid] = x);
    const nmOf = w => { const x = whMap[w]; return x ? mOf(x).name : ''; };
    let h = `<div class="stat-line"><b>${esc(m.name)}</b> · ${esc(posCn(m))} · Lv ${e.st.lvl} · 战力 <b>${r.power}</b> —— 选个位置上阵：</div><div class="mlist">` +
      `<div class="mrow" data-act="open"><span class="t">📝 调整属性（打开属性面板）</span></div>`;
    f.pos.forEach((p, i) => {
      const role = GD.posRole[String(p)] || '';
      const cur = ln.starters[i] ? nmOf(ln.starters[i]) : '';
      const fit = m.pos.includes(role);
      h += `<div class="mrow" data-act="assign" data-kind="starters" data-i="${i}">` +
        `<span class="t">首发 · ${POS_CN[role] || role}${fit ? ' <b style="color:#2e7d32;font-weight:400">✓位置适配</b>' : ''}</span>` +
        `<span class="d">${cur ? '当前：' + esc(cur) : '空位'}</span></div>`;
    });
    for (let k = 0; k < ln.bench.length; k++) {
      const cur = ln.bench[k] ? nmOf(ln.bench[k]) : '';
      h += `<div class="mrow" data-act="assign" data-kind="bench" data-i="${k}"><span class="t">替补 ${k + 1}</span>` +
        `<span class="d">${cur ? '当前：' + esc(cur) : '空位'}</span></div>`;
    }
    h += `</div>`;
    App.modal('上阵 · ' + m.name, h, null);
    document.querySelectorAll('#mBody .mrow').forEach(row => row.onclick = () => {
      const act = row.dataset.act;
      App.closeModal();
      if (act === 'open') App.openPlayer(m.id, wid, 'lineup');
      else if (act === 'assign') assign(row.dataset.kind, +row.dataset.i, wid);
    });
  }

  function autoFill() {
    const wh = Z.Wh.load();
    if (!wh.length) { App.toast('仓库里还没有球员，先去存几张卡'); return; }
    ln = Z.Ln.load();
    const f = formationById(ln.fi);
    const pool = wh.map(e => ({ e, m: mOf(e), pw: Z.calc(mOf(e), e.st).power }))
      .sort((a, b) => b.pw - a.pw);
    const usedW = new Set();
    const starters = Array(11).fill(null), bench = Array(12).fill(null);
    f.pos.forEach((p, i) => {
      const role = GD.posRole[String(p)] || '';
      const fit = pool.find(x => !usedW.has(x.e.wid) && x.m.pos.includes(role));
      const pick = fit || pool.find(x => !usedW.has(x.e.wid));
      if (pick) { starters[i] = pick.e.wid; usedW.add(pick.e.wid); }
    });
    let bk = 0;
    for (const x of pool) { if (bk >= bench.length) break; if (!usedW.has(x.e.wid)) { bench[bk++] = x.e.wid; usedW.add(x.e.wid); } }
    ln.starters = starters; ln.bench = bench;
    Z.Ln.save(ln);
    renderLineup();
    App.toast('已按「位置适配 + 战力」自动上阵');
  }

  /* ================= 事件绑定 ================= */
  function init() {
    buildFormationSelect();

    // ---- 仓库页 ----
    $('#btnWhAdd').onclick = () => App.showPage('calc', true);
    $('#whPos').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      [...$('#whPos').children].forEach(x => x.classList.toggle('on', x === b));
      whFilter = b.dataset.v || '';
      renderWh();
    };
    $('#whSort').onchange = () => { whSort = $('#whSort').value; renderWh(); };
    $('#whGrid').onclick = e => {
      const del = e.target.closest('.wdel');
      if (del) {
        const wid = del.dataset.del;
        const e2 = Z.Wh.get(wid); if (!e2) return;
        if (!confirm(`从我的球员仓库移出「${mOf(e2).name}」？\n（如果它在阵容里，也会一并从阵容移除）`)) return;
        Z.Wh.remove(wid);
        const l = Z.Ln.load();
        l.starters = l.starters.map(w => w === wid ? null : w);
        l.bench = l.bench.map(w => w === wid ? null : w);
        Z.Ln.save(l);
        renderWh();
        return;
      }
      const card = e.target.closest('.wcard');
      if (card) {
        const e2 = Z.Wh.get(card.dataset.wid); if (!e2) return;
        App.openPlayer(e2.st.mid, card.dataset.wid, 'wh');
      }
    };

    // ---- 阵容页 ----
    $('#lnFormation').onchange = () => {
      const l = Z.Ln.load(); l.fi = $('#lnFormation').value; Z.Ln.save(l); renderLineup();
    };
    $('#lnAuto').onclick = autoFill;
    $('#lnClear').onclick = () => {
      if (!confirm('清空首发和替补？候补（仓库里没上阵的球员）不受影响。')) return;
      const l = Z.Ln.load(); l.starters = Array(11).fill(null); l.bench = Array(12).fill(null);
      Z.Ln.save(l); renderLineup();
    };
    $('#lnSave').onclick = () => {
      const l = Z.Ln.load(); l.fi = $('#lnFormation').value; Z.Ln.save(l);
      App.toast('阵容已保存到本机 ✓');
    };
    $('#lineupView').addEventListener('click', e => {
      const slot = e.target.closest('.fslot');
      if (slot) {
        const i = +slot.dataset.i;
        if (ln.starters[i]) openSlotMenu('starters', i, ln.starters[i]); else openPicker('starters', i);
        return;
      }
      const line = e.target.closest('.lline'); if (!line) return;
      if (line.dataset.kind === 'bench') {
        const i = +line.dataset.i;
        if (ln.bench[i]) openSlotMenu('bench', i, ln.bench[i]); else openPicker('bench', i);
      } else if (line.dataset.kind === 'cand') {
        openCandMenu(line.dataset.wid);
      }
    });
  }

  window.WhUI = { render: renderWh };
  window.LineupUI = { render: renderLineup };
  /* 给云同步 / 阵容广场复用的小工具 */
  window.LineupKit = {
    POS_CN, CAT_NAMES, CANON_NAME, PITCH_SVG,
    formationById, slotPos, roleOfSlot, tierName, qcls, bidxOf, posCn, cardThumb, autoFill,
    canonOfMember: m => (m.cm || m.id),
    canonOfEntry: e => { const m = mOf(e); return m.cm || m.id; }
  };

  init();
  /* App.start() 由 cloud.js（最后一个脚本）调用，保证 SquareUI 已就位 */
})();
