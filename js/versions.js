// 約款の版の一覧（spec.md の 3.）。保険始期日から版を選ぶ。
// ブラウザでは window.FJ.versions、Node.js では require で使う。
(function (root) {
  'use strict';

  const SOURCE = 'https://tcon.tokiomarine-nichido.co.jp/tcon/cgi-bin/openContents.cgi?catalogId=';

  // from / to は始期日の範囲（両端を含む）。to が null なら現在も使われている版。
  // rules は使うルール集の名前。今は東京海上のルール集ができていないので、すべて一般ルール（wbs 2・3 で置き換え）。
  const VERSIONS = [
    {id: '2026-10', label: '2026年10月1日以降始期の約款', from: '2026-10-01', to: null,         rules: 'general', source: SOURCE + 'D15435205'},
    {id: '2025-10', label: '2025年10月1日〜2026年9月30日始期の約款', from: '2025-10-01', to: '2026-09-30', rules: 'general', source: SOURCE + 'D15435204',
     note: '2026年10月版と同じルールで判定し、確認できた違いだけ反映する'},
    {id: '2024-10', label: '2024年10月1日〜2025年9月30日始期の約款', from: '2024-10-01', to: '2025-09-30', rules: 'general', source: SOURCE + 'D15435203'}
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
