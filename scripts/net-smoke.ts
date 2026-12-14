// 온라인 서버 시험: 두 사람이 대기실 → 방 만들기·들어가기 → 봇 넣고 한 판 끝까지.
// 사용: npm run server:dev 를 띄운 뒤  npx vite-node scripts/net-smoke.ts [서버주소]
import { applyAction, botAction, createGame, type Action, type GameState } from '../src/rules';
import type { GameStart, LobbyOut, RoomOut } from '../src/net/protocol';

const base = (process.argv[2] ?? 'http://localhost:8787').replace(/^http/, 'ws');

function connect<T extends { t: string }>(path: string) {
  const ws = new WebSocket(`${base}${path}`);
  const inbox: T[] = [];
  const waiters: [(m: T) => boolean, (m: T) => void][] = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(String(ev.data)) as T;
    inbox.push(m);
    for (const w of [...waiters]) if (w[0](m)) (waiters.splice(waiters.indexOf(w), 1), w[1](m));
  });
  const open = new Promise<void>((r, j) => (ws.addEventListener('open', () => r()), ws.addEventListener('error', () => j(new Error('연결 실패')))));
  const wait = (pred: (m: T) => boolean, ms = 20_000) =>
    new Promise<T>((res, rej) => {
      const hit = inbox.find(pred);
      if (hit) return res(hit);
      waiters.push([pred, res]);
      setTimeout(() => rej(new Error('시간 초과')), ms);
    });
  return { ws, inbox, open, wait, send: (m: unknown) => ws.send(JSON.stringify(m)) };
}

async function main() {
  const A = connect<LobbyOut>('/lobby?client=aaaaaaaaaa01&name=아린');
  const B = connect<LobbyOut>('/lobby?client=bbbbbbbbbb02&name=보람');
  await Promise.all([A.open, B.open]);
  await A.wait((m) => m.t === 'welcome');
  A.send({ t: 'chat', text: '안녕' });
  await B.wait((m) => m.t === 'chat' && m.line.text === '안녕');
  A.send({ t: 'create', title: '시험 방' });
  const go = (await A.wait((m) => m.t === 'go')) as Extract<LobbyOut, { t: 'go' }>;
  console.log('방 만듦', go.roomId);

  const RA = connect<RoomOut>(`/room/${go.roomId}?client=aaaaaaaaaa01&name=아린`);
  await RA.open;
  await RA.wait((m) => m.t === 'room');
  const listed = (await B.wait((m) => m.t === 'rooms' && m.rooms.length > 0)) as Extract<LobbyOut, { t: 'rooms' }>;
  console.log('대기실 방 목록', listed.rooms.map((r) => `${r.number}번 ${r.title} ${r.players}/${r.max}`));
  const RB = connect<RoomOut>(`/room/${go.roomId}?client=bbbbbbbbbb02&name=보람`);
  await RB.open;
  await RB.wait((m) => m.t === 'room');
  RA.send({ t: 'seat-kind', seat: 2, kind: 'bot' });
  const v = (await RA.wait((m) => m.t === 'room' && m.room.seats[2].kind === 'bot')) as Extract<RoomOut, { t: 'room' }>;
  const units = v.room.seats[2].units;
  RA.send({ t: 'formation', units });
  RB.send({ t: 'formation', units });
  RB.send({ t: 'ready', ready: true });
  await RA.wait((m) => m.t === 'room' && m.room.seats[1].ready);
  RA.send({ t: 'start' });

  // 두 사람 모두 받은 행동으로 상태를 돌리고, 제 차례면 봇처럼 둠
  const play = (R: ReturnType<typeof connect<RoomOut>>) =>
    new Promise<GameState>((done, fail) => {
      let g: GameStart | null = null;
      let state: GameState | null = null;
      const actions: Action[] = [];
      const step = () => {
        if (!g || !state) return;
        R.send({ t: 'synced', at: actions.length });
        if (state.pending.kind !== 'over' && state.pending.player === g.you) R.send({ t: 'act', at: actions.length, action: botAction(state) });
      };
      R.ws.addEventListener('message', (ev) => {
        const m = JSON.parse(String(ev.data)) as RoomOut;
        if (m.t === 'game') {
          g = m.game;
          state = createGame(g.config).state;
          for (const a of g.actions) (state = applyAction(state, a).state), actions.push(a);
          step();
        } else if (m.t === 'action' && state && m.at === actions.length) {
          state = applyAction(state, m.action).state;
          actions.push(m.action);
          step();
        } else if (m.t === 'ended') state ? done(state) : fail(new Error('판 없이 끝남'));
        else if (m.t === 'error') console.log('오류', m.text);
      });
    });
  const t0 = Date.now();
  const [sa, sb] = await Promise.race([Promise.all([play(RA), play(RB)]), new Promise<never>((_, j) => setTimeout(() => j(new Error('판이 5분 안에 끝나지 않음')), 300_000))]);
  const same = JSON.stringify(sa) === JSON.stringify(sb);
  console.log(`판 끝 ${((Date.now() - t0) / 1000).toFixed(1)}초, ${sa.turn.number}턴, 두 사람 상태 같음: ${same}, 순위 ${JSON.stringify(sa.ranking)}`);
  for (const c of [A, B, RA, RB]) c.ws.close();
  if (!same) process.exit(1);
}
main().then(
  () => process.exit(0),
  (e) => (console.error(e), process.exit(1)),
);
