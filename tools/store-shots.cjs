// 스토어 그림 만들기 [제안 2026-12-31]: 실제 게임을 열어 찍고, 위에 한 줄 소개를 얹어 store/에 둠.
//   대표 그림 1024×500, 휴대폰 화면 1080×1920 여덟 장, 아이콘 512×512
// 준비: npm run dev (5173), npm run server:dev (8787, 온라인 방 그림에만 필요), playwright와 크로미움
// 사용: node tools/store-shots.cjs [게임 주소] [이름 일부…]   예: node tools/store-shots.cjs http://localhost:5173/ battle
// 게임이 바뀌면 다시 돌림. 그림은 새로 그리지 않고 게임 화면과 이미 있는 그림만 씀.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const GAME = args[0]?.startsWith('http') ? args.shift() : 'http://localhost:5173/';
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'store');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 가진 카드·원정길·판 수가 어느 정도 쌓인 사람의 기록 */
function record(name) {
  const now = Date.now();
  return {
    version: 1, name, oil: 640, entries: [], games: 34, wins: 19, order: 1, prologueSeen: true, daily: null, market: null,
    seenChapters: ['crimson-arena', 'gate-corridor', 'grand-march', 'mirror-garden', 'ring-woods', 'spiral-fort', 'three-beacons'],
    chessmen: { gren: { games: 12, wins: 7 }, kay: { games: 9, wins: 4 }, vivian: { games: 8, wins: 6 } },
    cards: { gren: 3, kay: 2, tessa: 1, vivian: 1, falk: 1, ragen: 1, belk: 1, mirel: 1, lokan: 1 },
    at: now,
  };
}

async function open(browser, name = '아린') {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((save) => {
    localStorage.setItem('dbr-news-seen', '2099-12-29');
    localStorage.setItem('dbr-promise', '1');
    localStorage.setItem('dbr-tips', JSON.stringify(['turn', 'branch', 'attack', 'battle-card']));
    if (!localStorage.getItem('dbr-chronicle')) localStorage.setItem('dbr-chronicle', JSON.stringify(save));
  }, record(name));
  await p.clock.install({ time: new Date('2026-12-31T12:00:00') });
  await p.goto(GAME, { waitUntil: 'commit' });
  const g = (fn, a) => p.evaluate(fn, a);
  for (let t = 0; ; t++) {
    if (t > 400) throw new Error('게임이 열리지 않아요');
    await p.clock.runFor(100).catch(() => 0);
    if (await g(() => window.game?.scene?.isActive('title') && window.game.registry.get('assetsReady') === true).catch(() => false)) break;
    await wait(60);
  }
  for (let i = 0, ok = false; i < 6 && !ok; i++) ok = await p.clock.pauseAt(new Date((await g(() => Date.now())) + 200 + i * 400)).then(() => true, () => false);
  /** 그리지 않고 시간만 넘김 */
  const skip = async (ms, step = 200) => {
    await g(() => { const G = window.game; G.__r ??= G.scene.render; G.scene.render = () => undefined; });
    for (let t = 0; t < ms; t += step) await p.clock.runFor(step);
    await g(() => { const G = window.game; G.scene.render = G.__r; });
  };
  /** 인터넷·그림 받기처럼 진짜 시간이 필요한 것을 기다리며 넘김 */
  const live = async (ms) => { for (let t = 0; t < ms; t += 100) { await skip(100); await wait(40); } };
  const start = (key, data) => g(([key, data]) => {
    const now = window.game.scene.getScenes(true).find((s) => !['boot', 'lens', 'rotate'].includes(s.scene.key));
    now.scene.start(key, data);
  }, [key, data]);
  const shot = async () => { await p.clock.runFor(60); return p.screenshot({ type: 'png' }); };
  return { p, g, skip, live, start, shot, errs, close: () => ctx.close() };
}

/** 정해진 씨앗의 판을 자동으로 진행 */
async function match(x, { seed, players, map, names = [] }) {
  await x.g(async ([seed, players, map, names]) => {
    const R = await import('/src/rules/index.ts');
    const c = R.sampleConfig(seed, players);
    c.map = R.mapById(map);
    c.players[0].name = '아린';
    names.forEach((n, i) => (c.players[i].name = n));
    window.game.scene.getScene('title').scene.start('field', { config: c, humans: [0], seed });
  }, [seed, players, map, names]);
  await x.skip(600);
}

async function untilBattle(x, nth = 1) {
  let seen = 0;
  let was = false;
  for (let t = 0; t < 1200; t++) {
    await x.skip(100, 100);
    const on = await x.g(() => !!window.game.scene.getScene('field').overlay?.open);
    if (on && !was && ++seen === nth) return;
    was = on;
  }
  throw new Error('전투가 나오지 않아요');
}

const SHOTS = [
  { id: '1-battle', title: '주사위가 승부를 가른다', sub: '공격 · 방어 · 지원, 셋이 함께 싸우는 전투', async take(x) {
    await match(x, { seed: 21, players: 4, map: 'crimson-arena' });
    await x.g(() => window.game.scene.getScene('field').setAuto(true));
    await untilBattle(x);
    // 두 점수가 모두 나오고 이긴 쪽이 치는 순간까지
    for (let t = 0; t < 400; t++) {
      await x.skip(50, 50);
      if (await x.g(() => { const o = window.game.scene.getScene('field').overlay; return !!o?.scores?.every((t) => t.text !== '00'); })) break;
    }
    await x.skip(3440, 50);
    // 「자동 진행 중」 표시를 빼고
    await x.g(() => window.game.scene.getScene('field').autoTag?.setVisible(false));
    return x.shot();
  } },
  { id: '2-board', title: '함정과 보물의 일곱 전장', sub: '갈림길을 고르고, 가장 먼저 성문에 닿으세요', async take(x) {
    await match(x, { seed: 11, players: 4, map: 'ring-woods' });
    await x.live(1200);
    await x.skip(3600);
    return x.shot();
  } },
  { id: '3-online', title: '친구와 온라인으로', sub: '방을 만들고 2명부터 6명까지 함께', async take(x, browser) {
    const y = await open(browser, '밤길손님');
    await x.start('online');
    await y.start('online');
    await Promise.all([x.live(1500), y.live(1500)]);
    await x.g(() => window.game.scene.getScene('online').session.send({ t: 'create', title: '저녁 한 판 어때요', password: '' }));
    await Promise.all([x.live(1500), y.live(1500)]);
    await y.g(() => { const s = window.game.scene.getScene('online'); s.pickRoom(s.session.rooms.find((r) => r.title === '저녁 한 판 어때요')); });
    await y.live(1500);
    await x.g(() => { const s = window.game.scene.getScene('online-room').session; s.send({ t: 'seat-kind', seat: 2, kind: 'bot' }); s.send({ t: 'chat', text: '어서 와요! 한 판 해요' }); });
    await y.g(() => { const s = window.game.scene.getScene('online-room').session; s.send({ t: 'ready', ready: true }); s.send({ t: 'chat', text: '이번엔 안 져요' }); });
    await Promise.all([x.live(1500), y.live(1500)]);
    const png = await x.shot();
    await y.close();
    return png;
  } },
  { id: '4-cards', title: '나만의 기사단을 모으세요', sub: '저마다 다른 능력을 가진 체스맨 79명', async take(x) {
    await x.g(async () => {
      const R = await import('/src/rules/index.ts');
      const s = JSON.parse(localStorage.getItem('dbr-chronicle'));
      R.CHESSMEN.forEach((c, i) => (s.cards[c.id] = (i % 3) + 1));
      localStorage.setItem('dbr-chronicle', JSON.stringify(s));
    });
    await x.start('collection');
    await x.live(600);
    // 귀한 카드가 있는 곳까지 밀어 내림
    await x.p.mouse.move(180, 420);
    await x.p.mouse.wheel(0, 3300);
    await x.live(1200);
    return x.shot();
  } },
  { id: '5-hero', title: '모두가 주인공', sub: '이야기와 능력을 자세히 볼 수 있어요', async take(x) {
    await x.start('collection', { open: 'vivian' });
    await x.live(3200);
    return x.shot();
  } },
  { id: '6-journey', title: '혼자서도 원정길', sub: '꺼진 등불을 되찾는 열두 구간의 이야기', async take(x) {
    await x.g(async () => {
      const { JOURNEY } = await import('/src/rules/data/journey.ts');
      const s = JSON.parse(localStorage.getItem('dbr-chronicle'));
      s.journey = Object.fromEntries(JOURNEY.slice(0, 7).map((j, i) => [j.id, { stars: [7, 7, 3, 7, 5, 3, 1][i], turns: 12, tries: 2, told: true }]));
      localStorage.setItem('dbr-chronicle', JSON.stringify(s));
    });
    await x.start('journey');
    await x.live(1800);
    return x.shot();
  } },
  { id: '7-party', title: '누구를 내보낼까?', sub: '맵과 상대, 편성을 마음대로', async take(x) {
    await x.start('lobby');
    await x.live(1500);
    return x.shot();
  } },
  { id: '8-guide', title: '처음이어도 3분이면', sub: '기억 서기관이 옆에서 한 수씩 알려 줘요', async take(x) {
    // 배우기 판의 셋째 걸음(싸움 걸기)까지
    await x.g(() => window.game.scene.getScene('title').openLesson());
    await x.live(2600);
    await x.g(() => { const f = window.game.scene.getScene('field'); f.children.list.filter((o) => o.depth === 970).forEach((o) => o.destroy()); f.refresh(); });
    for (let step = 0; step < 3; step++) {
      for (let t = 0; t < 300; t++) {
        await x.skip(100, 100);
        if (await x.g(() => { const f = window.game.scene.getScene('field'); return !!f.tipBox?.active && !!f.lessonWant(); })) break;
      }
      if (step < 2) await x.g(() => { const f = window.game.scene.getScene('field'); f.act(f.lessonWant()); });
    }
    await x.live(900);
    return x.shot();
  } },
];

/** 게임 화면을 액자에 넣고 위에 소개를 얹음 (1080×1920) */
async function frame(page, png, title, sub) {
  return page.evaluate(async ([src, title, sub, F]) => {
    const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('그림을 못 읽음')); i.src = u; });
    const [img, wall] = await Promise.all([load(src), load('/assets/images/ui/leather.webp')]);
    const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
    const k = c.getContext('2d');
    for (let y = 0; y < 1920; y += wall.height) for (let x = 0; x < 1080; x += wall.width) k.drawImage(wall, x, y);
    const glow = k.createRadialGradient(540, 220, 40, 540, 420, 1000);
    glow.addColorStop(0, 'rgba(255,176,80,0.42)');
    glow.addColorStop(0.5, 'rgba(120,50,20,0.25)');
    glow.addColorStop(1, 'rgba(12,6,4,0.75)');
    k.fillStyle = glow;
    k.fillRect(0, 0, 1080, 1920);
    k.textAlign = 'center';
    k.lineJoin = 'round';
    let size = 92;
    do k.font = `900 ${size--}px ${F}`; while (k.measureText(title).width > 960);
    const gold = k.createLinearGradient(0, 80, 0, 170);
    gold.addColorStop(0, '#fff6c8');
    gold.addColorStop(0.5, '#ffd25a');
    gold.addColorStop(1, '#e39a2c');
    k.lineWidth = 16;
    k.strokeStyle = '#2a1206';
    k.strokeText(title, 540, 160);
    k.fillStyle = gold;
    k.fillText(title, 540, 160);
    let small = 42;
    do k.font = `700 ${small--}px ${F}`; while (k.measureText(sub).width > 960);
    k.fillStyle = '#ffeed2';
    k.fillText(sub, 540, 236);
    // 게임 화면은 잘리지 않게 통째로
    const h = 1580;
    const w = (h * img.width) / img.height;
    const [x, y, r] = [(1080 - w) / 2, 296, 34];
    k.save();
    k.shadowColor = 'rgba(0,0,0,0.75)';
    k.shadowBlur = 50;
    k.fillStyle = '#d9a441';
    k.beginPath();
    k.roundRect(x - 8, y - 8, w + 16, h + 16, r + 8);
    k.fill();
    k.restore();
    k.save();
    k.beginPath();
    k.roundRect(x, y, w, h, r);
    k.clip();
    k.imageSmoothingQuality = 'high';
    k.drawImage(img, x, y, w, h);
    k.restore();
    return c.toDataURL('image/jpeg', 0.93);
  }, [`data:image/png;base64,${png.toString('base64')}`, title, sub, '"Pretendard Variable"']);
}

/** 대표 그림: 첫 화면 그림의 칼이 부딪치는 자리에 로고 (1024×500) */
async function banner(page) {
  return page.evaluate(async (F) => {
    const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = '/assets/images/title/keyart.webp'; });
    const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 500 });
    const k = c.getContext('2d');
    k.imageSmoothingQuality = 'high';
    const z = img.width / 1024;
    k.drawImage(img, 0, 470 * z, 1024 * z, 500 * z, 0, 0, 1024, 500);
    const dark = k.createLinearGradient(0, 210, 0, 500);
    dark.addColorStop(0, 'rgba(20,8,16,0)');
    dark.addColorStop(0.55, 'rgba(20,8,16,0.72)');
    dark.addColorStop(1, 'rgba(20,8,16,0.92)');
    k.fillStyle = dark;
    k.fillRect(0, 210, 1024, 290);
    k.textAlign = 'center';
    k.lineJoin = 'round';
    k.font = `900 128px ${F}`;
    const gold = k.createLinearGradient(0, 320, 0, 430);
    gold.addColorStop(0, '#fff6c8');
    gold.addColorStop(0.5, '#ffd25a');
    gold.addColorStop(1, '#d9861c');
    k.shadowColor = 'rgba(0,0,0,0.8)';
    k.shadowBlur = 18;
    k.lineWidth = 22;
    k.strokeStyle = '#3a1a08';
    k.strokeText('굴려라 기사단', 512, 414);
    k.shadowBlur = 0;
    k.fillStyle = gold;
    k.fillText('굴려라 기사단', 512, 414);
    k.font = `700 32px ${F}`;
    k.lineWidth = 8;
    k.strokeStyle = '#2a1206';
    k.strokeText('등불 전쟁 연대기', 512, 466);
    k.fillStyle = '#ffffff';
    k.fillText('등불 전쟁 연대기', 512, 466);
    return c.toDataURL('image/jpeg', 0.94);
  }, '"Pretendard Variable"');
}

const write = (name, url) => fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'public/icons/icon-512.png'), path.join(OUT, 'icon-512.png'));
  const browser = await chromium.launch();
  const want = SHOTS.filter((s) => !args.length || args.some((a) => s.id.includes(a)));
  // 액자용 쪽: 글꼴을 받아 둔 게임 화면
  const desk = await open(browser);
  if (!args.length || args.includes('banner')) write('feature-1024x500.jpg', await banner(desk.p));
  // 한 번에 셋씩 (컴퓨터가 버거워지지 않게)
  const left = [...want];
  await Promise.all([0, 1, 2].map(async () => {
    for (let s = left.shift(); s; s = left.shift()) {
      const x = await open(browser);
      try {
        write(`phone-${s.id}.jpg`, await frame(desk.p, await s.take(x, browser), s.title, s.sub));
        console.log('됨', s.id, x.errs.join(' ') || '');
      } catch (e) {
        console.log('실패', s.id, e.message.split('\n')[0]);
        process.exitCode = 1;
      }
      await x.close();
    }
  }));
  await browser.close();
})();
