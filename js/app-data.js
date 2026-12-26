// 画面と判定で共通に使うデータと小さな道具（事故の種類、追加質問、事例、利用ログ）
// ブラウザでは window.FJ.data、Node.js では require で使う。
(function (root) {
  'use strict';

  // 事故の種類（住まい条項 第1条(1) の①〜⑨、p.48）
  const CAUSES = {
    fire:{no:'①', name:'火災・落雷・破裂または爆発'}, wind:{no:'②', name:'風災・雹災・雪災'}, flood:{no:'③', name:'水災'},
    theft:{no:'④', name:'盗難'}, water:{no:'⑤', name:'給排水設備事故の水濡れ等'}, vehicle:{no:'⑥', name:'車両または航空機の衝突等'},
    impact:{no:'⑦', name:'建物の外部からの物体の衝突等'}, riot:{no:'⑧', name:'騒擾・労働争議等'},
    breakage:{no:'⑨', name:'その他偶然な破損事故等（破損等）'},
    quake:{no:'', name:'地震・噴火・津波'}, wear:{no:'', name:'経年劣化・自然の消耗'}
  };

  // 原因ごとの追加質問。objs があれば、その損害（建物／家財）のときだけ出す
  const B = ['building'], C = ['contents'];
  const SUBQ = {
    fire:[{id:'qQuakeFire',type:'yn',text:'地震・噴火・津波が原因で起きた火災ですか？'}],
    wind:[{id:'qWindExt',type:'yn',text:'屋根・外壁・窓など建物の外側が、風・雹・雪で破損していますか？（外側に破損がなく、すき間から雨や雪が吹き込んだだけの場合は「いいえ」）'},
          {id:'qRoofOnly',type:'yn',objs:B,text:'建物の損害は、屋根材や樋の浮き・ずれ・ゆがみ・ひび割れだけですか？'}],
    flood:[{id:'qFlood',type:'sel',text:'浸水・損害の程度',opts:[
      ['floor','床上浸水（居住用の畳・板張りの床を超える浸水）'],['45','地盤面から45cmを超える浸水'],['30','損害額が再取得価額の30%以上'],['none','いずれにも当たらない（床下浸水など）']]}],
    theft:[{id:'qPolice',type:'yn',text:'警察へ被害届を提出していますか？'},
           {id:'qStolen',type:'sel',objs:C,text:'盗まれた家財',opts:[['other','現金・預貯金証書以外の家財'],['cash','現金・小切手・電子マネー・乗車券等（通貨等）'],['deposit','預貯金証書・キャッシュカード']]}],
    water:[{id:'qWaterSelf',type:'yn',text:'損害は給排水設備そのもの（配管・給湯器など）だけですか？'}],
    vehicle:[{id:'qOwnCar',type:'yn',text:'ぶつかったのは契約者・被保険者自身が運転する車両ですか？'}],
    impact:[],
    riot:[{id:'qOwnStrike',type:'yn',text:'被保険者側の労働争議に伴う暴力・破壊行為ですか？'}],
    breakage:[{id:'qCosmetic',type:'yn',text:'機能に支障のない外観上の損傷（すり傷・へこみ・塗装のはがれ等）だけですか？'},
              {id:'qBldgExcl',type:'sel',objs:B,text:'建物の損害の原因は、次のどれかに当たりますか？',opts:[['none','どれにも当たらない'],['elec','電気的・機械的事故（故障）'],['ground','土地の沈下・移動・振動等'],['work','修理・清掃・点検等の作業上の過失'],['maker','製造者・販売者が責任を負うべきもの'],['frozen','凍結による専用水道管の損害']]},
              {id:'qItem',type:'sel',objs:C,text:'壊れた家財',opts:[['other','下のどれにも当たらない家財'],['tv','テレビ・デスクトップパソコン・ディスプレイ等'],['mobile','携帯電話・スマートフォン・ノートパソコン等'],['glasses','眼鏡・コンタクトレンズ・義歯・義肢等'],['drone','ラジコン模型・ドローン等'],['vehicle','自動車以外の車両・雪上オートバイ・ゴーカート等'],['glider','ハンググライダー・パラグライダー・サーフボード等']]},
              {id:'qLost',type:'yn',objs:C,text:'置き忘れ・紛失によるものですか？'}],
    quake:[], wear:[]
  };
  // 損害を受けたもの（建物／家財／両方）に合う追加質問だけを返す
  const subQuestions = (cause, object) => (SUBQ[cause] || []).filter(q => !q.objs || object === 'both' || q.objs.includes(object));

  const num = v => Math.max(0, parseFloat(v) || 0);
  const man = v => (Math.round(v*10)/10).toLocaleString('ja-JP') + '万円';
  const date = v => v ? new Date(v + 'T00:00:00') : null;
  const jpDate = v => { const [y,m,d] = String(v).split('-'); return `${y}年${+m}月${+d}日`; };

  // 架空の事例（請求日は画面側で「今日」を入れる）。契約は保険証券の並び順
  const BASE = {pStart:'2026-10-01', pEnd:'2031-10-01', sumB:2000, rcvB:2000, sumC:500, brkLimC:30, deduct:5,
    covB_fire:true, covB_wind:true, covB_flood:true, covB_theft:true, covB_break:true,
    covC_fire:true, covC_wind:true, covC_flood:true, covC_theft:true, covC_break:true,
    spContents:true, spNoBreakC:false, spTotalLoss:true, premium:'ok', intent:'n', wearPart:'n', lossB:0, lossC:0};
  const SAMPLES = [
    {name:'台風で屋根と家具が被害', v:{accDate:'2026-11-10', object:'both', cause:'wind', lossB:45, lossC:10}, s:{qWindExt:'y', qRoofOnly:'n'}},
    {name:'すき間からの雨の吹き込み', v:{accDate:'2026-11-10', object:'building', cause:'wind', lossB:30}, s:{qWindExt:'n', qRoofOnly:'n'}},
    {name:'テレビを倒した（2025年9月始期）', v:{pStart:'2025-09-01', pEnd:'2030-09-01', accDate:'2026-11-10', object:'contents', cause:'breakage', lossC:12}, s:{qCosmetic:'n', qItem:'tv', qLost:'n'}},
    {name:'テレビを倒した（2025年10月始期）', v:{pStart:'2025-10-01', pEnd:'2030-10-01', accDate:'2026-11-10', object:'contents', cause:'breakage', lossC:12}, s:{qCosmetic:'n', qItem:'tv', qLost:'n'}},
    {name:'スマホを落とした', v:{accDate:'2026-11-10', object:'contents', cause:'breakage', lossC:10}, s:{qCosmetic:'n', qItem:'mobile', qLost:'n'}},
    {name:'自分の車で車庫に衝突', v:{accDate:'2026-11-10', object:'building', cause:'vehicle', lossB:50}, s:{qOwnCar:'y'}},
    {name:'火事で全焼', v:{accDate:'2026-11-10', object:'building', cause:'fire', lossB:1900}, s:{qQuakeFire:'n'}},
    {name:'空き巣に現金を盗まれた', v:{accDate:'2026-11-10', object:'contents', cause:'theft', lossC:50}, s:{qPolice:'y', qStolen:'cash'}}
  ];

  // ---- 利用ログ（成功の数字「案内の訂正件数」を数えるため。個人情報は記録しない） ----
  const VERDICT_JA = {ok:'有責', ng:'無責', warn:'要確認'};
  const OBJ_NAME = {building:'建物', contents:'家財', both:'建物・家財'};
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
      object: OBJ_NAME[input.object] || '',
      verdict: VERDICT_JA[r.verdict],
      pay: r.verdict!=='ng' && r.pay!=null ? r.pay : null,
      version: r.version ? r.version.id : '',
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
  const LOG_COLUMNS = ['記録日時','約款の版','事故発生日','事故の原因','損害を受けたもの','窓口の見込み','支払見込額（万円）','保険会社の最終判断','案内の訂正'];
  // 約款の版の id（'2026-10' など）を表示用にする。古い記録（版なし）は空
  const versionLabel = id => id ? id.replace(/^(\d{4})-(\d{2})$/, (m, y, mo) => `${y}年${+mo}月版`) : '';
  function toCSV(entries) {
    const q = v => { const s = v==null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s; };
    const rows = entries.map(e => [e.recordedAt, versionLabel(e.version), e.accDate, e.cause, e.object, e.verdict, e.pay==null?'':e.pay, e.final||'未入力', correction(e)]);
    return '\uFEFF' + [LOG_COLUMNS, ...rows].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
  }

  const data = {CAUSES, SUBQ, subQuestions, OBJ_NAME, BASE, SAMPLES, num, man, date, jpDate, makeLogEntry, correction, summarize, toCSV, LOG_COLUMNS, versionLabel};
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  (root.FJ = root.FJ || {}).data = data;
})(typeof window !== 'undefined' ? window : globalThis);
