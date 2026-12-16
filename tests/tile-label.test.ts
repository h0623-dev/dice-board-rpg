import { describe, expect, it } from "vitest";
import {
  createGame,
  distanceToGoal,
  sampleConfig,
  simulate,
  tileLabel,
  tilePlace,
} from "../src/rules";

describe("칸 이름표 [개선]", () => {
  it("칸 기호 대신 칸 이름과 남은 칸 수", () => {
    const s = createGame(sampleConfig(1, 2)).state;
    const start = s.map.start;
    const d = distanceToGoal(s.map, start);
    expect(tileLabel(s, start)).toBe(`출발 (남은 ${d}칸)`);
    expect(tilePlace(s, start)).toBe(`남은 ${d}칸`);
    expect(tileLabel(s, start)).not.toContain(start);
  });

  it("진행 기록에 칸 기호가 나오지 않음", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { state, events } = simulate(sampleConfig(seed, 4));
      const ids = state.map.tiles.map((t) => t.id);
      const texts = events.map((e) => (e as { text?: string }).text ?? "");
      const bad = texts.filter((t) =>
        ids.some((id) => new RegExp(`(^|[^a-z0-9])${id}([^0-9]|$)`).test(t)),
      );
      expect(texts.length).toBeGreaterThan(20);
      expect(bad).toEqual([]);
    }
  });
});
