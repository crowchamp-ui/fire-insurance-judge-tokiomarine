// 判定の入口：データ・エンジン・ルール集をつなぎ、画面とテストに同じ使い方を提供する
// ブラウザでは window.FireJudge、Node.js では require / import で使う。
// ブラウザでは app-data.js → engine.js → rules/*.js → judge.js の順に読み込む。
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const data = isNode ? require('./app-data.js') : root.FJ.data;
  const engine = isNode ? require('./engine.js') : root.FJ.engine;
  const general = isNode ? require('./rules/general.js') : root.FJ.rules.general;
  const versions = isNode ? require('./versions.js') : root.FJ.versions;
  const RULESETS = {general};

  // input: 入力欄と同じキーを持つオブジェクト。sub: 追加質問の回答（{qWindExt:'y'} など）
  // 戻り値: {verdict:'ok'|'ng'|'warn', checks:[{t,s,d,c,miss,basis,ruleId}], pay, calc, version}
  //   version: 保険始期日から選んだ約款の版（未入力・未対応の版なら null）
  function judge(input, sub) {
    const version = versions.selectVersion(input.pStart);
    const ruleset = RULESETS[version ? version.rules : 'general'];
    const r = engine.run(ruleset, input, sub, data, version);
    // 始期日が入っているのに対応する版がない場合は、最初に「約款の版」を要確認にする
    if (input.pStart && !version) {
      r.checks.unshift({t: '約款の版', s: 'warn', ruleId: 'version-unsupported',
        d: `保険始期日（${input.pStart}）の約款の版には未対応です。2024年10月1日以降始期の契約に対応しています。ほかの版は公式ページの約款で確認してください（${versions.LIST_URL}）。`,
        c: 'ご契約の約款の版に基づくお支払い条件', miss: false, basis: {type: '一般', ref: '', page: null}});
      if (r.verdict === 'ok') r.verdict = 'warn';
    }
    return r;
  }

  // お客様向けの説明文（メール・手紙の本文。挨拶・署名・金額は入れない）
  // 戻り値: {text, missing} 入力不足のときは text が空で missing が true
  function explain(input, sub, result) {
    const r = result || judge(input, sub);
    if(r.checks.some(x=>x.miss)) return {text:'', missing:true};
    const cause = data.CAUSES[input.cause], objName = input.object==='building' ? '建物' : '家財';
    const EVENT = {water:'水濡れ事故', riot:'騒擾・集団行動等による破壊行為', breakage:'不測かつ突発的な事故（破損・汚損）'};
    const reasonName = EVENT[input.cause] || cause.name;

    const p1 = `${data.jpDate(input.accDate)}に発生した${reasonName}による${objName}の損害について、ご契約内容をもとに確認いたしました。`;
    let p2, p3, p4 = 'なお、最終的なお支払いの可否は、保険会社による損害調査の結果をもって決定いたします。';
    const list = s => r.checks.filter(x=>x.s===s && x.c).map(x=>'・'+x.c).join('\n');

    if(r.verdict==='ok'){
      p2 = '現時点では、保険金のお支払い対象となる見込みです。';
      p3 = `ご契約の「${cause.name}」の補償の対象となる事故と考えられます。`;
      p4 += 'お支払い額につきましても、損害調査の結果により決まります。';
    }else if(r.verdict==='ng'){
      p2 = '誠に恐れ入りますが、現時点では、保険金のお支払い対象とならない見込みです。';
      p3 = '理由は次のとおりです。\n' + list('ng');
    }else{
      p2 = 'お支払いの対象となるかどうかは、次の点を確認したうえで、あらためてご案内いたします。';
      p3 = list('warn');
    }
    return {text:[p1,p2,p3,p4].join('\n\n'), missing:false};
  }

  const api = Object.assign({}, data, {judge, explain, rulesets: RULESETS, versions});
  if (isNode) module.exports = api;
  root.FireJudge = api;
})(typeof window !== 'undefined' ? window : globalThis);
