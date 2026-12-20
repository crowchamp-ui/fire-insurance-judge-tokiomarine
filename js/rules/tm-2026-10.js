// 判定ルール集：東京海上日動「トータルアシスト住まいの保険」2026年10月1日以降始期の約款
// 出典：https://tcon.tokiomarine-nichido.co.jp/tcon/cgi-bin/openContents.cgi?catalogId=D15435205
// 約款の原文は含まない。条文を自分たちの言葉で要約し、条番号と冊子のページ（2026年10月版）を付けたもの。
// 各段階では、上から順に見て最初に当てはまるルールを使う。判定は建物・家財ごとに行う（x.obj）。
(function (root) {
  'use strict';

  const ALL = 'all';
  const Y = (ref, page) => ({type: '約款', ref, page});          // 約款の根拠
  const P = ref => ({type: '実務', ref, page: null});            // 実務上の扱い（約款に明文なし）
  const R = (id, stage, when, s, d, c, basis, extra) => Object.assign({id, stage, when, s, d, c: c || '', basis, versions: ALL}, extra || {});
  const always = () => true;

  // 事故の種類 → 補償区分（住まい条項 第1条(1)、p.48）
  const KIND = {fire:'fire', wind:'wind', flood:'flood', theft:'theft', water:'theft', vehicle:'theft', impact:'theft', riot:'theft', breakage:'break'};
  const KIND_NAME = {fire:'火災', wind:'風災', flood:'水災', theft:'盗難・水濡れ等', break:'破損等'};

  const toQuake = '地震保険の加入状況を確認し、地震保険の窓口へご案内ください（地震保険はこのツールの対象外）。';
  const custQuake = '地震保険にご加入の場合は、地震保険について別途ご案内いたします。';

  const stages = [
    {key: 'claim',    title: '請求期限',       common: true},
    {key: 'period',   title: '保険期間',       common: true},
    {key: 'premium',  title: '保険料',         common: true},
    {key: 'object',   title: '保険の対象'},
    {key: 'exclude',  title: '支払わない場合（共通）'},
    {key: 'coverage', title: '補償区分'},
    {key: 'criteria', title: '事故ごとの条件', optional: true},
    {key: 'breakage', title: '破損等の追加条件', optional: true},
    {key: 'amount',   title: '支払額の算定'},
    {key: 'condition', title: '支払いの条件', optional: true}
  ];

  // 破損等で対象外の家財（家財補償特約 第5条(3)、p.73）
  const ITEM_EXCLUDED = {
    vehicle: '①自動車以外の車両・雪上オートバイ・ゴーカート等', glider: '②ハンググライダー・パラグライダー・サーフボード等',
    drone: '③ラジコン模型・ドローン等', mobile: '④携帯電話・スマートフォン・ノートパソコン等の携帯式電子機器',
    glasses: '⑤義歯・義肢・コンタクトレンズ・眼鏡等'
  };
  // 破損等だけにかかる建物の対象外（住まい条項 第6条、p.51–52）
  const BLDG_EXCLUDED = {
    elec: ['電気的・機械的事故', '第6条④'], ground: ['土地の沈下・移動・振動等', '第6条⑦'], work: ['修理・清掃・点検等の作業上の過失', '第6条③'],
    maker: ['製造者・販売者が責任を負うべき損害', '第6条⑪'], frozen: ['凍結による専用水道管の損害', '第6条⑨']
  };

  const rules = [
    // 1 請求期限（基本条項 第7節 第5条、p.66）
    R('claim-missing', 'claim', x => !x.acc || !x.claim, 'warn', '事故発生日と請求日を入力してください。', '', Y('基本条項 第7節 第5条', 66), {miss: true}),
    R('claim-before-accident', 'claim', x => x.claim < x.acc, 'warn', '請求日が事故発生日より前になっています。', '', Y('基本条項 第7節 第5条', 66), {miss: true}),
    R('claim-expired', 'claim', x => x.claim > x.lim, 'ng',
      '損害が発生した日の翌日から3年を過ぎており、保険金請求権は時効で消滅しています。',
      'ご事故（損害の発生）から3年を経過しているため、保険金をご請求いただける期間を過ぎています。', Y('基本条項 第7節 第5条', 66)),
    R('claim-ok', 'claim', always, 'ok', '損害が発生した日の翌日から3年以内の請求です。', '', Y('基本条項 第7節 第5条', 66)),

    // 2 保険期間（日付だけで判定：実務上の扱い）
    R('period-missing', 'period', x => !x.acc || !x.ps || !x.pe, 'warn', '保険始期日・保険満期日と事故発生日を入力してください。', '', Y('基本条項 第7節 第1条', 66), {miss: true}),
    R('period-outside', 'period', x => x.acc < x.ps || x.acc > x.pe, 'ng', '事故発生日が保険期間の外です。',
      'ご事故の発生日が、ご契約の保険期間の外となっています。',
      P('約款では保険期間の初日・末日の午後4時が境目（基本条項 第7節 第1条、p.66）。窓口では日付だけで判定する')),
    R('period-ok', 'period', always, 'ok', '保険期間中の事故です（日付で判定）。', '',
      P('約款では保険期間の初日・末日の午後4時が境目（基本条項 第7節 第1条、p.66）。窓口では日付だけで判定する')),

    // 3 保険料（基本条項 第2節 第1条・第5条、第7節 第1条(2)）
    R('premium-problem', 'premium', x => x.inp.premium === 'ng', 'warn',
      '初回保険料の受領前の事故、または第2回以降の保険料の未払いが続いている間の事故は、支払われないことがあります。払込状況を確認してください。',
      '保険料のお払込み状況', Y('基本条項 第2節 第1条・第5条、第7節 第1条(2)', 55)),
    R('premium-unknown', 'premium', x => x.inp.premium !== 'ok', 'warn', '保険料の払込みに問題がないかを確認してください。',
      '保険料のお払込み状況', Y('基本条項 第2節 第1条・第5条、第7節 第1条(2)', 55)),
    R('premium-ok', 'premium', always, 'ok', '保険料の払込みに問題はありません。', '', Y('基本条項 第2節 第1条・第5条', 55)),

    // 4 保険の対象
    R('object-contents-no-rider', 'object', x => x.obj === 'contents' && !x.inp.spContents, 'ng',
      '家財は、家財補償特約が付いている場合だけ保険の対象になります。この契約には家財補償特約がありません。',
      'ご契約に家財補償特約が付いていないため、家財は保険の対象となっていません。', Y('家財補償特約 第1条', 71)),
    R('object-contents', 'object', x => x.obj === 'contents', 'ok', '家財補償特約により、家財は保険の対象です。', '', Y('家財補償特約 第1条・第4条', 71)),
    R('object-building', 'object', always, 'ok', '保険証券記載の建物は保険の対象です（門・塀・物置などの付属物を含む）。', '', Y('住まい条項 第2条', 49)),

    // 5 支払わない場合（共通。住まい条項 第5条、p.50–51）
    R('exclude-intent', 'exclude', x => x.inp.intent === 'y', 'ng',
      '契約者・被保険者・その法定代理人・同居の親族の故意、重大な過失または法令違反による損害は支払われません。',
      'ご契約者様・被保険者様・ご同居のご親族などの故意、重大な過失または法令違反による損害は、お支払いの対象外となります。', Y('住まい条項 第5条①', 50)),
    R('exclude-quake-fire', 'exclude', x => x.c === 'fire' && x.quakeFire, 'ng',
      '地震・噴火・津波による火災の損害は支払われません。ただし建物が半焼以上（家財は全焼）なら、地震火災費用保険金（保険金額の5%、1敷地300万円まで）が支払われる場合があります。' + toQuake,
      '地震・噴火・津波を原因とする火災による損害は、火災保険では補償されません。なお、損害の程度によっては地震火災費用保険金をお支払いできる場合があります。' + custQuake,
      Y('住まい条項 第5条⑦、第7条(6)', 50)),
    R('exclude-quake', 'exclude', x => x.isQuake, 'ng', '地震・噴火・津波による損害は支払われません。' + toQuake,
      '地震・噴火・津波を原因とする損害は、火災保険では補償されません。' + custQuake, Y('住まい条項 第5条⑦', 50)),
    R('exclude-wear', 'exclude', x => x.c === 'wear', 'ng',
      '自然の消耗・劣化、さび・かび・腐敗、ねずみ食い・虫食い等による損害は、その事由が生じた部分について支払われません。',
      '経年劣化・さび・腐食・虫食い等によって生じた部分の損害は、お支払いの対象外となります。', Y('住まい条項 第5条⑫', 51)),
    R('exclude-wear-part', 'exclude', x => x.inp.wearPart === 'y', 'ng',
      '損害が、劣化・さび・虫食い等が生じた部分そのものの損害なので支払われません（その結果として他の部分に生じた損害は対象になりうる）。',
      '経年劣化・さび・腐食・虫食い等が生じた部分そのものの損害は、お支払いの対象外となります。', Y('住まい条項 第5条⑫', 51)),
    R('exclude-inflow', 'exclude', x => x.c === 'wind' && x.yn('qWindExt') === 'n', 'ng',
      '建物の外側（外壁・屋根・開口部等）が破損していない場合の、風・雨・雪等の吹き込み・浸み込み・漏入による損害は支払われません。',
      '建物の外側に破損がない場合、すき間からの雨や雪の吹き込み・浸み込みによる損害は、お支払いの対象外となります。', Y('住まい条項 第5条③', 50)),
    R('exclude-roof', 'exclude', x => x.obj === 'building' && x.c === 'wind' && x.yn('qRoofOnly') === 'y', 'ng',
      '屋根材・樋の浮き・ずれ・ゆがみ・ひび割れ等による、その部分の損害は支払われません（火災〜騒擾の事故による損害を除く）。',
      '屋根材や樋の浮き・ずれ・ゆがみなどによる、その部分の損害は、お支払いの対象外となります。', Y('住まい条項 第5条⑭', 51)),
    R('exclude-cosmetic', 'exclude', x => x.yn('qCosmetic') === 'y', 'ng',
      '機能の喪失・低下を伴わない、すり傷・へこみ・塗装のはがれ等の外観上の損傷は支払われません。',
      '機能に支障のない、すり傷や塗装のはがれなど外観上の損傷は、お支払いの対象外となります。', Y('住まい条項 第5条⑬', 51)),
    R('exclude-none', 'exclude', always, 'ok', '共通の「支払わない場合」に当たる事情はありません。', '', Y('住まい条項 第5条', 50)),

    // 6 補償区分（住まい条項 第1条(1)、p.48）
    R('coverage-na', 'coverage', x => !x.kind, 'na', 'この事故はどの補償区分にも当たりません。', '', Y('住まい条項 第1条(1)', 48)),
    R('coverage-on', 'coverage', x => x.covered, 'ok', x => `${x.objName}の「${KIND_NAME[x.kind]}」に○が付いています。`, '', Y('住まい条項 第1条(1)', 48)),
    R('coverage-off', 'coverage', always, 'ng', x => `${x.objName}の「${KIND_NAME[x.kind]}」に○が付いていません（補償されていません）。`,
      x => `ご契約の${x.objName}の補償に「${KIND_NAME[x.kind]}」が含まれていません。`, Y('住まい条項 第1条(1)', 48)),

    // 7 事故ごとの条件（住まい条項 第1条(3) ほか）
    R('fire-quake-unknown', 'criteria', x => x.c === 'fire' && x.yn('qQuakeFire') === '', 'warn',
      '地震・噴火・津波との関係が未確認です。地震後の火災は、消防の出火原因の調査結果を確認します。', '出火の原因（地震・噴火・津波との関係の有無）', Y('住まい条項 第5条⑦', 50)),
    R('fire-ok', 'criteria', x => x.c === 'fire', 'ok', '火災・落雷・破裂または爆発による損害です。', '', Y('住まい条項 第1条(3)①', 48)),
    R('wind-ok', 'criteria', x => x.c === 'wind' && x.yn('qWindExt') === 'y', 'ok', '風・雹・雪による建物の外側の破損があります（建物内部の損害も対象になりうる）。', '', Y('住まい条項 第1条(3)②', 48)),
    R('wind-unknown', 'criteria', x => x.c === 'wind' && x.yn('qWindExt') === '', 'warn', '建物の外側に風・雹・雪による破損があるかを確認してください（洪水・高潮は風災に含まれない）。',
      '建物の外側（屋根・外壁・窓など）に、風・雹・雪による破損があるかどうか', Y('住まい条項 第1条(3)②', 48)),
    R('flood-below', 'criteria', x => x.c === 'flood' && x.yn('qFlood') === 'none', 'ng',
      '床上浸水・地盤面から45cm超の浸水・再取得価額の30%以上の損害のいずれにも当たらず、水災の支払基準を満たしません。',
      '浸水の程度が、水災の補償のお支払い基準（床上浸水、地盤面から45cmを超える浸水、または損害が建物の再取得価額の30%以上）に達していません。', Y('住まい条項 第1条(3)③', 48)),
    R('flood-ok', 'criteria', x => x.c === 'flood' && !!x.yn('qFlood'), 'ok',
      x => '水災の支払基準を満たしています（' + ({floor:'床上浸水（居住用の床を超える浸水）', '45':'地盤面から45cm超の浸水', '30':'再取得価額の30%以上の損害'})[x.yn('qFlood')] + '）。', '', Y('住まい条項 第1条(3)③', 48)),
    R('flood-unknown', 'criteria', x => x.c === 'flood', 'warn', '浸水の高さ・損害の割合を確認してください。', '浸水の高さ、または損害の程度', Y('住まい条項 第1条(3)③', 48)),
    R('theft-not-reported', 'criteria', x => x.c === 'theft' && x.yn('qPolice') === 'n', 'warn',
      '盗難は遅滞なく警察に届け出る必要があります（届出がないと、保険会社が被った損害の額を差し引いて支払われます）。請求には警察の証明書が必要です。',
      '警察への被害届のご提出（保険金のご請求には、警察への届出と証明書が必要です）', Y('基本条項 第3節 第1条⑦・第2条、第4節 第1条(2)', 58)),
    R('theft-unknown', 'criteria', x => x.c === 'theft' && x.yn('qPolice') !== 'y', 'warn', '警察への被害届の提出状況を確認してください。', '警察への被害届のご提出状況', Y('基本条項 第3節 第1条⑦', 58)),
    R('theft-ok', 'criteria', x => x.c === 'theft', 'ok', '盗難による損害で、警察への届出も済んでいます。', '', Y('住まい条項 第1条(3)④', 48)),
    R('water-equipment-only', 'criteria', x => x.c === 'water' && x.yn('qWaterSelf') === 'y', 'ng',
      '給排水設備そのものに生じた損害は、水濡れの補償の対象外です（漏れた水で生じた床・壁・家財の損害が対象）。',
      '給排水設備そのものの修理費用は、水濡れの補償の対象外となります（漏れた水によって生じた床・壁・家財の損害が対象です）。', Y('住まい条項 第1条(3)⑤', 49)),
    R('water-ok', 'criteria', x => x.c === 'water' && x.yn('qWaterSelf') === 'n', 'ok', '給排水設備の事故（他の戸室の事故を含む）による水濡れの損害です。', '', Y('住まい条項 第1条(3)⑤', 49)),
    R('water-unknown', 'criteria', x => x.c === 'water', 'warn', '損害が給排水設備そのものか、漏れた水による周囲の損害かを確認してください。',
      '損害が給排水設備そのものか、漏れた水による床・壁・家財の損害か', Y('住まい条項 第1条(3)⑤', 49)),
    R('vehicle-own', 'criteria', x => x.c === 'vehicle' && x.yn('qOwnCar') === 'y', 'ng',
      '契約者・被保険者が運転する車両による衝突は対象外として扱います（約款に明文はなく、実務上の扱い）。',
      'ご契約者様・被保険者様ご自身が運転する車両による衝突は、お支払いの対象外となります。', P('約款に明文なし（作者の実務確認）')),
    R('vehicle-ok', 'criteria', x => x.c === 'vehicle' && x.yn('qOwnCar') === 'n', 'ok', '第三者の車両・航空機の衝突等による損害です。', '', Y('住まい条項 第1条(3)⑥', 49)),
    R('vehicle-unknown', 'criteria', x => x.c === 'vehicle', 'warn', '衝突した車両の運転者を確認してください。', '衝突した車両と、その運転者', P('約款に明文なし（作者の実務確認）')),
    R('impact-ok', 'criteria', x => x.c === 'impact', 'ok', '建物の外部からの物体の落下・飛来・衝突等による損害です（雨・雪・砂塵、土砂崩れ、風災、水災、車両は除く）。', '', Y('住まい条項 第1条(3)⑦', 49)),
    R('riot-own-strike', 'criteria', x => x.c === 'riot' && x.yn('qOwnStrike') === 'y', 'ng',
      '被保険者または被保険者側に属する者の労働争議に伴う暴力・破壊行為による損害は支払われません。',
      '被保険者様側の労働争議に伴う暴力行為・破壊行為による損害は、お支払いの対象外となります。', Y('住まい条項 第5条④', 50)),
    R('riot-ok', 'criteria', x => x.c === 'riot', 'ok', '騒擾・集団行動・労働争議に伴う暴力・破壊行為による損害です。', '', Y('住まい条項 第1条(3)⑧', 49)),

    // 8 破損等の追加条件（建物：住まい条項 第6条／家財：家財の破損等不担保特約・家財補償特約 第5条(3)）
    R('break-bldg-excluded', 'breakage', x => x.c === 'breakage' && x.obj === 'building' && !!BLDG_EXCLUDED[x.yn('qBldgExcl')], 'ng',
      x => `破損等の事故のうち「${BLDG_EXCLUDED[x.yn('qBldgExcl')][0]}」による損害は支払われません。`,
      x => `${BLDG_EXCLUDED[x.yn('qBldgExcl')][0]}による損害は、破損等の補償の対象外となります。`,
      Y('住まい条項 第6条', 51)),
    R('break-bldg-unknown', 'breakage', x => x.c === 'breakage' && x.obj === 'building' && x.yn('qBldgExcl') === '', 'warn',
      '電気的・機械的事故、土地の沈下、作業上の過失、メーカーの責任、水道管の凍結などに当たらないかを確認してください。',
      '損害の原因（電気的・機械的な故障、地盤の沈下、修理作業の過失などではないか）', Y('住まい条項 第6条', 51)),
    R('break-bldg-ok', 'breakage', x => x.c === 'breakage' && x.obj === 'building', 'ok', '破損等だけにかかる「支払わない場合」には当たりません。', '', Y('住まい条項 第6条', 51)),
    R('break-contents-rider', 'breakage', x => x.c === 'breakage' && x.obj === 'contents' && x.inp.spNoBreakC, 'ng',
      '家財の破損等不担保特約が付いているため、家財の破損等の事故による損害は支払われません。',
      'ご契約に、家財の破損等を補償しない特約が付いているため、お支払いの対象外となります。', Y('家財の破損等不担保特約', 89)),
    R('break-contents-lost', 'breakage', x => x.c === 'breakage' && x.obj === 'contents' && x.yn('qLost') === 'y', 'ng',
      '保険の対象の置き忘れ・紛失による損害は、破損等の補償の対象外です。',
      '置き忘れや紛失による損害は、破損等の補償の対象外となります。', Y('住まい条項 第6条⑤', 52)),
    R('break-contents-tv', 'breakage', x => x.c === 'breakage' && x.obj === 'contents' && x.yn('qItem') === 'tv', 'ng',
      'テレビ・デスクトップパソコン・ディスプレイ等は、破損等の事故では家財補償特約の対象外です（2025年10月1日以降始期の約款から。2025年9月30日以前始期なら対象）。',
      'テレビやデスクトップパソコンなどの画像表示装置の損害は、破損等の事故では補償の対象外となります。',
      Y('家財補償特約 第5条(3)⑥', 73), {versions: ['2025-10', '2026-10']}),
    R('break-contents-tv-old', 'breakage', x => x.c === 'breakage' && x.obj === 'contents' && x.yn('qItem') === 'tv', 'ok',
      'この版の約款では、テレビ・デスクトップパソコン・ディスプレイ等は破損等の対象外品目に入っていません（2025年10月1日以降始期の約款からは対象外）。', '',
      Y('家財補償特約 第5条(3)（この版は①〜⑤のみ）', 73), {versions: ['2024-10']}),
    R('break-contents-item', 'breakage', x => x.c === 'breakage' && x.obj === 'contents' && !!ITEM_EXCLUDED[x.yn('qItem')], 'ng',
      x => `${ITEM_EXCLUDED[x.yn('qItem')]}は、破損等の事故では家財補償特約の対象外です。`,
      x => `${ITEM_EXCLUDED[x.yn('qItem')].slice(1)}の損害は、破損等の事故では補償の対象外となります。`, Y('家財補償特約 第5条(3)', 73)),
    R('break-contents-unknown', 'breakage', x => x.c === 'breakage' && x.obj === 'contents' && (x.yn('qItem') === '' || x.yn('qLost') === ''), 'warn',
      '壊れた物の種類と、置き忘れ・紛失ではないかを確認してください。', '損害を受けた物の種類と、損害の状況', Y('家財補償特約 第5条(3)、住まい条項 第6条⑤', 73)),
    R('break-contents-ok', 'breakage', x => x.c === 'breakage' && x.obj === 'contents', 'ok', '破損等で対象外になる家財・事情には当たりません。', '', Y('家財補償特約 第5条(3)', 73)),

    // 9 支払額の算定
    R('amount-none', 'amount', x => x.isQuake || !x.kind, 'na', '支払額は算定しません。', '', Y('住まい条項 第7条', 52)),
    R('amount-missing', 'amount', x => x.loss <= 0, 'warn', x => `${x.objName}の損害額を入力してください。`, '', Y('住まい条項 第7条・第8条', 52), {miss: true}),
    R('amount-total-loss', 'amount', x => x.obj === 'building' && x.inp.spTotalLoss && x.rcv > 0 && x.loss >= x.rcv * 0.8, 'ok',
      '建物の損害額が再取得価額の80%以上の全損のため、全損時の保険金支払いに関する特約により、保険金額をそのまま支払います（免責金額は差し引かない）。', '',
      Y('全損時の保険金支払いに関する特約 第1条・第3条', 101),
      {pay: x => ({pay: x.sum || x.loss, calc: `全損（損害額 ${x.man(x.loss)} ≧ 再取得価額 ${x.man(x.rcv)} × 80%）のため保険金額 ${x.man(x.sum)}`})}),
    R('amount-below-deductible', 'amount', x => x.loss <= x.ded, 'ng',
      x => `${x.objName}の損害額 ${x.man(x.loss)} が免責金額 ${x.man(x.ded)} 以下のため、支払額は0円です。` + (x.dedNote ? `（${x.dedNote}）` : ''),
      '損害額がご契約の免責金額（自己負担額）以下となるため、お支払いする保険金はございません。', Y('住まい条項 第7条(1)', 52), {pay: () => ({pay: 0})}),
    R('amount-ok', 'amount', always, 'ok', x => `損害額から免責金額を差し引いた額を、${x.capLabel}を上限に支払います。`, '',
      Y('住まい条項 第7条(1)・第8条', 52), {pay: x => {
        let pay = x.loss - x.ded, calc = `${x.objName}の損害額 ${x.man(x.loss)} − 免責金額 ${x.man(x.ded)}` + (x.dedNote ? `（${x.dedNote}）` : '');
        if (x.cap > 0 && pay > x.cap) { pay = x.cap; calc += `（${x.capLabel} ${x.man(x.cap)} が上限）`; }
        return {pay, calc};
      }}),

    // 10 支払いの条件（建物の復旧に関する特約。建物の契約に自動セット）
    R('condition-restore', 'condition', x => x.obj === 'building' && !!x.kind && !x.isQuake, 'info',
      '建物の損害は、損害が生じた日の翌日から3年以内に修理・再築（復旧）した後のお支払いになります（復旧の確約を保険会社が承認した場合や、全損時特約による全損などは例外）。',
      '', Y('建物の復旧に関する特約 第3条（手引き p.13：建物の契約に自動セット）', 101))
  ];

  // 判定の材料（東京海上版の入力の形）。opts.obj: 'building' | 'contents'
  function context(input, sub, data, version, opts) {
    const inp = input, S = sub || {}, obj = opts.obj || 'building';
    const c = inp.cause, kind = KIND[c] || null;
    const acc = data.date(inp.accDate), claim = data.date(inp.claimDate);
    const ps = data.date(inp.pStart), pe = data.date(inp.pEnd);
    let lim = null; if (acc) { lim = new Date(acc); lim.setFullYear(lim.getFullYear() + 3); }
    const quakeFire = c === 'fire' && S.qQuakeFire === 'y';
    const yn = id => S[id] || '';
    const covKey = (obj === 'building' ? 'covB_' : 'covC_') + kind;
    const lossB = data.num(inp.lossB), lossC = data.num(inp.lossC), ded = data.num(inp.deduct);
    // 免責金額：建物と家財の両方に損害があるときは、建物で使った残りを家財に（家財補償特約 第6条(1)）
    let dedObj = ded, dedNote = '';
    if (obj === 'contents' && inp.object === 'both') { dedObj = Math.max(0, ded - lossB); dedNote = `建物の損害額 ${data.man(lossB)} を差し引いた残りの免責金額`; }
    // 支払いの上限
    let cap, capLabel;
    if (obj === 'building') { cap = data.num(inp.sumB); capLabel = '建物の保険金額'; }
    else if (c === 'theft' && yn('qStolen') === 'cash') { cap = 30; capLabel = '生活用の通貨等の支払限度額（家財補償特約 第6条(2)）'; }
    else if (c === 'theft' && yn('qStolen') === 'deposit') { cap = 500; capLabel = '生活用の預貯金証書の支払限度額（家財補償特約 第6条(2)）'; }
    else if (kind === 'break') { cap = data.num(inp.brkLimC); capLabel = '家財の破損等支払限度額'; }
    else { cap = data.num(inp.sumC); capLabel = '家財の保険金額'; }
    return {
      inp, S, obj, c, kind, acc, claim, ps, pe, lim, quakeFire, yn,
      isQuake: c === 'quake' || quakeFire,
      objName: obj === 'building' ? '建物' : '家財',
      covered: !!inp[covKey],
      loss: obj === 'building' ? lossB : lossC, lossB, lossC,
      ded: dedObj, dedNote, cap, capLabel,
      sum: obj === 'building' ? data.num(inp.sumB) : data.num(inp.sumC),
      rcv: data.num(inp.rcvB),
      man: data.man, version
    };
  }

  const ruleset = {id: 'tm-2026-10', name: '東京海上日動 住まいの保険 2026年10月1日以降始期の約款', edition: '2026年10月版',
    source: 'https://tcon.tokiomarine-nichido.co.jp/tcon/cgi-bin/openContents.cgi?catalogId=D15435205',
    stages, rules, context, KIND, KIND_NAME};
  if (typeof module !== 'undefined' && module.exports) module.exports = ruleset;
  ((root.FJ = root.FJ || {}).rules = root.FJ.rules || {})['tm-2026-10'] = ruleset;
})(typeof window !== 'undefined' ? window : globalThis);
