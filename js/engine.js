// 判定の流れ（エンジン）。約款の版やルール集によらない。
// 判定の中身は「ルール集」として外から渡す（js/rules/ 以下）。
// ブラウザでは window.FJ.engine、Node.js では require で使う。
(function (root) {
  'use strict';

  // ルール集の形
  //   id, name, edition    : 名前と、根拠のページが属する版の名前（例：'2026年10月版'）
  //   stages               : [{key, title, optional, common}] 判定の段階（上から順に評価）
  //                          optional: 当てはまるルールがなければ表示しない / common: 建物・家財に共通（両方判定のとき1回だけ表示）
  //   rules                : ルールの配列（下の形）
  //   context(input, sub, data, version, opts) : 判定の材料 x を作る関数
  //
  // ルール1つの形
  //   id       : ルールの名前（英数字）
  //   stage    : どの段階のチェックか
  //   when(x)  : 当てはまるか
  //   s        : 結果 'ok'（適合）| 'ng'（不適合）| 'warn'（要確認）| 'na'（対象外）| 'info'（参考。判定に影響しない）
  //   d        : 窓口向けの説明（文字列、または x を受け取る関数）
  //   c        : お客様向けの文（不適合なら理由、要確認なら確認が必要な点）
  //   miss     : 入力が足りないことを表すか
  //   pay(x)   : 支払額の段階で、{pay, calc} を返す（任意）
  //   basis    : 根拠 {type: '一般' | '約款' | '実務', ref: '住まい条項 第5条③', page: 50}
  //   versions : 適用する版の配列。'all' ならすべての版

  const applies = (rule, version) => rule.versions === 'all' || (version && rule.versions.includes(version.id));
  const text = (v, x) => typeof v === 'function' ? v(x) : (v || '');

  // 戻り値: {verdict, checks:[{t,s,d,c,miss,basis,ruleId,stage,common}], pay, calc, version}
  function run(ruleset, input, sub, data, version, opts) {
    const x = ruleset.context(input, sub, data, version, opts || {});
    const checks = [];
    let pay = null, calc = '';
    for (const stage of ruleset.stages) {
      const rule = ruleset.rules.find(r => r.stage === stage.key && applies(r, version) && r.when(x));
      if (!rule) {
        if (stage.optional) continue;
        throw new Error(`段階「${stage.title}」に当てはまるルールがありません`);
      }
      checks.push({t: stage.title, s: rule.s, d: text(rule.d, x), c: text(rule.c, x), miss: !!rule.miss,
        basis: rule.basis, ruleId: rule.id, stage: stage.key, common: !!stage.common});
      if (rule.pay) { const p = rule.pay(x); pay = p.pay; calc = p.calc || ''; }
    }
    return {verdict: verdictOf(checks), checks, pay, calc, version};
  }

  // 不適合が1つでもあれば無責、要確認があれば要確認、それ以外は有責（参考・対象外は数えない）
  function verdictOf(checks) {
    if (checks.some(k => k.s === 'ng')) return 'ng';
    if (checks.some(k => k.s === 'warn')) return 'warn';
    return 'ok';
  }

  const engine = {run, verdictOf};
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  (root.FJ = root.FJ || {}).engine = engine;
})(typeof window !== 'undefined' ? window : globalThis);
