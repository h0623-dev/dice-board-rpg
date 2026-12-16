/**
 * 장 첫머리 글귀 [제안: 기획서 2-4절 「6장 = 맵 6개, 처음 하는 맵에서만 장 첫머리 그림 1장과 글귀 3줄」].
 * 규칙에는 영향 없음. 그림은 아직 없고 맵 배경 위에 글만 띄움.
 */
export interface Chapter {
  /** 장 번호. 0 = 외전 (본편 6장 밖의 맵) */
  no: number;
  title: string;
  lines: [string, string, string];
}

export const CHAPTERS: Record<string, Chapter> = {
  'ring-woods': {
    no: 1,
    title: '첫 긴 밤의 국경',
    lines: ['해가 지자 국경 숲의 등불이 하나씩 꺼졌다.', '떨리는 손의 등불 수련생이 처음으로 불씨를 옮겨 붙였다.', '세 갈래 길 끝, 첫 등불 탑이 아직 빛나고 있다.'],
  },
  'gate-corridor': {
    no: 2,
    title: '네 기사단이 모인 왕도',
    lines: ['무너진 왕도의 성문마다 다른 기사단의 문장이 걸렸다.', '로칸은 진홍·청람·녹철·황금 네 깃발을 한자리에 모았다.', '성문을 지나는 자만이 탑에 닿는다.'],
  },
  'spiral-fort': {
    no: 3,
    title: '백 일을 버틴 요새',
    lines: ['녹철단은 나선 요새에서 백 일 동안 그림자를 막았다.', '그라움의 성벽과 오르시의 결계가 마지막까지 꺼지지 않았다.', '안쪽으로 감기는 길은 길고, 문은 엉뚱한 곳으로 이어진다.'],
  },
  'crimson-arena': {
    no: 4,
    title: '라겐이 사라진 밤',
    lines: ['진홍단 결투 원형장에 단 한 번의 패배가 기록되었다.', '그날 밤 라겐은 사라졌고, 비비안은 은 총알을 장전했다.', '세 갈래 결투장을 지나야 탑으로 가는 출구가 열린다.'],
  },
  'mirror-garden': {
    no: 5,
    title: '긴 밤을 맞힌 예언',
    lines: ['청람단의 거울 정원에서 세린은 긴 밤이 올 날을 맞혔다.', '거울 속 그림자는 오필에게만 말을 걸었다.', '연못을 사이에 둔 두 산책길, 어느 쪽이 빠를까.'],
  },
  'grand-march': {
    no: 6,
    title: '첫 등불 탑까지',
    lines: ['마지막 행군이 시작되었다. 탑 꼭대기에서 바르도스가 기다린다.', '로칸과 바르도스, 한때 형제였던 두 사람이 다시 칼을 든다.', '연대기의 마지막 장에 이름을 쓸 사람은 누구인가.'],
  },
  // 외전 [제안 2026-12-17]: 도착 칸이 셋인 맵
  'three-beacons': {
    no: 0,
    title: '세 봉화가 오른 밤',
    lines: ['긴 밤이 오자 들판 끝 세 봉화대에 동시에 불이 올랐다.', '어느 봉화든 먼저 지키는 소환사가 들판을 얻는다.', '가까운 길은 험하고, 먼 길은 넉넉하다.'],
  },
};

/**
 * 프롤로그 4장면 [제안: 기획서 2-4절 「처음 실행할 때, 그림 4장 + 글귀」].
 * 그림은 art/manifest.json의 prologue-1~4 (없으면 타이틀 그림을 어둡게 깔고 글만).
 */
export const PROLOGUE: { art: string; lines: [string, string] }[] = [
  { art: 'prologue-1', lines: ['백 년 전, 그림자 군주 바르도스가 첫 긴 밤을 불렀다.', '대륙 로웬의 등불이 하나둘 꺼져 갔다.'] },
  { art: 'prologue-2', lines: ['첫 등불 기사 로칸이 네 기사단의 깃발을 모았다.', '진홍·청람·녹철·황금, 네 불꽃이 밤을 끝냈다.'] },
  { art: 'prologue-3', lines: ['이제 다시 긴 밤이 오고 있다.', '「등불 전쟁 연대기」의 마지막 장은 아직 비어 있다.'] },
  { art: 'prologue-4', lines: ['첫 등불 탑에 먼저 닿는 소환사가 다음 시대를 이끈다.', '연대기에 당신의 이름을 쓰십시오.'] },
];

/**
 * 인물 관계 전투 제목줄 [제안: 기획서 2-4절 「둘이 맞붙으면 전투 제목줄이 「백 년 만의 재회」 — 글귀만」].
 * 규칙에는 영향 없음. 순서 상관없이 두 체스맨이 서로 다른 쪽에 있으면.
 */
export const RIVALRIES: { pair: [string, string]; title: string }[] = [
  { pair: ['rokan', 'bardos'], title: '백 년 만의 재회' },
  { pair: ['ragen', 'vivian'], title: '사라진 결투가를 쫓아서' },
  { pair: ['serin', 'luciel'], title: '긴 밤을 본 자, 끝낸 자' },
  { pair: ['nia', 'bardos'], title: '꿈의 주인과 꿈의 소녀' },
];

/** 양쪽 체스맨 목록에 관계가 있는 짝이 있으면 그 제목 */
export function rivalryTitle(a: readonly string[], b: readonly string[]): string | null {
  for (const r of RIVALRIES) {
    const [x, y] = r.pair;
    if ((a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))) return r.title;
  }
  return null;
}
