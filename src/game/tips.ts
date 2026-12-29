// 처음 화면 「알아 두면 좋은 것」 [제안] (2026-12-17): 숨은 기능을 한 줄씩 알려 줌.
// 들어올 때마다 다른 줄부터, 누르면 다음 줄. 내 기록에서 나온 줄(다음 칭호·살 수 있는 찜 카드·이번 주 싼 카드)이 있으면 그것부터.
import { CHESSMEN, MAX_COPIES, cardPrice, forSale, marketFor, nearestAchievement, priceTag, type ChronicleSave } from '../rules';

export const TIPS: readonly string[] = [
  '갈림길 단추에는 그 길로 가면 몇 칸째 어디에 멈추는지 적혀 있어요.',
  '판 위쪽 플레이어 깃발을 누르면 남은 칸·손패·걸린 효과를 볼 수 있어요.',
  '판 메뉴 「한 수 무르기」로 방금 고른 것을 되돌릴 수 있어요.',
  '판 메뉴 「자동 진행」을 켜면 내 차례를 봇에게 맡길 수 있어요.',
  '어떻게 둘지 모르겠으면 판 메뉴 「봇에게 물어보기」를 눌러 봐요.',
  '진행 기록 창에서 전투·카드·내 차례만 골라 볼 수 있어요.',
  '글자가 작으면 설정에서 「돋보기」를 켜세요. 두 배로 보여요.',
  '설정에서 「흔들어 굴리기」를 켜면 휴대폰을 흔들어 주사위를 굴려요.',
  '모르는 말이 나오면 ☰ 메뉴 「규칙 안내 · 찾기」에서 찾아보세요.',
  '규칙 안내 「전투 계산」에서 주사위와 지력으로 이길 확률을 셈해 봐요.',
  '공격할 상대를 고를 때 단추마다 이길 확률이 적혀 있어요.',
  '도감에서 「다른 체스맨과 비교」를 누르면 맞붙었을 때 이길 확률도 보여요.',
  '대기방 맵 줄의 「미리보기」로 길 모양과 도착까지 칸 수를 볼 수 있어요.',
  '오늘의 도전은 날마다 모두 같은 판이에요. 하루도 거르지 않으면 연속 일수가 쌓여요.',
  '결과 창 「판 요약」에서 이 판의 명장면을 다시 볼 수 있어요.',
  '다시보기 중 진행 막대를 누르면 그 장면으로 바로 가요.',
  '다시보기 중 「직접 해 보기」를 누르면 그 장면부터 내가 이어서 둘 수 있어요.',
  '처음 화면의 「한 수 문제」로 카드를 쓸 때와 아낄 때를 연습할 수 있어요.',
  '잘 둔 판은 「자랑」에서 도전장으로 보내 친구와 겨뤄 보세요.',
  '온라인 판에서는 왼쪽 위 「말하기」로 인사를 바로 보낼 수 있어요.',
  '듣기 싫은 말은 「말 가리기」로 내 기기에서만 가릴 수 있어요.',
  '한눈팔았다면 내 차례에 판 아래 「그동안」 줄을 눌러 보세요.',
  '편성을 잘못 바꿨다면 편성 화면의 「되돌리기」를 누르세요.',
  '누구 말인지 헷갈리면 발밑 무늬를 보세요. 위쪽 이름 옆 무늬와 같아요.',
  '「매설 화약」은 나도 밟을 수 있어요. 놓기 전에 「나」 옆의 퍼센트를 꼭 보세요.',
  '싸우기 전에 막대를 보세요. 진한 초록이 길수록 상대를 출발점으로 보내기 쉬워요.',
  '굴리기 전에 「닿는 칸 보기」를 누르면 어느 칸에 얼마나 자주 멈추는지 보여요.',
  '처음 하는 친구에게는 「규칙」 화면의 「배우기」를 알려 주세요. 눌러 보며 배워요.',
  '칭호를 얻으면 내 주사위의 새 빛깔이 열려요. 내 연대기에서 골라요.',
  '판이 끝난 뒤 「되짚기」를 누르면 가장 아쉬웠던 수를 알려 줘요.',
  '판 도중 창을 닫아도 「하다 만 판 이어 하기」로 그 자리부터 이어 해요.',
  '다른 기기로 옮길 때는 설정 「다른 기기로 옮기기」에서 코드를 받아요.',
];

/** i번째 도움말 (음수·넘침도 돌아가며) */
export function tipAt(i: number): string {
  const n = TIPS.length;
  return TIPS[((Math.floor(i) % n) + n) % n];
}

/** 내 기록에서 나온 도움말 [제안 2026-12-17] */
export function personalTips(save: ChronicleSave, mapIds: readonly string[], week: string): string[] {
  const out: string[] = [];
  const near = nearestAchievement(save, mapIds);
  if (near) out.push(`다음 칭호 「${near.name}」까지 ${near.now}/${near.goal} · ${near.how}`);
  const market = marketFor(save, week);
  const wish = (save.wish ?? []).filter((id) => (save.cards[id] ?? 0) < MAX_COPIES && cardPrice(id, market) <= save.oil);
  if (wish.length) out.push(`찜한 카드 ${wish.length}장을 지금 살 수 있어요 · 불씨 보관소`);
  const cheap = CHESSMEN.filter((c) => forSale(c) && (save.cards[c.id] ?? 0) < MAX_COPIES && priceTag(c.id, market) === 'cheap').length;
  if (cheap) out.push(`이번 주 「▼ 쌈」 카드가 ${cheap}장 있어요 · 불씨 보관소`);
  return out;
}
