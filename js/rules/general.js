// 判定ルール集：一般的な住宅火災保険の約款（前身 fire-insurance-judge の判定をルールの形にしたもの）
// wbs 2・3 で、東京海上の版ごとのルール集に置き換える。
// 各段階では、上から順に見て最初に当てはまるルールを使う。
(function (root) {
  'use strict';

  const G = {type: '一般', ref: '', page: null}; // 根拠：一般的な約款（東京海上の条文へ置き換え予定）
  const ALL = 'all';
  const R = (id, stage, when, s, d, c, extra) => Object.assign({id, stage, when, s, d, c: c || '', basis: G, versions: ALL}, extra || {});
  const always = () => true;

  const toQuake = '地震保険の加入状況を確認し、地震保険の窓口へご案内ください（地震保険はこのツールの対象外）。';
  const custQuake = '地震保険にご加入の場合は、地震保険について別途ご案内いたします。';

  const stages = [
    {key: 'claim',    title: '請求期限'},
    {key: 'period',   title: '保険期間'},
    {key: 'object',   title: '保険の対象'},
    {key: 'exclude',  title: '免責事由'},
    {key: 'coverage', title: '補償範囲'},
    {key: 'criteria', title: '支払基準', optional: true},
    {key: 'amount',   title: '支払額の算定'}
  ];

  const rules = [
    // 1 請求期限
    R('claim-missing', 'claim', x => !x.acc || !x.claim, 'warn', '事故発生日と請求日を入力してください。', '', {miss: true}),
    R('claim-before-accident', 'claim', x => x.claim < x.acc, 'warn', '請求日が事故発生日より前になっています。', '', {miss: true}),
    R('claim-expired', 'claim', x => x.claim > x.lim, 'ng',
      '事故から3年を過ぎており、保険金請求権が時効で消滅しています（保険法第95条）。',
      'ご事故から3年を経過しているため、保険金をご請求いただける期間を過ぎています。'),
    R('claim-ok', 'claim', always, 'ok', '事故から3年以内の請求です。'),

    // 2 保険期間
    R('period-missing', 'period', x => !x.acc || !x.ps || !x.pe, 'warn', '保険期間と事故発生日を入力してください。', '', {miss: true}),
    R('period-outside', 'period', x => x.acc < x.ps || x.acc >= x.pe, 'ng', '事故発生日が保険期間の外です。',
      'ご事故の発生日が、ご契約の保険期間の外となっています。'),
    R('period-ok', 'period', always, 'ok', '保険期間中の事故です。'),

    // 3 保険の対象
    R('object-ok', 'object', x => x.insured, 'ok', x => `${x.objName}は保険の対象に含まれています。`),
    R('object-not-insured', 'object', always, 'ng', x => `${x.objName}は保険の対象に含まれていません。`,
      x => `ご契約の保険の対象に、${x.objName}が含まれていません。`),

    // 4 免責事由
    R('exclude-intent', 'exclude', x => x.inp.exIntent, 'ng', '故意・重大な過失・法令違反による損害は支払対象外です。',
      '故意・重大な過失・法令違反による損害は、お支払いの対象外となります。'),
    R('exclude-war', 'exclude', x => x.inp.exWar, 'ng', '戦争・内乱・核燃料物質等による損害は支払対象外です。',
      '戦争・内乱・核燃料物質等による損害は、お支払いの対象外となります。'),
    R('exclude-wear', 'exclude', x => x.inp.exWear || x.c === 'wear', 'ng',
      '経年劣化・さび・腐食・虫食い等による損害は、偶然な事故ではないため支払対象外です。',
      '経年劣化・さび・腐食・虫食い等による損害は、偶然な事故によるものではないため、お支払いの対象外となります。'),
    R('exclude-none', 'exclude', always, 'ok', '該当する免責事由はありません。'),

    // 5 補償範囲
    R('coverage-wear', 'coverage', x => x.c === 'wear', 'na', '経年劣化はどの補償にも当たりません。'),
    R('coverage-quake-fire', 'coverage', x => x.c === 'fire' && x.quakeFire, 'ng',
      '地震・噴火・津波による火災は、火災保険では補償されません。半焼以上であれば地震火災費用保険金（保険金額の5%程度）が支払われる場合があります。' + toQuake,
      '地震・噴火・津波を原因とする火災による損害は、火災保険では補償されません。なお、損害の程度によっては地震火災費用保険金をお支払いできる場合があります。' + custQuake),
    R('coverage-quake', 'coverage', x => x.isQuake, 'ng',
      '地震・噴火・津波による損害は、火災保険では補償されません。' + toQuake,
      '地震・噴火・津波を原因とする損害は、火災保険では補償されません。' + custQuake),
    R('coverage-on', 'coverage', x => !!x.inp[x.cause.cov], 'ok', x => `「${x.cause.name}」の補償が付帯されています。`),
    R('coverage-off', 'coverage', always, 'ng', x => `「${x.cause.name}」の補償が付帯されていません。`,
      x => `ご契約に「${x.cause.name}」の補償が付帯されていません。`),

    // 6 原因別の支払基準（当てはまるものがなければ、この段階は表示しない）
    R('fire-quake-unknown', 'criteria', x => (x.c === 'fire' || x.c === 'explosion') && x.yn('qQuakeFire') === '', 'warn',
      '地震等との因果関係が未確認です。地震後の火災は消防の出火原因調査を確認します。', '出火の原因（地震・噴火・津波との関係の有無）'),
    R('fire-not-quake', 'criteria', x => (x.c === 'fire' || x.c === 'explosion') && x.yn('qQuakeFire') === 'n', 'ok', '地震等によらない火災・破裂爆発です。'),
    R('wind-exterior', 'criteria', x => x.c === 'wind' && x.yn('qWindExt') === 'y', 'ok', '風・雹・雪による外部の破損が確認できます。'),
    R('wind-no-exterior-damage', 'criteria', x => x.c === 'wind' && x.yn('qWindExt') === 'n', 'ng',
      '建物外部に破損がない吹込み・雨漏りは、風災の対象外です（経年による雨漏りとして扱われます）。',
      '建物の外側に風・雹・雪による破損がない場合、すき間からの吹き込みや雨漏りによる損害は、風災の補償の対象外となります。'),
    R('wind-unknown', 'criteria', x => x.c === 'wind', 'warn', '外部の破損の有無を現地調査で確認する必要があります。',
      '建物の外側（屋根・外壁・窓など）に、風・雹・雪による破損があるかどうか'),
    R('flood-below', 'criteria', x => x.c === 'flood' && x.yn('qFlood') === 'none', 'ng',
      '床上浸水・地盤面から45cm超・損害30%以上のいずれにも当たらず、水災の支払基準を満たしません。',
      '浸水の程度が、水災の補償のお支払い基準（床上浸水、地盤面から45cmを超える浸水、または損害が建物の価額の30%以上）に達していません。'),
    R('flood-ok', 'criteria', x => x.c === 'flood' && !!x.yn('qFlood'), 'ok',
      x => '水災の支払基準を満たしています（' + ({floor:'床上浸水', '45':'地盤面から45cm超の浸水', '30':'損害30%以上'})[x.yn('qFlood')] + '）。'),
    R('flood-unknown', 'criteria', x => x.c === 'flood', 'warn', '浸水の高さ・損害割合を確認する必要があります。', '浸水の高さ、または損害の程度'),
    R('water-equipment-only', 'criteria', x => x.c === 'water' && x.yn('qWaterSelf') === 'y', 'ng',
      '給排水設備そのものの修理費は水濡れ補償の対象外です。水が漏れて生じた床・壁・家財の損害が対象です。',
      '給排水設備そのものの修理費用は、水濡れの補償の対象外となります（漏れた水によって生じた床・壁・家財の損害が対象です）。'),
    R('water-ok', 'criteria', x => x.c === 'water' && x.yn('qWaterSelf') === 'n', 'ok', '漏水によって生じた建物・家財の損害です。'),
    R('water-unknown', 'criteria', x => x.c === 'water', 'warn', '損害が設備自体か、漏水による周囲の損害かを確認する必要があります。',
      '損害が給排水設備そのものか、漏れた水による床・壁・家財の損害か'),
    R('impact-own-vehicle', 'criteria', x => x.c === 'impact' && x.yn('qImpactCar') === 'y', 'ng',
      '契約者・被保険者が運転する車両による衝突は、多くの約款で対象外です（自動車保険で対応）。',
      'ご契約者様・被保険者様ご自身が運転する車両による衝突は、お支払いの対象外となります。'),
    R('impact-ok', 'criteria', x => x.c === 'impact' && x.yn('qImpactCar') === 'n', 'ok', '第三者の車両・飛来物などによる損害です。'),
    R('impact-unknown', 'criteria', x => x.c === 'impact', 'warn', '衝突した物・車両の運転者を確認する必要があります。', 'ぶつかった物や車両と、その運転者'),
    R('theft-reported', 'criteria', x => x.c === 'theft' && x.yn('qPolice') === 'y', 'ok', '警察への被害届が提出済みです。'),
    R('theft-not-reported', 'criteria', x => x.c === 'theft' && x.yn('qPolice') === 'n', 'warn', '警察への被害届が必要です。届出がないと支払われません。',
      '警察への被害届のご提出（保険金のご請求には、警察への届出が必要です）'),
    R('theft-unknown', 'criteria', x => x.c === 'theft', 'warn', '被害届の提出状況を確認する必要があります。', '警察への被害届のご提出状況'),
    R('breakage-cosmetic', 'criteria', x => x.c === 'breakage' && x.yn('qCosmetic') === 'y', 'ng', '機能に支障のない外観上の損傷は、破損・汚損補償の対象外です。',
      '機能に支障のない、すり傷や塗装のはがれなど外観上の損傷は、破損・汚損の補償の対象外となります。'),
    R('breakage-ok', 'criteria', x => x.c === 'breakage' && x.yn('qCosmetic') === 'n', 'ok', '機能に支障のある破損・汚損です。'),
    R('breakage-unknown', 'criteria', x => x.c === 'breakage', 'warn', '機能への支障の有無を確認する必要があります。', '損傷によって、機能に支障が出ているかどうか'),

    // 7 支払額の算定
    R('amount-none', 'amount', x => x.isQuake || x.c === 'wear', 'na', '支払額は算定しません。'),
    R('amount-missing', 'amount', x => x.loss <= 0, 'warn', '損害額を入力してください。', '', {miss: true}),
    R('amount-franchise-below', 'amount', x => x.c === 'wind' && x.inp.windMode === 'franchise' && x.loss < 20, 'ng',
      '損害額が20万円未満のため、風災の支払条件（20万円以上）を満たしません。',
      '損害額が、ご契約の風災の補償のお支払い条件（損害額20万円以上）に達していません。', {pay: () => ({pay: 0})}),
    R('amount-franchise', 'amount', x => x.c === 'wind' && x.inp.windMode === 'franchise', 'ok', '損害額が20万円以上のため、損害額の全額が対象です。', '',
      {pay: x => ({pay: Math.min(x.loss, x.sum || x.loss), calc: `損害額 ${x.man(x.loss)}（20万円以上のため全額）`})}),
    R('amount-below-deductible', 'amount', x => x.loss <= x.ded, 'ng',
      x => `損害額 ${x.man(x.loss)} が免責金額 ${x.man(x.ded)} 以下のため、支払額は0円です。`,
      '損害額がご契約の免責金額（自己負担額）以下となるため、お支払いする保険金はございません。', {pay: () => ({pay: 0})}),
    R('amount-ok', 'amount', always, 'ok', '免責金額を差し引いた額が支払対象です。', '', {pay: x => {
      let pay = x.loss - x.ded, calc = `損害額 ${x.man(x.loss)} − 免責金額 ${x.man(x.ded)}`;
      if (x.sum > 0 && pay > x.sum) { pay = x.sum; calc += `（保険金額 ${x.man(x.sum)} が上限）`; }
      return {pay, calc};
    }})
  ];

  // 前身の事故原因（このルール集の入力で使うもの）
  const CAUSES = {
    fire:{cov:'cFire',name:'火災'}, lightning:{cov:'cFire',name:'落雷'}, explosion:{cov:'cFire',name:'破裂・爆発'},
    wind:{cov:'cWind',name:'風災・雹災・雪災'}, flood:{cov:'cFlood',name:'水災'}, water:{cov:'cWater',name:'水濡れ'},
    impact:{cov:'cImpact',name:'物体の落下・飛来・衝突'}, riot:{cov:'cRiot',name:'騒擾・集団行動等'},
    theft:{cov:'cTheft',name:'盗難'}, breakage:{cov:'cBreak',name:'破損・汚損'},
    quake:{cov:null,name:'地震・噴火・津波'}, wear:{cov:null,name:'経年劣化'}
  };

  // 判定の材料（前身の入力の形：tBuilding, cWind, loss, deduct, sumIns など）
  function context(input, sub, data, version) {
    const inp = Object.assign({cFire:true}, input), S = sub || {};
    const c = inp.cause, cause = CAUSES[c] || {cov:null, name:''};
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

  const ruleset = {id: 'general', name: '一般的な住宅火災保険の約款', edition: '', stages, rules, context, CAUSES};
  if (typeof module !== 'undefined' && module.exports) module.exports = ruleset;
  ((root.FJ = root.FJ || {}).rules = root.FJ.rules || {}).general = ruleset;
})(typeof window !== 'undefined' ? window : globalThis);
