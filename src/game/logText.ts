// 진행 기록에 적을 글 [2026-12-29]: 상대 손패는 장 수만 보여야 하므로, 상대가 받은 카드 이름은 장 수로 바꿔 적음.
// 낸 카드·쓴 카드는 모두에게 보이는 것이라 그대로 둠.
import type { GameEvent, GameState } from '../rules';

/** seen: 이 사람의 손패를 지금 화면에서 봐도 되는지 */
export function logText(e: GameEvent, s: GameState | undefined, seen: (player: number) => boolean): string {
  const owner = e.player ?? s?.units.find((u) => u.id === e.unit)?.owner;
  // 합쳐져 사라진 유닛처럼 누구 것인지 모르면 가림
  if (owner !== undefined && seen(owner)) return e.text;
  if (e.type === 'setup') return e.text.replace(/ 시작 카드: (.+)$/, (_, list: string) => ` 시작 카드 ${list.split(', ').length}장`);
  if (e.type !== 'tile') return e.text;
  return e.text.replace(/^보물상자: 「.+」 획득$/, '보물상자: 카드 1장 획득').replace(/^축복의 칸: (.+) 획득$/, (_, list: string) => `축복의 칸: 카드 ${list.split(', ').length}장 획득`);
}
