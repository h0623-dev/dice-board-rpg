"""
그림을 다시 또렷하게 키움 [제안 2026-12-31]

휴대폰 화면(1080~1440점)에서 크게 보이는 그림이 뿌옇지 않게, 이미 그려 둔 그림의 점 수만 1.5~2배로 늘림.
새로 그리는 것이 아님: 선과 색은 그대로이고 뭉개진 테두리만 살아남 (Real-ESRGAN의 만화 그림 모델, BSD-3).

  크게 볼 때만 쓰는 판 : assets/images/big/<manifest id>.webp (맵 2배, 말 그림·수문장·카드 1.5배). 원본도 그대로 둠
  목록에 쓰는 작은 카드 : assets/images/small/<manifest id>.webp (384x512). 처음에 79장을 다 올려 두므로 보이는 크기만큼만.
                        게임에는 이 작은 판과 큰 판만 들어가고, 원본(576x768)은 저장소에만 남음
  그 자리에서 바꾸는 것 : 동작 그림, 화면 배경, 타이틀, 머리말 그림 (manifest에 sharpened: 1.5)

Codex가 그림을 다시 그리면 (codex-art) tests/big-art.test.ts가 「낡음」으로 알려 줌. 그때 이 도구를 다시 돌리면 낡은 것만 새로 만듦.

  준비: pip install openvino numpy pillow
        pip download --no-deps --only-binary=:all: --python-version 3.12 --platform manylinux2014_x86_64 realesrgan-ncnn-py
        받은 꾸러미에서 realesrgan-x4plus-anime.param / .bin 을 한 폴더에 풀기
  실행: SHARPEN_MODEL=<그 폴더> python tools/sharpen.py [id 일부…]
"""
import hashlib
import io
import json
import os
import sys
import time

import numpy as np
import openvino as ov
import openvino.opset13 as op
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL = os.path.join(os.environ.get('SHARPEN_MODEL', '.'), 'realesrgan-x4plus-anime')
MANIFEST = os.path.join(ROOT, 'art/manifest.json')
SOURCES = os.path.join(ROOT, 'art/big-sources.json')
# 종류 → (배율, 질)
BIG = {'map-bg': (2, 76), 'chessman-piece': (1.5, 84), 'keeper': (1.5, 84), 'chessman-card': (1.5, 80)}
SAME = {'chessman-pose': (1.5, 82), 'scene-bg': (1.5, 76)}
SAME_IDS = ('title-keyart', 'prologue-', 'ending-')
SMALL = {'chessman-card': (384, 512, 84)}
# 사슬 갑옷이 많은 그림은 되돌리는 기준을 느슨하게 (mend)
MAIL = ('-bram',)
K, T, P = 4, 160, 28
S = T + 2 * P


def params(parts):
    out = {}
    for p in parts:
        k, v = p.split('=', 1)
        k = int(k)
        if k <= -23300:
            out[-(k + 23300)] = [float(x) for x in v.split(',')[1:]]
        else:
            out[k] = float(v) if '.' in v or 'e' in v else int(v)
    return out


def twice(x):
    """점 하나를 네 점으로"""
    n, c, h, w = x.get_shape()
    i = lambda v: op.constant(np.array(v, np.int64))
    y = op.broadcast(op.reshape(x, i([n, c, h, 1, w, 1]), False), i([n, c, h, 2, w, 2]))
    return op.reshape(y, i([n, c, h * 2, w * 2]), False).output(0)


def load_model():
    """ncnn 모델 파일을 읽어 OpenVINO 계산 그래프로 옮김 (이 컴퓨터에서 7배쯤 빠름)"""
    raw = open(MODEL + '.bin', 'rb').read()
    pos = 0

    def take(n, tagged):
        nonlocal pos
        if tagged:
            tag = int.from_bytes(raw[pos:pos + 4], 'little')
            pos += 4
            if tag == 0x01306B47:
                r = np.frombuffer(raw, np.float16, n, pos).astype(np.float32)
                pos += (n * 2 + 3) // 4 * 4
                return r
            assert tag == 0
        r = np.frombuffer(raw, np.float32, n, pos).copy()
        pos += n * 4
        return r

    c = lambda v: op.constant(np.array(v, np.float32))
    inp = op.parameter([1, 3, S, S], np.float32, name='in')
    blobs, last = {}, None
    for line in open(MODEL + '.param').read().splitlines()[2:]:
        f = line.split()
        kind, ni, no = f[0], int(f[2]), int(f[3])
        x = [blobs[i] for i in f[4:4 + ni]]
        pr = params(f[4 + ni + no:])
        if kind == 'Input':
            r = inp.output(0)
        elif kind == 'Split':
            r = x[0]
        elif kind == 'Concat':
            r = op.concat(x, 1).output(0)
        elif kind == 'Convolution':
            n, p = pr[0], pr.get(4, 0)
            w = take(pr[6], True).reshape(n, -1, pr[1], pr[1])
            b = take(n, False) if pr.get(5) else np.zeros(n, np.float32)
            r = op.add(op.convolution(x[0], op.constant(w), [1, 1], [p, p], [p, p], [1, 1]), op.constant(b.reshape(1, n, 1, 1)))
            r = (op.prelu(r, c([pr[10][0]])) if pr.get(9) == 2 else r).output(0)
        elif kind == 'Eltwise':
            r = op.add(op.multiply(x[0], c(pr[1][0])), op.multiply(x[1], c(pr[1][1]))).output(0)
        elif kind == 'BinaryOp':
            r = op.add(x[0], x[1]).output(0)
        elif kind == 'Interp':
            r = twice(x[0])
        else:
            raise SystemExit(f'모르는 층: {kind}')
        for o in f[4 + ni:4 + ni + no]:
            blobs[o] = r
        last = r
    assert pos == len(raw)
    return ov.Core().compile_model(ov.Model([op.result(last)], [inp], 'sharpen'), 'CPU', {'PERFORMANCE_HINT': 'THROUGHPUT', 'INFERENCE_PRECISION_HINT': 'bf16'})


def soft(x, r):
    """가우스 흐리기 비슷하게: 상자 흐리기 세 번 (가로세로)"""
    for _ in range(3):
        for ax in (0, 1):
            pad = np.pad(x, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge')
            c = np.cumsum(pad, ax, dtype=np.float64)
            n = 2 * r + 1
            x = ((c[n:] - c[:-n]) if ax == 0 else (c[:, n:] - c[:, :-n])).astype(np.float32) / n
    return x


def mend(src, out, mail=False):
    """
    사슬 갑옷, 돌바닥처럼 촘촘한 무늬는 모델이 뭉개거나 다른 무늬로 바꿀 때가 있음.
    원본과 견줘 무늬의 세기가 줄었거나 밝기가 달라진 자리는 원본을 그냥 키운 것으로 부드럽게 되돌림. 반환: 되돌린 넓이(0~1)
    """
    gray = lambda im: (lambda a: a[..., :3].mean(2) * a[..., 3])(np.asarray(im.convert('RGBA')).astype(np.float32) / 255)
    a, b = gray(src), gray(out.resize(src.size, Image.LANCZOS))
    power = lambda x: np.sqrt(soft((x - soft(x, 1)) ** 2, 4))
    pa, pb = power(a), power(b)
    keep, far = (0.62, 0.075) if mail else (0.55, 0.105)
    lost = ((pa > 0.03) & (pb < pa * keep)) | (soft(np.abs(a - b), 4) > far)
    if lost.sum() < 60:
        return out, 0.0
    # 찾은 자리보다 조금 넓게, 가장자리는 서서히
    m = (soft((soft(lost.astype(np.float32), 5) > 0.04).astype(np.float32), 5) * 255).clip(0, 255).astype(np.uint8)
    m = Image.fromarray(m).resize(out.size, Image.BICUBIC)
    plain = src.convert(out.mode).resize(out.size, Image.LANCZOS)
    return Image.composite(plain, out, m), float(lost.mean())


class Sharpener:
    def __init__(self):
        self.store = {}
        self.queue = ov.AsyncInferQueue(load_model())
        self.queue.set_callback(lambda r, k: self.store.__setitem__(k, r.get_output_tensor(0).data[0].copy()))

    def run(self, a, need):
        """조각내어 4배로. need가 참인 곳이 없는 조각은 건너뜀"""
        h, w, _ = a.shape
        pad = np.pad(a, ((P, P + T), (P, P + T), (0, 0)), mode='edge')
        out = np.repeat(np.repeat(a, K, 0), K, 1)
        self.store.clear()
        keys = []
        for y in range(0, h, T):
            for x in range(0, w, T):
                if need[max(0, y - P):y + T + P, max(0, x - P):x + T + P].any():
                    keys.append((y, x))
                    self.queue.start_async([pad[y:y + S, x:x + S].transpose(2, 0, 1)[None].copy()], (y, x))
        self.queue.wait_all()
        for y, x in keys:
            o = self.store[(y, x)].transpose(1, 2, 0)[P * K:(P + T) * K, P * K:(P + T) * K]
            hh, ww = min(T, h - y) * K, min(T, w - x) * K
            out[y * K:y * K + hh, x * K:x * K + ww] = o[:hh, :ww]
        return out.clip(0, 1)

    @staticmethod
    def bleed(rgb, a):
        """투명한 곳에 테두리 색을 번지게 해 가장자리에 띠가 생기지 않게"""
        solid = a > 0.08
        c, w = rgb * solid[..., None], solid.astype(np.float32)
        for _ in range(24):
            s, n = c.copy(), w.copy()
            for d in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                s += np.roll(c, d, (0, 1))
                n += np.roll(w, d, (0, 1))
            m = (w == 0) & (n > 0)
            c[m] = s[m] / n[m][..., None]
            w[m] = 1
        if (w > 0).any():
            c[w == 0] = c[w > 0].mean(0)
        return c

    def __call__(self, src, scale, mail=False):
        im = Image.open(src)
        im.load()
        a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
        size = (round(im.width * scale), round(im.height * scale))
        shrink = lambda x: Image.fromarray((x * 255 + 0.5).astype(np.uint8)).resize(size, Image.LANCZOS)
        al = a[..., 3]
        if al.min() == 1:
            return self.check(im, shrink(self.run(a[..., :3], np.ones(al.shape, bool))), mail)
        r = shrink(self.run(self.bleed(a[..., :3], al), al > 0))
        r.putalpha(shrink(self.run(np.repeat(al[..., None], 3, 2), (al > 0.004) & (al < 0.996)).mean(2)))
        return self.check(im, r, mail)

    @staticmethod
    def check(im, out, mail):
        out, back = mend(im, out, mail)
        if back:
            print(f'  원본 무늬로 되돌린 넓이 {back * 100:.1f}%')
        return out


def main():
    only = sys.argv[1:]
    manifest = json.load(open(MANIFEST, encoding='utf-8'))
    sources = json.load(open(SOURCES)) if os.path.exists(SOURCES) else {}
    sharpen, done, t0 = None, 0, time.time()
    for a in manifest['assets']:
        path = os.path.join(ROOT, a['path'])
        if (only and not any(o in a['id'] for o in only)) or not os.path.exists(path):
            continue
        big = BIG.get(a['kind'])
        same = SAME.get(a['kind']) or ((1.5, 78) if a['id'].startswith(SAME_IDS) else None)
        mark = hashlib.sha1(open(path, 'rb').read()).hexdigest()[:12]
        out = os.path.join(ROOT, 'assets/images/big', a['id'] + '.webp')
        small = SMALL.get(a['kind'])
        tiny = os.path.join(ROOT, 'assets/images/small', a['id'] + '.webp')
        if small and (sources.get(a['id']) != mark or not os.path.exists(tiny)):
            os.makedirs(os.path.dirname(tiny), exist_ok=True)
            Image.open(path).convert('RGB').resize(small[:2], Image.LANCZOS).save(tiny, 'WEBP', quality=small[2], method=6)
        if big and (sources.get(a['id']) != mark or not os.path.exists(out)):
            scale, q = big
        elif same and ('sharpened' not in a or 'x'.join(map(str, Image.open(path).size)) == a['size']):
            scale, q = same
            out = path
        else:
            continue
        sharpen = sharpen or Sharpener()
        buf = io.BytesIO()
        sharpen(path, scale, any(m in a['id'] for m in MAIL)).save(buf, 'WEBP', quality=q, method=6, alpha_quality=90)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'wb').write(buf.getvalue())
        if big:
            sources[a['id']] = mark
        else:
            a['sharpened'] = scale
        done += 1
        print(done, a['id'], f'{len(buf.getvalue()) // 1024}KB', f'{time.time() - t0:.0f}초', flush=True)
        json.dump(dict(sorted(sources.items())), open(SOURCES, 'w'), indent=1)
    json.dump(manifest, open(MANIFEST, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    open(MANIFEST, 'a').write('\n')


if __name__ == '__main__':
    main()
