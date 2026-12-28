import { describe, expect, it } from 'vitest';
import { chessmanTag, formationCode, formationUrl, readFormationCode, showFormationCode } from '../src/net/formation-code';
import { withoutInvite } from '../src/net/invite';
import { CHESSMEN, Rng, autoFormation, type UnitConfig } from '../src/rules';

const team: UnitConfig[] = [
  { members: [{ chessman: 'ragen', slot: 'attack' }, { chessman: 'trainee-shield', slot: 'defense' }, { chessman: 'mirel', slot: 'intellect' }] },
  { members: [{ chessman: 'toan', slot: 'attack' }] },
];

describe('편성 코드', () => {
  it('체스맨 이름표가 서로 겹치지 않는다', () => {
    expect(new Set(CHESSMEN.map((c) => chessmanTag(c.id))).size).toBe(CHESSMEN.length);
  });

  it('자동 편성 500가지가 코드로 갔다가 그대로 돌아온다', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 500; i++) {
      const units = autoFormation(rng, null);
      const back = readFormationCode(formationCode(units))!;
      expect(back.map((u) => new Set(u.members.map((m) => `${m.slot}:${m.chessman}`)))).toEqual(units.map((u) => new Set(u.members.map((m) => `${m.slot}:${m.chessman}`))));
    }
  });

  it('이미 보낸 코드가 바뀌지 않는다 (이 글자가 달라지면 예전 주소를 못 읽음)', () => {
    expect(showFormationCode(formationCode(team))).toBe('RQUD-L2UB-P7HC-JPRD-2J');
  });

  it('줄표·소문자·띄어쓰기, 주소, 주소가 든 글에서도 읽는다', () => {
    const code = formationCode(team);
    const url = formationUrl('https://example.com/game/privacy.html?x=1#top', team);
    expect(url).toBe(`https://example.com/game/?team=${code}`);
    for (const v of [showFormationCode(code), ` ${showFormationCode(code).toLowerCase()} `, url, `굴려라 기사단 편성 — 라겐 / 토안\n${url}\n같이 해요`]) expect(readFormationCode(v)).toEqual(team);
    expect(withoutInvite(`?team=${code}&dev=1`)).toBe('?dev=1');
  });

  it('한 글자가 틀리거나 빠지면 열지 않는다', () => {
    const code = formationCode(team);
    let passed = 0;
    for (let i = 0; i < code.length; i++) {
      expect(readFormationCode(code.slice(0, i) + code.slice(i + 1))).toBeNull();
      for (const c of 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789') if (c !== code[i] && readFormationCode(code.slice(0, i) + c + code.slice(i + 1))) passed++;
    }
    expect(passed).toBe(0);
    for (const v of ['', 'AB', '안녕', '?team=', 'https://example.com/', 'A'.repeat(18), 'A'.repeat(400)]) expect(readFormationCode(v)).toBeNull();
  });

  it('규칙에 안 맞는 편성은 열지 않는다', () => {
    const twice: UnitConfig[] = [{ members: [{ chessman: 'ragen', slot: 'attack' }] }, { members: [{ chessman: 'ragen', slot: 'attack' }] }];
    expect(readFormationCode(formationCode(twice))).toBeNull();
    const noAttack: UnitConfig[] = [{ members: [{ chessman: 'ragen', slot: 'defense' }, { chessman: 'mirel', slot: 'intellect' }] }];
    expect(readFormationCode(formationCode(noAttack))).toBeNull();
  });
});
