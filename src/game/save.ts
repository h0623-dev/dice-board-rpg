import {
  emptyReplays,
  emptySave,
  packFormationSlots,
  parseFormationSlots,
  parseLobbyState,
  parseOngoing,
  parseReplays,
  parseSave,
  type ChronicleSave,
  type OngoingGame,
  type ReplaySave,
  type RoomSettings,
  type Seat,
  type FormationSlot,
  parsePuzzles,
  STORY_MAPS,
  keepDice,
  type PuzzleSave,
} from '../rules';
import { markDirty } from './cloud';

/** 내 연대기·등유 지갑을 이 기기(브라우저)에 저장 */
const KEY = 'dbr-chronicle';
const mapIds = STORY_MAPS.map((m) => m.id);

export function loadSave(): ChronicleSave {
  try {
    // 지금 이룬 칭호의 주사위를 읽을 때 적어 둠: 다음 판에서 「최근 기록」이 밀려 칭호가 풀려도 다시 잠기지 않게
    return keepDice(parseSave(localStorage.getItem(KEY)), mapIds);
  } catch {
    return emptySave();
  }
}

export function storeSave(save: ChronicleSave): void {
  try {
    // 새로 열린 주사위를 함께 남김 (칭호 조건이 나중에 풀려도 쓸 수 있게)
    localStorage.setItem(KEY, JSON.stringify(keepDice(save, mapIds)));
    markDirty();
  } catch {
    // 저장 공간이 없거나 막힌 브라우저: 이번 판 기록만 잃음
  }
}

/** 판 기록 다시보기: 최근 몇 판의 처음 설정과 행동 목록 */
const REPLAY_KEY = 'dbr-replays';

export function loadReplays(): ReplaySave {
  try {
    return parseReplays(localStorage.getItem(REPLAY_KEY));
  } catch {
    return emptyReplays();
  }
}

export function storeReplays(save: ReplaySave): void {
  try {
    localStorage.setItem(REPLAY_KEY, JSON.stringify(save));
    markDirty();
  } catch {
    // 저장 공간이 모자라면 다시보기만 못 함
  }
}

/** 하다 만 판 (한 판만). 창이 닫혀도 처음 화면에서 이어 하기 */
const ONGOING_KEY = 'dbr-ongoing';

export function loadOngoing(): OngoingGame | null {
  try {
    return parseOngoing(localStorage.getItem(ONGOING_KEY));
  } catch {
    return null;
  }
}

export function storeOngoing(g: OngoingGame | null): void {
  try {
    if (g) localStorage.setItem(ONGOING_KEY, JSON.stringify(g));
    else localStorage.removeItem(ONGOING_KEY);
  } catch {
    // 저장 공간이 없으면 이어 하기만 못 함
  }
}

/** 판 진행 속도 (1 보통 · 3 빠르게). 다음 판에도 그대로 */
const SPEED_KEY = 'dbr-speed';

export function loadSpeed(): number {
  try {
    return localStorage.getItem(SPEED_KEY) === '3' ? 3 : 1;
  } catch {
    return 1;
  }
}

export function storeSpeed(v: number): void {
  try {
    localStorage.setItem(SPEED_KEY, String(v));
    markDirty();
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

/** 전투 늘 빠르게 [제안 2026-12-19]: 켜면 전투 창이 처음부터 빨리 보기 (누르면 그 전투만 보통). 다음 판에도 그대로 */
const BATTLE_FAST_KEY = 'dbr-battle-fast';

export function loadBattleFast(): boolean {
  try {
    return localStorage.getItem(BATTLE_FAST_KEY) === '1';
  } catch {
    return false;
  }
}

export function storeBattleFast(on: boolean): void {
  try {
    localStorage.setItem(BATTLE_FAST_KEY, on ? '1' : '0');
    markDirty();
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

/** 닿는 칸 보기 [제안 2026-12-28]: 켜 두면 내 차례마다 멈출 수 있는 칸과 확률이 보임. 다음 판에도 그대로 */
const REACH_KEY = 'dbr-reach';

export function loadReachOn(): boolean {
  try {
    return localStorage.getItem(REACH_KEY) === '1';
  } catch {
    return false;
  }
}

export function storeReachOn(on: boolean): void {
  try {
    localStorage.setItem(REACH_KEY, on ? '1' : '0');
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

/** 대기방 설정·자리 (새로 열어도 그대로) */
const LOBBY_STORE = 'dbr-lobby';

export function loadLobby(seed: number): { room: RoomSettings; seats: Seat[] } | null {
  try {
    return parseLobbyState(localStorage.getItem(LOBBY_STORE), seed);
  } catch {
    return null;
  }
}

export function storeLobby(st: { room: RoomSettings; seats: Seat[] }): void {
  try {
    localStorage.setItem(LOBBY_STORE, JSON.stringify(st));
    markDirty();
  } catch {
    /* 이번만 기억 */
  }
}

/** 내 편성 저장 칸 */
const FORMATIONS_KEY = 'dbr-formations';

export function loadFormations(): (FormationSlot | null)[] {
  try {
    return parseFormationSlots(localStorage.getItem(FORMATIONS_KEY));
  } catch {
    return parseFormationSlots(null);
  }
}

export function storeFormations(slots: readonly (FormationSlot | null)[]): void {
  try {
    localStorage.setItem(FORMATIONS_KEY, packFormationSlots(slots));
    markDirty();
  } catch {
    /* 저장 못 함 */
  }
}

/** 처음 하는 사람 도움말: 이미 본 것 */
const TIPS_KEY = 'dbr-tips';

export function loadTipsSeen(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(TIPS_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function storeTipsSeen(seen: Set<string>): void {
  try {
    localStorage.setItem(TIPS_KEY, JSON.stringify([...seen]));
    markDirty();
  } catch {
    /* 다음에 또 보임 */
  }
}

const LESSON_KEY = 'dbr-lesson';

/** 「배우기」를 마쳤나 (이 기기에만) [제안 2026-12-28] */
export function loadLessonDone(): boolean {
  try {
    return localStorage.getItem(LESSON_KEY) === '1';
  } catch {
    return false;
  }
}

export function storeLessonDone(): void {
  try {
    localStorage.setItem(LESSON_KEY, '1');
  } catch {
    /* 저장이 막힌 브라우저 */
  }
}

const PUZZLE_KEY = 'dbr-puzzles';

/** 「한 수 문제」에서 처음 고른 수 (이 기기에만) [제안 2026-12-28] */
export function loadPuzzles(): PuzzleSave {
  try {
    return parsePuzzles(localStorage.getItem(PUZZLE_KEY));
  } catch {
    return parsePuzzles(null);
  }
}

export function storePuzzles(save: PuzzleSave): void {
  try {
    localStorage.setItem(PUZZLE_KEY, JSON.stringify(save));
  } catch {
    /* 저장이 막힌 브라우저: 이번에만 */
  }
}
