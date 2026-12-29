import type { Scene } from 'phaser';
import { SLOT_NAME_MAX, chessman, cleanSlotName, formationCost, formationKey, type UnitConfig } from '../rules';
import { BAD, GOOD, LEFT, autoSlotName, count, frame } from './formationFrame';
import { loadFormations, storeFormations } from './save';
import { TEAM_ROW, teamRow } from './searchPanel';
import { textInput } from './textInput';
import { COLOR, button, fitText, personalName, text } from './theme';

export interface SlotPanelOptions {
  /** 편성 화면에 지금 있는 편성 */
  current: UnitConfig[];
  /** 가진 카드 (없으면 모든 카드를 쓸 수 있는 봇 자리) */
  owned?: ReadonlySet<string>;
  onLoad: (units: UnitConfig[]) => void;
  /** 창이 닫히거나 칸이 바뀌면 (편성 화면을 다시 그림) */
  onClose: () => void;
}

/** 저장 칸 창 [제안 2026-12-29]: 든 편성 보기 · 이름 붙이기 · 불러오기 · 지금 편성으로 바꾸기 · 비우기 */
export function slotPanel(scene: Scene, k: number, o: SlotPanelOptions): void {
  const slot = loadFormations()[k];
  if (!slot) return;
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const { units } = slot;
  const same = formationKey(units) === formationKey(o.current);
  const missing = new Set(o.owned ? units.flatMap((u) => u.members.map((m) => m.chessman)).filter((id) => !o.owned!.has(id)) : []);
  const { c, top, close } = frame(scene, units.length * TEAM_ROW + 388, `저장 칸 ${k + 1}`, o.onClose);

  // 이름: 치는 대로 저장. 비우면 첫 체스맨으로 지은 이름
  c.add(text(scene, LEFT, top + 106, '이름', 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
  const input = textInput(scene, LEFT + 60, top + 78, inner - 60, 56, { value: slot.name, placeholder: `${autoSlotName(units)} (자동)`, max: SLOT_NAME_MAX, label: '저장 칸 이름', onEnter: () => input.field.blur() });
  input.field.addEventListener('input', () => {
    const next = loadFormations();
    const s = next[k];
    if (!s) return;
    s.name = cleanSlotName(input.field.value);
    storeFormations(next);
  });
  c.add(input);

  c.add(text(scene, LEFT, top + 160, `체스맨 ${count(units)}장 · 소환수치 합 ${formationCost(units)}`, 18, COLOR.muted).setOrigin(0, 0.5));
  units.forEach((u, i) => c.add(teamRow(scene, u, LEFT, top + 180 + i * TEAM_ROW, inner, missing)));

  let y = top + 180 + units.length * TEAM_ROW + 18;
  const names = [...missing].map((id) => personalName(chessman(id).name)).join(' · ');
  const [state, ink] = missing.size ? [`없는 카드 ${missing.size}장: ${names}`, BAD] : same ? ['✔ 지금 편성과 같아요', GOOD] : ['', COLOR.muted];
  const note = text(scene, LEFT, y, '', 18, ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
  c.add(note);
  const say = (msg: string, color: string) => void fitText(note.setFontSize(18).setText(msg).setColor(color), inner);
  say(state, ink);

  y += 24;
  c.add(button(scene, LEFT, y, '이 편성 불러오기', () => (c.destroy(), o.onLoad(structuredClone(units))), { w: inner, h: 64, size: 22, align: 'center', disabled: same }));
  y += 78;
  // 지우는 일은 한 번 더 눌러야
  const half = Math.floor((inner - 10) / 2);
  let asked: 'replace' | 'clear' | null = null;
  let row = scene.add.container(0, 0);
  c.add(row);
  const put = (units: UnitConfig[] | null) => {
    const next = loadFormations();
    next[k] = units && { name: next[k]?.name ?? '', units: structuredClone(units) };
    storeFormations(next);
    close();
  };
  const draw = () => {
    row.destroy();
    row = scene.add.container(0, 0);
    c.add(row);
    const ask = (what: 'replace' | 'clear', msg: string, act: () => void) => () => {
      if (asked === what) return act();
      asked = what;
      say(msg, BAD);
      draw();
    };
    const look = { w: half, h: 60, size: 20, align: 'center' as const };
    row.add(button(scene, LEFT, y, asked === 'replace' ? '정말 바꿀까요?' : '지금 편성으로 바꾸기', ask('replace', '여기 있던 편성은 지워져요. 바꾸려면 한 번 더 누르세요', () => put(o.current)), { ...look, color: asked === 'replace' ? 0xb23a48 : 0x6a4a18, disabled: same || !o.current.length }));
    row.add(button(scene, LEFT + half + 10, y, asked === 'clear' ? '정말 비울까요?' : '칸 비우기', ask('clear', '편성과 이름이 지워져요. 비우려면 한 번 더 누르세요', () => put(null)), { ...look, color: asked === 'clear' ? 0xb23a48 : COLOR.subtle }));
  };
  draw();
}
