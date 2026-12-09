import {
  Box3,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  Scene,
  SphereGeometry,
  BoxGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';

/** 말 그림 렌더 설정. 기본값은 art/STYLE_GUIDE.md 6절 */
export interface RenderSettings {
  /** 모델의 앞쪽이 향한 축 (Tripo 결과에 맞춰 고름) */
  front: '+x' | '-x' | '+z' | '-z';
  /** 음수 = 화면 왼쪽으로 돌림 (도) */
  yaw: number;
  /** 내려다보는 각도 (도) */
  elevation: number;
  /** 외곽선 두께 (0이면 없음) */
  outline: number;
  /** 왼쪽 위 주광 세기 */
  key: number;
}

export const DEFAULT_SETTINGS: RenderSettings = { front: '+x', yaw: -35, elevation: 10, outline: 0.004, key: 2.6 };

export const SIZE = 512;
/** 발끝이 아래에서 8% 위, 키가 84% (위 여백 8%) */
export const FOOT_MARGIN = 0.08;
export const HEIGHT_RATIO = 0.84;
const WIDTH_RATIO = 0.92;
const OUTLINE_COLOR: [number, number, number] = [0x3a / 255, 0x24 / 255, 0x14 / 255];

const FRONT_TO_Z: Record<RenderSettings['front'], number> = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 };

/**
 * 카메라 공간에서 본 모델 범위 → 정사영 화면 범위.
 * 키 84%, 발끝 8% 위, 좌우 가운데. 옆으로 넓은 무기는 폭에 맞춰 줄임.
 */
export function frameBounds(min: Vector2, max: Vector2): { left: number; right: number; top: number; bottom: number } {
  const h = max.y - min.y;
  const w = max.x - min.x;
  const view = Math.max(h / HEIGHT_RATIO, w / WIDTH_RATIO, 1e-6);
  const bottom = min.y - FOOT_MARGIN * view;
  const cx = (min.x + max.x) / 2;
  return { left: cx - view / 2, right: cx + view / 2, top: bottom + view, bottom };
}

/** 카메라에서 본 모든 꼭짓점의 범위 (정확한 발끝 위치를 위해 꼭짓점을 직접 셈) */
function cameraSpaceBounds(root: Object3D, camera: OrthographicCamera): { min: Vector2; max: Vector2 } {
  root.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const min = new Vector2(Infinity, Infinity);
  const max = new Vector2(-Infinity, -Infinity);
  const v = new Vector3();
  root.traverse((o) => {
    const mesh = o as Mesh;
    const pos = mesh.isMesh ? mesh.geometry.getAttribute('position') : null;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      min.min(new Vector2(v.x, v.y));
      max.max(new Vector2(v.x, v.y));
    }
  });
  return { min, max };
}

let shared: { renderer: WebGLRenderer; effect: OutlineEffect } | null = null;

export function rendererCanvas(): HTMLCanvasElement {
  return getRenderer().renderer.domElement;
}

function getRenderer() {
  if (!shared) {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE);
    renderer.setClearColor(0x000000, 0);
    shared = { renderer, effect: new OutlineEffect(renderer) };
  }
  return shared;
}

/** 모델 하나를 말 그림으로 렌더해 PNG data URL을 돌려줌 */
export function renderPiece(model: Object3D, s: RenderSettings): string {
  const { renderer, effect } = getRenderer();
  const scene = new Scene();
  const pivot = new Group();
  pivot.add(model);
  // 앞쪽을 +Z(카메라 쪽)로 맞춘 뒤 yaw만큼 돌림
  pivot.rotation.y = FRONT_TO_Z[s.front] + (s.yaw * Math.PI) / 180;
  // 바닥(발)을 y=0, 좌우 가운데로
  pivot.updateMatrixWorld(true);
  const box = new Box3().setFromObject(pivot, true);
  const center = box.getCenter(new Vector3());
  pivot.position.set(-center.x, -box.min.y, -center.z);
  scene.add(pivot);

  // 빛: 왼쪽 위 앞에서 따뜻한 주광, 오른쪽 뒤에서 약한 청색 보조광, 하늘·땅 반사광
  scene.add(new HemisphereLight(0xfff6ea, 0x4a3b30, 0.9));
  const key = new DirectionalLight(0xffe2b8, s.key);
  key.position.set(-3, 4, 3);
  scene.add(key);
  const fill = new DirectionalLight(0x9db8ff, 0.6);
  fill.position.set(3, 1, -2);
  scene.add(fill);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
  const e = (s.elevation * Math.PI) / 180;
  const dist = 50;
  camera.position.set(0, Math.sin(e) * dist, Math.cos(e) * dist);
  camera.lookAt(0, 0, 0);
  const b = cameraSpaceBounds(pivot, camera);
  Object.assign(camera, frameBounds(b.min, b.max));
  camera.updateProjectionMatrix();

  if (s.outline > 0) {
    effect.setSize(SIZE, SIZE);
    // OutlineEffect는 기본값을 생성 때만 받으므로 재질별 값으로 덮어씀
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m.userData.outlineParameters = { thickness: s.outline, color: OUTLINE_COLOR, alpha: 1, visible: true, keepAlive: true };
    });
    effect.render(scene, camera);
  } else {
    renderer.render(scene, camera);
  }
  const url = renderer.domElement.toDataURL('image/png');
  pivot.remove(model);
  return url;
}

/** 렌더 설정 확인용 임시 모형 (코드로 만든 단색 도형, 저장하지 않음). 앞쪽 = +X */
export function testFigure(): Group {
  const g = new Group();
  const robe = new Mesh(
    new LatheGeometry([new Vector2(0, 0), new Vector2(0.36, 0), new Vector2(0.32, 0.2), new Vector2(0.25, 0.7), new Vector2(0.2, 1.1), new Vector2(0.26, 1.25), new Vector2(0.12, 1.42), new Vector2(0, 1.44)], 32),
    new MeshStandardMaterial({ color: 0xc8373a, roughness: 0.7 }),
  );
  const head = new Mesh(new SphereGeometry(0.16, 24, 16), new MeshStandardMaterial({ color: 0xe8c4a0, roughness: 0.8 }));
  head.position.set(0, 1.6, 0);
  const nose = new Mesh(new ConeGeometry(0.04, 0.12, 12), new MeshStandardMaterial({ color: 0xe8c4a0 }));
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(0.18, 1.6, 0);
  const sword = new Mesh(new BoxGeometry(0.05, 1.0, 0.1), new MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.7, roughness: 0.3 }));
  sword.position.set(0.12, 0.6, 0.34);
  sword.rotation.x = 0.15;
  g.add(robe, head, nose, sword);
  return g;
}
