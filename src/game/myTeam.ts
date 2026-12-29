import type { Scene } from 'phaser';
import { DEFAULT_ROOM, Rng, autoFormation, defaultSeats, formationProblems, ownedIds, unownedInFormation, type RoomSettings, type Seat, type UnitConfig } from '../rules';
import { loadLobby, loadSave, storeLobby } from './save';

/** 대기방 설정을 판이 끝나고 돌아와도 그대로 두려고 registry에 보관 */
export const LOBBY_KEY = 'lobby-state';

const MADE_KEY = 'made-team';

type Lobby = { room: RoomSettings; seats: Seat[] };

/** 대기방 첫 자리에 짜 둔 내 편성. 없거나 가지지 않은 카드가 섞였으면 가진 카드로 새로 짬 */
export function myTeam(scene: Scene): UnitConfig[] {
  const st = (scene.registry.get(LOBBY_KEY) as Lobby | undefined) ?? loadLobby(1);
  const owned = ownedIds(loadSave());
  const fits = (units: UnitConfig[] | undefined): units is UnitConfig[] => !!units && formationProblems(units, null).length === 0 && unownedInFormation(units, owned).length === 0;
  // 새로 짠 편성은 켜져 있는 동안 기억 (창을 열 때마다 바뀌지 않게). 대기방에는 출발하거나 바꿀 때 적음
  const units = [st?.seats[0]?.units, scene.registry.get(MADE_KEY) as UnitConfig[] | undefined].find(fits);
  if (units) return structuredClone(units);
  const made = autoFormation(new Rng(Date.now() % 1_000_000_000), null, owned);
  scene.registry.set(MADE_KEY, made);
  return structuredClone(made);
}

/** 내 편성을 대기방 첫 자리에도 적음 (원정길에서 바꾼 편성을 대기방에서도 그대로) */
export function keepMyTeam(scene: Scene, units: UnitConfig[]): void {
  const seed = Date.now() % 1_000_000_000;
  const st = (scene.registry.get(LOBBY_KEY) as Lobby | undefined) ?? loadLobby(seed) ?? { room: { ...DEFAULT_ROOM }, seats: defaultSeats(seed) };
  const me = loadSave().name;
  st.seats[0] = { ...st.seats[0], ...(me ? { name: me } : {}), units: structuredClone(units) };
  scene.registry.set(LOBBY_KEY, st);
  storeLobby(st);
}
