// 判定の入口（js/judge.js）のテスト：受入基準（docs/spec.md の 9.）、説明文、利用ログ、版の選択
// 実行方法: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FJ = require('../js/judge.js');
const { judge, explain, BASE, SAMPLES, makeLogEntry, correction, summarize, toCSV, LOG_COLUMNS, versions, basisText } = FJ;

// 請求日を固定して、いつ実行しても同じ結果になるようにする
const CLAIM_DATE = '2026-12-20';

function sampleInput(name, override = {}, subOverride = {}) {
  const sm = SAMPLES.find(s => s.name === name);
  assert.ok(sm, `事例「${name}」が見つかりません`);
  return { input: Object.assign({}, BASE, { claimDate: CLAIM_DATE }, sm.v, override), sub: Object.assign({}, sm.s, subOverride) };
}
const runSample = (name, o, so) => { const { input, sub } = sampleInput(name, o, so); return judge(input, sub); };
const explainSample = (name, o, so) => { const { input, sub } = sampleInput(name, o, so); return explain(input, sub); };
const findCheck = (r, pred) => r.checks.find(pred);

// ---- 受入基準（spec.md 9.） ----

test('受入基準: テレビ（2025年9月始期）→ 有責', () => {
  const r = runSample('テレビを倒した（2025年9月始期）');
  assert.equal(r.version.id, '2024-10');
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 7);
});

test('受入基準: テレビ（2025年10月始期）→ 無責（家財補償特約 第5条(3)⑥）', () => {
  const r = runSample('テレビを倒した（2025年10月始期）');
  assert.equal(r.version.id, '2025-10');
  assert.equal(r.verdict, 'ng');
  const k = findCheck(r, k => k.s === 'ng');
  assert.equal(k.basis.ref, '家財補償特約 第5条(3)⑥');
  assert.match(k.d, /2025年9月30日以前始期なら対象/);
});

test('受入基準: スマートフォン → どの版でも無責', () => {
  for (const pStart of ['2024-10-01', '2026-10-01']) {
    assert.equal(runSample('スマホを落とした', { pStart, pEnd: '2030-01-01' }).verdict, 'ng', pStart);
  }
});

test('受入基準: 家財の破損等不担保特約あり → 無責', () => {
  const r = runSample('スマホを落とした', { spNoBreakC: true }, { qItem: 'other' });
  assert.equal(r.verdict, 'ng');
  assert.equal(findCheck(r, k => k.s === 'ng').basis.ref, '家財の破損等不担保特約');
});

test('受入基準: 自分の車の衝突（過失）→ 有責（過失で損壊させても、故意でなければ補償）', () => {
  const r = runSample('自分の車で車庫に衝突（過失）');
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 45);
  assert.equal(findCheck(r, k => k.stage === 'criteria').basis.ref, '住まい条項 第1条(3)⑥');
});

test('受入基準: 故意・重大な過失・法令違反 → 無責（住まい条項 第5条①）', () => {
  const r = runSample('自分の車で車庫に衝突（過失）', { intent: 'y' });
  assert.equal(r.verdict, 'ng');
  assert.equal(findCheck(r, k => k.s === 'ng').basis.ref, '住まい条項 第5条①');
});

test('過失の扱い: 故意等がなければ、「支払わない場合（共通）」に過失でも対象と示す', () => {
  const r = runSample('火事で全焼');
  assert.match(findCheck(r, k => k.stage === 'exclude').d, /うっかりした過失/);
});

test('受入基準: 外側の破損なしの吹き込み → 無責（住まい条項 第5条③）', () => {
  const r = runSample('すき間からの雨の吹き込み');
  assert.equal(r.verdict, 'ng');
  assert.equal(findCheck(r, k => k.s === 'ng').basis.ref, '住まい条項 第5条③');
});

test('受入基準: 家財補償特約なしで家財の損害 → 無責', () => {
  const r = runSample('空き巣に現金を盗まれた', { spContents: false });
  assert.equal(r.verdict, 'ng');
});

test('受入基準: 建物の全損（全損時特約あり）→ 有責、支払見込額＝保険金額', () => {
  const r = runSample('火事で全焼');
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 2000);
});

test('受入基準: 建物の有責では「支払いの条件」に修理後のお支払いが出る', () => {
  const r = runSample('火事で全焼');
  assert.match(findCheck(r, k => k.stage === 'condition').d, /修理・再築/);
});

test('受入基準: 2024年9月30日以前始期 → 要確認（未対応の版）', () => {
  const r = runSample('すき間からの雨の吹き込み', { pStart: '2024-09-30' }, { qWindExt: 'y' });
  assert.equal(r.version, null);
  assert.equal(r.checks[0].t, '約款の版');
  assert.equal(r.verdict, 'warn');
});

test('受入基準: すべての判定理由に根拠がある（約款の条番号・ページ、または実務上の扱い）', () => {
  for (const sm of SAMPLES) {
    const r = runSample(sm.name);
    for (const k of r.checks) {
      assert.ok(basisText(k.basis, r.ruleset), `${sm.name}／${k.t}: 根拠がない`);
    }
  }
});

test('建物と家財の両方: 免責金額は建物で使った残りを家財に回す', () => {
  const r = runSample('台風で屋根と家具が被害');
  assert.equal(r.verdict, 'ok');
  assert.equal(r.parts.length, 2);
  assert.equal(r.parts[0].pay, 40);   // 建物 45 − 5
  assert.equal(r.parts[1].pay, 10);   // 家財 10 −（5 − 45 → 0）
  assert.equal(r.pay, 50);
  // 共通の段階（請求期限など）は1回だけ表示し、対象ごとの段階には名前が付く
  assert.equal(r.checks.filter(k => k.t === '請求期限').length, 1);
  assert.ok(r.checks.some(k => k.t === '家財：補償区分'));
});

test('建物と家財の両方: 建物が免責金額以下なら、残りの免責金額で家財を計算', () => {
  const r = runSample('台風で屋根と家具が被害', { lossB: 3 });
  assert.equal(r.parts[0].verdict, 'ng');
  assert.equal(r.parts[1].pay, 8);
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 8);
});

test('盗難の現金: 30万円が上限', () => {
  assert.equal(runSample('空き巣に現金を盗まれた').pay, 30);
});

// ---- お客様向けの説明文 ----

test('説明文（有責）: 「お支払い対象となる見込み」と補償区分が入り、金額は入らない', () => {
  const ex = explainSample('台風で屋根と家具が被害');
  assert.match(ex.text, /お支払い対象となる見込みです/);
  assert.match(ex.text, /「風災」の補償/);
  assert.match(ex.text, /建物と家財の損害/);
  assert.doesNotMatch(ex.text, /万円/);
});

test('説明文（無責）: 不適合になった理由が入る', () => {
  const ex = explainSample('テレビを倒した（2025年10月始期）');
  assert.match(ex.text, /お支払い対象とならない見込みです/);
  assert.match(ex.text, /テレビ/);
});

test('説明文（要確認）: 確認が必要な点が入る', () => {
  const ex = explainSample('空き巣に現金を盗まれた', {}, { qPolice: '' });
  assert.match(ex.text, /確認したうえで/);
  assert.match(ex.text, /警察への被害届/);
});

test('説明文: 入力が不足しているときは作らない', () => {
  assert.equal(explainSample('火事で全焼', { accDate: '' }).missing, true);
  assert.equal(explainSample('火事で全焼', { lossB: 0 }).missing, true);
});

// ---- 約款の版 ----

test('版の選択: 始期日の境目で正しい版を選ぶ', () => {
  assert.equal(versions.selectVersion('2026-10-01').id, '2026-10');
  assert.equal(versions.selectVersion('2026-09-30').id, '2025-10');
  assert.equal(versions.selectVersion('2025-10-01').id, '2025-10');
  assert.equal(versions.selectVersion('2025-09-30').id, '2024-10');
  assert.equal(versions.selectVersion('2024-10-01').id, '2024-10');
  assert.equal(versions.selectVersion('2024-09-30'), null);
  assert.equal(versions.selectVersion(''), null);
});

test('版の選択: 2024年10月版と2025年10月版には注記がある', () => {
  assert.match(versions.selectVersion('2025-01-01').note, /1事故目/);
  assert.ok(versions.selectVersion('2026-01-01').note);
  assert.ok(!versions.selectVersion('2026-10-01').note);
});

// ---- 利用ログ ----

const NOW = new Date(2026, 11, 20, 14, 30); // 2026-12-20 14:30（ローカル時刻）
function logOf(name, final = '', o = {}, so = {}) {
  const { input, sub } = sampleInput(name, o, so);
  return Object.assign(makeLogEntry(input, judge(input, sub), NOW), { final });
}

test('記録1行: 決めた項目だけが入り、個人情報の欄がない', () => {
  const e = logOf('台風で屋根と家具が被害');
  assert.deepEqual(Object.keys(e).sort(), ['accDate', 'cause', 'final', 'id', 'object', 'pay', 'recordedAt', 'verdict', 'version'].sort());
  assert.equal(e.recordedAt, '2026-12-20 14:30');
  assert.equal(e.object, '建物・家財');
  assert.equal(e.verdict, '有責');
  assert.equal(e.pay, 50);
});

test('案内の訂正: 有責↔無責の食い違いだけ「あり」、要確認は「対象外」', () => {
  assert.equal(correction(logOf('火事で全焼', '無責')), 'あり');
  assert.equal(correction(logOf('すき間からの雨の吹き込み', '有責')), 'あり');
  assert.equal(correction(logOf('火事で全焼', '有責')), 'なし');
  assert.equal(correction(logOf('空き巣に現金を盗まれた', '無責', {}, { qPolice: '' })), '対象外');
  assert.equal(correction(logOf('火事で全焼', '')), '未入力');
});

test('集計と CSV', () => {
  const es = [logOf('火事で全焼', '無責'), logOf('すき間からの雨の吹き込み', '無責'), logOf('スマホを落とした', '')];
  assert.deepEqual(summarize(es), { total: 3, withFinal: 2, corrections: 1 });
  const csv = toCSV(es);
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(lines[0], LOG_COLUMNS.join(','));
  assert.equal(lines.length, 4);
});

// ---- 2024年10月版（wbs 3） ----

test('2024年10月版: 根拠の表示に「2024年10月版」とページが付く', () => {
  const r = runSample('テレビを倒した（2025年9月始期）');
  assert.equal(r.ruleset.id, 'tm-2024-10');
  const k = findCheck(r, k => k.stage === 'breakage');
  assert.match(basisText(k.basis, r.ruleset), /2024年10月版 p\.73/);
});

test('版の違い: テレビは、ほかの版の結論（無責／有責）を添える', () => {
  const old = runSample('テレビを倒した（2025年9月始期）');
  assert.ok(old.alternatives.some(a => a.version.id === '2026-10' && a.verdict === 'ng'));
  const neu = runSample('テレビを倒した（2025年10月始期）');
  assert.ok(neu.alternatives.some(a => a.version.id === '2024-10' && a.verdict === 'ok'));
});

test('版の違い: 版で結論が変わらない事故では、ほかの版の結論を添えない', () => {
  assert.equal(runSample('スマホを落とした').alternatives.length, 0);
  assert.equal(runSample('火事で全焼').alternatives.length, 0);
});

// ---- 説明文の根拠と利用ログの版（wbs 4） ----

test('説明文: 不適合の理由に約款の条文名を添える', () => {
  const ex = explainSample('すき間からの雨の吹き込み');
  assert.match(ex.text, /（ご契約の約款：住まい条項 第5条③）/);
  assert.doesNotMatch(ex.text, /p\.\d+/);
});

test('説明文: 確認が必要な点には条文名を付けない', () => {
  const ex = explainSample('空き巣に現金を盗まれた', {}, { qPolice: '' });
  assert.match(ex.text, /警察への被害届/);
  assert.doesNotMatch(ex.text, /ご契約の約款：/);
});

test('説明文: 有責では補償区分の条文名と、建物は修理後のお支払いを入れる', () => {
  const ex = explainSample('台風で屋根と家具が被害');
  assert.match(ex.text, /（ご契約の約款：住まい条項 第1条\(1\)）/);
  assert.match(ex.text, /修理・再築（復旧）を行っていただいた後のお支払い/);
  const ex2 = explainSample('空き巣に現金を盗まれた');   // 家財だけ
  assert.doesNotMatch(ex2.text, /修理・再築/);
});

test('利用ログ: 約款の版を記録し、CSV に「約款の版」の列が入る', () => {
  const e = logOf('テレビを倒した（2025年9月始期）');
  assert.equal(e.version, '2024-10');
  const lines = toCSV([e]).slice(1).trimEnd().split('\r\n');
  assert.equal(lines[0].split(',')[1], '約款の版');
  assert.equal(lines[1].split(',')[1], '2024年10月版');
});
