// 개인정보 처리방침 글. 화면은 PrivacyScene이 Phaser로 그림 (예전 public/privacy.html의 내용)

/** 문단 / 점 목록 / 기능별 표(줄마다 한 묶음) */
export type PrivacyBlock = string | { list: string[] } | { rows: { name: string; info: string; keep: string }[] };

export interface PrivacySection {
  title: string;
  blocks: PrivacyBlock[];
}

export const PRIVACY_DATE = '2026년 12월 29일';
export const PRIVACY_ISSUES = 'https://github.com/h0623-dev/dice-board-rpg/issues';

/** 이 이름의 주소로 들어오면 처리방침 화면부터 엶 (구글 로그인 설정에 등록한 주소라 바꾸지 않음) */
export const PRIVACY_FILE = 'privacy.html';

export function isPrivacyPath(pathname: string): boolean {
  return /\/privacy(\.html)?$/.test(pathname);
}

export const PRIVACY: readonly PrivacySection[] = [
  {
    title: '굴려라 기사단은',
    blocks: ['「굴려라 기사단」(이하 「게임」)은 브라우저에서 하는 주사위 보드게임입니다. 게임은 놀이에 꼭 필요한 정보만 다루며, 광고를 위한 추적이나 정보 판매를 하지 않습니다.'],
  },
  {
    title: '1. 로그인하지 않을 때',
    blocks: [
      '연대기·등유·가진 카드·다시보기·편성·설정은 내 기기(브라우저 저장소)에만 저장됩니다. 게임 운영자는 이 기록을 볼 수 없습니다.',
      '설정에서 「흔들어 굴리기」를 켜면 판을 하는 동안과 설정 화면에서 휴대폰의 움직임을 읽습니다. 이 기기 안에서 흔들었는지 알아보는 데만 쓰고, 저장하거나 보내지 않습니다.',
      '설정의 「기록 모두 지우기」나 브라우저의 사이트 데이터 삭제로 지울 수 있습니다.',
    ],
  },
  {
    title: '2. 구글 계정으로 로그인할 때',
    blocks: [
      '설정의 「구글 계정」에서 로그인하면 구글이 게임 서버에 신분 확인 토큰을 줍니다. 서버는 토큰이 진짜인지 확인한 뒤 다음만 저장합니다.',
      {
        list: [
          '구글 계정 번호를 바꾼 값(되돌릴 수 없게 바꾼 해시값) — 같은 계정을 알아보는 데만 씁니다.',
          '게임 기록 — 연대기(소환사 이름, 판 기록), 등유, 칭호, 가진 카드, 다시보기, 편성, 게임 설정.',
          '접속 표 — 기기마다 로그인을 유지하는 무작위 값(90일 동안 쓰지 않으면 사라짐).',
        ],
      },
      '구글 계정의 이름·이메일 주소·사진은 저장하지 않습니다. 로그인 때 구글에 요청하는 정보는 기본 신분 확인(openid)뿐입니다.',
    ],
  },
  {
    title: '3. 온라인 기능을 쓸 때',
    blocks: [
      {
        rows: [
          { name: '온라인 대전·대기실 채팅', info: '내가 정한 이름, 기기 번호(무작위 값), 채팅 글, 판 진행', keep: '대기실·방이 열려 있는 동안(최근 채팅 50줄). 판이 끝나고 방이 닫히면 지움' },
          { name: '오늘의 도전 순위표', info: '이름, 기기 번호, 순위·턴 수, 판 기록', keep: '3일' },
          { name: '판 다시보기 공유', info: '판 기록(이름 포함)', keep: '7일' },
          { name: '기록 옮기기 코드', info: '내 기기 기록 묶음', keep: '24시간' },
        ],
      },
      '채팅·이름·방 제목의 욕설은 서버가 가려서 보냅니다. 온라인 기능에 넣은 이름과 채팅은 함께 노는 다른 사람에게 보입니다.',
    ],
  },
  {
    title: '4. 처리 위탁과 보관 장소',
    blocks: [
      {
        list: [
          '게임 화면: 깃허브 페이지스(GitHub Pages)',
          '게임 서버와 저장소: 클라우드플레어(Cloudflare Workers·Durable Objects) — 서버가 국외에 있을 수 있습니다.',
          '로그인: 구글 로그인(Google)',
        ],
      },
    ],
  },
  {
    title: '5. 지우기와 로그아웃',
    blocks: [
      {
        list: [
          '설정 → 「구글 계정」 → 「계정 기록 지우기」: 서버에 저장된 계정 기록과 모든 기기의 접속 표를 바로 지웁니다.',
          '「로그아웃」: 이 기기의 접속만 끊고, 이 기기의 기록은 남깁니다.',
          '구글 계정 설정의 「서드 파티 앱 및 서비스」에서 게임 연결을 끊을 수도 있습니다.',
        ],
      },
    ],
  },
  {
    title: '6. 어린이',
    blocks: ['게임은 만 14세 미만 어린이의 정보를 따로 모으지 않습니다. 만 14세 미만이라면 보호자와 함께 이용해 주세요.'],
  },
  {
    title: '7. 문의',
    blocks: ['개인정보에 관한 문의와 삭제 요청은 게임 저장소의 문의 게시판에 남겨 주세요. 아래 단추로 열 수 있습니다.', 'github.com/h0623-dev/dice-board-rpg/issues'],
  },
  {
    title: '8. 바뀔 때',
    blocks: ['이 방침이 바뀌면 이 화면에 시행일과 함께 알립니다.'],
  },
];
