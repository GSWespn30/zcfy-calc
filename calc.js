/* 中超风云1 属性计算核心 —— 公式均经游戏内真值对拍验证 */
(function (global) {
  const GD = global.GD;
  const A = GD.ATTRS;               // ['pass','dribble','shoot','intercept','steal','save']
  const MEDAL_BASE = [2001, 2002, 2003]; // 联赛 / 杯赛 / 亚冠

  const IDX = { member: {}, first: {}, second: {}, third: {}, paster: {} };
  GD.members.forEach(x => IDX.member[x.id] = x);
  GD.firstEquip.forEach(x => IDX.first[x.id] = x);
  GD.secondEquip.forEach(x => IDX.second[x.id] = x);
  GD.thirdEquip.forEach(x => IDX.third[x.id] = x);
  GD.pasters.forEach(x => IDX.paster[x.id] = x);

  function F(x) { return Math.floor(x + 1e-6); }

  function defaultState(mid) {
    const m = IDX.member[mid];
    const st = {
      mid: mid, lvl: 1, ascend: 0,
      potent: [0, 0, 0, 0, 0, 0],
      skills: {},
      first: [null, null, null],       // 专属装备 slot by type 1/2/3 : {id, lv} or null
      medals: [null, null, null],      // 奖牌 quality 2..7 or null (联赛/杯赛/亚冠)
      badges: [null, null, null],      // 特殊装备 badge id or null
      pasters: [null, null, null, null], // 周×3 + 月/巅×1
      pSkill: {}                         // 贴纸技能状态: {pasterId: {lv, plus}}
    };
    if (m && m.skills && m.skills.length) st.skills[m.skills[0]] = 1;
    return st;
  }

  function baseAttrs(m, lvl, ascend) {
    const f = 0.9 + 0.1 * lvl;
    const a = GD.ascendBonus[ascend] || 1;
    return m.base.map(b => F(b * f * a));
  }

  function potentialTotal(m, ascend) {
    const k = GD.potentialInfo[String(ascend)] || 1;
    return k * m.pot;
  }

  function secondEquipFor(base, q) {
    return GD.secondEquip.find(e => e.base === base && e.q === q) || null;
  }

  /* 主计算：返回六维全拆解 + 战力。chemPct = 化学反应全属性加成%（作用在 基础+潜力 上） */
  function calc(m, st, chemPct) {
    const base = baseAttrs(m, st.lvl, st.ascend);
    const pot = A.map((k, i) => Math.max(0, Math.floor(st.potent[i] || 0)));

    const equipPct = [0, 0, 0, 0, 0, 0];
    const equipFlat = [0, 0, 0, 0, 0, 0];
    // 特殊装备（徽章）×3
    st.badges.forEach(id => {
      if (!id) return;
      const b = IDX.third[id];
      if (b) b.per.forEach((p, i) => equipPct[i] += p);
    });
    // 荣誉装备（奖牌）×3
    st.medals.forEach((q, slot) => {
      if (!q) return;
      const it = secondEquipFor(MEDAL_BASE[slot], q);
      if (it) it.per.forEach((p, i) => equipPct[i] += p);
    });
    // 专属装备 ×3 (固定值 + Up×等级)
    st.first.forEach(slot => {
      if (!slot || !slot.id) return;
      const it = IDX.first[slot.id];
      if (!it) return;
      const lv = Math.max(1, slot.lv || 1);
      it.v.forEach((v, i) => equipFlat[i] += v);
      it.up.forEach((u, i) => equipFlat[i] += u * lv);
    });
    // 贴纸 3+1
    const pastPct = [0, 0, 0, 0, 0, 0];
    st.pasters.forEach(id => {
      if (!id) return;
      const p = IDX.paster[id];
      if (p) p.per.forEach((x, i) => pastPct[i] += x);
    });

    const chemP = chemPct || 0;
    const equip = [], paster = [], chem = [], total = [];
    for (let i = 0; i < 6; i++) {
      const bp = base[i] + pot[i];
      const e = F(bp * equipPct[i] / 100) + equipFlat[i];
      const p = F(bp * pastPct[i] / 100);
      const ch = chemP ? F(bp * chemP / 100) : 0;
      equip.push(e); paster.push(p); chem.push(ch);
      total.push(base[i] + pot[i] + e + p + ch);
    }

    // 技能系数（含突破 plus 与贴纸带的技能）
    let skillBonus = 0;
    (m.skills || []).forEach(sid => {
      const sk0 = GD.skills[sid] || { p: [] };
      const isPlus = !!(st.skillPlus && st.skillPlus[sid] && sk0.plus);
      const sk = isPlus ? (GD.skills[sk0.plus] || sk0) : sk0;
      const lv = Math.max(0, Math.min(6, st.skills[sid] || 0));
      if (lv > 0) skillBonus += (sk.p[lv - 1] || 0);
    });
    (st.pasters || []).forEach(pid => {
      if (!pid) return;
      const p = IDX.paster[pid];
      if (p && p.skill && GD.skills[p.skill]) {
        const sk0 = GD.skills[p.skill];
        const ps = (st.pSkill && st.pSkill[pid]) || {};
        const isPlus = !!ps.plus && !!sk0.plus;
        const sk = isPlus ? (GD.skills[sk0.plus] || sk0) : sk0;
        const lv = Math.max(1, Math.min(p.slim || 6, ps.lv || p.slv || 1));
        skillBonus += (sk.p[lv - 1] || 0);
      }
    });
    const sum = total.reduce((a, b) => a + b, 0);
    const power = F(F(sum / 6) * (1 + skillBonus / 100));

    return { base, pot, equipPct, equipFlat, equip, pastPct, paster, chem, total, sum, skillBonus, power };
  }

  /* ================= 化学反应 ================= */
  const CHEM = GD.chemCombos || [];
  /* poolCanon: 在场球员的 canonical id（member.cm || member.id）集合
     返回 { active:[组合下标], pct:{canon:加成%}, near:[{ci, missN, misses:[id…]}] }
     near = 已凑到至少 1 人但还没凑齐的组合，按「还差人数」从少到多、同差人数按「组合总人数」从多到少排序 */
  function chemEval(poolCanon) {
    const pool = new Set(poolCanon);
    const pct = {}, active = [], near = [];
    CHEM.forEach((c, ci) => {
      let have = 0; const misses = [];
      for (const id of c.ids) {
        if (pool.has(id)) have++;
        else misses.push(id);
      }
      if (misses.length === 0) {
        active.push(ci);
        for (const id of c.ids) pct[id] = (pct[id] || 0) + c.b;
      } else if (have > 0) {
        near.push({ ci, missN: misses.length, misses });
      }
    });
    near.sort((a, b) =>
      a.missN - b.missN ||
      CHEM[b.ci].ids.length - CHEM[a.ci].ids.length ||
      CHEM[b.ci].b - CHEM[a.ci].b);
    return { active, pct, near };
  }

  /* ================= 本地存储 ================= */
  function lsGet(k, d) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* 本地存档变化钩子（云同步用）：记录改动时间戳 + 通知监听者 */
  let changeHook = null;
  function touch() {
    try { localStorage.setItem('zcfy:localTs', String(Date.now())); } catch (e) {}
    if (changeHook) { try { changeHook(); } catch (e) {} }
  }
  function onLocalChange(fn) { changeHook = fn; }

  function saveState(st) {
    try { localStorage.setItem('zcfy:' + st.mid, JSON.stringify(st)); } catch (e) {}
    touch();
  }
  function loadState(mid) {
    try {
      const s = localStorage.getItem('zcfy:' + mid);
      if (s) return JSON.parse(s);
    } catch (e) {}
    return null;
  }

  /* ---- 我的球员仓库： [{wid, st}]，同名卡可存多张（各自独立状态） ---- */
  function whLoad() { const a = lsGet('zcfy:wh:v1', []); return Array.isArray(a) ? a : []; }
  function whSave(arr) { lsSet('zcfy:wh:v1', arr); touch(); }
  function whAdd(st) {
    const arr = whLoad();
    const seq = (lsGet('zcfy:widseq', 0) || 0) + 1;
    lsSet('zcfy:widseq', seq);
    let s = seq, wid = 'w' + s.toString(36) + Date.now().toString(36);
    while (arr.some(e => e.wid === wid)) {
      s++; lsSet('zcfy:widseq', s);
      wid = 'w' + s.toString(36) + Date.now().toString(36);
    }
    arr.push({ wid, st: JSON.parse(JSON.stringify(st)) });
    whSave(arr);
    return wid;
  }
  function whGet(wid) { return whLoad().find(e => e.wid === wid) || null; }
  function whUpdate(wid, st) {
    const arr = whLoad();
    const e = arr.find(x => x.wid === wid);
    if (e) { e.st = JSON.parse(JSON.stringify(st)); whSave(arr); }
  }
  function whRemove(wid) { whSave(whLoad().filter(e => e.wid !== wid)); }

  /* ---- 阵容：{fi: 阵型id, starters:[wid×11], bench:[wid×12]} ---- */
  function lnDefault() { return { fi: '24', starters: Array(11).fill(null), bench: Array(12).fill(null) }; }
  function lnLoad() {
    const o = lsGet('zcfy:lineup:v1', null) || {};
    const d = lnDefault();
    const pad = (a, n) => { a = Array.isArray(a) ? a.slice(0, n) : []; while (a.length < n) a.push(null); return a; };
    return { fi: String(o.fi || d.fi), starters: pad(o.starters, 11), bench: pad(o.bench, 12) };
  }
  function lnSave(o) { lsSet('zcfy:lineup:v1', o); touch(); }

  global.ZCalc = {
    A, MEDAL_BASE, IDX, F,
    defaultState, baseAttrs, potentialTotal, calc, saveState, loadState, secondEquipFor,
    chemEval, onLocalChange, touch,
    Wh: { load: whLoad, save: whSave, add: whAdd, get: whGet, update: whUpdate, remove: whRemove },
    Ln: { load: lnLoad, save: lnSave, default: lnDefault }
  };
})(typeof window !== 'undefined' ? window : globalThis);
