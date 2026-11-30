// store.js 的純邏輯測試（不用開 App）：node tools/store-test.js
// 重點是「換電腦」：同一個專案在兩台電腦路徑不同、兩邊都改過，合併後要對、而且合併順序不影響結果。
const assert = require('assert');
const s = require('../store');

const H1 = 'C:/Users/user', H2 = 'D:/Home/james';
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok  ' + name); };

t('normRemote 統一 https／ssh 寫法', () => {
  assert.strictEqual(s.normRemote('https://github.com/James/Clock.git'), 'github.com/james/clock');
  assert.strictEqual(s.normRemote('git@github.com:James/Clock.git'), 'github.com/james/clock');
  assert.strictEqual(s.normRemote('ssh://git@github.com/James/Clock'), 'github.com/james/clock');
});

t('子資料夾算同一個專案', () => {
  const d = s.normalize({});
  const p = s.touch(d, H1 + '/ClockApp', { home: H1 });
  assert.strictEqual(s.findByPath(d, H1 + '/ClockApp/src/x', { home: H1 }), p);
});

t('另一台電腦：用 git remote 認出同一個專案並記下新路徑', () => {
  const d = s.normalize({});
  const p = s.touch(d, H1 + '/ClockApp', { home: H1, remote: 'https://github.com/j/Clock.git' });
  const q = s.touch(d, 'E:/work/clock', { home: H2, remote: 'git@github.com:j/Clock.git' });
  assert.strictEqual(q, p);
  assert.strictEqual(d.projects.length, 1);
  assert.ok(p.paths.length === 2 && s.normPath(p.path) === s.normPath('E:/work/clock'));
});

t('另一台電腦：沒有 remote 時用「家目錄底下的相對路徑」認', () => {
  const d = s.normalize({});
  const p = s.touch(d, H1 + '/ProjectNotes', { home: H1 });
  assert.strictEqual(s.touch(d, H2 + '/ProjectNotes', { home: H2 }), p);
  assert.strictEqual(d.projects.length, 1);
  assert.notStrictEqual(s.touch(d, H2 + '/Other', { home: H2 }), p);
});

t('合併：各自新增的專案都留下，同一個專案取比較新的內容、完成紀錄取聯集', () => {
  const a = s.normalize({ projects: [
    { id: 'a1', path: H1 + '/ClockApp', remote: 'github.com/j/clock', progress: '舊進度', next: 'A', updatedAt: '2026-01-01T00:00:00Z', history: [{ at: '2025-12-01T00:00:00Z', text: '做完 X' }] },
    { id: 'a2', path: H1 + '/OnlyA' },
  ] });
  const b = s.normalize({ projects: [
    { id: 'b1', path: 'E:/clock', remote: 'github.com/j/clock', progress: '新進度', next: 'B', updatedAt: '2026-02-01T00:00:00Z', history: [{ at: '2026-01-15T00:00:00Z', text: '做完 Y' }] },
    { id: 'b2', path: 'E:/OnlyB' },
  ] });
  const m = s.merge(a, b);
  assert.strictEqual(m.projects.length, 3);
  const c = m.projects.find((p) => p.remote === 'github.com/j/clock');
  assert.strictEqual(c.progress, '新進度');
  assert.deepStrictEqual(c.history.map((h) => h.text), ['做完 Y', '做完 X']);
  assert.strictEqual(c.paths.length, 2);
  assert.strictEqual(s.canon(s.merge(a, b)), s.canon(s.merge(b, a)), '合併順序不能影響結果');
  assert.strictEqual(s.canon(s.merge(m, m)), s.canon(m), '合併自己不能改變內容');
  assert.strictEqual(s.canon(s.merge(m, a)), s.canon(m), '舊版本合進來不能蓋掉新內容');
});

t('合併：刪除會同步；刪除後在另一台改過則保留', () => {
  const base = s.normalize({ projects: [{ id: 'x', path: H1 + '/X', updatedAt: '2026-01-01T00:00:00Z' }] });
  const a = JSON.parse(JSON.stringify(base));
  s.remove(a, 'x');
  assert.strictEqual(s.merge(a, base).projects.length, 0);
  assert.strictEqual(s.merge(base, a).projects.length, 0);
  const b = JSON.parse(JSON.stringify(base));
  b.projects[0].updatedAt = '2999-01-01T00:00:00Z';
  assert.strictEqual(s.merge(a, b).projects.length, 1);
});

t('update 只有內容真的變了才更新 updatedAt', () => {
  const d = s.normalize({ projects: [{ id: 'x', path: H1 + '/X', next: 'A', updatedAt: '2026-01-01T00:00:00Z' }] });
  assert.strictEqual(s.update(d, 'x', { next: 'A' }), false);
  assert.strictEqual(d.projects[0].updatedAt, '2026-01-01T00:00:00Z');
  assert.strictEqual(s.update(d, 'x', { next: 'B', path: 'C:/hack' }), true);
  assert.notStrictEqual(d.projects[0].updatedAt, '2026-01-01T00:00:00Z');
  assert.ok(!d.projects[0].paths.includes('C:/hack'), 'path 不能從畫面改');
});

t('舊版（專案筆記 1.0.0）的資料可以直接讀', () => {
  const old = { projects: [{ id: 'o', path: 'C:\\Users\\user\\ClockApp', name: '時鐘', progress: 'v1.1.0', next: '', remind: true, history: [], createdAt: '2026-11-05T05:00:00Z', lastOpenedAt: null }] };
  const n = s.normalize(old);
  assert.strictEqual(n.projects[0].name, '時鐘');
  assert.deepStrictEqual(n.projects[0].paths, ['C:\\Users\\user\\ClockApp']);
  assert.deepStrictEqual(n.deleted, []);
});

t('重複：舊專案沒記 remote，另一台電腦又新增了一份 → 補上 remote 後併成一個，名稱保留原本的', () => {
  const d = s.normalize({ projects: [
    { id: 'a1', name: '時鐘', path: H1 + '/ClockApp', progress: 'v1.1.0', next: '加鬧鐘', updatedAt: '2026-11-05T05:00:00Z' },
    { id: 'b2', name: 'Clock', path: 'D:/Personal_Git/Clock', remote: 'github.com/j/clock', updatedAt: '2026-11-05T09:00:00Z' },
  ] });
  const before = s.canon(d);
  assert.strictEqual(s.fillRemotes(d, (p) => (p.id === 'a1' ? 'https://github.com/j/Clock.git' : '')), true);
  assert.strictEqual(d.projects.length, 1);
  const p = d.projects[0];
  assert.strictEqual(p.id, 'a1');
  assert.strictEqual(p.name, '時鐘');
  assert.strictEqual(p.next, '加鬧鐘');
  assert.strictEqual(p.paths.length, 2);
  assert.ok(d.deleted.some((x) => x.id === 'b2'), '併掉的 id 要留刪除紀錄');
  // 舊版 App 那邊（還有兩份）合併進來，結果不變；合併順序不影響
  const old = s.normalize(JSON.parse(before));
  assert.strictEqual(s.canon(s.merge(d, old)), s.canon(d));
  assert.strictEqual(s.canon(s.merge(old, d)), s.canon(d));
  assert.strictEqual(s.fillRemotes(d, () => 'https://github.com/j/Clock.git'), false, '已經記過的 remote 不算改變');
});

t('GitHub 改名：本機改了網址後記下新名稱，用新名稱 clone 的電腦也認得', () => {
  const d = s.normalize({ projects: [
    { id: 'a1', name: '刺蝟', path: 'D:/Personal_Git/hedgehog', remote: 'github.com/j/-', next: '調平衡', updatedAt: '2026-11-05T05:00:00Z' },
  ] });
  // 同一台電腦、同一個資料夾，origin 已經改成新名稱
  const p = s.touch(d, 'D:/Personal_Git/hedgehog', { remote: 'https://github.com/j/hedgehog-pet.git' });
  assert.deepStrictEqual(p.remotes, ['github.com/j/-', 'github.com/j/hedgehog-pet']);
  // 另一台電腦用新名稱 clone 到不同位置
  const q = s.touch(d, 'E:/code/hedgehog-pet', { home: H2, remote: 'git@github.com:j/hedgehog-pet.git' });
  assert.strictEqual(q, p);
  assert.strictEqual(d.projects.length, 1);
  // 另一台電腦還是舊名稱也認得
  assert.strictEqual(s.findByPath(d, 'F:/x', { remote: 'github.com/j/-' }), p);
  // 在子資料夾（裡面可能是別的 repo）開啟，不記 remote
  s.touch(d, 'D:/Personal_Git/hedgehog/vendor/lib', { remote: 'github.com/other/lib' });
  assert.ok(!p.remotes.includes('github.com/other/lib'));
});

t('GitHub 改名：只有一台記得新名稱，合併後兩個名稱都在，順序不影響', () => {
  const base = { id: 'a1', path: 'D:/P/x', remote: 'github.com/j/old', updatedAt: '2026-11-05T05:00:00Z' };
  const a = s.normalize({ projects: [base] });
  const b = s.normalize({ projects: [{ ...base, remotes: ['github.com/j/old', 'github.com/j/new'] }] });
  const m = s.merge(a, b);
  assert.deepStrictEqual(m.projects[0].remotes, ['github.com/j/new', 'github.com/j/old']);
  assert.strictEqual(s.canon(s.merge(a, b)), s.canon(s.merge(b, a)));
  assert.strictEqual(s.canon(s.merge(m, m)), s.canon(m));
  // 另一台電腦用新名稱新增了一份 → 併成一個
  const c = s.normalize({ projects: [{ id: 'z9', path: 'E:/new', remote: 'github.com/j/new', updatedAt: '2026-11-06T00:00:00Z' }] });
  assert.strictEqual(s.merge(m, c).projects.length, 1);
});

t('資料夾改名：用附近資料夾的 git remote 接上新位置', () => {
  const d = s.normalize({ projects: [
    { id: 'a1', path: 'D:/Personal_Git/bead-grid', remote: 'github.com/j/perler-beads' },
    { id: 'a2', path: 'D:/Personal_Git/voice-ledger', remote: 'github.com/j/voice-ledger' },
    { id: 'a3', path: 'D:/Personal_Git/no-remote' },
  ] });
  const exists = new Set([s.normPath('D:/Personal_Git/voice-ledger')]);
  const isLocal = (p) => p.paths.some((x) => exists.has(s.normPath(x)));
  const candidates = [
    { dir: 'D:/Personal_Git/voice-ledger', remote: 'https://github.com/j/voice-ledger.git' },
    { dir: 'D:/Personal_Git/Perler-Beads', remote: 'https://github.com/j/Perler-Beads.git' },
  ];
  assert.strictEqual(s.relocate(d, isLocal, candidates), true);
  const p = d.projects.find((x) => x.id === 'a1');
  assert.strictEqual(s.normPath(p.path), s.normPath('D:/Personal_Git/Perler-Beads'));
  assert.strictEqual(p.paths.length, 2, '舊路徑也留著（別台電腦可能還用）');
  assert.strictEqual(d.projects.length, 3);
  exists.add(s.normPath('D:/Personal_Git/Perler-Beads'));
  assert.strictEqual(s.relocate(d, isLocal, candidates), false, '接上之後不再改變');
});

t('重複：開啟時才查到 remote，也會併成一個', () => {
  const d = s.normalize({ projects: [
    { id: 'a1', name: '時鐘', path: H1 + '/ClockApp', next: '加鬧鐘', updatedAt: '2026-11-05T05:00:00Z' },
    { id: 'b2', name: 'Clock', path: 'D:/Personal_Git/Clock', remote: 'github.com/j/clock', updatedAt: '2026-11-05T09:00:00Z' },
  ] });
  const p = s.touch(d, H1 + '/ClockApp', { home: H1, remote: 'git@github.com:j/Clock.git' });
  assert.strictEqual(d.projects.length, 1);
  assert.strictEqual(p, d.projects[0]);
  assert.strictEqual(p.name, '時鐘');
  assert.ok(p.lastOpenedAt);
});

t('閒置提醒：從 Claude 的回覆找出建議下一步', () => {
  const reply = [
    '還沒 commit 的（v0.3.0 會議模式）', '',
    '- postprocess.py（新檔）：整理逐字稿。', '  - ⑤離線分辨說話者', '',
    '建議下一步', '',
    '1. 實際錄一段多人對話，看說話者分得準不準。',
    '2. 確認 PyInstaller 打包。', '',
    '3. 測過之後 commit，打 tag v0.3.0。', '',
    '另外，接管筆記上記的還是 v0.1.2，已經過時了。要我把它更新嗎？',
  ].join('\n');
  assert.strictEqual(s.suggestNext(reply),
    '1. 實際錄一段多人對話，看說話者分得準不準。\n2. 確認 PyInstaller 打包。\n3. 測過之後 commit，打 tag v0.3.0。');
  assert.strictEqual(s.suggestNext('完成了。\n\n**下一步：** 寫登入 API\n\n有問題再說。'), '寫登入 API');
  assert.strictEqual(s.suggestNext('## Next steps\n- add tests\n- deploy\n\n## Notes\nx'), '- add tests\n- deploy');
  assert.strictEqual(s.suggestNext('都改好了，測試通過。'), '');
  assert.strictEqual(s.suggestNext('- 下一步要改 X 的部分\n- 其他'), '', '清單項目裡提到下一步不算標題');
  assert.strictEqual(s.suggestNext(''), '');
});

t('Claude 更新下一步：使用者打的保留在前面，Claude 的接在後面、只換掉自己上次加的', () => {
  const d = s.normalize({});
  const p = s.touch(d, H1 + '/App', { home: H1 });
  s.update(d, p.id, { next: '使用者：改圖示' });                  // 使用者在畫面打的
  s.claudeNext(p, { next: '1. 寫測試' });
  assert.strictEqual(p.next, '使用者：改圖示\n1. 寫測試');
  s.claudeNext(p, { next: '1. 打包' });                            // Claude 再更新：只換掉自己的
  assert.strictEqual(p.next, '使用者：改圖示\n1. 打包');
  s.claudeNext(p, { next: '使用者：改圖示\n1. 發布' });            // Claude 照抄了使用者那段：不重複
  assert.strictEqual(p.next, '使用者：改圖示\n1. 發布');
  s.update(d, p.id, { next: p.next + '\n使用者：再加一項' });       // 使用者在後面又打一項
  s.claudeNext(p, { next: '1. 推上 GitHub' });
  assert.strictEqual(p.next, '使用者：改圖示\n使用者：再加一項\n1. 推上 GitHub');
  s.claudeNext(p, { done: true, next: '沒有待辦' });                // --done 只完成 Claude 的那段
  assert.strictEqual(p.history[0].text, '1. 推上 GitHub');
  assert.strictEqual(p.next, '使用者：改圖示\n使用者：再加一項\n沒有待辦');
});

t('使用者改過 Claude 那段、或舊資料沒有 nextAi：整個當成使用者的，不覆蓋', () => {
  const d = s.normalize({});
  const p = s.touch(d, H1 + '/App', { home: H1 });
  s.claudeNext(p, { next: '1. 寫測試' });
  s.update(d, p.id, { next: '1. 寫測試（只測 store）' });
  s.claudeNext(p, { next: '2. 打包' });
  assert.strictEqual(p.next, '1. 寫測試（只測 store）\n2. 打包');
  const old = s.normalizeProject({ id: 'x', path: H1 + '/Old', next: '舊的下一步' });
  assert.strictEqual(old.nextAi, '');
  s.claudeNext(old, { next: '新建議' });
  assert.strictEqual(old.next, '舊的下一步\n新建議');
});

t('整個下一步都是使用者打的：Claude 做完 --done 才整個完成；畫面按完成會清掉 nextAi', () => {
  const d = s.normalize({});
  const p = s.touch(d, H1 + '/App', { home: H1 });
  s.update(d, p.id, { next: '加深色模式' });
  s.claudeNext(p, { done: true, next: '測深色模式截圖' });
  assert.strictEqual(p.history[0].text, '加深色模式');
  assert.strictEqual(p.next, '測深色模式截圖');
  assert.strictEqual(p.nextAi, '測深色模式截圖');
  s.completeNext(p);
  assert.strictEqual(p.nextAi, '');
  assert.strictEqual(s.claudeNext(p, {}), false, '只改進度時不動下一步');
});

console.log(`\n${pass} 個測試全部通過`);
