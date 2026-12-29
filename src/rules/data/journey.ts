import type { BotLevel } from '../game/bot';

/**
 * 원정길 [제안 2026-12-29]: 혼자 하는 사람이 차례로 지나는 열두 구간. 맵·상대·봇 실력이 정해져 있고, 구간마다 별 셋.
 * 규칙은 보통 판과 같음. 이야기는 장 첫머리(chapters.ts)와 이어짐
 */
export type JourneyGoal =
  /** n턴 안에 이기기 */
  | { kind: 'turns'; n: number }
  /** 전투를 n번 이상 이기고 1위 */
  | { kind: 'battles'; n: number }
  /** 손패 카드를 n장까지만 쓰고 이기기 */
  | { kind: 'cards'; n: number }
  /** 어빌리티를 n번 쓰고 이기기 */
  | { kind: 'abilities'; n: number }
  /** 다른 편에서 가장 앞선 사람도 n칸 이상 남았을 때 이기기 */
  | { kind: 'lead'; n: number };

export interface JourneyFoe {
  name: string;
  /** 팀마다 「공격 방어 지원」 순서로 체스맨 id (혼자면 하나) */
  teams: string[];
  /** 나와 같은 편 (2:2 구간) */
  ally?: true;
}

export interface JourneyStage {
  id: string;
  mapId: string;
  title: string;
  line: string;
  bot: BotLevel;
  foes: JourneyFoe[];
  noBattle?: true;
  /** 귀띔 한 줄 (꼭 알아야 이길 만한 구간만) */
  hint?: string;
  /** 둘째·셋째 별 (첫 별은 늘 「이기기」) */
  goals: [JourneyGoal, JourneyGoal];
}

export const JOURNEY: readonly JourneyStage[] = [
  {
    id: 'border-post', mapId: 'ring-woods', title: '국경 초소', bot: 'easy',
    line: '초소를 지키던 견습생이 길을 막는다. 「그 등불, 진짜인지 보여 줘!」',
    foes: [{ name: '초소 견습생', teams: ['trainee-mage'] }],
    goals: [{ kind: 'battles', n: 1 }, { kind: 'turns', n: 20 }],
  },
  {
    id: 'courier-race', mapId: 'ring-woods', title: '전령들의 달리기', bot: 'normal', noBattle: true,
    line: '칼은 내려놓고 달리기만. 지붕 전령 케이가 먼저 출발선에 섰다.',
    hint: '서로 싸우지 않아요. 이동 2인 빠른 체스맨을 데려가세요',
    foes: [{ name: '지붕 전령대', teams: ['kay', 'trainee-rider'] }],
    goals: [{ kind: 'abilities', n: 3 }, { kind: 'turns', n: 14 }],
  },
  {
    id: 'broken-gate', mapId: 'gate-corridor', title: '무너진 성문', bot: 'easy',
    line: '성문은 무너졌어도 경비대장 브람은 아직 그 자리에 서 있다.',
    foes: [
      { name: '성문 경비대', teams: ['trainee-archer bram trainee-mage'] },
      { name: '떠돌이 광대', teams: ['ivo'] },
    ],
    goals: [{ kind: 'lead', n: 10 }, { kind: 'cards', n: 2 }],
  },
  {
    id: 'four-banners', mapId: 'gate-corridor', title: '네 깃발의 모임', bot: 'normal',
    line: '왕도 광장에 깃발 넷이 모였다. 먼저 닿는 쪽이 행군의 앞장을 선다.',
    foes: [
      { name: '진홍 견습대', teams: ['karn'] },
      { name: '청람 견습대', teams: ['hel pia'] },
      { name: '황금 견습대', teams: ['otto'] },
    ],
    goals: [{ kind: 'lead', n: 8 }, { kind: 'turns', n: 25 }],
  },
  {
    id: 'spiral-guard', mapId: 'spiral-fort', title: '나선 요새의 문지기', bot: 'normal',
    line: '백 일을 버틴 요새의 방패들. 부딪쳐서는 뚫기 어렵다.',
    foes: [{ name: '녹철 방패대', teams: ['falk greta vesna', 'sel'] }],
    goals: [{ kind: 'cards', n: 2 }, { kind: 'turns', n: 18 }],
  },
  {
    id: 'hundredth-night', mapId: 'spiral-fort', title: '백 일째 밤', bot: 'normal',
    line: '그림자 군단이 요새 안까지 스며들었다. 불씨를 지키며 빠져나가자.',
    foes: [
      { name: '그림자 선봉', teams: ['scorched-hand'] },
      { name: '안개 무리', teams: ['fog-wraith'] },
    ],
    goals: [{ kind: 'battles', n: 2 }, { kind: 'lead', n: 15 }],
  },
  {
    id: 'duel-invite', mapId: 'crimson-arena', title: '결투장의 초대', bot: 'normal',
    line: '사라졌던 라겐이 원형장에서 기다린다. 「한 번 더, 제대로 겨루자.」',
    foes: [{ name: '검은 결투가', teams: ['ragen belk toan'] }],
    goals: [{ kind: 'battles', n: 1 }, { kind: 'turns', n: 12 }],
  },
  {
    id: 'silver-bullet', mapId: 'crimson-arena', title: '은 총알', bot: 'normal',
    line: '비비안은 라겐을 쫓고, 처형인 휴고는 둘 다 쫓는다. 그 사이로 지나가야 한다.',
    foes: [
      { name: '은탄 사수', teams: ['vivian sel'] },
      { name: '처형인', teams: ['hugo'] },
    ],
    goals: [{ kind: 'abilities', n: 2 }, { kind: 'lead', n: 8 }],
  },
  {
    id: 'mirror-omen', mapId: 'mirror-garden', title: '거울 속 예언', bot: 'normal',
    line: '예언자 세린이 말한다. 「당신이 이기는 미래도, 지는 미래도 보여요.」',
    foes: [
      { name: '청람 예언단', teams: ['ilsa amon serin'] },
      { name: '거울 점술단', teams: ['nell mirel ophel'] },
    ],
    goals: [{ kind: 'battles', n: 1 }, { kind: 'turns', n: 16 }],
  },
  {
    id: 'three-fires', mapId: 'three-beacons', title: '세 봉화를 지켜라', bot: 'normal',
    line: '약속대로 케이의 전령대가 도우러 왔다. 둘이서 봉화대 하나를 먼저 지키자.',
    foes: [
      { name: '케이의 전령대', teams: ['kay', 'zara dol'], ally: true },
      { name: '그림자 약탈대', teams: ['scorched-hand belfry-gargoyle', 'soot-hound'] },
      { name: '용병대', teams: ['darro osric cassius'] },
    ],
    goals: [{ kind: 'abilities', n: 2 }, { kind: 'turns', n: 20 }],
  },
  {
    id: 'four-captains', mapId: 'gate-corridor', title: '네 단장의 시험', bot: 'normal',
    line: '성문 앞에 다시 깃발 넷. 이번에는 단장들이 직접 나섰다. 「앞장설 사람은 하나뿐이다.」',
    foes: [
      { name: '진홍 단장', teams: ['kaelen'] },
      { name: '녹철 단장', teams: ['theodric'] },
      { name: '청람 대주교', teams: ['aurel'] },
    ],
    goals: [{ kind: 'battles', n: 1 }, { kind: 'cards', n: 2 }],
  },
  {
    id: 'shadow-lord', mapId: 'grand-march', title: '그림자 군주', bot: 'hard',
    hint: '처음 받은 카드로는 어려워요. 불씨 보관소에서 모은 카드로 팀을 짜 보세요',
    line: '탑 꼭대기의 바르도스가 천천히 일어선다. 연대기의 마지막 장은 이제 당신 차례다.',
    foes: [{ name: '바르도스', teams: ['bardos'] }],
    goals: [{ kind: 'battles', n: 4 }, { kind: 'turns', n: 35 }],
  },
];
