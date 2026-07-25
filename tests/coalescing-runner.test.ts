import { describe, expect, it } from "vitest";
import { CoalescingRunner } from "../src/core/coalescing-runner";

describe("automatic synchronization scheduling", () => {
  it("never overlaps runs and coalesces many triggers into one follow-up run", async () => {
    let release!: () => void;
    let running = 0;
    let maximumRunning = 0;
    let runs = 0;
    const firstRunGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const runner = new CoalescingRunner(async () => {
      runs++;
      running++;
      maximumRunning = Math.max(maximumRunning, running);
      if (runs === 1) await firstRunGate;
      running--;
    });

    const first = runner.run();
    const second = runner.run();
    const third = runner.run();
    release();
    await Promise.all([first, second, third]);

    expect(maximumRunning).toBe(1);
    expect(runs).toBe(2);
  });

  it("can run normally again after a failed task", async () => {
    let attempts = 0;
    const runner = new CoalescingRunner(async () => {
      if (++attempts === 1) throw new Error("temporary");
    });

    await expect(runner.run()).rejects.toThrow("temporary");
    await expect(runner.run()).resolves.toBeUndefined();
    expect(attempts).toBe(2);
  });
});
