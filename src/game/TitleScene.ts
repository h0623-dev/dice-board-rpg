import { GameObjects, Scene } from 'phaser';
import { Rng, buildBattleRoll, battleDiceCounts, chessman, combatantFromTeam, judgeBattle, type BattleRoll, type Team } from '../rules';

const INK = '#f4f1ea';
const GOLD = '#e9c46a';
const FONT = '"IBM Plex Sans KR", "Malgun Gothic", sans-serif';

/**
 * M0 임시 화면: 제목과 규칙 엔진 전투 데모.
 * 그림은 Codex 에셋이 들어오기 전까지 도형과 글자로만 표시한다.
 */
export class TitleScene extends Scene {
  private rng = new Rng(Date.now() >>> 0);
  private diceLayer?: GameObjects.Container;
  private resultText?: GameObjects.Text;

  constructor() {
    super('title');
  }

  create(): void {
    const { width } = this.scale;
    this.add.text(width / 2, 90, '다이스 소환사 (가제)', { fontFamily: FONT, fontSize: '56px', color: INK }).setOrigin(0.5);
    this.add.text(width / 2, 150, '개발 중 · 규칙 엔진 전투 데모 (맵 속성: 검)', { fontFamily: FONT, fontSize: '22px', color: '#b9c2cf' }).setOrigin(0.5);

    const button = this.add
      .text(width / 2, 220, '전투 주사위 굴리기', { fontFamily: FONT, fontSize: '28px', color: '#1d1606', backgroundColor: GOLD, padding: { x: 24, y: 12 } })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.diceLayer = this.add.container(0, 0);
    this.resultText = this.add.text(width / 2, 600, '', { fontFamily: FONT, fontSize: '24px', color: INK, align: 'center' }).setOrigin(0.5);

    button.on('pointerdown', () => this.roll());
    this.roll();
  }

  private roll(): void {
    const attackerTeam: Team = {
      members: [
        { chessman: chessman('ragen'), slot: 'attack' },
        { chessman: chessman('belk'), slot: 'defense' },
        { chessman: chessman('toan'), slot: 'intellect' },
      ],
    };
    const defenderTeam: Team = {
      members: [
        { chessman: chessman('escar'), slot: 'attack' },
        { chessman: chessman('graum'), slot: 'defense' },
      ],
    };
    const a = combatantFromTeam(attackerTeam, 'attacker', { name: '하늘 팀' });
    const d = combatantFromTeam(defenderTeam, 'defender', { name: '바다 팀' });
    const n = battleDiceCounts(a, d);
    const roll = buildBattleRoll(a, d, 'sword', this.rng.dice(n.attacker, 6), this.rng.dice(n.defender, 6));
    this.draw(roll, a.name, d.name);
  }

  private draw(roll: BattleRoll, attackerName: string, defenderName: string): void {
    const layer = this.diceLayer;
    if (!layer || !this.resultText) return;
    layer.removeAll(true);
    const { width } = this.scale;
    const columns: Array<[number, string, BattleRoll['attacker']]> = [
      [width * 0.3, `${attackerName} 공격`, roll.attacker],
      [width * 0.7, `${defenderName} 방어`, roll.defender],
    ];
    for (const [x, label, side] of columns) {
      layer.add(this.add.text(x, 300, label, { fontFamily: FONT, fontSize: '26px', color: INK }).setOrigin(0.5));
      const size = 48;
      const gap = 10;
      const startX = x - ((side.dice.length - 1) * (size + gap)) / 2;
      side.dice.forEach((v, i) => {
        const cx = startX + i * (size + gap);
        layer.add(this.add.rectangle(cx, 370, size, size, 0xf6f1e7).setStrokeStyle(2, 0x1a1416));
        layer.add(this.add.text(cx, 370, String(v), { fontFamily: FONT, fontSize: '26px', color: '#1a1416' }).setOrigin(0.5));
      });
      layer.add(this.add.text(x, 460, String(side.total), { fontFamily: FONT, fontSize: '72px', color: GOLD }).setOrigin(0.5));
      const parts = [`주사위 ${side.dice.reduce((s, v) => s + v, 0)}`];
      if (side.intellect) parts.push(`지력 ${side.intellect}`);
      if (side.attribute) parts.push(`속성 ${side.attribute > 0 ? '+' : ''}${side.attribute}`);
      layer.add(this.add.text(x, 520, parts.join(' + '), { fontFamily: FONT, fontSize: '20px', color: '#b9c2cf' }).setOrigin(0.5));
    }

    const outcome = judgeBattle(roll);
    if (outcome.kind === 'win') {
      const loser = outcome.loser === 'attacker' ? attackerName : defenderName;
      this.resultText.setText(`${loser} 패배 · 차이 ${outcome.diff} → ${outcome.loserToStart ? '출발점으로' : `${outcome.diff}칸 후퇴`}`);
    } else {
      this.resultText.setText('동점 · 다시 굴립니다');
    }
  }
}
