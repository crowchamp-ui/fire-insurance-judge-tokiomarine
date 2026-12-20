// 画面と判定で共通に使うデータと小さな道具（事故の種類、追加質問、事例、利用ログ）
// ブラウザでは window.FJ.data、Node.js では require で使う。
(function (root) {
  'use strict';

  // 事故原因 → 対応する補償（入力項目のキー）
  const CAUSES = {
    fire:{cov:'cFire',name:'火災'}, lightning:{cov:'cFire',name:'落雷'}, explosion:{cov:'cFire',name:'破裂・爆発'},
    wind:{cov:'cWind',name:'風災・雹災・雪災'}, flood:{cov:'cFlood',name:'水災'}, water:{cov:'cWater',name:'水濡れ'},
    impact:{cov:'cImpact',name:'物体の落下・飛来・衝突'}, riot:{cov:'cRiot',name:'騒擾・集団行動等'},
    theft:{cov:'cTheft',name:'盗難'}, breakage:{cov:'cBreak',name:'破損・汚損'},
    quake:{cov:null,name:'地震・噴火・津波'}, wear:{cov:null,name:'経年劣化'}
  };

  // 原因ごとの追加質問
  const SUBQ = {
    fire:[{id:'qQuakeFire',type:'yn',text:'地震・噴火・津波が原因で起きた火災ですか？'}],
    lightning:[], explosion:[{id:'qQuakeFire',type:'yn',text:'地震・噴火・津波が原因で起きた破裂・爆発ですか？'}],
    wind:[{id:'qWindExt',type:'yn',text:'屋根・外壁・窓など建物の外側が、風・雹・雪で破損していますか？（外側に破損がなく、すき間から雨や雪が吹き込んだだけの場合は「いいえ」）'}],
    flood:[{id:'qFlood',type:'sel',text:'浸水・損害の程度',opts:[
      ['floor','床上浸水'],['45','地盤面から45cmを超える浸水'],['30','損害額が再調達価額の30%以上'],['none','いずれにも当たらない（床下浸水など）']]}],
    water:[{id:'qWaterSelf',type:'yn',text:'損害は給排水設備そのもの（配管・給湯器など）の修理費だけですか？'}],
    impact:[{id:'qImpactCar',type:'yn',text:'ぶつかったのは契約者・被保険者自身が運転する車両ですか？'}],
    riot:[], theft:[{id:'qPolice',type:'yn',text:'警察へ被害届を提出していますか？'}],
    breakage:[{id:'qCosmetic',type:'yn',text:'機能に支障のない外観上の損傷（すり傷・かき傷・塗装のはがれ等）だけですか？'}],
    quake:[], wear:[]
  };

  const num = v => Math.max(0, parseFloat(v) || 0);
  const man = v => (Math.round(v*10)/10).toLocaleString('ja-JP') + '万円';
  const date = v => v ? new Date(v + 'T00:00:00') : null;
  const jpDate = v => { const [y,m,d] = String(v).split('-'); return `${y}年${+m}月${+d}日`; };

  // 架空の事例（請求日は画面側で「今日」を入れる）
  const BASE = {pStart:'2025-04-01',pEnd:'2030-04-01',tBuilding:true,tContents:true,cWind:true,cFlood:false,cWater:true,cImpact:true,cRiot:true,cTheft:true,cBreak:false,
    sumIns:2000,deduct:5,windMode:'deduct',exIntent:false,exWear:false,exWar:false};
  const SAMPLES = [
    {name:'台風で屋根瓦が飛散', v:{accDate:'2026-09-20',object:'building',cause:'wind',loss:45}, s:{qWindExt:'y'}},
    {name:'古い屋根からの雨漏り', v:{accDate:'2026-10-02',object:'building',cause:'wind',loss:30,exWear:true}, s:{qWindExt:'n'}},
    {name:'豪雨で床下浸水', v:{accDate:'2026-07-10',object:'building',cause:'flood',loss:80,cFlood:true}, s:{qFlood:'none'}},
    {name:'子どもがテレビを倒した', v:{accDate:'2026-10-15',object:'contents',cause:'breakage',loss:12,cBreak:true}, s:{qCosmetic:'n'}},
    {name:'空き巣被害', v:{accDate:'2026-10-28',object:'contents',cause:'theft',loss:25}, s:{qPolice:''}},
    {name:'地震で外壁にひび', v:{accDate:'2026-08-03',object:'building',cause:'quake',loss:120}, s:{}}
  ];

  // ---- 利用ログ（成功の数字「案内の訂正件数」を数えるため。個人情報は記録しない） ----
  const VERDICT_JA = {ok:'有責', ng:'無責', warn:'要確認'};
  const pad = n => String(n).padStart(2,'0');
  const stamp = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  // 入力と判定結果から記録1行を作る
  function makeLogEntry(input, result, now) {
    const d = now || new Date();
    const r = result;
    return {
      id: d.getTime().toString(36) + Math.random().toString(36).slice(2, 7),
      recordedAt: stamp(d),
      accDate: input.accDate || '',
      cause: (CAUSES[input.cause] || {}).name || '',
      object: input.object==='building' ? '建物' : '家財',
      verdict: VERDICT_JA[r.verdict],
      pay: r.verdict!=='ng' && r.pay!=null ? r.pay : null,
      final: ''
    };
  }

  // 案内の訂正：有責↔無責の食い違いだけを「あり」とする。要確認は数えない
  function correction(e) {
    if(!e.final) return '未入力';
    if(e.verdict==='要確認') return '対象外';
    return e.verdict!==e.final ? 'あり' : 'なし';
  }

  function summarize(entries) {
    return {
      total: entries.length,
      withFinal: entries.filter(e=>e.final).length,
      corrections: entries.filter(e=>correction(e)==='あり').length
    };
  }

  // Excel で文字化けしない CSV（BOM 付き UTF-8、CRLF 改行）
  const LOG_COLUMNS = ['記録日時','事故発生日','事故の原因','損害を受けたもの','窓口の見込み','支払見込額（万円）','保険会社の最終判断','案内の訂正'];
  function toCSV(entries) {
    const q = v => { const s = v==null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s; };
    const rows = entries.map(e => [e.recordedAt, e.accDate, e.cause, e.object, e.verdict, e.pay==null?'':e.pay, e.final||'未入力', correction(e)]);
    return '\uFEFF' + [LOG_COLUMNS, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
  }

  const data = {CAUSES, SUBQ, BASE, SAMPLES, num, man, date, jpDate, makeLogEntry, correction, summarize, toCSV, LOG_COLUMNS};
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  (root.FJ = root.FJ || {}).data = data;
})(typeof window !== 'undefined' ? window : globalThis);
