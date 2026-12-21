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

  /* 主计算：返回六维全拆解 + 战力 */
  function calc(m, st) {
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

    const equip = [], paster = [], total = [];
    for (let i = 0; i < 6; i++) {
      const bp = base[i] + pot[i];
      const e = F(bp * equipPct[i] / 100) + equipFlat[i];
      const p = F(bp * pastPct[i] / 100);
      equip.push(e); paster.push(p);
      total.push(base[i] + pot[i] + e + p);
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

    return { base, pot, equipPct, equipFlat, equip, pastPct, paster, total, sum, skillBonus, power };
  }

  function saveState(st) {
    try { localStorage.setItem('zcfy:' + st.mid, JSON.stringify(st)); } catch (e) {}
  }
  function loadState(mid) {
    try {
      const s = localStorage.getItem('zcfy:' + mid);
      if (s) return JSON.parse(s);
    } catch (e) {}
    return null;
  }

  global.ZCalc = {
    A, MEDAL_BASE, IDX, F,
    defaultState, baseAttrs, potentialTotal, calc, saveState, loadState, secondEquipFor
  };
})(typeof window !== 'undefined' ? window : globalThis);
