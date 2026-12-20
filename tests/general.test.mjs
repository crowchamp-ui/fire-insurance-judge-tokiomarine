// 一般ルール集（前身 fire-insurance-judge の判定）をエンジンで直接動かすテスト
// エンジンが壊れていないことを、前身の受入基準で確かめる（画面では使わない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const data = require('../js/app-data.js');
const general = require('../js/rules/general.js');

// 前身の事例と共通の契約内容
const BASE = {pStart:'2025-04-01',pEnd:'2030-04-01',tBuilding:true,tContents:true,cWind:true,cFlood:false,cWater:true,cImpact:true,cRiot:true,cTheft:true,cBreak:false,
  sumIns:2000,deduct:5,windMode:'deduct',exIntent:false,exWear:false,exWar:false, claimDate:'2026-11-05'};
const SAMPLES = {
  typhoon: {v:{accDate:'2026-09-20',object:'building',cause:'wind',loss:45}, s:{qWindExt:'y'}},
  leak:    {v:{accDate:'2026-10-02',object:'building',cause:'wind',loss:30,exWear:true}, s:{qWindExt:'n'}},
  flood:   {v:{accDate:'2026-07-10',object:'building',cause:'flood',loss:80,cFlood:true}, s:{qFlood:'none'}},
  tv:      {v:{accDate:'2026-10-15',object:'contents',cause:'breakage',loss:12,cBreak:true}, s:{qCosmetic:'n'}},
  theft:   {v:{accDate:'2026-10-28',object:'contents',cause:'theft',loss:25}, s:{qPolice:''}},
  quake:   {v:{accDate:'2026-08-03',object:'building',cause:'quake',loss:120}, s:{}}
};
const run = (key, o = {}, so = {}) => engine.run(general, Object.assign({}, BASE, SAMPLES[key].v, o), Object.assign({}, SAMPLES[key].s, so), data, null);
const status = (r, t) => r.checks.find(c => c.t === t)?.s;

test('一般ルール: 台風 → 有責 40万円', () => { const r = run('typhoon'); assert.equal(r.verdict, 'ok'); assert.equal(r.pay, 40); });
test('一般ルール: 古い屋根の雨漏り → 無責（免責事由・支払基準）', () => { const r = run('leak'); assert.equal(r.verdict, 'ng'); assert.equal(status(r, '免責事由'), 'ng'); assert.equal(status(r, '支払基準'), 'ng'); });
test('一般ルール: 床下浸水 → 無責', () => { const r = run('flood'); assert.equal(r.verdict, 'ng'); assert.equal(status(r, '支払基準'), 'ng'); });
test('一般ルール: テレビ → 有責 7万円', () => { const r = run('tv'); assert.equal(r.verdict, 'ok'); assert.equal(r.pay, 7); });
test('一般ルール: 空き巣 → 要確認', () => { assert.equal(run('theft').verdict, 'warn'); });
test('一般ルール: 地震 → 無責、支払額なし', () => { const r = run('quake'); assert.equal(r.verdict, 'ng'); assert.equal(status(r, '補償範囲'), 'ng'); assert.equal(r.pay, null); });
test('一般ルール: 地震が原因の火災 → 無責', () => { const r = run('typhoon', {cause:'fire'}, {qQuakeFire:'y'}); assert.equal(r.verdict, 'ng'); assert.match(r.checks.find(c => c.t === '補償範囲').d, /地震火災費用保険金/); });
test('一般ルール: 保険期間の外 → 無責', () => { const r = run('typhoon', {accDate:'2024-12-01'}); assert.equal(r.verdict, 'ng'); assert.equal(status(r, '保険期間'), 'ng'); });
