import { GameObjects, Scene } from 'phaser';
import { hitArt } from '../battleArt';
import { calm } from '../calm';
import { text } from '../theme';

/**
 * 만화 게임풍 타격 효과 (Codex가 그린 투명 효과 그림 fx-* 를 씀, 그림이 없으면 코드로 그린 도형·글자로 대신).
 * 순서: 효과 그림이 튀어나옴 → 집중선과 흰 번쩍임(맞는 한순간) → 잠깐 멈춤(히트 스톱) → 화면이 살짝 당겨졌다 돌아옴 → 효과음 글자.
 */

/** 효과 그림 id (art/manifest.json) */
export const FX = {
  slash: 'fx-slash',
  impact: 'fx-impact',
  shockwave: 'fx-shockwave',
  magic: 'fx-magic-burst',
  claw: 'fx-claw',
  thrust: 'fx-thrust',
  cross: 'fx-cross-slash',
  sparks: 'fx-sparks',
  shield: 'fx-shield',
} as const;

/** 효과음 글자: 그림 id와 그림이 없을 때 코드로 쓸 글자·색 */
export const WORDS = {
  kwang: { id: 'fx-word-kwang', text: '쾅!', fill: '#ffb02e', stroke: '#3a0a02' },
  seogeok: { id: 'fx-word-seogeok', text: '서걱!', fill: '#bff3ff', stroke: '#0b2340' },
  kung: { id: 'fx-word-kung', text: '쿵!', fill: '#ffcf8a', stroke: '#3a1a06' },
  beonjjeok: { id: 'fx-word-beonjjeok', text: '번쩍!', fill: '#f2d8ff', stroke: '#2e0a4a' },
  kwajik: { id: 'fx-word-kwajik', text: '콰직!', fill: '#ff5a6e', stroke: '#1a0206' },
  tang: { id: 'fx-word-tang', text: '탕!', fill: '#eef6ff', stroke: '#0b1a33' },
  daeng: { id: 'fx-word-daeng', text: '댕!', fill: '#ffd27a', stroke: '#3a2206' },
  jjaenggeurang: { id: 'fx-word-jjaenggeurang', text: '쨍그랑!', fill: '#cdeeff', stroke: '#0b2340' },
  hwiing: { id: 'fx-word-hwiing', text: '휘잉!', fill: '#e8f8ff', stroke: '#0b2a4a' },
  cheolsseok: { id: 'fx-word-cheolsseok', text: '철썩!', fill: '#ffd36b', stroke: '#2a1404' },
} as const;
export type Word = keyof typeof WORDS;

/**
 * 캐릭터 전용 타격: 체스맨 id(수문장은 keeper-…)마다 능력 컨셉에 맞춘 효과 그림 fx-hit-<id>와 효과음 글자.
 * 그림 설명은 art/manifest.json의 fx-hit-* 항목
 */
const SIGNATURE_WORDS: Record<string, Word> = {
  'trainee-spear': 'kwang',
  'trainee-shield': 'kung',
  'trainee-mage': 'beonjjeok',
  'trainee-scout': 'kwang',
  'escar': 'seogeok',
  'ragen': 'seogeok',
  'toan': 'beonjjeok',
  'mirel': 'beonjjeok',
  'belk': 'kung',
  'orsi': 'beonjjeok',
  'kay': 'hwiing',
  'haran': 'kwang',
  'gren': 'seogeok',
  'mariel': 'jjaenggeurang',
  'ur': 'daeng',
  'sel': 'seogeok',
  'dol': 'cheolsseok',
  'vivian': 'tang',
  'ophel': 'jjaenggeurang',
  'giselle': 'kwang',
  'astel': 'seogeok',
  'serin': 'beonjjeok',
  'graum': 'kung',
  'rokan': 'kwajik',
  'nia': 'seogeok',
  'luciel': 'beonjjeok',
  'bael': 'kwang',
  'bardos': 'kwajik',
  'scorched-hand': 'kwajik',
  'belfry-gargoyle': 'kwajik',
  'trainee-archer': 'tang',
  'trainee-smith': 'kung',
  'trainee-medic': 'jjaenggeurang',
  'trainee-rider': 'hwiing',
  'trainee-lamplighter': 'kwang',
  'brann': 'seogeok',
  'tessa': 'seogeok',
  'ivo': 'seogeok',
  'karn': 'seogeok',
  'selene': 'kwang',
  'darro': 'seogeok',
  'mika': 'seogeok',
  'hugo': 'kwajik',
  'lien': 'kwajik',
  'pia': 'beonjjeok',
  'oren': 'beonjjeok',
  'hel': 'daeng',
  'rue': 'beonjjeok',
  'amon': 'beonjjeok',
  'yuna': 'beonjjeok',
  'cassius': 'beonjjeok',
  'nell': 'jjaenggeurang',
  'ilsa': 'jjaenggeurang',
  'bram': 'kung',
  'hilda': 'cheolsseok',
  'tobin': 'kung',
  'greta': 'kung',
  'osric': 'kung',
  'mara': 'cheolsseok',
  'falk': 'kwajik',
  'vesna': 'beonjjeok',
  'pip': 'kwang',
  'rosa': 'cheolsseok',
  'finn': 'hwiing',
  'otto': 'kwang',
  'zara': 'hwiing',
  'leon': 'seogeok',
  'nadia': 'hwiing',
  'brix': 'kwang',
  'kaelen': 'kwajik',
  'vesper': 'seogeok',
  'aurel': 'beonjjeok',
  'lunette': 'beonjjeok',
  'theodric': 'kwajik',
  'morwen': 'cheolsseok',
  'soren': 'kwang',
  'elwin': 'hwiing',
  'fog-wraith': 'beonjjeok',
  'soot-hound': 'kwajik',
  'keeper-armor-bug': 'kung',
  'keeper-sting-wasp': 'kwang',
  'keeper-cave-bat': 'kwajik',
  'keeper-squishy': 'kung',
  'keeper-wandering-dead': 'beonjjeok',
  'keeper-skeleton': 'kwang',
  'keeper-rock-giant': 'kwajik',
  'keeper-three-viper': 'kwajik',
  'keeper-bog-beast': 'kwajik',
  'keeper-wisp': 'beonjjeok',
  'keeper-abyss-knight': 'kung',
  'keeper-shadow-hound': 'kwajik',
  'keeper-storm-caster': 'beonjjeok',
  'keeper-blade-wraith': 'seogeok',
  'keeper-ancient-colossus': 'kwang',
};

export function signature(key: string): { id: string; word: Word | null } {
  return { id: hitArt(key), word: SIGNATURE_WORDS[key] ?? null };
}

export interface SpriteOpts {
  /** 화면에서의 너비 (게임 px) */
  width: number;
  angle?: number;
  flipX?: boolean;
  /** 0 = 가운데에서 커짐, 1 = 왼쪽(뒤집으면 오른쪽) 끝에서 앞으로 쭉 뻗음 (베기·찌르기 궤적) */
  wipe?: boolean;
  /** 보이는 시간 (ms, 속도 배율 적용 전) */
  hold?: number;
  alpha?: number;
  add?: boolean;
}

export class BattleFx {
  /** 무대의 제 크기 (화면에 맞춰 줄인 배율). 당겨졌다 돌아올 자리 */
  base = 1;

  constructor(
    private scene: Scene,
    private root: GameObjects.Container,
  ) {}

  has(id: string): boolean {
    return this.scene.textures.exists(id);
  }

  /** 효과 그림 한 장을 튀어나오게 했다가 퍼지며 사라지게 함. 그림이 없으면 false (부른 쪽이 코드 도형으로 대신) */
  sprite(id: string, x: number, y: number, o: SpriteOpts, speed: number): boolean {
    if (!this.has(id)) return false;
    const img = this.scene.add.image(x, y, id).setAngle(o.angle ?? 0).setFlipX(!!o.flipX);
    const s = o.width / img.width;
    if (o.wipe) img.setOrigin(o.flipX ? 1 : 0, 0.5).setX(x + (o.flipX ? 1 : -1) * (o.width / 2) * Math.cos(((o.angle ?? 0) * Math.PI) / 180)).setY(y + (o.flipX ? 1 : -1) * (o.width / 2) * Math.sin(((o.angle ?? 0) * Math.PI) / 180));
    if (o.add) img.setBlendMode(Phaser.BlendModes.ADD);
    img.setScale(o.wipe ? s * 0.15 : s * 0.45, o.wipe ? s * 0.9 : s * 0.45).setAlpha(o.alpha ?? 1);
    this.root.add(img);
    const tw = this.scene.tweens;
    tw.add({ targets: img, scaleX: s * 1.05, scaleY: s * 1.05, duration: (o.wipe ? 90 : 110) / speed, ease: o.wipe ? 'Cubic.easeOut' : 'Back.easeOut' });
    tw.add({ targets: img, scaleX: s * 1.25, scaleY: s * 1.15, alpha: 0, delay: (o.hold ?? 220) / speed, duration: 240 / speed, ease: 'Quad.easeIn', onComplete: () => img.destroy() });
    return true;
  }

  /**
   * 맞는 한순간(임팩트 프레임): 화면 전체 흰 번쩍임 + 맞은 자리를 향한 검은 만화 집중선. power가 크면 더 길고 진함
   */
  impactFrame(x: number, y: number, power: number, speed: number): void {
    if (calm()) return;
    const w = 1600;
    const flash = this.scene.add.rectangle(0, 0, w, w * 1.6, 0xffffff, Math.min(0.32, 0.12 + power * 0.1));
    const g = this.scene.add.graphics({ x, y });
    const n = 26 + Math.round(power * 10);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + (k % 3) * 0.05;
      const r0 = 230 + ((k * 37) % 90);
      const r1 = 1100;
      const half = 0.012 + ((k * 13) % 5) * 0.004;
      g.fillStyle(0x0b0604, 0.85).fillTriangle(Math.cos(a) * r0, Math.sin(a) * r0, Math.cos(a - half) * r1, Math.sin(a - half) * r1, Math.cos(a + half) * r1, Math.sin(a + half) * r1);
    }
    this.root.add([flash, g]);
    const hold = (50 + power * 30) / speed;
    this.scene.tweens.add({ targets: flash, alpha: 0, delay: hold * 0.5, duration: 120 / speed, onComplete: () => flash.destroy() });
    this.scene.tweens.add({ targets: g, alpha: 0, scale: 1.12, delay: hold, duration: 160 / speed, onComplete: () => g.destroy() });
  }

  /**
   * 히트 스톱: 모든 움직임을 아주 느리게 했다가 되돌림 (맞는 순간이 짧게 멈춘 듯 보임).
   * 되돌릴 때는 1이 아니라 시계 배율로 (전투 빨리 보기 중이면 트윈도 같은 배율, FieldScene.setBoost)
   */
  hitStop(ms: number, speed: number): void {
    const { tweens, time } = this.scene;
    tweens.timeScale = 0.06 * time.timeScale;
    time.delayedCall(ms / speed, () => (tweens.timeScale = time.timeScale));
  }

  /** 화면이 맞은 쪽으로 살짝 당겨졌다 돌아옴 */
  punch(power: number, speed: number): void {
    if (calm()) return;
    this.scene.tweens.add({ targets: this.root, scale: this.base * (1 + 0.035 * power), duration: 60 / speed, yoyo: true, ease: 'Quad.easeOut', onComplete: () => this.root.setScale(this.base) });
  }

  /** 효과음 글자: 크게 찍혔다가 흔들리며 사라짐 */
  word(w: Word, x: number, y: number, size: number, speed: number, angle = -12): void {
    const def = WORDS[w];
    let o: GameObjects.Image | GameObjects.Text;
    if (this.has(def.id)) {
      o = this.scene.add.image(x, y, def.id);
      o.setScale(size / o.width);
    } else {
      o = text(this.scene, x, y, def.text, Math.round(size / (def.text.length * 0.9)), def.fill, { fontStyle: 'bold italic', stroke: def.stroke, strokeThickness: 16 }).setOrigin(0.5);
      o.setShadow(5, 6, '#000000', 0, true, true);
    }
    const s = o.scaleX;
    o.setAngle(angle).setScale(s * 2.2).setAlpha(0);
    this.root.add(o);
    const tw = this.scene.tweens;
    tw.add({ targets: o, scale: s, alpha: 1, duration: 120 / speed, ease: 'Back.easeOut' });
    if (!calm()) tw.add({ targets: o, x: x + 4, duration: 40 / speed, delay: 120 / speed, yoyo: true, repeat: 2 });
    tw.add({ targets: o, y: y - 44, alpha: 0, scale: s * 1.12, delay: 520 / speed, duration: 260 / speed, ease: 'Quad.easeIn', onComplete: () => o.destroy() });
  }
}
