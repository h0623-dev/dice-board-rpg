// 봇에게 물어보기 [제안] (2026-12-17): 보통 실력 봇이라면 지금 무엇을 할지 한 줄로.
// 판 메뉴에서 내 차례일 때만. 행동은 대신 내지 않음.
import { botAction, chessman, itemName, josa, keeperLabel, tileLabel, unitLabel, type Action, type GameState } from '../rules';

/** 행동 하나를 한국어 한 줄로 */
export function actionText(s: GameState, a: Action): string {
  const unit = (id: string) => {
    const u = s.units.find((x) => x.id === id);
    return u ? unitLabel(s, u) : '내 유닛';
  };
  switch (a.type) {
    case 'ability':
      return `${chessman(a.chessman).name}의 어빌리티를 쓰기`;
    case 'item':
      return `아이템 「${itemName(a.item)}」 쓰기`;
    case 'roll':
      return `${josa(unit(a.unit), '으로', '로')} 주사위 굴리기`;
    case 'merge':
      return `${josa(unit(a.unit), '을', '를')} ${unit(a.into)}에 합류시키기`;
    case 'branch':
      return `갈림길에서 ${tileLabel(s, a.tile)} 쪽으로 가기`;
    case 'attack': {
      if (!a.target) return '싸우지 않고 지나가기';
      if (a.target.kind === 'unit') return `${josa(unit(a.target.id), '을', '를')} 공격하기`;
      const id = a.target.id;
      const k = s.keepers.find((x) => x.id === id);
      return k ? `${josa(keeperLabel(k), '을', '를')} 공격하기` : '수문장을 공격하기';
    }
    case 'card':
      return a.item ? `전투 카드 「${itemName(a.item)}」 내기` : '전투 카드 내지 않기';
  }
}

/** 지금 차례에 보통 실력 봇이 할 일 (판이 끝났으면 null) */
export function advice(s: GameState): string | null {
  if (s.pending.kind === 'over') return null;
  return `봇이라면: ${actionText(s, botAction(s))}`;
}
