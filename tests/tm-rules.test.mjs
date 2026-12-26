// 東京海上 2026年10月版のルール集を、エンジンで直接動かして確かめる（建物・家財ごと）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const data = require('../js/app-data.js');
const tm = require('../js/rules/tm-2026-10.js');
const versions = require('../js/versions.js');

const BASE = {pStart:'2026-10-01', pEnd:'2031-10-01', sumB:2000, rcvB:2000, sumC:500, brkLimC:30, deduct:5,
  covB_fire:true, covB_wind:true, covB_flood:true, covB_theft:true, covB_break:true,
  covC_fire:true, covC_wind:true, covC_flood:true, covC_theft:true, covC_break:true,
  spContents:true, spNoBreakC:false, spTotalLoss:true, premium:'ok', intent:'n', wearPart:'n',
  accDate:'2026-11-10', claimDate:'2026-12-20'};
const run = (obj, v = {}, sub = {}) => {
  const input = Object.assign({}, BASE, v);
  return engine.run(tm, input, sub, data, versions.selectVersion(input.pStart), {obj});
};
const check = (r, stage) => r.checks.find(k => k.stage === stage);

test('TV（2025年9月始期）: 家財の破損等で有責', () => {
  const r = run('contents', {pStart:'2025-09-01', pEnd:'2030-09-01', object:'contents', cause:'breakage', lossC:12}, {qCosmetic:'n', qItem:'tv', qLost:'n'});
  assert.equal(r.version.id, '2024-10');
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 7);
});

test('TV（2025年10月始期）: 家財補償特約 第5条(3)⑥で無責', () => {
  const r = run('contents', {pStart:'2025-10-01', pEnd:'2030-10-01', object:'contents', cause:'breakage', lossC:12}, {qCosmetic:'n', qItem:'tv', qLost:'n'});
  assert.equal(r.verdict, 'ng');
  assert.equal(check(r, 'breakage').basis.ref, '家財補償特約 第5条(3)⑥');
  assert.equal(check(r, 'breakage').basis.page, 73);
});

test('スマートフォン: どの版でも無責', () => {
  for (const pStart of ['2024-10-01', '2026-10-01']) {
    const r = run('contents', {pStart, object:'contents', cause:'breakage', lossC:10}, {qCosmetic:'n', qItem:'mobile', qLost:'n'});
    assert.equal(r.verdict, 'ng', pStart);
  }
});

test('家財の破損等不担保特約あり: 無責', () => {
  const r = run('contents', {object:'contents', cause:'breakage', lossC:10, spNoBreakC:true}, {qCosmetic:'n', qItem:'other', qLost:'n'});
  assert.equal(r.verdict, 'ng');
  assert.equal(check(r, 'breakage').basis.ref, '家財の破損等不担保特約');
});

test('自分の車の衝突: 故意でなければ有責', () => {
  const r = run('building', {object:'building', cause:'vehicle', lossB:50}, {});
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 45);
  const r2 = run('building', {object:'building', cause:'vehicle', lossB:50, intent:'y'}, {});
  assert.equal(r2.verdict, 'ng');
});

test('外側の破損なしの吹き込み: 住まい条項 第5条③で無責', () => {
  const r = run('building', {object:'building', cause:'wind', lossB:30}, {qWindExt:'n', qRoofOnly:'n'});
  assert.equal(r.verdict, 'ng');
  assert.equal(check(r, 'exclude').basis.ref, '住まい条項 第5条③');
});

test('家財補償特約なしで家財の損害: 無責', () => {
  const r = run('contents', {object:'contents', cause:'fire', lossC:50, spContents:false}, {qQuakeFire:'n'});
  assert.equal(r.verdict, 'ng');
  assert.equal(check(r, 'object').basis.ref, '家財補償特約 第1条');
});

test('建物の全損（再取得価額の85%）: 保険金額をそのまま支払う', () => {
  const r = run('building', {object:'building', cause:'fire', lossB:1700}, {qQuakeFire:'n'});
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 2000);
  assert.equal(check(r, 'condition').s, 'info');
});

test('建物の有責: 「支払いの条件」に修理後のお支払いが出る', () => {
  const r = run('building', {object:'building', cause:'wind', lossB:45}, {qWindExt:'y', qRoofOnly:'n'});
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 40);
  assert.match(check(r, 'condition').d, /修理・再築/);
});

test('両方の損害: 家財の免責金額は建物で使った残り', () => {
  const v = {object:'both', cause:'wind', lossB:3, lossC:10};
  const b = run('building', v, {qWindExt:'y', qRoofOnly:'n'});
  const c = run('contents', v, {qWindExt:'y'});
  assert.equal(b.verdict, 'ng');      // 3万円 ≦ 免責5万円
  assert.equal(c.pay, 8);             // 免責の残り 5−3=2 → 10−2
});

test('盗難の現金: 30万円が上限', () => {
  const r = run('contents', {object:'contents', cause:'theft', lossC:50}, {qPolice:'y', qStolen:'cash'});
  assert.equal(r.verdict, 'ok');
  assert.equal(r.pay, 30);
});

test('地震が原因の火災: 無責、地震火災費用保険金の案内', () => {
  const r = run('building', {object:'building', cause:'fire', lossB:500}, {qQuakeFire:'y'});
  assert.equal(r.verdict, 'ng');
  assert.match(check(r, 'exclude').d, /地震火災費用保険金/);
});

test('保険期間は日付だけで判定（満期日当日は対象）、根拠は実務上の扱い', () => {
  const r = run('building', {object:'building', cause:'wind', lossB:45, pEnd:'2026-11-10'}, {qWindExt:'y', qRoofOnly:'n'});
  assert.equal(check(r, 'period').s, 'ok');
  assert.equal(check(r, 'period').basis.type, '実務');
});

test('ルール集の形: すべてのルールに根拠（約款なら条番号とページ）がある', () => {
  for (const rl of tm.rules) {
    assert.ok(['約款', '実務'].includes(rl.basis.type), rl.id);
    assert.ok(rl.basis.ref, rl.id);
    if (rl.basis.type === '約款') assert.ok(rl.basis.page > 0, rl.id);
    if (rl.s === 'ng') assert.ok(rl.c, `${rl.id}: お客様向けの理由がない`);
  }
});
