import { describe, expect, it } from 'vitest';
import { addGame, chronicleEntry, createGame, applyAction, botAction, emptySave, sampleConfig } from '../src/rules';
import {
  TRANSFER_BYTES,
  TRANSFER_CODE,
  TRANSFER_KEYS,
  TRANSFER_MAX,
  TRANSFER_TTL,
  applyTransfer,
  checkTransfer,
  codeFrom,
  normalizeCode,
  packTransfer,
  parseTransferIndex,
  pruneTransfers,
  showCode,
  summarizeTransfer,
} from '../src/net/transfer';

function playedSave(): string {
  const config = sampleConfig(5, 2);
  let state = createGame(config).state;
  while (state.pending.kind !== 'over' && state.turn.number < 400) state = applyAction(state, botAction(state)).state;
  const save = addGame({ ...emptySave(), name: '등불지기', prologueSeen: true, cards: { kay: 2, ragen: 1 } }, chronicleEntry(state, [0], '2026-12-16T01:00:00.000Z'));
  return JSON.stringify(save);
}

describe('기록을 다른 기기로 옮기기', () => {
  it('옮기는 칸만 모으고, 받은 기록을 새 기기에 덮어씀 (없는 칸은 지움)', () => {
    const from = new Map<string, string>([
      ['dbr-chronicle', playedSave()],
      ['dbr-speed', '3'],
      ['dbr-client', '기기번호는안옮김'],
      ['dbr-ongoing', '하다만판'],
    ]);
    const data = packTransfer((k) => from.get(k) ?? null);
    expect(Object.keys(data.items).sort()).toEqual(['dbr-chronicle', 'dbr-speed']);
    const checked = checkTransfer(JSON.parse(JSON.stringify(data)));
    expect(typeof checked).toBe('object');

    const to = new Map<string, string>([
      ['dbr-chronicle', JSON.stringify(emptySave())],
      ['dice-sfx', 'off'],
      ['dbr-client', '새기기'],
    ]);
    applyTransfer(data, (k, v) => to.set(k, v), (k) => to.delete(k));
    expect(to.get('dbr-chronicle')).toBe(from.get('dbr-chronicle'));
    expect(to.get('dbr-speed')).toBe('3');
    expect(to.has('dice-sfx')).toBe(false);
    expect(to.get('dbr-client')).toBe('새기기');
  });

  it('전투 늘 빠르게 설정도 옮김 [제안 2026-12-19]', () => {
    expect(TRANSFER_KEYS).toContain('dbr-battle-fast');
    const from = new Map<string, string>([
      ['dbr-chronicle', playedSave()],
      ['dbr-battle-fast', '1'],
    ]);
    const data = packTransfer((k) => from.get(k) ?? null);
    expect(typeof checkTransfer(JSON.parse(JSON.stringify(data)))).toBe('object');
    const to = new Map<string, string>();
    applyTransfer(data, (k, v) => to.set(k, v), (k) => to.delete(k));
    expect(to.get('dbr-battle-fast')).toBe('1');
  });

  it('요약: 이름·판 수·승리·등유·카드 장 수', () => {
    const s = summarizeTransfer({ version: 1, items: { 'dbr-chronicle': playedSave() } });
    expect(s.name).toBe('등불지기');
    expect(s.games).toBe(1);
    expect(s.cards).toBe(3);
    expect(s.oil).toBeGreaterThanOrEqual(0);
  });

  it('모양이 틀리거나 모르는 칸·너무 큼·연대기 없음은 거절', () => {
    const ok = playedSave();
    expect(checkTransfer(null)).toContain('모양');
    expect(checkTransfer({ version: 2, items: {} })).toContain('모양');
    expect(checkTransfer({ version: 1, items: [] })).toContain('모양');
    expect(checkTransfer({ version: 1, items: { 'dbr-chronicle': ok, 'dbr-server': 'http://x' } })).toContain('모르는');
    expect(checkTransfer({ version: 1, items: { 'dbr-chronicle': ok, 'dbr-speed': 3 } })).toContain('모르는');
    expect(checkTransfer({ version: 1, items: { 'dbr-chronicle': ok, 'dbr-replays': 'x'.repeat(TRANSFER_BYTES) } })).toContain('너무');
    expect(checkTransfer({ version: 1, items: { 'dbr-speed': '3' } })).toContain('연대기');
    expect(checkTransfer({ version: 1, items: { 'dbr-chronicle': '{깨짐' } })).toContain('연대기');
    expect(TRANSFER_KEYS).not.toContain('dbr-client');
  });

  it('코드: 헷갈리는 글자 없이 8자, 입력은 띄어쓰기·줄표·소문자도 받음', () => {
    const code = codeFrom(new Uint8Array([0, 1, 2, 3, 250, 251, 252, 255]));
    expect(code).toMatch(TRANSFER_CODE);
    expect(code).not.toMatch(/[01IO]/);
    expect(showCode('ABCDEFGH')).toBe('ABCD-EFGH');
    expect(normalizeCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(TRANSFER_CODE.test('ABCD0FGH')).toBe(false);
  });

  it('서버 목록 정리: 24시간 지난 것과 개수 넘는 오래된 것을 지움', () => {
    const now = 10 * TRANSFER_TTL;
    const index = [
      { code: 'AAAAAAAA', at: now - TRANSFER_TTL - 1 },
      ...Array.from({ length: TRANSFER_MAX + 1 }, (_, i) => ({ code: codeFrom(new Uint8Array([i >> 5, i & 31, 2, 3, 4, 5, 6, 7])), at: now - i })),
    ];
    const { keep, drop } = pruneTransfers(index, now);
    expect(keep).toHaveLength(TRANSFER_MAX);
    expect(drop).toContain('AAAAAAAA');
    expect(drop).toHaveLength(2);
    expect(parseTransferIndex([{ code: 'bad', at: 1 }, { code: 'ABCDEFGH', at: 2 }, 'x'])).toEqual([{ code: 'ABCDEFGH', at: 2 }]);
  });
});
