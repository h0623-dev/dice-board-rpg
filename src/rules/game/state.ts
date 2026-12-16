import type { BattleRoll } from '../battle';
import type { MapDef, TileId } from '../map';
import type { Luck } from '../movement';
import type { TileKind } from '../tiles';
import type { Attribute, Grade, ItemId, Side, Slot, Stat } from '../types';

/**
 * 게임 한 판의 전체 상태. 순수 JSON이라 저장·전송·리플레이가 쉽다.
 * applyAction()은 이 상태를 복사한 새 상태를 돌려준다.
 */

export interface MemberState {
  chessman: string;
  slot: Slot;
  /** 어빌리티 게이지 0~100. 시작 0 [제안] */
  gauge: number;
  /** 섬광 도약을 쓴 횟수만큼 공·방 주사위 −1 [원작] */
  leapPenalty: number;
}

/** 필드 위의 팀(또는 솔로) */
export interface UnitState {
  id: string;
  owner: number;
  members: MemberState[];
  tile: TileId;
  /** 지나온 칸 (출발점부터). 후퇴·뒤로 이동은 이 길을 되짚는다 [제안] */
  trail: TileId[];
  /** 감옥에 갇혀 남은 턴 */
  jail: number;
  /** 행운·불운 칸: 다음 이동 주사위 */
  luck: Luck;
  effects: UnitEffect[];
}

/**
 * 지속 효과. 공격 계열은 내 턴이 끝날 때, 방어 계열은 다음 내 턴 시작 때 1 줄어듦 [원작]
 */
export type Tick = 'start' | 'end';

export type UnitEffectKind =
  | { type: 'general'; chessman: string; stat: Stat; grade: Grade }
  | { type: 'fixed'; chessman: string; role: 'attack' | 'defense'; value: number }
  | { type: 'star-wisdom' }
  | { type: 'gatekeeper' }
  | { type: 'raider' }
  | { type: 'battle-card'; item: ItemId };

export type UnitEffect = UnitEffectKind & { turns: number; tick: Tick };

export type PlayerEffect = { type: 'gale-boots' | 'truce' | 'collapse'; turns: number; tick: Tick };

export interface PlayerState {
  id: number;
  name: string;
  /** 팀전에서 같은 편끼리 같은 값. 개인전이면 자기 번호 */
  alliance: number;
  hand: ItemId[];
  /** 참모의 지휘봉 사용 횟수 */
  sageRings: number;
  effects: PlayerEffect[];
  battleWins: number;
}

export interface KeeperOnBoard {
  id: string;
  keeper: string;
  tile: TileId;
}

export type Target = { kind: 'unit'; id: string } | { kind: 'keeper'; id: string };

export interface Motion {
  unit: string;
  remaining: number;
  /** 지금까지 앞으로 간 칸 */
  path: TileId[];
  /** 주사위·질주 이동만 게이지를 채움 [제안] */
  charge: boolean;
  /** 갈림길에서 고른 칸 (다음 걸음에 사용) */
  choice?: TileId;
}

export interface BattleState {
  attacker: string;
  target: Target;
  forced: boolean;
  stage: 'pre-attacker' | 'pre-defender' | 'roll' | 'post-first' | 'post-second' | 'judge';
  /** 전투마다 한쪽당 카드 1장 [원작] */
  used: Record<Side, boolean>;
  mirror: Record<Side, boolean>;
  roll: BattleRoll | null;
  first: Side | null;
}

export type Pending =
  | { kind: 'turn'; player: number }
  | { kind: 'branch'; player: number; unit: string; options: TileId[] }
  | { kind: 'attack'; player: number; unit: string; targets: Target[] }
  | { kind: 'battle-card'; player: number; side: Side; phase: 'pre' | 'post'; options: ItemId[] }
  | { kind: 'over' };

export type Action =
  | { type: 'ability'; unit: string; chessman: string; steps?: number; tile?: TileId }
  | { type: 'item'; item: ItemId; unit?: string; steps?: number; tile?: TileId }
  | { type: 'roll'; unit: string }
  /** 같은 칸의 내 유닛 합류 (최대 3명). slots = 합친 뒤 체스맨별 자리 [제안] */
  | { type: 'merge'; unit: string; into: string; slots: Record<string, Slot> }
  | { type: 'branch'; tile: TileId }
  | { type: 'attack'; target: Target | null }
  | { type: 'card'; item: ItemId | null };

export interface TurnState {
  /** 지금까지 시작된 턴 수 (1부터) */
  number: number;
  /** 한 바퀴 = 모든 플레이어가 한 번씩 */
  round: number;
  /** order 안의 위치 */
  index: number;
  abilityUsed: boolean;
  itemUsed: boolean;
  rolled: boolean;
  /** 턴 시작 때 감옥에 있던 유닛 */
  jailedAtStart: string[];
}

export interface GameState {
  map: MapDef;
  /** 난수 상태 (Rng.state) */
  rng: number;
  /** 테스트·리플레이용: 다음 난수 대신 쓸 값 */
  rigged: number[];
  attribute: Attribute;
  players: PlayerState[];
  units: UnitState[];
  keepers: KeeperOnBoard[];
  bombs: TileId[];
  /** 그림자 표식으로 바뀐 칸 */
  overrides: Record<TileId, TileKind>;
  /** 수수께끼 칸이 처음 밟혀 정해진 효과 */
  mysteries: Record<TileId, TileKind>;
  /** 턴 순서 (플레이어 번호) */
  order: number[];
  turn: TurnState;
  motion: Motion | null;
  battle: BattleState | null;
  pending: Pending;
  winner: number | null;
  /** 게임이 끝나면 순위 (플레이어 번호, 1위부터) */
  ranking: number[] | null;
  /** 이 방에서 나오는 아이템 (룰 프리셋) */
  itemPool: ItemId[];
  /** 전투 없음 방: 상대 유닛과 싸우지 않음 (수문장은 그대로) */
  noBattle?: boolean;
  /** 바퀴 제한 안에 아무도 도착하지 못해 끝남 → 등유 전원 몰수 [원작: 시간 내 골인이 없으면 전원 몰수] */
  forfeit?: boolean;
  nextId: number;
}

export type EventType =
  | 'setup'
  | 'turn'
  | 'ability'
  | 'item'
  | 'move-roll'
  | 'move'
  | 'merge'
  | 'jail'
  | 'tile'
  | 'warp'
  | 'battle-start'
  | 'battle-roll'
  | 'card'
  | 'battle-result'
  | 'retreat'
  | 'gauge'
  | 'over';

export interface GameEvent {
  type: EventType;
  text: string;
  player?: number;
  unit?: string;
  tile?: TileId;
  dice?: number[];
  /** move-roll: 이동 주사위 면 수 (4 = 4면체, 6 = 6면체). 화면이 맵 위에 그 모양으로 굴림 */
  sides?: number;
  /** move-roll: 결국 움직일 칸 수 (운·어빌리티 보정 포함) */
  steps?: number;
  roll?: BattleRoll;
  /** battle-start: 공격받는 쪽 */
  target?: Target;
}
