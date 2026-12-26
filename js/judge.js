// 判定の入口：版を選び、建物・家財ごとにルール集で判定して結果をまとめ、説明文を作る
// ブラウザでは window.FireJudge、Node.js では require / import で使う。
// ブラウザでは app-data.js → engine.js → versions.js → rules/*.js → judge.js の順に読み込む。
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const data = isNode ? require('./app-data.js') : root.FJ.data;
  const engine = isNode ? require('./engine.js') : root.FJ.engine;
  const versions = isNode ? require('./versions.js') : root.FJ.versions;
  const RULESETS = isNode
    ? {general: require('./rules/general.js'), 'tm-2026-10': require('./rules/tm-2026-10.js'), 'tm-2024-10': require('./rules/tm-2024-10.js')}
    : root.FJ.rules;
  const DEFAULT_RULES = 'tm-2026-10';
  const OBJ = {building: '建物', contents: '家財'};

  // input: 入力欄と同じキーを持つオブジェクト。sub: 追加質問の回答（{qWindExt:'y'} など）
  // 戻り値: {verdict, checks, pay, calc, version, ruleset, parts:[{obj, verdict, checks, pay, calc}]}
  //   checks は画面表示用にまとめたもの（両方判定のときは共通の段階を1回だけにし、対象ごとに名前を付ける）
  function judge(input, sub) {
    const version = versions.selectVersion(input.pStart);
    const r = judgeWith(input, sub, version);
    // 版によって結論が変わる場合は、ほかの版での結論も添える（スタッフが版の違いに気づけるように）
    r.alternatives = [];
    if (version) {
      for (const w of versions.VERSIONS) {
        if (w.id === version.id) continue;
        const a = judgeWith(input, sub, w);
        if (a.verdict !== r.verdict) r.alternatives.push({version: w, verdict: a.verdict, pay: a.pay});
      }
    }
    return r;
  }

  // 指定した版で判定する
  function judgeWith(input, sub, version) {
    const ruleset = RULESETS[version ? version.rules : DEFAULT_RULES];
    const objs = input.object === 'both' ? ['building', 'contents'] : [input.object === 'contents' ? 'contents' : 'building'];
    const parts = objs.map(obj => Object.assign({obj}, engine.run(ruleset, input, sub, data, version, {obj})));

    let checks;
    if (parts.length === 1) checks = parts[0].checks.map(k => Object.assign({obj: parts[0].obj}, k));
    else {
      checks = parts[0].checks.filter(k => k.common);
      parts.forEach(p => p.checks.filter(k => !k.common).forEach(k => checks.push(Object.assign({}, k, {obj: p.obj, t: `${OBJ[p.obj]}：${k.t}`}))));
    }

    // 全体の判定：どちらかが有責なら有責／すべて無責なら無責／それ以外は要確認
    const vs = parts.map(p => p.verdict);
    let verdict = vs.includes('ok') ? 'ok' : vs.every(v => v === 'ng') ? 'ng' : 'warn';

    // 支払見込額：無責でない対象の合計
    const paying = parts.filter(p => p.verdict !== 'ng' && p.pay != null);
    const pay = paying.length ? paying.reduce((a, p) => a + p.pay, 0) : null;
    const calc = paying.map(p => (parts.length > 1 ? `${OBJ[p.obj]}：` : '') + p.calc).filter(Boolean).join(' ／ ');

    // 始期日が入っているのに対応する版がない場合は、最初に「約款の版」を要確認にする
    if (input.pStart && !version) {
      checks.unshift({t: '約款の版', s: 'warn', ruleId: 'version-unsupported', common: true,
        d: `保険始期日（${input.pStart}）の約款の版には未対応です。2024年10月1日以降始期の契約に対応しています。ほかの版は公式ページの約款で確認してください（${versions.LIST_URL}）。`,
        c: 'ご契約の約款の版に基づくお支払い条件', miss: false, basis: {type: '一般', ref: '', page: null}});
      if (verdict === 'ok') verdict = 'warn';
    }
    return {verdict, checks, pay, calc, version, ruleset, parts};
  }

  // 根拠を表示用の文にする
  function basisText(basis, ruleset) {
    if (!basis || !basis.type || basis.type === '一般') return '';
    if (basis.type === '実務') return `実務上の扱い（${basis.ref}）`;
    return `${basis.ref}（${ruleset && ruleset.edition ? ruleset.edition + ' ' : ''}p.${basis.page}）`;
  }

  // お客様向けの説明文（メール・手紙の本文。挨拶・署名・金額は入れない）
  // 戻り値: {text, missing} 入力不足のときは text が空で missing が true
  function explain(input, sub, result) {
    const r = result || judge(input, sub);
    if (r.checks.some(x => x.miss)) return {text: '', missing: true};
    const cause = data.CAUSES[input.cause] || {name: ''};
    const objName = data.OBJ_NAME[input.object] === '建物・家財' ? '建物と家財' : (data.OBJ_NAME[input.object] || '建物');
    const kindName = r.ruleset && r.ruleset.KIND_NAME && r.ruleset.KIND ? r.ruleset.KIND_NAME[r.ruleset.KIND[input.cause]] : '';

    const p1 = `${data.jpDate(input.accDate)}に発生した${cause.name}による${objName}の損害について、ご契約内容をもとに確認いたしました。`;
    let p2, p3, p4 = 'なお、最終的なお支払いの可否は、保険会社による損害調査の結果をもって決定いたします。';
    // 不適合の理由には、約款の根拠の条文名を添える（確認が必要な点には添えない）
    const cite = x => x.s === 'ng' && x.basis && x.basis.type === '約款' ? `（ご契約の約款：${x.basis.ref}）` : '';
    const list = s => [...new Set(r.checks.filter(x => x.s === s && x.c).map(x => '・' + (r.parts.length > 1 && x.obj && !x.common ? `${OBJ[x.obj]}：` : '') + x.c + cite(x)))].join('\n');
    const coverageRef = (r.checks.find(x => x.stage === 'coverage' && x.s === 'ok') || {}).basis;
    const building = r.parts.find(p => p.obj === 'building');

    if (r.verdict === 'ok') {
      p2 = '現時点では、保険金のお支払い対象となる見込みです。';
      p3 = `ご契約の「${kindName}」の補償の対象となる事故と考えられます` + (coverageRef && coverageRef.type === '約款' ? `（ご契約の約款：${coverageRef.ref}）。` : '。');
      const ng = list('ng');
      if (ng) p3 += '\nただし、次の点はお支払いの対象外となる見込みです。\n' + ng;
      p4 += 'お支払い額につきましても、損害調査の結果により決まります。';
      // 建物の損害は、建物の復旧に関する特約（建物の契約に自動セット）により修理後のお支払い
      if (building && building.verdict !== 'ng') p4 += '\nまた、建物の損害につきましては、修理・再築（復旧）を行っていただいた後のお支払いとなります（損害が生じた日の翌日から3年以内）。';
    } else if (r.verdict === 'ng') {
      p2 = '誠に恐れ入りますが、現時点では、保険金のお支払い対象とならない見込みです。';
      p3 = '理由は次のとおりです。\n' + list('ng');
    } else {
      p2 = 'お支払いの対象となるかどうかは、次の点を確認したうえで、あらためてご案内いたします。';
      p3 = list('warn');
    }
    return {text: [p1, p2, p3, p4].join('\n\n'), missing: false};
  }

  const api = Object.assign({}, data, {judge, explain, basisText, rulesets: RULESETS, versions, engine});
  if (isNode) module.exports = api;
  root.FireJudge = api;
})(typeof window !== 'undefined' ? window : globalThis);
