import type { GameObjects, Scene } from 'phaser';
import {
  TEAM_ENOUGH,
  chessman,
  dayKey,
  formationKey,
  ownedIds,
  sortTeams,
  teamVerdict,
  teamsOf,
  unitsOfKey,
  type TeamLog,
  type TeamRecord,
  type TeamSort,
  type UnitConfig,
} from '../rules';
import { BAD, GOOD, LEFT, autoSlotName, frame, slotName } from './formationFrame';
import { chessmanFace } from './portrait';
import { loadFormations, loadReplays, loadSave } from './save';
import { COLOR, button, fitText, personalName, text } from './theme';

const ROW = 112;
const FACE = 60;
const SORTS: readonly [TeamSort, string][] = [
  ['most', '많이 쓴'],
  ['best', '잘 맞은'],
  ['last', '최근'],
];
const VERDICT = { good: ['잘 맞아요', GOOD], even: ['보통이에요', COLOR.muted], bad: ['아쉬워요', BAD] } as const;

const log = (): TeamLog => teamsOf(loadSave(), loadReplays());
const record = (t: TeamRecord): string => `${t.games}판 ${t.wins}승`;

/** 저장 칸에 있는 편성이면 붙인 이름, 아니면 첫 체스맨으로 지은 이름 */
function nameOf(key: string, units: readonly UnitConfig[]): string {
  const slot = loadFormations().find((s) => s && formationKey(s.units) === key);
  return slot ? slotName(slot) : autoSlotName(units);
}

/** 연대기 단추 글 */
export function teamLogLine(): string {
  const [top] = sortTeams(log(), 'most');
  return top ? `편성 성적 · ${nameOf(top.key, unitsOfKey(top.key)!)} ${record(top)}` : '편성 성적 · 판을 끝내면 여기에 모여요';
}

/** 이 편성으로 실제 판을 해 봤으면 「7판 4승」 */
export function teamRecordLine(units: readonly UnitConfig[]): string | null {
  const key = formationKey(units);
  const t = log().find((x) => x.key === key);
  return t ? record(t) : null;
}

function ago(at: string, now = new Date()): string {
  const days = Math.round((Date.parse(dayKey(now)) - Date.parse(dayKey(new Date(at)))) / 86_400_000);
  if (!Number.isFinite(days)) return '';
  return days <= 0 ? '오늘' : days === 1 ? '어제' : days < 30 ? `${days}일 전` : days < 60 ? '한 달 전' : days < 365 ? `${Math.floor(days / 30)}달 전` : '1년 넘음';
}

export interface TeamLogOptions {
  current: readonly UnitConfig[];
  /** 고를 수 있는 카드 (모든 카드를 쓰는 봇 자리면 없음). 안 주면 가진 카드 */
  owned?: ReadonlySet<string> | null;
  onUse: (units: UnitConfig[]) => void;
  onClose: () => void;
  depth?: number;
}

/** 편성 성적 창 [제안 2026-12-30]: 써 본 편성마다 판 수·이긴 판·최근 순위. 「쓰기」로 그 편성을 불러옴 */
export function teamLogPanel(scene: Scene, o: TeamLogOptions): GameObjects.Container {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const all = log();
  const owned = o.owned === undefined ? ownedIds(loadSave()) : o.owned;
  const now = formationKey(o.current);
  const fit = Math.min(8, Math.floor((scene.scale.height - 32 - 148 - 128) / ROW));
  const rows = Math.max(2, Math.min(fit, all.length));
  const pages = Math.max(1, Math.ceil(all.length / rows));
  const { c, top } = frame(scene, 148 + rows * ROW + 128, '편성 성적', o.onClose);
  if (o.depth) c.setDepth(o.depth);

  let by: TeamSort = 'most';
  let page = 0;
  let body = scene.add.container(0, 0);
  c.add(body);

  const line = (t: TeamRecord, y: number, add: (...x: GameObjects.GameObject[]) => void) => {
    const units = unitsOfKey(t.key)!;
    const here = t.key === now;
    add(scene.add.rectangle(LEFT, y, inner, ROW - 8, here ? 0x1d3a26 : 0x000000, here ? 0.8 : 0.28).setOrigin(0).setStrokeStyle(here ? 2 : 0, 0x9be37a));
    // 얼굴: 팀끼리 조금 띄움
    let x = LEFT + 8;
    let missing = 0;
    units.forEach((u) => {
      u.members.forEach((m) => {
        add(...chessmanFace(scene, m.chessman, x, y + 22, FACE, COLOR.goldN));
        if (owned && !owned.has(m.chessman)) {
          missing += 1;
          add(scene.add.rectangle(x, y + 22, FACE, FACE, 0x000000, 0.62).setOrigin(0), text(scene, x + FACE / 2, y + 22 + FACE / 2, '없음', 18, BAD, { fontStyle: 'bold' }).setOrigin(0.5));
        }
        x += FACE + 4;
      });
      x += 8;
    });
    const tx = LEFT + 296;
    const tw = inner - 296 - 116;
    const v = teamVerdict(t);
    add(fitText(text(scene, tx, y + 20, `${nameOf(t.key, units)} · ${ago(t.at)}`, 17, COLOR.muted).setOrigin(0, 0.5), tw));
    const main = text(scene, tx, y + 48, record(t), 24, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    add(main, fitText(text(scene, tx + main.width + 10, y + 49, `보통 ${t.par.toFixed(1)}승`, 17, COLOR.muted).setOrigin(0, 0.5), tw - main.width - 10));
    // 최근 순위: 이긴 판은 금빛, 몰수는 –
    const step = Math.min(27, tw / t.recent.length);
    t.recent.forEach(([rank, won], i) => {
      const cx = tx + 12 + i * step;
      add(scene.add.rectangle(cx, y + 82, 24, 26, won ? COLOR.goldN : 0x4a3626), text(scene, cx, y + 82, rank ? `${rank}` : '–', 17, won ? '#2a1808' : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    });
    const bx = LEFT + inner - 108;
    const names = () => units.flatMap((u) => u.members.map((m) => personalName(chessman(m.chessman).name))).join(' · ');
    add(
      button(scene, bx, y + 10, here ? '지금 편성' : missing ? '카드 없음' : '쓰기', () => (c.destroy(), o.onUse(structuredClone(units))), {
        w: 100,
        h: 54,
        size: here || missing ? 17 : 21,
        align: 'center',
        disabled: here || missing > 0,
      }).setName(names()),
    );
    const [say, ink] = v === 'few' ? [`${TEAM_ENOUGH - t.games}판 더`, COLOR.muted] : VERDICT[v];
    add(text(scene, bx + 50, y + 82, say, 17, ink, { fontStyle: 'bold' }).setOrigin(0.5));
  };

  const draw = () => {
    body.destroy();
    body = scene.add.container(0, 0);
    c.add(body);
    const add = (...x: GameObjects.GameObject[]) => void body.add(x);
    const foot = top + 148 + rows * ROW;
    if (!all.length) {
      add(text(scene, W / 2, top + 148 + ROW - 20, '아직 적힌 편성이 없어요', 24, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
      add(text(scene, W / 2, top + 148 + ROW + 20, '내가 짠 편성으로 판을 끝내면 여기에 모여요', 18, COLOR.muted).setOrigin(0.5));
      return;
    }
    const tw = Math.floor((inner - 16) / 3);
    SORTS.forEach(([id, label], i) =>
      add(button(scene, LEFT + i * (tw + 8), top + 78, label, () => ((by = id), (page = 0), draw()), { w: tw, h: 54, size: 20, align: 'center', color: id === by ? 0x2f7d5a : COLOR.subtle })),
    );
    sortTeams(all, by)
      .slice(page * rows, (page + 1) * rows)
      .forEach((t, i) => line(t, top + 148 + i * ROW, add));
    add(fitText(text(scene, W / 2, foot + 14, '「보통」은 모두 실력이 같을 때 이길 판 수예요 (넷이 하면 4판에 1승)', 17, COLOR.muted).setOrigin(0.5), inner));
    if (pages > 1) {
      const turn = (d: number) => () => ((page += d), draw());
      add(button(scene, LEFT, foot + 40, '◀', turn(-1), { w: 120, h: 56, size: 22, align: 'center', color: COLOR.subtle, disabled: page === 0 }));
      add(button(scene, LEFT + inner - 120, foot + 40, '▶', turn(1), { w: 120, h: 56, size: 22, align: 'center', color: COLOR.subtle, disabled: page >= pages - 1 }));
    }
    const sum = `편성 ${all.length}개 · ${all.reduce((n, t) => n + t.games, 0)}판 ${all.reduce((n, t) => n + t.wins, 0)}승`;
    add(text(scene, W / 2, foot + 68, pages > 1 ? `${page + 1} / ${pages}쪽 · ${sum}` : sum, 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
  };
  draw();
  return c;
}
