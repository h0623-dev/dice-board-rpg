// 편성 코드 [제안 2026-12-28]: 편성을 짧은 글자로 바꿔 친구에게 보냄. 서버에 맡기지 않아 기한이 없음.
// 체스맨 한 장 = 4글자(이름표 15비트 + 자리 5비트), 끝에 확인 글자 2개. 브라우저·DOM 없이 글자만 다룸.
import { CHESSMEN, SLOT_ORDER, formationProblems, type UnitConfig } from '../rules';
import { homeUrl } from './invite';
import { CODE_ALPHABET, normalizeCode } from './transfer';

/** 글자 → 32비트 값 (FNV-1a) */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** 체스맨 id의 이름표. 명부 순서가 바뀌거나 새 체스맨이 들어와도 예전 코드가 그대로 통함 (겹치면 시험이 알려 줌) */
export function chessmanTag(id: string): number {
  const h = hash(id);
  return (h ^ (h >>> 15)) & 0x7fff;
}

const letters = (value: number, count: number): string => Array.from({ length: count }, (_, i) => CODE_ALPHABET[(value >>> (5 * (count - 1 - i))) & 31]).join('');
const check = (body: string): string => letters(hash(body) & 0x3ff, 2);

/** 편성 → 코드 (줄표 없음). 팀 순서는 그대로, 팀 안은 공격·방어·지원 순 */
export function formationCode(units: readonly UnitConfig[]): string {
  const body = units
    .flatMap((u) =>
      [...u.members]
        .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot))
        // 자리 0~2, 새 팀의 첫 장이면 +3
        .map((m, i) => letters((chessmanTag(m.chessman) << 5) | (SLOT_ORDER.indexOf(m.slot) + (i === 0 ? 3 : 0)), 4)),
    )
    .join('');
  return body + check(body);
}

/** 보여 줄 모양: ABCD-EFGH-…-YZ */
export function showFormationCode(code: string): string {
  return (code.match(/.{1,4}/g) ?? []).join('-');
}

/** 코드·주소·주소가 든 글에서 편성을 읽음. 글자가 틀렸거나 모르는 체스맨이면 null */
export function readFormationCode(input: string): UnitConfig[] | null {
  const link = /[?&]team=([A-Za-z0-9-]+)/.exec(input);
  const code = normalizeCode(link ? link[1] : input);
  const body = code.slice(0, -2);
  if (!body || body.length % 4 || body.length > 16 || [...code].some((c) => !CODE_ALPHABET.includes(c)) || check(body) !== code.slice(-2)) return null;
  const units: UnitConfig[] = [];
  for (let i = 0; i < body.length; i += 4) {
    const v = [...body.slice(i, i + 4)].reduce((n, c) => n * 32 + CODE_ALPHABET.indexOf(c), 0);
    const id = CHESSMEN.find((c) => chessmanTag(c.id) === v >>> 5)?.id;
    const at = v & 31;
    if (!id || at > 5 || (at < 3 && !units.length)) return null;
    if (at >= 3) units.push({ members: [] });
    units[units.length - 1].members.push({ chessman: id, slot: SLOT_ORDER[at % 3] });
  }
  return formationProblems(units, null).length ? null : units;
}

/** 편성 주소: 게임 주소 + ?team=코드 */
export function formationUrl(base: string, units: readonly UnitConfig[]): string {
  return `${homeUrl(base)}?team=${formationCode(units)}`;
}
