import { MODE_SIZE, Rng, autoFormation, formationProblems, roomConfig, unownedInFormation, type GameConfig, type Seat } from '../rules';
import type { RoomView, SeatView } from '../net/protocol';
import type { LinkStatus } from './net';

// 기다리며 하기 [제안 2026-12-30]: 온라인 방을 열어 둔 채 봇과 두다가, 누가 들어오면 알고 돌아감

/** 방에 앉아 있는 다른 사람 (끊긴 사람은 빼고) */
export function company(v: RoomView | null): SeatView[] {
  return v?.seats.filter((s) => s.kind === 'human' && !s.you && s.connected) ?? [];
}

/** 내 방에서 혼자 기다리는 중인가 */
export function waitingAlone(v: RoomView | null): boolean {
  return !!v && v.phase === 'waiting' && v.seats.some((s) => s.you) && !v.seats.some((s) => s.kind === 'human' && !s.you);
}

/** 이 방의 맵·룰 그대로 봇과 두는 판. 빈자리는 봇으로 채움 (개인전은 4명까지) */
export function warmGame(v: RoomView, seed: number, owned?: ReadonlySet<string>): { config: GameConfig; humans: number[] } {
  const rng = new Rng(seed);
  const { mode, summonCap } = v.settings;
  const limit = mode === 'solo' ? v.seats.length : MODE_SIZE[mode];
  let players = v.seats.filter((s, i) => i < limit && (s.you || s.kind === 'bot')).length;
  const seats = v.seats.map((s, i): Seat => {
    const base = { name: s.name, side: s.side };
    if (i >= limit) return { ...base, kind: 'empty', units: [] };
    if (s.you) {
      const bad = !s.units.length || formationProblems(s.units, summonCap).length > 0 || (!!owned && unownedInFormation(s.units, owned).length > 0);
      return { ...base, kind: 'human', units: bad ? autoFormation(rng, summonCap, owned) : s.units };
    }
    if (s.kind !== 'bot') {
      if (mode === 'solo' && players >= 4) return { ...base, kind: 'empty', units: [] };
      players += 1;
    }
    return { ...base, kind: 'bot', units: s.kind === 'bot' && s.units.length ? s.units : autoFormation(rng, summonCap) };
  });
  return roomConfig(v.settings, seats, seed);
}

export interface WatchWords {
  text: string;
  /** 돌아갈 까닭이 생김 (밝게 보이고 소리를 냄) */
  hot: boolean;
}

/** 다른 판을 하는 동안 판 위에 띄우는 방 소식. known: 처음부터 방에 있던 사람 (새로 온 것이 아님) */
export function watchWords(v: RoomView | null, status: LinkStatus, known: ReadonlySet<string> = new Set()): WatchWords {
  if (status === 'closed') return { text: '방 연결이 끊겼어요 · 방으로 ▶', hot: false };
  if (!v || status !== 'open') return { text: '방에 다시 붙는 중…', hot: false };
  const here = company(v);
  if (!here.length) return { text: `${v.number}번 방 열어 둠 · 기다리는 중`, hot: false };
  const came = here.filter((s) => !known.has(s.name));
  const who = came[0] ?? here[0];
  const more = (came.length || here.length) - 1;
  const names = `${who.name} 님${more > 0 ? ` 외 ${more}명` : ''}`;
  const mine = v.seats.find((s) => s.you);
  if (mine?.host && here.every((s) => s.ready)) return { text: `${names} 준비 완료 · 방으로 ▶`, hot: true };
  if (came.length) return { text: `${names} 들어옴 · 방으로 ▶`, hot: true };
  return { text: `방에 ${here.length + 1}명 · 방으로 ▶`, hot: false };
}

/** 앞 소식에 없던 사람 이름 (다른 앱을 보고 있을 때 알리려고) */
export function newcomers(prev: RoomView | null, next: RoomView): string[] {
  if (!prev || next.phase !== 'waiting') return [];
  const had = new Set(company(prev).map((s) => s.name));
  return company(next).filter((s) => !had.has(s.name)).map((s) => s.name);
}
