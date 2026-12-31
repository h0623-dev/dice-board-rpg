/// <reference types="node" />
// Codex로 그림 그리기 도우미 (scripts/codex-art.ts에서 씀). 규칙만 모아 두어 테스트할 수 있게 함.
import { fileExists, type Manifest, type ManifestEntry } from './manifest';

/** Codex가 그리는 항목인가 (AGENTS.md: producer가 codex이거나 없음) */
export function isCodexItem(e: ManifestEntry): boolean {
  return (e.producer ?? 'codex') === 'codex';
}

/** 체스맨 id (chessman-card-ragen → ragen) */
export function chessmanOf(e: ManifestEntry): string | null {
  const m = e.id.match(/^chessman-(?:card|ref|piece)-(.+)$/);
  return m ? m[1] : null;
}

/** 이미 그림 파일이 있는 체스맨 카드 일러스트 (화풍 참고용) */
export function finishedCards(root: string, m: Manifest): ManifestEntry[] {
  return m.assets.filter((a) => a.kind === 'chessman-card' && (a.status === 'generated' || a.status === 'approved') && fileExists(root, a.path));
}

/** 화풍을 맞추려고 함께 보낼 참고 그림 (저장소 기준 경로) */
export function referencesFor(root: string, m: Manifest, e: ManifestEntry): string[] {
  // 다시 그리기(revise)면 고칠 원본을 맨 앞에
  const base = baseReferences(root, m, e);
  return e.status === 'revise' && fileExists(root, e.path) && !base.includes(e.path) ? [e.path, ...base] : base;
}

function baseReferences(root: string, m: Manifest, e: ManifestEntry): string[] {
  const cards = finishedCards(root, m);
  if (e.kind === 'chessman-card') {
    // 남자·여자 한 장씩 있으면 좋음: 라겐·미렐을 먼저, 없으면 앞에서 두 장
    const preferred = ['chessman-card-ragen', 'chessman-card-mirel'];
    const picked = [...cards.filter((c) => preferred.includes(c.id)), ...cards.filter((c) => !preferred.includes(c.id))];
    const style = picked.filter((c) => c.id !== e.id).slice(0, 2).map((c) => c.path);
    // 마물 카드: 같은 괴물의 수문장 그림을 맨 앞에 (생김새를 맞춤)
    const own = Array.isArray(e.references) ? (e.references as string[]).filter((r) => fileExists(root, r)) : [];
    return [...own, ...style];
  }
  if (e.kind === 'chessman-ref') {
    const card = cards.find((c) => c.id === `chessman-card-${chessmanOf(e)}`);
    return card ? [card.path] : [];
  }
  if (e.kind === 'chessman-piece') {
    // 같은 인물의 카드 일러스트 + 전신 기준 그림 (카드가 없으면 그릴 차례가 아님)
    const card = cards.find((c) => c.id === `chessman-card-${chessmanOf(e)}`);
    if (!card) return [];
    const ref = m.assets.find((a) => a.id === `chessman-ref-${chessmanOf(e)}` && (a.status === 'generated' || a.status === 'approved') && fileExists(root, a.path));
    return ref ? [card.path, ref.path] : [card.path];
  }
  if (e.kind === 'keeper') {
    // 같은 판 위에 서는 체스맨 말 그림과 화풍을 맞춤 (라겐·미렐 먼저)
    const pieces = m.assets.filter((a) => a.kind === 'chessman-piece' && (a.status === 'generated' || a.status === 'approved') && fileExists(root, a.path));
    const preferred = ['chessman-piece-ragen', 'chessman-piece-mirel'];
    return [...pieces.filter((p) => preferred.includes(p.id)), ...pieces.filter((p) => !preferred.includes(p.id))].slice(0, 2).map((p) => p.path);
  }
  if (e.kind === 'tile-icon') {
    // 한 세트로 보이게 이미 완성된 아이콘 2장 (보물상자 먼저). 아직 없으면 말 그림 1장으로 화풍만
    const icons = m.assets.filter((a) => a.kind === 'tile-icon' && a.id !== e.id && (a.status === 'generated' || a.status === 'approved') && fileExists(root, a.path));
    if (icons.length) return [...icons.filter((a) => a.id === 'tile-icon-chest'), ...icons.filter((a) => a.id !== 'tile-icon-chest')].slice(0, 2).map((a) => a.path);
    const piece = m.assets.find((a) => a.id === 'chessman-piece-ragen' && fileExists(root, a.path));
    return piece ? [piece.path] : [];
  }
  if (e.kind === 'theme-concept') {
    // 항목에 references가 있으면 그 그림들 (예: 혼합 테마는 앞선 시안), 없으면 카드 2장으로 화풍만 맞춤
    if (Array.isArray(e.references)) return (e.references as string[]).filter((r) => fileExists(root, r));
    // 테마 시안: 지금 게임 카드 일러스트 2장으로 애니메이션풍 화풍만 맞춤
    const preferred = ['chessman-card-ragen', 'chessman-card-mirel'];
    return cards.filter((c) => preferred.includes(c.id)).map((c) => c.path);
  }
  if (e.kind === 'item-card') {
    // 이미 그린 아이템 카드 (진지 교대가 기준) 2장으로 화풍·구도를 맞춤
    const done = m.assets.filter((a) => a.kind === 'item-card' && a.id !== e.id && (a.status === 'generated' || a.status === 'approved') && fileExists(root, a.path));
    return [...done.filter((a) => a.id === 'item-card-swap'), ...done.filter((a) => a.id !== 'item-card-swap')].slice(0, 2).map((a) => a.path);
  }
  if (e.kind === 'ui-texture' || e.kind === 'ui-part') {
    // A안 화면 시안 2장으로 장식 모양·색을 맞춤
    return ['art/concepts/theme-a-screen.png', 'art/concepts/theme-a-battle.png'].filter((r) => fileExists(root, r));
  }
  if ((e.kind === 'key-art' || e.kind === 'battle-concept' || e.kind === 'scene-bg') && Array.isArray(e.references)) {
    // 타이틀 키 아트: 앞선 테마 시안 + 등장인물 카드 (인물 얼굴·옷을 맞춤)
    return (e.references as string[]).filter((r) => fileExists(root, r));
  }
  if (e.kind === 'chessman-pose' && Array.isArray(e.references)) {
    // 같은 인물의 말 그림(서 있는 모습) + 카드 일러스트
    return (e.references as string[]).filter((r) => fileExists(root, r));
  }
  if (e.kind === 'fx') {
    // 전투 효과 그림: 전투 화면 사진(크기감·색) + 먼저 그린 효과 그림 1장(선·채색을 한 세트로)
    const done = m.assets.filter((a) => a.kind === 'fx' && a.id !== e.id && (a.status === 'generated' || a.status === 'approved') && fileExists(root, a.path));
    const first = done.find((a) => a.id === 'fx-impact') ?? done[0];
    // 캐릭터 전용 타격 효과는 그 캐릭터의 카드·수문장 그림을 함께 (색·소재를 맞춤)
    const own = Array.isArray(e.references) ? (e.references as string[]) : [];
    return ['art/refs/battle/battle-now.webp', ...(first ? [first.path] : []), ...own].filter((r) => fileExists(root, r));
  }
  if (e.kind === 'map-bg') {
    // 길(발판 자리)이 어디인지 알려 주는 배치 안내도 (npm run map-guide)
    const guide = `art/refs/maps/${e.id.replace(/^map-bg-/, '')}-layout.png`;
    // 두 번째: 사용자가 「게임 느낌」으로 고른 맵 배경 (화풍만 맞춤)
    const style = 'art/refs/maps/style-ring-woods.webp';
    return [guide, style].filter((r) => fileExists(root, r));
  }
  return [];
}

export interface Pending {
  ready: ManifestEntry[];
  /** 아직 못 그리는 것과 이유 */
  waiting: { entry: ManifestEntry; reason: string }[];
}

/** Codex가 그릴 차례인 항목. 3D 기준 그림은 같은 체스맨의 카드 일러스트가 먼저 있어야 함 */
export function pendingCodexArt(root: string, m: Manifest, kinds?: readonly string[]): Pending {
  const todo = m.assets.filter((a) => isCodexItem(a) && (a.status === 'requested' || a.status === 'revise') && (!kinds || kinds.includes(a.kind)));
  const out: Pending = { ready: [], waiting: [] };
  for (const e of todo) {
    if ((e.kind === 'chessman-ref' || e.kind === 'chessman-piece') && referencesFor(root, m, e).length === 0) {
      out.waiting.push({ entry: e, reason: `카드 일러스트 chessman-card-${chessmanOf(e)}가 먼저 필요` });
    } else out.ready.push(e);
  }
  return out;
}

/** codex exec에 줄 지시문 */
export function codexPrompt(e: ManifestEntry, refs: readonly string[]): string {
  refs = [...refs];
  const lines = [`art/manifest.json의 ${e.id} 항목 하나만 AGENTS.md의 아트 작업 절차대로 처리해 줘.`, ''];
  const revising = e.status === 'revise' && refs[0] === e.path;
  if (revising) {
    lines.push(`- 다시 그리기야. 첨부한 첫 그림(${e.path.split('/').pop()})이 고칠 원본이야. manifest 항목 notes의 「고칠 점」만 고치고 구도·인물·색은 그대로 둬. 원본을 바탕으로 편집해. 나머지 첨부 그림은 화풍 참고용이야.`);
    refs = refs.slice(1);
  }
  if (e.kind === 'chessman-card' && refs.length && Array.isArray(e.references)) {
    const own = refs.filter((r) => (e.references as string[]).includes(r));
    const style = refs.filter((r) => !own.includes(r));
    lines.push(
      `- 첨부한 그림 중 ${own.map((r) => r.split('/').pop()).join(', ')}은 이 게임 판에 이미 있는 같은 괴물(수문장)이야. 생김새·색·빛나는 금을 그대로 맞춰서 카드 일러스트로 다시 그려 줘.`,
      `- 나머지 첨부 그림(${style.map((r) => r.split('/').pop()).join(', ')})은 완성된 체스맨 카드 일러스트야. 화풍(선, 셀 채색, 색감, 인물 크기, 단색 그라데이션 배경과 반짝임)만 맞추고 인물은 따라 그리지 마.`,
    );
  } else if (e.kind === 'chessman-card' && refs.length) {
    lines.push(
      `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 이 게임에서 이미 완성된 체스맨 카드 일러스트야. 화풍(애니메이션풍 깔끔한 선, 셀 채색, 색감, 허리 위 구도, 인물 크기, 단색 그라데이션 배경과 반짝임)을 똑같이 맞춰 줘. 첨부 그림의 인물을 따라 그리지 말고 manifest 항목 prompt에 적힌 인물을 그려.`,
    );
  } else if (e.kind === 'chessman-piece' && refs.length) {
    lines.push(`- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 같은 인물의 카드 일러스트와 전신 기준 그림이야. 얼굴·머리·옷·무기·색을 똑같이 맞춰서, manifest prompt대로 게임 판 위에 세울 전신 말 그림을 그려. 배경은 반드시 투명(알파 채널)으로, 받침대·그림자·바닥 없이.`);
  } else if (e.kind === 'keeper' && refs.length) {
    lines.push(
      `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 이 게임 판 위에 서는 체스맨 말 그림이야. 선 굵기·셀 채색·색감·명암을 똑같이 맞추되 인물을 따라 그리지 말고, manifest prompt에 적힌 수문장 몬스터를 그려. 배경은 반드시 투명(알파 채널)으로, 받침대·그림자·바닥 없이.`,
    );
  } else if (e.kind === 'tile-icon' && refs.length) {
    const isIcon = refs.some((r) => r.includes('/tiles/'));
    lines.push(
      isIcon
        ? `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 같은 세트로 이미 완성된 발판 아이콘이야. 외곽선 굵기·채색·명암·크기감·여백을 똑같이 맞춰서 한 세트로 보이게, manifest prompt의 상징 하나만 그려. 배경은 반드시 투명(알파 채널)으로, 받침 원판·테두리 없이.`
        : `- 첨부한 그림(${refs[0].split('/').pop()})은 이 게임의 체스맨 말 그림이야. 외곽선·셀 채색·색감을 맞추되 인물은 그리지 말고, manifest prompt의 상징 하나만 게임 아이콘으로 그려. 배경은 반드시 투명(알파 채널)으로, 받침 원판·테두리 없이.`,
    );
  } else if (e.kind === 'map-bg' && refs.length) {
    lines.push(
      `- 첨부한 그림(${refs[0].split('/').pop()})은 게임 판의 배치 안내도야. 갈색 선과 점은 나중에 게임 코드가 육각형 발판을 얹을 길 자리야. 안내도와 똑같은 구도·위치로 지형을 그리고, 갈색 띠 자리에는 띠 폭 그대로 밝은 흙길(작은 자갈 섞인)을 그려. 그 길 위에는 나무·바위·건물·물을 두지 마. 안내도의 점·바탕색 자체와 육각형 발판은 그리지 마. 화면 밖으로 잘리지 않게 안내도 전체를 같은 비율로 채워.`,
    );
    if (refs[1]) lines.push(`- 두 번째 첨부 그림(${refs[1].split('/').pop()})은 사용자가 고른 이 게임의 맵 화풍이야. 진한 색·또렷한 외곽선·셀 채색·높은 시점·가장자리 절벽처럼 화풍과 밝기만 맞추고, 지형·건물·배치는 베끼지 말고 manifest prompt대로 새로 그려.`);
  } else if (e.kind === 'item-card' && refs.length) {
    lines.push(
      `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 같은 세트로 이미 완성된 아이템 카드 그림이야. 선 굵기·셀 채색·색감·빛 효과를 맞춰 한 세트로 보이게, manifest prompt의 물건 하나를 가운데에 크게 그려. 사람·손·글자·숫자·테두리는 넣지 마. 게임에서는 카드 가운데 위쪽(높이 10~80%)만 작게 보이니 물건이 그 안에 다 들어가야 해.`,
    );
  } else if (e.kind === 'battle-concept' && refs.length) {
    lines.push(
      `- 첨부한 첫 그림(${refs[0].split('/').pop()})은 지금 게임의 전투 화면을 찍은 것이야 (휴대폰 세로 화면, 위에 두 자리 점수, 양쪽 육각 발판 위 캐릭터, 가운데 VS, 발판 아래 주사위). 이 화면 배치와 게임 판 분위기는 그대로 두고, manifest prompt에 적힌 만화 같은 타격 연출이 터지는 한순간을 그린 연출 시안으로 만들어 줘.`,
      `- 나머지 첨부 그림(${refs.slice(1).map((r) => r.split('/').pop()).join(', ')})은 등장 캐릭터의 카드·말 그림이야. 같은 얼굴·머리·옷·무기로 그려. 점수·이름띠 같은 화면 글자는 빈 띠나 도형으로 두고, manifest prompt가 따로 허락한 효과음 글자만 넣어 (넣는다면 한국어로만).`,
    );
  } else if (e.kind === 'chessman-pose' && refs.length) {
    lines.push(
      `- 첫 첨부 그림(${refs[0].split('/').pop()})은 이 인물의 게임 판 말 그림(서 있는 모습)이고, 두 번째(${refs[1]?.split('/').pop() ?? '없음'})는 같은 인물의 카드 일러스트야. 얼굴·머리·옷·무기·색·선 굵기·채색을 똑같이 맞추고, manifest prompt의 동작 자세 하나만 전신으로 그려.`,
      '- 전투 화면에서 서 있는 말 그림과 번갈아 보이는 동작 그림이야. 인물 크기·비례가 말 그림과 같아야 하고, 반드시 왼쪽을 향해 움직이는 자세로 (말 그림처럼 왼쪽으로 3/4 돌아선 모습). 효과·바닥·그림자 없이 배경은 반드시 투명(알파 채널).',
    );
  } else if (e.kind === 'fx' && refs.length) {
    lines.push(
      `- 첨부한 첫 그림(${refs[0].split('/').pop()})은 이 게임의 전투 화면이야. 이 위에 겹쳐 터질 만화 게임풍 타격 효과 그림 한 장을 만들어 줘. 화면·인물·발판은 그리지 말고 효과 하나만, 굵은 외곽선과 셀 채색, 선명한 색으로.`,
      ...(refs[1] ? [`- 두 번째 첨부 그림(${refs[1].split('/').pop()})은 같은 세트로 먼저 만든 효과 그림이야. 외곽선 굵기·채색 단계·빛 번짐을 똑같이 맞춰 한 세트로 보이게 해.`] : []),
      ...(refs[2] ? [`- 세 번째 첨부 그림(${refs[2].split('/').pop()})은 이 효과를 쓰는 캐릭터야. 그 캐릭터의 색·무기·능력 소재를 효과에 담되, 캐릭터·사람·손·무기 전체는 그리지 말고 타격이 터지는 효과만 그려.`] : []),
      '- 배경은 반드시 투명(알파 채널)이어야 해. 검은 바탕·흰 바탕·체크무늬 바탕을 그리면 안 돼. 효과가 그림 가장자리에서 잘리지 않게 여백을 조금 둬.',
    );
  } else if (e.kind === 'scene-bg' && refs.length) {
    if (refs[0].endsWith('-layout.png')) lines.push(`- 첫 첨부 그림(${refs[0].split('/').pop()})은 길 배치 안내도야. 갈색 띠와 점의 자리에 똑같이 길과 빈터를 그리고, 점 자리는 게임이 표지를 얹으니 평평하게 비워 둬. 안내도의 단색 선·점 자체는 그리지 마.`);
    const looks = refs.filter((r) => !r.endsWith('-layout.png'));
    if (looks.length) lines.push(`- 첨부한 그림(${looks.map((r) => r.split('/').pop()).join(', ')})은 이 게임의 완성된 그림이야. 화풍(선, 셀 채색, 색감, 빛)과 장소의 건물·소재만 맞추고, 구도와 시점은 manifest prompt대로 새로 그려.`);
    lines.push('- 게임 화면 뒤에 깔리는 배경이야. 사람·동물·괴물은 그리지 마. 화면이 좁으면 양옆이 잘리니 중요한 것은 가로 가운데 70% 안에 둬.');
  } else if (e.kind === 'key-art' && refs.length) {
    lines.push(
      `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')}) 중 체스맨 카드는 등장인물이야 (테마 시안이 함께 있으면 분위기·빛·색만 가져와). 인물은 카드와 같은 얼굴·머리색·옷·무기로 그려. manifest prompt의 세로 구도(제목 자리·단추 자리 비우기)를 꼭 지키고, 글자·로고는 넣지 마.`,
    );
  } else if (e.kind === 'theme-concept' && refs.length && Array.isArray(e.references)) {
    lines.push(
      `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 앞서 만든 테마 시안과 체스맨 카드야. manifest 항목 notes에 적힌 대로 어떤 그림에서 무엇(화면 장식 / 인물 분위기 / 화풍)을 가져올지 따르고, 그림을 그대로 베끼지 말고 manifest prompt의 장면을 새로 그려. 게임 테마 시안이라 글자는 넣지 마 (화면 예시의 글자 자리는 빈 띠나 도형으로).`,
    );
  } else if (e.kind === 'theme-concept' && refs.length) {
    lines.push(
      `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 이 게임의 체스맨 카드 일러스트야. 애니메이션풍 선·셀 채색·인물 비례(6~7등신)·색감만 맞추고, 인물은 따라 그리지 말고 manifest prompt의 장면을 그려. 게임 테마 시안이라 글자는 넣지 마 (화면 예시의 글자 자리는 빈 띠나 도형으로).`,
    );
  } else if ((e.kind === 'ui-texture' || e.kind === 'ui-part') && refs.length) {
    lines.push(
      e.kind === 'ui-texture'
        ? `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 이 게임 화면 시안이야. 그 안의 가죽·양피지 질감과 색을 맞춰서, manifest prompt의 바탕 질감 한 장만 그려. 화면 시안 자체·인물·글자·단추는 그리지 마. 위아래·좌우 끝이 이어 붙여도 이음매가 안 보이게 (seamless tile), 평평하게 정면에서, 큰 얼룩이나 한쪽만 밝은 빛 없이 고르게.`
        : `- 첨부한 그림(${refs.map((r) => r.split('/').pop()).join(', ')})은 이 게임 화면 시안이야. 그 안의 장식 부품과 같은 화풍·색·광택으로, manifest prompt의 부품 하나만 정면에 가깝게 그려. 배경은 반드시 투명(알파 채널), 그림자·바닥·글자·숫자 없이.`,
    );
  } else if (e.kind === 'chessman-ref' && refs.length) {
    lines.push(`- 첨부한 그림(${refs[0].split('/').pop()})은 같은 인물의 카드 일러스트야. 얼굴·머리·옷·무기·색을 똑같이 맞춰서, manifest prompt대로 전신 정면 A자 자세 기준 그림을 그려.`);
  }
  lines.push(
    '- 인체·소품 검수 (반드시): 다 그린 뒤 인물마다 손·얼굴·들고 있는 물건을 크게 확대해서 확인해. 손가락은 다섯 개, 길이와 마디가 자연스럽고 갈고리처럼 꺾이거나 지나치게 길면 안 돼. 모든 손은 그 인물의 팔에 이어져야 하고, 주인 없는 손이나 남는 손이 있으면 안 돼. 들고 있는 물건(검·지팡이·총·병·책)은 그 손이 실제로 쥐고 있어야 하고, 팔이 물건을 뚫고 지나가면 안 돼. 등불은 한 손이 손잡이 고리를 쥐고 아래로 매달리거나, 벽 걸이 쇠막대 끝의 고리·사슬에 매달리거나, 받침 기둥 위에 얹혀야 해. 공중에 떠 있거나 걸이와 떨어져 있으면 안 돼. 틀린 곳이 있으면 그 부분을 편집해서 고치고 다시 확인해 (최대 3번). 그래도 남은 문제는 마무리 보고에 적어.',
    `- 크기는 ${e.size ?? 'manifest의 size'}에 가깝게, ${e.kind === 'battle-concept' || e.kind === 'fx' ? '테두리 없이 (글자는 prompt가 허락한 한국어 효과음만)' : '글자·테두리 없이'}.${e.transparent ? ' 투명 배경을 유지해.' : ''}`,
    `- built-in image_gen 도구로 만들고, 결과를 항목의 path(${e.path})에 저장해. 확장자에 맞는 형식으로 저장하기 어려우면 PNG로 저장하고 path의 확장자를 .png로 바꿔.`,
    `- manifest 항목을 갱신해: status generated, generatedAt 오늘 날짜, finalPrompt, tool image_gen, 실제 크기가 다르면 notes에 적기. producer는 바꾸지 마.`,
    '- git 커밋·푸시는 하지 마. 이 항목의 그림 파일과 manifest 말고 다른 파일은 건드리지 마.',
    '- 공개 저장소야. manifest에는 저장소 기준 상대 경로만 쓰고, 내 컴퓨터의 절대 경로나 사용자 이름은 쓰지 마.',
    '- 끝나면 저장한 파일 경로와 실제 크기를 한 줄로 알려 줘.',
  );
  return lines.join('\n');
}
