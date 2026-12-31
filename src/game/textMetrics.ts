import { GameObjects } from 'phaser';

interface Style {
  _font: string;
  fontStyle: string;
  fontSize: string;
  fontFamily: string;
  metrics: unknown;
  parent: { updateText(): unknown };
  setStyle(style: object | undefined, updateText?: boolean, setDefaults?: boolean): unknown;
  update(recalculate?: boolean): unknown;
}

/** 같은 굵기·크기의 글자 높이를 글자마다 다시 재지 않음 (화면을 여는 시간의 7분의 1이었음). 글꼴이 다 온 뒤부터 */
export function keepMetrics(): void {
  const proto = GameObjects.TextStyle.prototype as unknown as Style;
  const { setStyle } = proto;
  const known = new Map<string, unknown>();
  const metricsOf = (s: Style): unknown => {
    let m = known.get(s._font);
    if (!m) known.set(s._font, (m = GameObjects.MeasureText(s as unknown as GameObjects.TextStyle)));
    return m;
  };
  proto.setStyle = function (style, updateText = true, setDefaults = false) {
    const own = style as { fontStyle?: string; fontSize?: string; fontFamily?: string; font?: string; metrics?: unknown } | undefined;
    // 글자를 처음 만들 때 (theme.ts의 text)
    const m = setDefaults && own?.fontFamily && own.fontSize && !own.font ? known.get([own.fontStyle ?? '', own.fontSize, own.fontFamily].join(' ').trim()) : undefined;
    const done = setStyle.call(this, m ? { ...own, metrics: m } : style, updateText, setDefaults);
    if (setDefaults && !m && own?.fontFamily) known.set(this._font, this.metrics);
    return done;
  };
  proto.update = function (recalculate) {
    if (recalculate) {
      this._font = [this.fontStyle, this.fontSize, this.fontFamily].join(' ').trim();
      this.metrics = metricsOf(this);
    }
    return this.parent.updateText();
  };
}
