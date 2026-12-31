import { GameObjects, Geom, Scene, type Types } from 'phaser';
import { ASSET_URLS } from './assets';
import { fetchBattleArt } from './battleArt';
import { COLOR, text } from './theme';

/**
 * 테마 A안 「등불 전쟁 연대기」 화면 장식 (docs/game-design.md 18절, 시안 art/concepts/theme-a-screen.png).
 * 가죽·양피지 바탕, 놋쇠 징, 기사단 깃발 칩, 전쟁 북 굴리기 단추, 밀랍 인장, 군기 띠.
 * Codex 그림(ui-*)이 있으면 그림을 쓰고, 없으면 코드로 그린 단색 도형으로 대신함.
 */

export const UI = {
  leather: 'ui-leather',
  parchment: 'ui-parchment',
  drum: 'ui-drum',
  seal: 'ui-seal',
  ribbon: 'ui-ribbon',
};

/** 네 등불 기사단 = 속성 4개. 자리 0~3번 플레이어의 깃발 (장식만, 규칙 영향 없음). 5~8번은 이름 없는 깃발 */
export const ORDER_NAMES = ['진홍 칼날단', '청람 성배단', '녹철 지팡이단', '황금 원반단'];

export function orderName(pid: number): string | undefined {
  return ORDER_NAMES[pid];
}

function has(scene: Scene, key: string): boolean {
  return scene.textures.exists(key);
}

/** 짙은 가죽 바탕 */
export function leather(scene: Scene, x: number, y: number, w: number, h: number): GameObjects.GameObject {
  if (has(scene, UI.leather)) return scene.add.tileSprite(x, y, w, h, UI.leather).setOrigin(0).setTileScale(0.5);
  return scene.add.rectangle(x, y, w, h, COLOR.panel).setOrigin(0);
}

/** 글이 많은 화면(설정·소식·처리방침)의 바탕: 어두운 가죽. 위에 얹을 머리 줄은 headBar */
export function pageBack(scene: Scene): void {
  const { width: W, height: H } = scene.scale;
  leather(scene, 0, 0, W, H);
  scene.add.rectangle(0, 0, W, H, 0x0c0604, 0.42).setOrigin(0);
}

/** 목록이 뒤로 밀려 들어가는 머리 줄: 가죽 + 금줄 + 아래로 옅은 그늘. depth 10 */
export function headBar(scene: Scene, h: number): void {
  const W = scene.scale.width;
  const bar = scene.add.container(0, 0, [leather(scene, 0, 0, W, h), scene.add.rectangle(0, h - 3, W, 3, COLOR.goldN, 0.8).setOrigin(0)]).setDepth(10);
  bar.add(scene.add.graphics().fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.45, 0.45, 0, 0).fillRect(0, h, W, 16));
}

/**
 * 쓸 때 받는 그림 (battleArt.ts). 자리를 먼저 잡아 두고, 그림이 오면 place로 크기를 맞춘 뒤 서서히 나타남.
 * 이미 있으면 바로 보임. 그림이 아예 없는 항목이면 null
 */
export function lateImage(scene: Scene, key: string, place: (img: GameObjects.Image) => void): GameObjects.Image | null {
  if (!ASSET_URLS.has(key)) return null;
  const ready = has(scene, key);
  const img = scene.add.image(0, 0, ready ? key : '__DEFAULT');
  if (ready) place(img);
  else {
    img.setVisible(false);
    void fetchBattleArt(scene, [key]).then(() => {
      // 기다리는 사이 화면을 떠났으면 그만
      if (!img.scene || !has(scene, key)) return;
      place(img.setTexture(key).setVisible(true));
      const to = img.alpha;
      scene.tweens.add({ targets: img.setAlpha(0), alpha: to, duration: 260 });
    });
  }
  return img;
}

/** 화면을 채우는 배경 그림 (아직 없으면 그리지 않음). tint로 어둡게 눌러 글이 잘 보이게 */
export function sceneArt(scene: Scene, key: string, tint = 0x8a7f86): GameObjects.Image | null {
  const { width: W, height: H } = scene.scale;
  return lateImage(scene, key, (img) => img.setPosition(W / 2, H / 2).setScale(Math.max(W / img.width, H / img.height)).setTint(tint));
}

/** 바랜 양피지 바탕 */
export function parchment(scene: Scene, x: number, y: number, w: number, h: number): GameObjects.GameObject {
  if (has(scene, UI.parchment)) return scene.add.tileSprite(x, y, w, h, UI.parchment).setOrigin(0).setTileScale(0.5);
  return scene.add.rectangle(x, y, w, h, COLOR.paper).setOrigin(0);
}

/** 네 모서리 놋쇠 징 */
export function studs(scene: Scene, x: number, y: number, w: number, h: number, inset = 9, r = 4): GameObjects.GameObject[] {
  return [
    [x + inset, y + inset],
    [x + w - inset, y + inset],
    [x + inset, y + h - inset],
    [x + w - inset, y + h - inset],
  ].map(([cx, cy]) => scene.add.circle(cx, cy, r, COLOR.brass).setStrokeStyle(1, COLOR.outline));
}

/** 기사단 깃발 칩: 위에 놋쇠 막대, 아래가 제비 꼬리(가운데가 파인 V) 모양 천. 차례인 깃발은 금테 */
/**
 * 깃발 칩. cut = 아래 끝 모양 (기사단 고르기, 장식만): 0 제비 꼬리(기본·진홍 칼날단) · 1 뾰족(청람 성배단) · 2 일자(녹철 지팡이단) · 3 세 갈래(황금 원반단)
 */
export function bannerChip(scene: Scene, x: number, y: number, w: number, h: number, color: number, active: boolean, cut = 0): GameObjects.Graphics {
  const notch = Math.min(8, h * 0.14);
  const g = scene.add.graphics();
  const top = [{ x: x + 3, y: y + 4 }, { x: x + w - 3, y: y + 4 }];
  const tails: Record<number, { x: number; y: number }[]> = {
    0: [{ x: x + w - 3, y: y + h }, { x: x + w / 2, y: y + h - notch }, { x: x + 3, y: y + h }],
    1: [{ x: x + w - 3, y: y + h - notch }, { x: x + w / 2, y: y + h }, { x: x + 3, y: y + h - notch }],
    2: [{ x: x + w - 3, y: y + h - notch * 0.4 }, { x: x + 3, y: y + h - notch * 0.4 }],
    3: [
      { x: x + w - 3, y: y + h },
      { x: x + (w * 2) / 3, y: y + h - notch },
      { x: x + w / 2, y: y + h },
      { x: x + w / 3, y: y + h - notch },
      { x: x + 3, y: y + h },
    ],
  };
  const pts = [...top, ...(tails[cut] ?? tails[0])];
  g.fillStyle(color, 1).fillPoints(pts, true);
  // 아래쪽을 조금 어둡게 (천이 늘어진 느낌)
  g.fillStyle(0x000000, 0.16).fillPoints([{ x: x + 3, y: y + h * 0.62 }, { x: x + w - 3, y: y + h * 0.62 }, ...pts.slice(2)], true);
  g.lineStyle(active ? 3 : 1.5, active ? COLOR.goldN : COLOR.brass, 1).strokePoints(pts, true);
  g.fillStyle(COLOR.brass, 1).fillRoundedRect(x, y, w, 6, 3);
  g.fillStyle(COLOR.goldN, 1).fillCircle(x + 2, y + 3, 4).fillCircle(x + w - 2, y + 3, 4);
  return g;
}

/** 전쟁 북 (굴리기 단추 바탕). r = 북 반지름. 반환: 그림 부품과 누르는 원 */
export function drum(scene: Scene, r: number): { parts: GameObjects.GameObject[]; hit: GameObjects.Arc } {
  const hit = scene.add.circle(0, 0, r, 0xffffff, 0.001);
  if (has(scene, UI.drum)) {
    const img = scene.add.image(0, r * 0.08, UI.drum).setDisplaySize(r * 2.5, r * 2.5);
    return { parts: [img, hit], hit };
  }
  const g = scene.add.graphics();
  // 북통 (아래 반쪽 붉은 가죽) + 금색 끈 지그재그 + 윗면 크림색 북가죽
  g.fillStyle(0x8c2f24, 1).fillEllipse(0, r * 0.32, r * 2, r * 1.3);
  g.fillStyle(0x8c2f24, 1).fillRect(-r, -r * 0.05, r * 2, r * 0.38);
  g.lineStyle(3, COLOR.goldN, 1);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = -r + (i * 2 * r) / n;
    g.lineBetween(a, r * 0.05, a + r / n, r * 0.78);
    g.lineBetween(a + r / n, r * 0.78, a + (2 * r) / n, r * 0.05);
  }
  g.fillStyle(COLOR.brass, 1).fillEllipse(0, -r * 0.08, r * 2.04, r * 1.22);
  g.fillStyle(0xf1e4c4, 1).fillEllipse(0, -r * 0.12, r * 1.84, r * 1.06);
  const tassels = [-1, 1].map((s) => scene.add.rectangle(s * (r + 4), r * 0.35, 7, 22, 0xd2462f).setStrokeStyle(1, COLOR.outline));
  return { parts: [g, ...tassels, hit], hit };
}

/** 북 단추의 누르는 자리: 북 아래 걸친 「굴리기」 글자를 눌러도 듣게 북보다 넓은 동그라미 */
export function drumPress(hit: GameObjects.Arc): Types.Input.InputConfiguration {
  return { hitArea: new Geom.Circle(hit.width / 2, hit.height / 2, hit.radius * 1.4), hitAreaCallback: Geom.Circle.Contains, useHandCursor: true };
}

/** 밀랍 인장 + 가운데 글자 (승리·패배). color = 기사단 색 */
export function waxSeal(scene: Scene, x: number, y: number, size: number, color: number, label: string, labelSize: number): GameObjects.Container {
  const parts: GameObjects.GameObject[] = [];
  if (has(scene, UI.seal)) {
    parts.push(scene.add.image(0, 0, UI.seal).setDisplaySize(size, size).setTint(color));
  } else {
    // 녹아 퍼진 가장자리: 물결 모양 다각형
    const g = scene.add.graphics();
    const pts = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      const rr = (size / 2) * (i % 2 ? 0.9 : 1);
      return { x: Math.cos(a) * rr, y: Math.sin(a) * rr };
    });
    g.fillStyle(color, 1).fillPoints(pts, true);
    g.lineStyle(3, 0x000000, 0.25).strokeCircle(0, 0, size * 0.34);
    parts.push(g);
  }
  parts.push(text(scene, 0, 0, label, labelSize, '#fff6e0', { fontStyle: 'bold', stroke: '#2a0e06', strokeThickness: 6 }).setOrigin(0.5));
  return scene.add.container(x, y, parts);
}

/** 군기 띠 (차례 배너). 가운데 0,0 기준 */
export function ribbon(scene: Scene, w: number, h: number, color: number): GameObjects.Image | GameObjects.Graphics {
  if (has(scene, UI.ribbon)) return scene.add.image(0, 0, UI.ribbon).setDisplaySize(w, h * 1.4).setTint(color);
  const g = scene.add.graphics();
  const tail = h * 0.5;
  const pts = [
    { x: -w / 2, y: -h / 2 },
    { x: w / 2, y: -h / 2 },
    { x: w / 2 - tail, y: 0 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
    { x: -w / 2 + tail, y: 0 },
  ];
  g.fillStyle(color, 0.96).fillPoints(pts, true);
  g.lineStyle(4, COLOR.goldN, 1).strokePoints(pts, true);
  g.lineStyle(2, COLOR.goldN, 0.7).lineBetween(-w / 2 + tail + 10, -h / 2 + 9, w / 2 - tail - 10, -h / 2 + 9).lineBetween(-w / 2 + tail + 10, h / 2 - 9, w / 2 - tail - 10, h / 2 - 9);
  return g;
}
