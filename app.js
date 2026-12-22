/* 中超风云1 属性计算器 · UI (vanilla JS) */
(function () {
  'use strict';
  const GD = window.GD, Z = window.ZCalc, A = GD.ATTRS, AN = GD.attrNames;
  const QN = GD.qualityNames;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const AN6 = A.map(k => AN[k]);           // 传球 盘带 射门 拦截 抢断 扑救
  function tierName(m) { return m.qi === 51 ? '银' : (QN[m.q] || m.q); }
  const RADAR_ORDER = [1, 0, 3, 5, 4, 2];  // 盘带 传球 拦截 扑救 抢断 射门 (与游戏六维图同序)

  let curM = null, curSt = null, curCalc = null;
  let curWid = null, curBack = 'calc';   // 当前编辑的是「我的球员仓库」里的哪张卡 / 返回去向

  /* ================= picker ================= */
  let pickPool = [], pickShown = 0;
  function renderPicker() {
    const q = $('#q').value.trim();
    const qfBtn = document.querySelector('#qf .on');
    const qf = qfBtn ? (qfBtn.dataset.v || '') : '';
    pickPool = GD.members.filter(m =>
      (!q || m.name.includes(q) || m.id === q) &&
      (!qf || String(m.qi) === qf));   // 用 qualityIndex 区分：5=紫 51=银
    pickPool.sort((a, b) => a.name.localeCompare(b.name, 'zh') || b.q - a.q || a.id.localeCompare(b.id));
    pickShown = 0;
    $('#pickList').innerHTML = '';
    renderPickChunk();
  }
  function renderPickChunk() {
    const chunk = pickPool.slice(pickShown, pickShown + 200);
    pickShown += chunk.length;
    const frag = document.createDocumentFragment();
    chunk.forEach(m => {
      const d = document.createElement('div');
      d.className = 'p-row';
      const bidx = m.qi === 51 ? 51 : m.q;
      d.innerHTML = `<span class="pcard" style="background-image:url('img/boards/quality_board${bidx}.png')"><img loading="lazy" decoding="async" src="img/t/${m.pic}.webp" onerror="this.remove()"></span>` +
        `<span class="qdot ${m.qi === 51 ? 'q51dot' : ('q' + m.q)}"></span><span class="nm">${esc(m.name)}</span>` +
        `<span class="qtag ${m.qi === 51 ? 'q51' : ('q' + m.q)}">${tierName(m)}</span><span class="pid">#${m.id}</span>` +
        `<span class="pbase">传${m.base[0]} 盘${m.base[1]} 射${m.base[2]} 拦${m.base[3]} 抢${m.base[4]} 扑${m.base[5]}</span>`;
      d.onclick = () => openPlayer(m.id);
      frag.appendChild(d);
    });
    $('#pickList').appendChild(frag);
    const more = $('#pickMore');
    if (pickShown < pickPool.length) {
      more.innerHTML = `已显示 ${pickShown} / ${pickPool.length} · <a href="#" id="moreLink">显示更多</a>`;
      $('#moreLink').onclick = e => { e.preventDefault(); renderPickChunk(); };
    } else {
      more.textContent = `共 ${pickPool.length} 人`;
    }
  }

  /* ================= panel ================= */
  function openPlayer(mid, wid, back) {
    curWid = wid || null;
    curBack = back || 'calc';
    curM = Z.IDX.member[mid];
    let src = null;
    if (curWid) { const e = Z.Wh.get(curWid); src = e ? JSON.parse(JSON.stringify(e.st)) : null; }
    else src = Z.loadState(mid);
    // 兼容：补齐缺省字段
    const d = Z.defaultState(mid);
    curSt = Object.assign(d, src || {});
    curSt.mid = mid;
    curSt.potent = (curSt.potent || [0, 0, 0, 0, 0, 0]).slice(0, 6);
    curSt.first = (curSt.first || [null, null, null]).slice(0, 3);
    curSt.medals = (curSt.medals || [null, null, null]).slice(0, 3);
    curSt.badges = (curSt.badges || [null, null, null]).slice(0, 3);
    curSt.pasters = (curSt.pasters || [null, null, null, null]).slice(0, 4);
    curSt.skills = curSt.skills || {};
    curSt.skillPlus = curSt.skillPlus || {};
    curSt.pSkill = curSt.pSkill || {};
    $('#btnBack').textContent = curBack === 'wh' ? '← 我的球员仓库' : curBack === 'lineup' ? '← 阵容' : '← 换球员';
    updateWhBtn();
    showView('panel');
    if (curBack === 'calc') { try { history.replaceState(null, '', '#id=' + mid); } catch (e) {} }
    refreshPanel(true);
  }
  function backToPicker() {
    const back = curBack;
    curM = null; curSt = null; curCalc = null; curWid = null;
    showPage(back === 'wh' || back === 'lineup' ? back : 'calc');
  }
  function commit() {
    if (curWid) Z.Wh.update(curWid, curSt); else Z.saveState(curSt);
    curCalc = Z.calc(curM, curSt); renderPanel();
  }
  function refreshPanel(scrollTop) {
    curCalc = Z.calc(curM, curSt);
    renderPanel();
    if (scrollTop) window.scrollTo(0, 0);
  }

  function renderPanel() {
    const m = curM, st = curSt, r = curCalc;
    $('#pName').textContent = m.name;
    const avBox = $('#pAvBox');
    if (avBox) avBox.style.backgroundImage = `url('img/boards/quality_board${m.qi === 51 ? 51 : m.q}.png')`;
    const av = $('#pAv'); if (av) { av.src = 'img/t/' + m.pic + '.webp'; av.onerror = () => { av.remove(); }; }
    const q = $('#pQ'); q.textContent = tierName(m); q.className = 'qtag ' + (m.qi === 51 ? 'q51' : ('q' + m.q));
    $('#pId').textContent = '#' + m.id + ' · 底子 传' + m.base[0] + ' 盘' + m.base[1] + ' 射' + m.base[2] + ' 拦' + m.base[3] + ' 抢' + m.base[4] + ' 扑' + m.base[5];

    const potTotal = Z.potentialTotal(m, st.ascend);
    const potUsed = st.potent.reduce((a, b) => a + (b || 0), 0);

    // controls
    $('#vLvl').textContent = 'Lv ' + st.lvl;
    $('#vAsc').textContent = st.ascend + ' 转';
    $('#vSkill').textContent = '+' + r.skillBonus + '%';
    $('#vSum').textContent = r.sum;
    $('#vPower').textContent = r.power;
    $('#vSkillNote').textContent = ' ×' + (1 + r.skillBonus / 100).toFixed(2);
    $('#vPotLeft').textContent = Math.max(0, potTotal - potUsed);
    $('#vPotTotal').textContent = potTotal;
    $('#vLatiao').textContent = Math.ceil(Math.max(0, potUsed) / GD.breakInfo['in']);

    drawRadar(r.total);

    // 装备九宫格
    const eg = $('#equipGrid'); eg.innerHTML = '';
    // row 1: 专属
    const rowA = document.createElement('div'); rowA.className = 'erow';
    rowA.innerHTML = '<div class="rlabel">专属<br>装备</div>';
    ['美食', '球鞋', '内裤'].forEach((lab, i) => {
      const slot = document.createElement('div'); slot.className = 'slot';
      const s = st.first[i];
      if (s && s.id && Z.IDX.first[s.id]) {
        const it = Z.IDX.first[s.id];
        slot.innerHTML = `<div class="sn">${esc(it.name)}<span class="qlabel q${it.q}">${QN[it.q]}</span></div>
          <div class="sd">Lv ${s.lv} / ${GD.equipMaxLv[String(it.q)]}</div>`;
      } else {
        slot.classList.add('empty');
        slot.innerHTML = `<div class="sn">＋ ${lab}</div><div class="sd">空</div>`;
      }
      slot.onclick = () => modalFirst(i);
      rowA.appendChild(slot);
    });
    eg.appendChild(rowA);
    // row 2: 荣誉（奖牌）
    const rowB = document.createElement('div'); rowB.className = 'erow';
    rowB.innerHTML = '<div class="rlabel">荣誉<br>装备</div>';
    ['联赛', '杯赛', '亚冠'].forEach((lab, i) => {
      const slot = document.createElement('div'); slot.className = 'slot';
      const qq = st.medals[i];
      const it = qq ? Z.secondEquipFor(Z.MEDAL_BASE[i], qq) : null;
      if (it) {
        slot.innerHTML = `<div class="sn">${esc(it.name)}<span class="qlabel q${it.q}">${QN[it.q]}</span></div>
          <div class="sd">${esc(perSummaryCompact(it.per))}</div>`;
      } else {
        slot.classList.add('empty');
        slot.innerHTML = `<div class="sn">＋ ${lab}奖牌</div><div class="sd">空</div>`;
      }
      slot.onclick = () => modalMedal(i);
      rowB.appendChild(slot);
    });
    eg.appendChild(rowB);
    // row 3: 特殊（徽章）
    const rowC = document.createElement('div'); rowC.className = 'erow';
    rowC.innerHTML = '<div class="rlabel">特殊<br>装备</div>';
    for (let i = 0; i < 3; i++) {
      const slot = document.createElement('div'); slot.className = 'slot';
      const b = st.badges[i] ? Z.IDX.third[st.badges[i]] : null;
      if (b) {
        slot.innerHTML = `<div class="sn">${esc(b.name)}<span class="qlabel q${b.q}">${QN[b.q]}</span></div>
          <div class="sd">${esc(perSummaryCompact(b.per))}</div>`;
      } else {
        slot.classList.add('empty');
        slot.innerHTML = `<div class="sn">＋ 徽章 ${i + 1}</div><div class="sd">空</div>`;
      }
      slot.onclick = () => modalBadge(i);
      rowC.appendChild(slot);
    }
    eg.appendChild(rowC);

    // 贴纸 3+1
    const pr = $('#pasterRow'); pr.innerHTML = '';
    const pLabels = ['周贴纸 1', '周贴纸 2', '周贴纸 3', '月/巅贴纸'];
    for (let i = 0; i < 4; i++) {
      const slot = document.createElement('div'); slot.className = 'slot';
      const p = st.pasters[i] ? Z.IDX.paster[st.pasters[i]] : null;
      if (p) {
        const pv = p.per.some(x => x) ? perSummaryCompact(p.per) : (p.skill ? '带技能 ' + ((GD.skills[p.skill] || {}).n || p.skill) : '无属性%');
        slot.innerHTML = `<div class="sn">${esc(p.name)}<span class="qlabel q${p.q}">${QN[p.q]}</span></div>
          <div class="sd">${esc(pv)}</div>`;
      } else {
        slot.classList.add('empty');
        slot.innerHTML = `<div class="sn">＋ ${pLabels[i]}</div><div class="sd">空</div>`;
      }
      slot.onclick = () => modalPaster(i);
      pr.appendChild(slot);
    }

    // 明细表
    const rows = [
      ['基础数值', r.base],
      ['潜力加成', r.pot],
      ['装备加成', r.equip],
      ['贴纸加成', r.paster],
    ];
    let html = '<table class="bd"><tr><th></th>' + AN6.map(n => `<th>${n}</th>`).join('') + '</tr>';
    rows.forEach(([lab, arr]) => {
      html += `<tr><td>${lab}</td>` + arr.map(v => `<td>${v}</td>`).join('') + '</tr>';
    });
    html += `<tr><td>加总</td>` + r.total.map(v => `<td>${v}</td>`).join('') + '</tr>';
    html += '</table>';
    html += `<div class="stat-line">战力 = floor(六维和 ${r.sum} ÷ 6) × (1 + 技能 ${r.skillBonus}%) = ${r.power}</div>`;
    $('#breakdown').innerHTML = html;
  }

  function eqSummary(it) {
    const parts = [];
    const names = ['传', '盘', '射', '拦', '抢', '扑'];
    for (let i = 0; i < 6; i++) {
      if (it.v[i] || it.up[i]) parts.push(`${names[i]}${it.v[i]}${it.up[i] ? '+' + it.up[i] + '/级' : ''}`);
    }
    return parts.join(' ');
  }
  function perSummary(per) {
    const names = ['传', '盘', '射', '拦', '抢', '扑'];
    const parts = [];
    for (let i = 0; i < 6; i++) if (per[i]) parts.push(`${names[i]}+${per[i]}%`);
    return parts.join(' ');
  }

  function perSummaryCompact(per) {
    const names = ['传', '盘', '射', '拦', '抢', '扑'];
    const nz = [];
    for (let i = 0; i < 6; i++) if (per[i]) nz.push([names[i], per[i]]);
    if (!nz.length) return '';
    const vals = new Set(nz.map(x => x[1]));
    if (nz.length === 6 && vals.size === 1) return '全属性 +' + nz[0][1] + '%';
    if (vals.size === 1) return nz.map(x => x[0]).join('/') + ' +' + nz[0][1] + '%';
    return nz.map(x => x[0] + '+' + x[1] + '%').join(' ');
  }

  /* ================= radar ================= */
  function drawRadar(vals) {
    const svg = $('#radar');
    const cx = 150, cy = 150, R = 100;
    const n = 6;
    const maxv = Math.max(100, ...vals);
    const step = Math.pow(10, Math.floor(Math.log10(maxv)));
    const top = Math.ceil(maxv / step) * step; // nice max
    const pix = (i, frac) => {
      const ang = -Math.PI / 2 + i * 2 * Math.PI / 6;
      return [cx + Math.cos(ang) * R * frac, cy + Math.sin(ang) * R * frac];
    };
    let h = '';
    // rings
    [0.25, 0.5, 0.75, 1].forEach(f => {
      h += `<polygon points="${[0, 1, 2, 3, 4, 5].map(i => pix(i, f).join(',')).join(' ')}" fill="none" stroke="#e4ddcb" stroke-width="1"/>`;
    });
    for (let i = 0; i < n; i++) {
      const [x, y] = pix(i, 1);
      h += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#e4ddcb" stroke-width="1"/>`;
    }
    // data polygon
    const pts = RADAR_ORDER.map((ai, k) => pix(k, Math.min(1, vals[ai] / top)).join(',')).join(' ');
    h += `<polygon points="${pts}" fill="rgba(160,80,190,.35)" stroke="#8e24aa" stroke-width="2"/>`;
    RADAR_ORDER.forEach((ai, k) => {
      const [x, y] = pix(k, 1);
      const [lx, ly] = pix(k, 1.24);
      const anchor = Math.abs(lx - cx) < 12 ? 'middle' : (lx > cx ? 'start' : 'end');
      h += `<circle cx="${x}" cy="${y}" r="2.5" fill="#8e24aa"/>`;
      h += `<text x="${lx}" y="${ly}" text-anchor="${anchor}" font-size="12" fill="#5a564c">${AN[A[ai]]} ${vals[ai]}</text>`;
    });
    svg.innerHTML = h;
  }

  /* ================= modal helpers ================= */
  let okHandler = null;
  function openModal(title, bodyHtml, onOk, okLabel) {
    $('#mTitle').textContent = title;
    $('#mBody').innerHTML = bodyHtml;
    const foot = $('#mFoot');
    foot.innerHTML = '';
    if (onOk) {
      const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = okLabel || '确定';
      b.onclick = () => { if (onOk() !== false) closeModal(); };
      foot.appendChild(b);
      okHandler = onOk;
    }
    const c = document.createElement('button'); c.className = 'btn'; c.textContent = onOk ? '取消' : '关闭';
    c.onclick = closeModal;
    foot.appendChild(c);
    $('#modal').classList.remove('hidden');
  }
  function closeModal() { $('#modal').classList.add('hidden'); okHandler = null; }

  /* ---------- 等级 ---------- */
  function modalLevel() {
    const max = GD.levelMax;
    openModal('等级', `
      <div class="stat-line">等级上限 ${max}（全卡统一）</div>
      <div style="display:flex;align-items:center;gap:10px">
        <input type="range" id="lvR" min="1" max="${max}" value="${curSt.lvl}" style="flex:1">
        <input type="number" id="lvN" min="1" max="${max}" value="${curSt.lvl}" style="width:80px;padding:4px 6px">
      </div>
      <div class="stat-line" id="lvPreview"></div>`,
      () => {
        const v = Math.max(1, Math.min(max, parseInt($('#lvN').value || '1', 10)));
        curSt.lvl = v; commit(); return true;
      });
    const sync = v => {
      v = Math.max(1, Math.min(max, v));
      $('#lvR').value = v; $('#lvN').value = v;
      const b = Z.baseAttrs(curM, v, curSt.ascend);
      $('#lvPreview').innerHTML = '基础数值：' + b.map((x, i) => AN[A[i]] + ' ' + x).join('，');
    };
    $('#lvR').oninput = e => sync(+e.target.value);
    $('#lvN').oninput = e => sync(+e.target.value || 1);
    sync(curSt.lvl);
  }

  /* ---------- 转生 ---------- */
  function modalAsc() {
    let pick = curSt.ascend;
    const potTotal = asc => Z.potentialTotal(curM, asc);
    const used = curSt.potent.reduce((a, b) => a + b, 0);
    const body = () => {
      let h = '<div class="mlist">';
      for (let a = 0; a <= GD.ascendMax; a++) {
        const sel = a === pick ? ' sel' : '';
        h += `<div class="mrow${sel}" data-a="${a}"><span class="t">${a} 转</span>` +
          `<span class="d">基础系数 ×${GD.ascendBonus[a].toFixed(1)} · 潜力倍率 ×${GD.potentialInfo[String(a)]}（总潜力 ${potTotal(a)}）</span></div>`;
      }
      h += '</div>';
      if (used > potTotal(pick)) h += `<div class="warn" style="margin-top:8px">当前已分配潜力 ${used} 超过该转生的总潜力 ${potTotal(pick)}，请先到辣条页调低。</div>`;
      return h;
    };
    const bind = () => {
      document.querySelectorAll('#mBody .mrow').forEach(r => r.onclick = () => { pick = +r.dataset.a; $('#mBody').innerHTML = body(); bind(); validate(); });
    };
    const validate = () => {
      const btn = $('#mFoot .primary'); if (btn) btn.disabled = used > potTotal(pick);
    };
    openModal('转生', body(), () => {
      if (used > potTotal(pick)) return false;
      curSt.ascend = pick; commit(); return true;
    });
    bind(); validate();
  }

  /* ---------- 技能 ---------- */
  function modalSkill() {
    const tmp = Object.assign({}, curSt.skills);
    const tmpPlus = Object.assign({}, curSt.skillPlus || {});
    const tmpP = {};
    (curSt.pasters || []).forEach(pid => { if (pid) tmpP[pid] = Object.assign({}, (curSt.pSkill || {})[pid] || {}); });
    const ASC_REQ = i => i; // 第 i 个技能需 i 转解锁
    const skOf = sid => {
      const sk0 = GD.skills[sid] || { n: sid, p: [] };
      const isPlus = !!tmpPlus[sid] && !!sk0.plus;
      const sk = isPlus ? (GD.skills[sk0.plus] || sk0) : sk0;
      return { sk0, isPlus, sk, maxlv: 6 };
    };
    const stickerList = () => {
      const arr = [];
      (curSt.pasters || []).forEach(pid => {
        if (!pid) return;
        const p = Z.IDX.paster[pid];
        if (p && p.skill && GD.skills[p.skill]) {
          const sk0 = GD.skills[p.skill];
          const ps = tmpP[pid] || {};
          const isPlus = !!ps.plus && !!sk0.plus;
          const sk = isPlus ? (GD.skills[sk0.plus] || sk0) : sk0;
          const maxlv = p.slim || 6;
          const lv = Math.max(1, Math.min(maxlv, ps.lv || p.slv || 1));
          arr.push({ pid, p, sk0, isPlus, sk, maxlv, lv });
        }
      });
      return arr;
    };
    const totalBonus = () => {
      let t = 0;
      (curM.skills || []).forEach(sid => {
        const o = skOf(sid);
        const lv = Math.min(o.maxlv, tmp[sid] || 0);
        if (lv > 0) t += (o.sk.p[lv - 1] || 0);
      });
      stickerList().forEach(o => { t += (o.sk.p[o.lv - 1] || 0); });
      return t;
    };
    const body = () => {
      let h = `<div class="stat-line">技能等级 / <b>突破(plus)</b> 影响「战力」系数：普通 power = 25/30/35/40/45/50；突破后 power = 60/65/70/75/80/85（6 级封顶）。</div>`;
      (curM.skills || []).forEach((sid, i) => {
        const o = skOf(sid);
        const need = ASC_REQ(i);
        const locked = curSt.ascend < need;
        if (locked) {
          h += `<div class="skillrow"><span class="sk-n">${esc(o.sk0.n)}</span><span class="sk-lock">需 ${need} 转解锁</span><span class="sk-lock" style="margin-left:auto">—</span></div>`;
        } else {
          const lv = Math.min(o.maxlv, tmp[sid] || 0);
          const pw = lv > 0 ? (o.sk.p[lv - 1] || 0) : 0;
          const plusBtn = o.sk0.plus ? `<button class="bt" data-plus="${sid}">${o.isPlus ? '↩ 退回普通' : '⚡ 技能突破'}</button>` : '';
          h += `<div class="skillrow"><span class="sk-n">${esc(o.sk.n)}</span>` +
            `<button class="bt" data-act="dec" data-sid="${sid}">−</button>` +
            `<b style="min-width:22px;text-align:center">${lv}</b>` +
            `<button class="bt" data-act="inc" data-sid="${sid}">＋</button>` +
            `<span class="pips" style="color:#999">${'■'.repeat(lv)}${'□'.repeat(Math.max(0, o.maxlv - lv))}</span>` +
            plusBtn +
            `<span class="d" style="margin-left:auto">+${pw}%</span></div>`;
        }
      });
      // 贴纸带的技能（月/巅贴纸）—— 也可调等级 / 突破
      stickerList().forEach(o => {
        const pw = o.sk.p[o.lv - 1] || 0;
        const plusBtn = o.sk0.plus ? `<button class="bt" data-pplus="${o.pid}">${o.isPlus ? '↩ 退回普通' : '⚡ 技能突破'}</button>` : '';
        h += `<div class="skillrow"><span class="sk-n">${esc(o.sk.n)} <span class="qtag q${o.p.q}">贴纸</span></span>` +
          `<button class="bt" data-pdec="${o.pid}">−</button>` +
          `<b style="min-width:22px;text-align:center">${o.lv}</b>` +
          `<button class="bt" data-pinc="${o.pid}">＋</button>` +
          `<span class="pips" style="color:#999">${'■'.repeat(o.lv)}${'□'.repeat(Math.max(0, o.maxlv - o.lv))}</span>` +
          plusBtn +
          `<span class="d" style="margin-left:auto">来自「${esc(o.p.name)}」 +${pw}%</span></div>`;
      });
      const tot = totalBonus();
      h += `<div class="stat-line" style="margin-top:8px">技能系数合计：<b>+${tot}%</b> → 战力 ×${(1 + tot / 100).toFixed(2)}</div>`;
      return h;
    };
    const bind = () => {
      document.querySelectorAll('#mBody [data-act]').forEach(b => b.onclick = () => {
        const sid = b.dataset.sid;
        const o = skOf(sid);
        let lv = tmp[sid] || 0;
        lv += (b.dataset.act === 'inc' ? 1 : -1);
        lv = Math.max(0, Math.min(o.maxlv, lv));
        tmp[sid] = lv;
        $('#mBody').innerHTML = body(); bind();
      });
      document.querySelectorAll('#mBody [data-plus]').forEach(b => b.onclick = () => {
        const sid = b.dataset.plus;
        tmpPlus[sid] = !tmpPlus[sid];
        if (!tmpPlus[sid]) delete tmpPlus[sid];
        $('#mBody').innerHTML = body(); bind();
      });
      document.querySelectorAll('#mBody [data-pinc]').forEach(b => b.onclick = () => {
        const pid = b.dataset.pinc;
        const o = stickerList().find(x => x.pid === pid);
        tmpP[pid] = tmpP[pid] || {};
        tmpP[pid].lv = Math.max(1, Math.min(o.maxlv, (tmpP[pid].lv || o.p.slv || 1) + 1));
        $('#mBody').innerHTML = body(); bind();
      });
      document.querySelectorAll('#mBody [data-pdec]').forEach(b => b.onclick = () => {
        const pid = b.dataset.pdec;
        const o = stickerList().find(x => x.pid === pid);
        tmpP[pid] = tmpP[pid] || {};
        tmpP[pid].lv = Math.max(1, Math.min(o.maxlv, (tmpP[pid].lv || o.p.slv || 1) - 1));
        $('#mBody').innerHTML = body(); bind();
      });
      document.querySelectorAll('#mBody [data-pplus]').forEach(b => b.onclick = () => {
        const pid = b.dataset.pplus;
        tmpP[pid] = tmpP[pid] || {};
        tmpP[pid].plus = !tmpP[pid].plus;
        if (!tmpP[pid].plus) delete tmpP[pid].plus;
        $('#mBody').innerHTML = body(); bind();
      });
    };
    openModal('技能', body(), () => {
      curSt.skills = tmp; curSt.skillPlus = tmpPlus; curSt.pSkill = tmpP; commit(); return true;
    });
    bind();
  }

  /* ---------- 辣条 / 潜力 ---------- */
  function modalPot() {
    const total = Z.potentialTotal(curM, curSt.ascend);
    const inc = GD.breakInfo['in']; // 10
    const tmp = curSt.potent.map(x => x || 0);
    const body = () => {
      const used = tmp.reduce((a, b) => a + b, 0);
      const left = total - used;
      let h = `<div class="stat-line">每根辣条 = +${inc} 潜力点（1:1 加进所选属性，而且会进「基础+潜力」的百分比基数）。</div>`;
      A.forEach((k, i) => {
        h += `<div class="numrow"><span class="an">${AN[k]}</span>` +
          `<button class="bt" data-i="${i}" data-d="-10">−10</button>` +
          `<input type="number" data-i="${i}" value="${tmp[i]}" min="0" step="10">` +
          `<button class="bt" data-i="${i}" data-d="10">+10</button>` +
          `<span style="margin-left:auto;color:#8a8577">当前突破 +${tmp[i]}</span></div>`;
      });
      h += `<div class="stat-line">球员总潜力 <b>${total}</b> ｜ 已分配 <b>${used}</b> ｜ 待挖掘 <b style="color:${left < 0 ? '#c62828' : 'inherit'}">${left}</b> ｜ 辣条消耗 <b>${Math.ceil(used / inc)}</b></div>`;
      if (left < 0) h += `<div class="warn">已分配超过总潜力！请调低。</div>`;
      return h;
    };
    const bind = () => {
      document.querySelectorAll('#mBody .bt').forEach(b => b.onclick = () => {
        const i = +b.dataset.i, d = +b.dataset.d;
        tmp[i] = Math.max(0, (tmp[i] || 0) + d);
        $('#mBody').innerHTML = body(); bind(); validate();
      });
      document.querySelectorAll('#mBody input').forEach(inp => inp.onchange = () => {
        const i = +inp.dataset.i;
        let v = Math.max(0, parseInt(inp.value || '0', 10));
        v = Math.round(v / 10) * 10;
        tmp[i] = v;
        $('#mBody').innerHTML = body(); bind(); validate();
      });
    };
    const validate = () => {
      const used = tmp.reduce((a, b) => a + b, 0);
      const btn = $('#mFoot .primary'); if (btn) btn.disabled = used > total;
    };
    openModal('辣条 · 潜力分配', body(), () => {
      if (tmp.reduce((a, b) => a + b, 0) > total) return false;
      curSt.potent = tmp.slice(); commit(); return true;
    }, '保存');
    bind(); validate();
  }

  /* ---------- 专属装备 ---------- */
  function modalFirst(typeIdx) {
    const type = typeIdx + 1;
    const items = GD.firstEquip.filter(e => e.type === type);
    const byName = {};
    items.forEach(e => { (byName[e.name] = byName[e.name] || []).push(e); });
    const names = Object.keys(byName).sort((a, b) => a.localeCompare(b, 'zh'));
    let chosen = curSt.first[typeIdx] ? Object.assign({}, curSt.first[typeIdx]) : null;
    let stepName = null;
    const listHtml = () => `
      <input class="msearch" id="fq" placeholder="搜索装备名…">
      <div class="mlist" id="flist">${names.map(n =>
        `<div class="mrow" data-n="${esc(n)}"><span class="t">${esc(n)}</span>` +
        `<span class="d">${byName[n].map(x => QN[x.q]).join('/')} ｜ ${esc(eqSummary(byName[n][0]))}</span></div>`).join('')}</div>
      <div class="stat-line" style="margin-top:8px"><a href="#" id="fclear">清空此槽</a></div>`;
    const detailHtml = () => {
      const vars = byName[stepName].sort((a, b) => a.q - b.q);
      const e = vars.find(v => v.id === chosen.id) || vars[0];
      const maxLv = GD.equipMaxLv[String(e.q)];
      const lv = Math.max(1, Math.min(maxLv, chosen.lv || 1));
      const calc = A.map((k, i) => `${AN[k]} ${e.v[i]}${e.up[i] ? '+' + e.up[i] + '×' + lv + '=' + (e.v[i] + e.up[i] * lv) : ''}`).join('，');
      return `<div class="stat-line"><a href="#" id="fback">← 返回列表</a>　<b>${esc(stepName)}</b></div>
        <div class="mlist">${vars.map(v => `<div class="mrow${v.id === e.id ? ' sel' : ''}" data-id="${v.id}">` +
          `<span class="qtag q${v.q}">${QN[v.q]}</span><span class="d">${esc(eqSummary(v))}</span></div>`).join('')}</div>
        <div class="stat-line" style="margin-top:10px">等级：<input type="range" id="elvR" min="1" max="${maxLv}" value="${lv}" style="width:60%"> <b id="elvN">${lv}</b> / ${maxLv}</div>
        <div class="stat-line" id="eprev">${calc}</div>`;
    };
    const render = () => {
      $('#mBody').innerHTML = stepName ? detailHtml() : listHtml();
      if (stepName) {
        document.querySelectorAll('#mBody .mrow').forEach(r => r.onclick = () => {
          chosen = { id: r.dataset.id, lv: Math.min(chosen.lv || 1, GD.equipMaxLv[String(Z.IDX.first[r.dataset.id].q)]) };
          render();
        });
        $('#fback').onclick = e => { e.preventDefault(); stepName = null; render(); };
        $('#elvR').oninput = e => { chosen.lv = +e.target.value; render(); };
      } else {
        document.querySelectorAll('#mBody .mrow').forEach(r => r.onclick = () => {
          stepName = r.dataset.n;
          const vars = byName[stepName].sort((a, b) => a.q - b.q);
          const cur = chosen && byName[stepName].some(v => v.id === chosen.id) ? chosen.id : vars[vars.length - 1].id;
          chosen = { id: cur, lv: Math.min(chosen && chosen.id === cur ? (chosen.lv || 1) : 1, GD.equipMaxLv[String(Z.IDX.first[cur].q)]) };
          render();
        });
        const fq = $('#fq');
        if (fq) fq.oninput = () => {
          const s = fq.value.trim();
          document.querySelectorAll('#mBody .mrow').forEach(r => {
            r.style.display = (!s || r.dataset.n.includes(s)) ? '' : 'none';
          });
        };
        const fc = $('#fclear'); if (fc) fc.onclick = e => { e.preventDefault(); chosen = null; closeModal(); curSt.first[typeIdx] = null; commit(); };
      }
    };
    openModal('专属装备 · ' + ['美食', '球鞋', '内裤'][typeIdx], '', () => {
      if (!chosen) { curSt.first[typeIdx] = null; }
      else {
        const it = Z.IDX.first[chosen.id];
        curSt.first[typeIdx] = { id: chosen.id, lv: Math.max(1, Math.min(GD.equipMaxLv[String(it.q)], chosen.lv || 1)) };
      }
      commit(); return true;
    });
    render();
  }

  /* ---------- 荣誉装备（奖牌） ---------- */
  function modalMedal(slot) {
    const opts = GD.secondEquip.filter(e => e.base === Z.MEDAL_BASE[slot]).sort((a, b) => a.q - b.q);
    let pick = curSt.medals[slot];
    const body = () => {
      let h = `<div class="mlist"><div class="mrow${pick == null ? ' sel' : ''}" data-q=""><span class="t">（空）</span></div>`;
      opts.forEach(e => {
        h += `<div class="mrow${pick === e.q ? ' sel' : ''}" data-q="${e.q}"><span class="qtag q${e.q}">${QN[e.q]}</span>` +
          `<span class="t">${esc(e.name)}</span><span class="d">${esc(perSummaryCompact(e.per))}</span></div>`;
      });
      return h + '</div>';
    };
    const bind = () => document.querySelectorAll('#mBody .mrow').forEach(r => r.onclick = () => {
      pick = r.dataset.q === '' ? null : +r.dataset.q;
      $('#mBody').innerHTML = body(); bind();
    });
    openModal('荣誉装备 · ' + ['联赛奖牌', '杯赛奖牌', '亚冠奖牌'][slot], body(), () => {
      curSt.medals[slot] = pick; commit(); return true;
    });
    bind();
  }

  /* ---------- 特殊装备（徽章） ---------- */
  function modalBadge(slot) {
    const list = GD.thirdEquip.slice().sort((a, b) => a.name.localeCompare(b.name, 'zh') || b.q - a.q);
    let pick = curSt.badges[slot] || '';
    let filter = '';
    const listHtml = () => {
      const shown = list.filter(e => !filter || e.name.includes(filter));
      let h = `<div class="mlist"><div class="mrow${pick === '' ? ' sel' : ''}" data-id=""><span class="t">（空）</span></div>`;
      shown.forEach(e => {
        h += `<div class="mrow${pick === e.id ? ' sel' : ''}" data-id="${e.id}"><span class="qtag q${e.q}">${QN[e.q]}</span>` +
          `<span class="t">${esc(e.name)}</span><span class="d">${esc(perSummaryCompact(e.per))}</span></div>`;
      });
      if (!shown.length) h += `<div class="stat-line">没有匹配的徽章</div>`;
      return h + '</div>';
    };
    const bindList = () => {
      document.querySelectorAll('#mList .mrow').forEach(r => r.onclick = () => { pick = r.dataset.id; refresh(); });
    };
    const refresh = () => { const box = $('#mList'); if (!box) return; box.innerHTML = listHtml(); bindList(); };
    openModal('特殊装备 · 徽章槽 ' + (slot + 1),
      `<input class="msearch" id="bq" placeholder="搜索徽章名…"><div id="mList"></div>`, () => {
        curSt.badges[slot] = pick || null; commit(); return true;
      });
    refresh();
    $('#bq').oninput = () => { filter = $('#bq').value.trim(); refresh(); };
  }

  /* ---------- 贴纸 ---------- */
  function modalPaster(slot) {
    const week = slot < 3;
    const types = week ? [1] : [2, 3];
    const owner = curM.cm || curM.id;
    const own = GD.pasters.filter(p => types.includes(p.type) && p.mid === owner);
    let showAll = own.length === 0;
    let pick = curSt.pasters[slot] || '';
    let filter = '';
    const cand = () => {
      let arr = GD.pasters.filter(p => types.includes(p.type) && (showAll || p.mid === owner));
      if (filter) arr = arr.filter(p => p.name.includes(filter));
      return arr;
    };
    const listHtml = () => {
      const arr = cand();
      let h = `<div class="mlist"><div class="mrow${pick === '' ? ' sel' : ''}" data-id=""><span class="t">（空）</span></div>`;
      arr.slice(0, 400).forEach(p => {
        const pv = p.per.some(x => x) ? perSummaryCompact(p.per) : '';
        const sk = p.skill ? '带技能 ' + ((GD.skills[p.skill] || {}).n || p.skill) : '';
        h += `<div class="mrow${pick === p.id ? ' sel' : ''}" data-id="${p.id}"><span class="qtag q${p.q}">${QN[p.q]}</span>` +
          `<span class="t">${esc(p.name)}</span><span class="d">${esc([pv, sk].filter(Boolean).join(' ｜ '))}</span></div>`;
      });
      if (arr.length > 400) h += `<div class="stat-line">仅显示前 400 条，请用搜索缩小范围（共 ${arr.length} 条）</div>`;
      if (!arr.length) h += `<div class="stat-line">没有匹配的贴纸</div>`;
      return h + '</div>';
    };
    const bindList = () => {
      document.querySelectorAll('#mList .mrow').forEach(r => r.onclick = () => { pick = r.dataset.id; refresh(); });
    };
    const refresh = () => { const box = $('#mList'); if (!box) return; box.innerHTML = listHtml(); bindList(); };
    openModal(week ? ('周贴纸 · 槽 ' + (slot + 1)) : '月/巅贴纸',
      `<div class="stat-line"><label><input type="checkbox" id="pall" ${showAll ? 'checked' : ''}> 显示所有球员的${week ? '周贴纸' : '月/巅贴纸'}</label>` +
      `　<input class="msearch" id="pq" style="display:inline-block;width:200px" placeholder="搜索贴纸名…"></div><div id="mList"></div>`,
      () => { curSt.pasters[slot] = pick || null; commit(); return true; });
    refresh();
    $('#pall').onchange = () => { showAll = $('#pall').checked; refresh(); };
    $('#pq').oninput = () => { filter = $('#pq').value.trim(); refresh(); };
  }

  /* ================= 页面切换 / 公共工具 ================= */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 1800);
  }
  function showView(v) {
    [['pick', '#pickView'], ['panel', '#panelView'], ['wh', '#whView'], ['lineup', '#lineupView'], ['teamset', '#teamsetView'], ['square', '#squareView']]
      .forEach(([k, sel]) => { const el = $(sel); if (el) el.classList.toggle('hidden', k !== v); });
  }
  function updateNavBadge() {
    const n = $('#navWhN'); if (n) n.textContent = Z.Wh.load().length;
  }
  function showPage(p, setHash) {
    if (p === 'wh' && window.WhUI) { showView('wh'); window.WhUI.render(); }
    else if (p === 'lineup' && window.LineupUI) { showView('lineup'); window.LineupUI.render(); }
    else if (p === 'teamset' && window.TeamSetUI) { showView('teamset'); window.TeamSetUI.render(); }
    else if (p === 'square' && window.SquareUI) { showView('square'); window.SquareUI.render(); }
    else { p = 'calc'; showView('pick'); renderPicker(); }
    document.querySelectorAll('#topnav button[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === p));
    updateNavBadge();
    if (setHash) { try { history.replaceState(null, '', '#' + p); } catch (e) {} }
  }
  /* 云端存档下发后，按当前页面重绘 */
  function refreshAll() {
    const cur = document.querySelector('#topnav button[data-nav].on');
    const p = cur ? cur.dataset.nav : 'calc';
    if (!$('#panelView').classList.contains('hidden')) { curM = null; curSt = null; curCalc = null; curWid = null; }
    hideModal();
    showPage(p || 'calc');
  }
  function hideModal() { $('#modal').classList.add('hidden'); }
  function updateWhBtn() {
    const b = $('#btnWh'); if (!b) return;
    b.textContent = curWid ? '✓ 已在我的仓库（点击保存）' : '存入我的球员仓库';
    b.classList.toggle('primary', !curWid);
  }

  /* ================= 事件绑定 ================= */
  $('#q').oninput = renderPicker;
  $('#qf').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    [...$('#qf').children].forEach(x => x.classList.toggle('on', x === b));
    renderPicker();
  };
  $('#btnBack').onclick = backToPicker;
  $('#btnReset').onclick = () => {
    if (!confirm('重置该球员的所有状态？')) return;
    curSt = Z.defaultState(curM.id); commit();
  };
  $('#radarCard').onclick = modalPot;
  $('#btnLvl').onclick = modalLevel;
  $('#btnAsc').onclick = modalAsc;
  $('#btnSkill').onclick = modalSkill;
  $('#mClose').onclick = closeModal;
  $('#modal').onclick = e => { if (e.target === $('#modal')) closeModal(); };
  $('#btnWh').onclick = () => {
    curSt.mid = curM.id;
    if (curWid) {
      Z.Wh.update(curWid, curSt);
      toast('已保存到我的球员仓库 ✓');
    } else {
      curWid = Z.Wh.add(curSt);
      updateWhBtn();
      updateNavBadge();
      toast(`已存入我的球员仓库：${curM.name} ✓`);
    }
  };
  document.querySelectorAll('#topnav button[data-nav]').forEach(b => b.onclick = () => showPage(b.dataset.nav, true));
  window.addEventListener('hashchange', () => {
    const h = location.hash || '';
    if (h === '#wh' || h === '#lineup' || h === '#teamset' || h === '#square' || h === '#calc') {
      if (!$('#panelView').classList.contains('hidden')) return;  // 面板里点返回由代码处理
      showPage(h.slice(1));
    }
  });

  /* 校验样例：艾克森（与游戏内截图逐项对拍过的状态） */
  function loadDemo(mid) {
    if (mid === '1009') {
      const st = Z.defaultState('1009');
      Object.assign(st, {
        lvl: 40, ascend: 3,
        potent: [10, 10, 60, 10, 10, 10],
        skills: { e03: 3, e13: 3, s01: 2 },
        first: [null, { id: '18123', lv: 5 }, { id: '19183', lv: 5 }],
        medals: [2, null, null],
        badges: ['30153', '30008', null],
        pasters: ['1456', null, null, null]
      });
      Z.saveState(st);
    } else if (mid === '20508') {
      const st = Z.defaultState('20508');
      Object.assign(st, {
        lvl: 70, ascend: 6,
        potent: [240, 350, 4690, 0, 10, 0],
        skills: { e03: 5, e13: 5, s01: 3, e08: 6 },
        skillPlus: { s01: true },
        first: [{ id: '14062', lv: 2 }, { id: '18126', lv: 20 }, { id: '19186', lv: 20 }],
        medals: [6, null, null],
        badges: ['30027', '30050', '30049'],
        pasters: ['500', null, null, '1489'],
        pSkill: { '1489': { lv: 3, plus: true } }
      });
      Z.saveState(st);
    }
  }
  const demoBtn = document.getElementById('btnDemo');
  if (demoBtn) demoBtn.onclick = () => { loadDemo('1009'); openPlayer('1009', null, 'calc'); };
  const demoBtn2 = document.getElementById('btnDemo2');
  if (demoBtn2) demoBtn2.onclick = () => { loadDemo('20508'); openPlayer('20508', null, 'calc'); };

  function start() {
    // 支持 #id=1009 深链直达球员面板；&demo=1 载入校验样例
    const h = location.hash || '';
    const mHash = /id=(\d+)/.exec(h);
    if (mHash && Z.IDX.member[mHash[1]]) {
      if (/demo=1/.test(h)) loadDemo(mHash[1]);
      openPlayer(mHash[1], null, 'calc');
    } else if (h === '#wh' || h === '#lineup' || h === '#teamset' || h === '#square') showPage(h.slice(1));
    else showPage('calc');
  }

  window.App = { openPlayer, showPage, showView, modal: openModal, closeModal, toast, updateNavBadge, start, refreshAll };
})();
