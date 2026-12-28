import { GameObjects, Scene } from 'phaser';
import { formationCost, formationProblems, chessman, unownedInFormation, type RoomSettings, type UnitConfig } from '../rules';
import { formationCode, formationUrl, readFormationCode, showFormationCode } from '../net/formation-code';
import { shareText } from './device';
import { loadFormations, storeFormations } from './save';
import { TEAM_ROW, teamRow } from './searchPanel';
import { textInput } from './textInput';
import { COLOR, button, fitText, personalName, text } from './theme';
import { trialPanel, trialSummary } from './trialPanel';

const LEFT = 40;
/** 시험 창(300)보다 아래, 편성 화면(100)보다 위 */
const DEPTH = 290;
const BAD = '#ff9a8a';
const GOOD = '#9be37a';
const count = (units: readonly UnitConfig[]): number => units.reduce((n, u) => n + u.members.length, 0);

/** 덮개 + 가운데 상자 + 제목 + 닫기 */
function frame(scene: Scene, h: number, title: string, onClose: () => void): { c: GameObjects.Container; top: number; close: () => void } {
  const { width: W, height: H } = scene.scale;
  const top = Math.max(16, (H - h) / 2);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(DEPTH);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, LEFT, top + 36, title, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  return { c, top, close };
}

export interface ReceivedOptions {
  /** 가진 카드 (없으면 모든 카드를 쓸 수 있는 봇 자리) */
  owned?: ReadonlySet<string>;
  room: RoomSettings;
  /** 있으면 「이 편성으로 바꾸기」 단추 */
  onUse?: (units: UnitConfig[]) => void;
  onClose: () => void;
}

/** 받은 편성 창 [제안 2026-12-28]: 팀·없는 카드를 보여 주고, 시험해 보거나 저장 칸에 넣음 */
export function receivedPanel(scene: Scene, units: UnitConfig[], o: ReceivedOptions): void {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const ids = units.flatMap((u) => u.members.map((m) => m.chessman));
  const missing = new Set(o.owned ? ids.filter((id) => !o.owned!.has(id)) : []);
  const { c, top, close } = frame(scene, 106 + units.length * TEAM_ROW + 334, '받은 편성', o.onClose);
  c.add(text(scene, LEFT, top + 78, `체스맨 ${count(units)}장 · 소환수치 합 ${formationCost(units)}`, 18, COLOR.muted).setOrigin(0, 0.5));
  units.forEach((u, i) => c.add(teamRow(scene, u, LEFT, top + 100 + i * TEAM_ROW, inner, missing)));

  let y = top + 100 + units.length * TEAM_ROW + 20;
  const names = [...missing].map((id) => personalName(chessman(id).name)).join(' · ');
  c.add(fitText(text(scene, LEFT, y, missing.size ? `없는 카드 ${missing.size}장: ${names} — 모으면 쓸 수 있어요` : o.owned ? '✔ 모두 가진 카드예요' : '', 18, missing.size ? BAD : GOOD, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
  y += 32;
  const strength = text(scene, LEFT, y, '', 18, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5);
  c.add(strength);
  const paint = () => {
    const last = strength.active && trialSummary(units, o.room);
    if (last) fitText(strength.setScale(1).setText(last).setColor(COLOR.gold), inner);
    else if (strength.active) fitText(strength.setText('얼마나 센지 궁금하면 봇끼리 100판을 돌려 봐요').setColor(COLOR.muted), inner);
  };
  paint();
  y += 24;
  const half = o.onUse ? Math.floor((inner - 10) / 2) : inner;
  c.add(button(scene, LEFT, y, '얼마나 센지 시험', () => trialPanel(scene, units, o.room, paint), { w: half, h: 60, size: 20, align: 'center', color: 0x2f7d5a }));
  if (o.onUse) {
    const use = o.onUse;
    c.add(button(scene, LEFT + half + 10, y, '이 편성으로 바꾸기', () => (c.destroy(), use(units)), { w: half, h: 60, size: 20, align: 'center', disabled: missing.size > 0 }));
  }

  // 저장 칸 3개: 빈 칸은 바로, 찬 칸은 한 번 더 눌러야 덮어씀
  y += 94;
  const note = text(scene, LEFT, y, '저장 칸에 넣어 두면 편성 화면에서 불러올 수 있어요', 17, COLOR.muted).setOrigin(0, 0.5);
  c.add(note);
  y += 20;
  const sw = Math.floor((inner - 16) / 3);
  let asked = -1;
  let row = scene.add.container(0, 0);
  c.add(row);
  const drawSlots = (saved = -1) => {
    row.destroy();
    row = scene.add.container(0, 0);
    c.add(row);
    loadFormations().forEach((f, k) => {
      const label = k === saved ? '넣었어요 ✔' : k === asked ? '덮어쓸까요?' : `칸 ${k + 1} · ${f ? `${count(f)}장` : '비어 있음'}`;
      row.add(button(scene, LEFT + k * (sw + 8), y, label, () => {
        if (k === saved) return;
        if (f && asked !== k) {
          asked = k;
          fitText(note.setScale(1).setText(`칸 ${k + 1}에 있던 편성은 지워져요. 바꾸려면 한 번 더 누르세요`).setColor(BAD), inner);
          return drawSlots();
        }
        const next = loadFormations();
        next[k] = structuredClone(units);
        storeFormations(next);
        asked = -1;
        fitText(note.setScale(1).setText(`저장 칸 ${k + 1}에 넣었어요. 대기방의 편성 화면에서 불러오세요`).setColor(GOOD), inner);
        drawSlots(k);
      }, { w: sw, h: 60, size: 19, align: 'center', color: k === asked ? 0xb23a48 : k === saved ? 0x2f7d5a : f ? 0x6a4a18 : COLOR.subtle }));
    });
  };
  drawSlots();
  c.add(button(scene, LEFT, y + 74, '닫기', close, { w: inner, h: 56, size: 20, align: 'center', color: COLOR.subtle }));
}

/** 편성 주고받기 창 [제안 2026-12-28]: 지금 편성을 주소·코드로 보내고, 받은 주소·코드를 엶 */
export function exchangePanel(scene: Scene, units: UnitConfig[], o: ReceivedOptions): void {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const { c, top } = frame(scene, 520, '편성 주고받기', o.onClose);
  const ready = formationProblems(units, null).length === 0;

  c.add(text(scene, LEFT, top + 92, '지금 편성 보내기', 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
  c.add(scene.add.rectangle(LEFT, top + 114, inner, 58, 0x000000, 0.35).setOrigin(0).setStrokeStyle(1, COLOR.line));
  c.add(fitText(text(scene, W / 2, top + 143, ready ? showFormationCode(formationCode(units)) : '편성을 먼저 채워 주세요', ready ? 28 : 19, ready ? COLOR.gold : COLOR.muted, { fontStyle: '900' }).setOrigin(0.5), inner - 24));
  const sent = text(scene, W / 2, top + 268, '받은 사람이 주소를 누르면 이 편성이 바로 열려요', 17, COLOR.muted).setOrigin(0.5);
  c.add(sent);
  c.add(
    button(scene, LEFT, top + 184, '편성 보내기 ↗', () => {
      const teams = units.map((u) => u.members.map((m) => personalName(chessman(m.chessman).name)).join('·')).join(' / ');
      void shareText('굴려라 기사단 편성', `굴려라 기사단 편성 — ${teams} (소환수치 합 ${formationCost(units)})`, formationUrl(location.href, units)).then((how) => {
        if (!sent.active || how === 'shared') return;
        sent.setText(how === 'copied' ? '편성 주소를 복사했어요' : '보내지 못했어요. 위의 코드를 적어서 보내 주세요').setColor(how === 'copied' ? GOOD : BAD);
      });
    }, { w: inner, h: 64, size: 21, align: 'center', color: 0x1f5a6a, onRelease: true, disabled: !ready }),
  );

  c.add(scene.add.rectangle(LEFT, top + 298, inner, 2, COLOR.brass).setOrigin(0));
  c.add(text(scene, LEFT, top + 330, '받은 편성 열기', 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
  const note = text(scene, W / 2, top + 492, '', 17, COLOR.muted).setOrigin(0.5);
  c.add(note);
  const say = (msg: string, color = COLOR.muted) => void (note.active && fitText(note.setScale(1).setText(msg).setColor(color), inner));
  say('주소나 코드를 붙여 넣으세요');
  const open = (v: string) => {
    const found = readFormationCode(v);
    if (!found) return say(v.trim() ? '편성 코드를 찾지 못했어요. 글자가 빠지지 않았는지 봐 주세요' : '주소나 코드를 먼저 넣어 주세요', BAD);
    c.destroy();
    receivedPanel(scene, found, o);
  };
  const input = textInput(scene, LEFT, top + 352, inner, 58, { placeholder: '받은 주소나 코드', max: 400, onEnter: open });
  c.add(input);
  const half = Math.floor((inner - 10) / 2);
  c.add(
    button(scene, LEFT, top + 420, '붙여넣기', () => {
      const paste = navigator.clipboard?.readText?.();
      if (!paste) return say('위 칸을 길게 눌러 붙여 넣어 주세요', BAD);
      void paste.then(
        (v) => {
          if (!note.active) return;
          input.field.value = v.slice(0, 400);
          open(v);
        },
        () => say('위 칸을 길게 눌러 붙여 넣어 주세요', BAD),
      );
    }, { w: half, h: 52, size: 20, align: 'center', color: COLOR.subtle, onRelease: true }),
  );
  c.add(button(scene, LEFT + half + 10, top + 420, '열기', () => open(input.field.value), { w: half, h: 52, size: 20, align: 'center' }));
}

/** 편성 화면에 적을 없는 카드 문제 */
export function missingProblem(units: readonly UnitConfig[], owned: ReadonlySet<string> | undefined): string[] {
  const names = owned ? unownedInFormation(units, owned) : [];
  return names.length ? [`가지지 않은 카드 — ${names.join(', ')} (불씨 보관소에서 구하기)`] : [];
}
