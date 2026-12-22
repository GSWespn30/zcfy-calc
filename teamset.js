/* 中超风云1 · 队套页（大连 · 高召回版）+ 问题反馈 */
(function () {
  'use strict';
  const GD = window.GD, Z = window.ZCalc, App = window.App, K = window.LineupKit;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* 每个 canon id 的全部品质版本（橙/紫/银/蓝/绿） */
  const VARIANTS = {};
  GD.members.forEach(m => { const c = m.cm || m.id; (VARIANTS[c] = VARIANTS[c] || []).push(m); });
  const QORD = ['橙', '紫', '银', '蓝', '绿', '白'];
  const variantTags = cid => {
    const vs = VARIANTS[cid] || [];
    const seen = {}, out = [];
    vs.forEach(v => { const q = K.tierName(v); if (!seen[q]) { seen[q] = 1; out.push({ q, cls: K.qcls(v) }); } });
    out.sort((a, b) => QORD.indexOf(a.q) - QORD.indexOf(b.q));
    return out.map(x => `<span class="qtag ${x.cls}">${x.q}</span>`).join('');
  };

  const TIERS = [
    { cls: 't0', label: '卡面大连' },
    { cls: 't1', label: '小传效力' },
    { cls: 't2', label: '大连籍/青训' },
    { cls: 't3', label: '辽宁系' },
  ];
  let tierFilter = -1;   // -1 全部

  function render() {
    const ts = GD.teamSets && GD.teamSets.dalian;
    const grid = $('#tsGrid'); if (!grid) return;
    if (!ts) { grid.innerHTML = '<div class="more-tip">没有队套数据</div>'; return; }
    const all = ts.players || [];
    $('#tsSub').textContent = `${all.length} 人（高召回 v1）`;
    // 图例/筛选 chips
    const counts = TIERS.map((_, i) => all.filter(p => p.tier === i).length);
    const leg = $('#tsLegend');
    leg.innerHTML = `<button class="ts-chip${tierFilter === -1 ? ' on' : ''}" data-t="-1">全部<b>${all.length}</b></button>` +
      TIERS.map((t, i) => `<button class="ts-chip${tierFilter === i ? ' on' : ''}" data-t="${i}"><span class="ts-tier ${t.cls}">${t.label}</span><b>${counts[i]}</b></button>`).join('');
    leg.onclick = e => {
      const b = e.target.closest('.ts-chip'); if (!b) return;
      tierFilter = +b.dataset.t;
      render();
    };
    const list = tierFilter === -1 ? all : all.filter(p => p.tier === tierFilter);
    grid.innerHTML = list.map(p => {
      const m = Z.IDX.member[p.id];
      const t = TIERS[p.tier] || TIERS[3];
      const pos = (p.pos && p.pos.length ? p.pos : (m ? m.pos : [])).map(x => K.POS_CN[x] || x).join('/');
      const cl = (p.clubs && p.clubs.length ? p.clubs : [p.club]).filter(Boolean).join(' / ') || '—';
      return `<div class="ts-card" data-id="${p.id}" data-name="${esc(p.name)}" title="点击：反馈这个问题球员">` +
        (m ? K.cardThumb(m) : '') +
        `<div class="wmain"><div class="wnm">${esc(p.name)}` +
        (m ? ' ' + variantTags(p.id) : '') +
        ` <span class="ts-tier ${t.cls}">${t.label}</span></div>` +
        `<div class="wsub">${esc(pos)}</div>` +
        `<div class="wsub">卡面 ${esc(cl)} · 化学 ${p.n || 0} 条</div>` +
        (p.ev && p.ev.length ? `<div class="ts-ev">“${esc(p.ev[0])}”</div>` : '') +
        `</div></div>`;
    }).join('') || '<div class="more-tip">这个档位下没有球员</div>';
  }

  function openFeedback(pre) {
    const html = `<div class="stat-line">反馈发现的问题球员（比如：他效力过大连阿尔滨 / 他只是大连籍不该算 / 漏了某某人）。提交后由站长核实修正。</div>` +
      `<textarea id="fbText" class="fb-text" rows="4" placeholder="例：于汉超 2013-2014 效力过大连阿尔滨，应补上">${esc(pre ? ('【' + pre + '】') : '')}</textarea>` +
      `<div class="acc-row" style="margin-top:8px"><span class="acc-note" id="fbNote" style="flex:1">自由填写即可，写清球员名 + 什么问题</span><button class="btn primary" id="fbSend">提交反馈</button></div>`;
    App.modal('✏️ 问题反馈', html, null);
    $('#fbText').focus();
    $('#fbSend').onclick = async () => {
      const txt = ($('#fbText').value || '').trim();
      if (txt.length < 2) { App.toast('写点内容再提交'); return; }
      $('#fbSend').disabled = true;
      const ok = await window.AppCloud.submitFeedback(txt);
      $('#fbSend').disabled = false;
      if (ok) { App.closeModal(); App.toast('反馈已收到 ✓ 谢谢！'); }
      else { const n = $('#fbNote'); if (n) n.textContent = '提交失败（网络问题，或反馈表还没建好）'; }
    };
  }

  function init() {
    const fb = $('#tsFbBtn'); if (fb) fb.onclick = () => openFeedback('');
    const grid = $('#tsGrid');
    if (grid) grid.onclick = e => {
      const c = e.target.closest('.ts-card'); if (!c) return;
      openFeedback(c.dataset.name || '');
    };
  }

  window.TeamSetUI = { render };
  init();
})();
