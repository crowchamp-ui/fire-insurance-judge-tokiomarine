// 判定ルール集：東京海上日動「トータルアシスト住まいの保険」2024年10月1日〜2025年9月30日始期の約款
// 出典：https://tcon.tokiomarine-nichido.co.jp/tcon/cgi-bin/openContents.cgi?catalogId=D15435203
//
// 2024年10月版の冊子で、2026年10月版のルールが根拠にしている条文とページをすべて確かめた（2026-12-26）。
//   - 条番号・ページはすべて同じ（住まい条項 p.48–53、基本条項 p.55・58・66、家財補償特約 p.71–73、
//     家財の破損等不担保特約 p.89、建物の復旧に関する特約 p.101、全損時特約 p.101、手引き p.13）
//   - 判定に関わる違いは、家財補償特約 第5条(3) の⑥（テレビ等）がないことだけ。これは2026年10月版のルール集の中で、
//     適用する版（versions）で切り替えている
//   - 判定に影響しない違い：住まい条項 第7条(1)・家財補償特約 第6条(1) に「1事故目と2事故目以降で異なる免責金額」の定めがある
//     （このツールでは扱わない）。住まい条項 第6条に⑫（建物の外観上の損傷）がない（外観上の損傷は第5条⑬で全事故共通の対象外）
// そのため、ルールは2026年10月版と共通にし、根拠のページに付ける版の名前だけを変える。
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const base = isNode ? require('./tm-2026-10.js') : root.FJ.rules['tm-2026-10'];

  const ruleset = Object.assign({}, base, {
    id: 'tm-2024-10',
    name: '東京海上日動 住まいの保険 2024年10月1日〜2025年9月30日始期の約款',
    edition: '2024年10月版',
    source: 'https://tcon.tokiomarine-nichido.co.jp/tcon/cgi-bin/openContents.cgi?catalogId=D15435203'
  });

  if (isNode) module.exports = ruleset;
  ((root.FJ = root.FJ || {}).rules = root.FJ.rules || {})['tm-2024-10'] = ruleset;
})(typeof window !== 'undefined' ? window : globalThis);
