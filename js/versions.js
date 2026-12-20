// 約款の版の一覧（spec.md の 3.）。保険始期日から版を選ぶ。
// ブラウザでは window.FJ.versions、Node.js では require で使う。
(function (root) {
  'use strict';

  const SOURCE = 'https://tcon.tokiomarine-nichido.co.jp/tcon/cgi-bin/openContents.cgi?catalogId=';

  // from / to は始期日の範囲（両端を含む）。to が null なら現在も使われている版。
  // rules は使うルール集の名前。note は判定結果の上に出す注記。
  const VERSIONS = [
    {id: '2026-10', label: '2026年10月1日以降始期の約款', from: '2026-10-01', to: null,         rules: 'tm-2026-10', source: SOURCE + 'D15435205'},
    {id: '2025-10', label: '2025年10月1日〜2026年9月30日始期の約款', from: '2025-10-01', to: '2026-09-30', rules: 'tm-2026-10', source: SOURCE + 'D15435204',
     note: '2026年10月版のルールで判定しています。この版にある「1事故目と2事故目以降で異なる免責金額」の定め（家財補償特約 第6条(1)）は反映していません。'},
    {id: '2024-10', label: '2024年10月1日〜2025年9月30日始期の約款', from: '2024-10-01', to: '2025-09-30', rules: 'tm-2026-10', source: SOURCE + 'D15435203',
     note: '2026年10月版のルールで判定しています（テレビ等の扱いの違いは反映済み）。根拠のページは2026年10月版の冊子のものです。2024年10月版での条番号・ページの確認は準備中です。'}
  ];

  const LIST_URL = 'https://www.tokiomarine-nichido.co.jp/service/live/covenant/';

  // 'YYYY-MM-DD' の文字列どうしは、そのまま大小を比べられる
  function selectVersion(startDate) {
    if (!startDate) return null;
    return VERSIONS.find(v => startDate >= v.from && (v.to === null || startDate <= v.to)) || null;
  }

  const versions = {VERSIONS, LIST_URL, selectVersion};
  if (typeof module !== 'undefined' && module.exports) module.exports = versions;
  (root.FJ = root.FJ || {}).versions = versions;
})(typeof window !== 'undefined' ? window : globalThis);
