// 判定の流れ（エンジン）。約款の版によらない。
// 判定の中身は「ルール集」として外から渡す（js/rules/ 以下）。
// ブラウザでは window.FJ.engine、Node.js では require で使う。
(function (root) {
  'use strict';

  // ルール1つの形
  //   id       : ルールの名前（英数字）
  //   stage    : どの段階のチェックか（ルール集の stages の key）
  //   when(x)  : 当てはまるか（x は判定の材料。下の makeContext を参照）
  //   s        : 結果 'ok'（適合）| 'ng'（不適合）| 'warn'（要確認）| 'na'（対象外）
  //   d        : 窓口向けの説明（文字列、または x を受け取る関数）
  //   c        : お客様向けの文（不適合なら理由、要確認なら確認が必要な点。不要なら空）
  //   miss     : 入力が足りないことを表すか
  //   pay(x)   : 支払額の段階で、{pay, calc} を返す（任意）
  //   basis    : 根拠 {type: '一般' | '約款' | '実務', ref: '住まい条項 第5条③', page: 51}
  //   versions : 適用する版の配列。'all' ならすべての版

  // 判定の材料をまとめる
  function makeContext(input, sub, data, version) {
    const inp = Object.assign({cFire:true}, input), S = sub || {};
    const c = inp.cause, cause = data.CAUSES[c] || {cov:null, name:''};
    const acc = data.date(inp.accDate), claim = data.date(inp.claimDate);
    const ps = data.date(inp.pStart), pe = data.date(inp.pEnd);
    let lim = null; if(acc){ lim = new Date(acc); lim.setFullYear(lim.getFullYear()+3); }
    const quakeFire = (c==='fire'||c==='explosion') && S.qQuakeFire==='y';
    return {
      inp, S, c, cause, acc, claim, ps, pe, lim, quakeFire,
      isQuake: c==='quake' || quakeFire,
      objName: inp.object==='building' ? '建物' : '家財',
      insured: inp.object==='building' ? !!inp.tBuilding : !!inp.tContents,
      yn: id => S[id] || '',
      loss: data.num(inp.loss), ded: data.num(inp.deduct), sum: data.num(inp.sumIns),
      man: data.man,
      version
    };
  }

  const applies = (rule, version) => rule.versions === 'all' || (version && rule.versions.includes(version.id));
  const text = (v, x) => typeof v === 'function' ? v(x) : (v || '');

  // ruleset: {stages:[{key, title, optional}], rules:[...]}
  // 戻り値: {verdict, checks:[{t,s,d,c,miss,basis,ruleId}], pay, calc, version}
  function run(ruleset, input, sub, data, version) {
    const x = makeContext(input, sub, data, version);
    const checks = [];
    let pay = null, calc = '';
    for (const stage of ruleset.stages) {
      const rule = ruleset.rules.find(r => r.stage === stage.key && applies(r, version) && r.when(x));
      if (!rule) {
        if (stage.optional) continue;
        throw new Error(`段階「${stage.title}」に当てはまるルールがありません`);
      }
      checks.push({t: stage.title, s: rule.s, d: text(rule.d, x), c: text(rule.c, x), miss: !!rule.miss, basis: rule.basis, ruleId: rule.id});
      if (rule.pay) { const p = rule.pay(x); pay = p.pay; calc = p.calc || ''; }
    }
    const hasNg = checks.some(k => k.s === 'ng'), hasWarn = checks.some(k => k.s === 'warn');
    return {verdict: hasNg ? 'ng' : hasWarn ? 'warn' : 'ok', checks, pay, calc, version};
  }

  const engine = {run, makeContext};
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  (root.FJ = root.FJ || {}).engine = engine;
})(typeof window !== 'undefined' ? window : globalThis);
