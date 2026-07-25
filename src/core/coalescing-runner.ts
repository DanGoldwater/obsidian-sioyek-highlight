export class CoalescingRunner {
  private active: Promise<void> | undefined;
  private rerunRequested = false;

  constructor(private readonly task: () => Promise<void>) {}

  run(): Promise<void> {
    if (this.active) {
      this.rerunRequested = true;
      return this.active;
    }

    this.active = this.runUntilSettled().finally(() => {
      this.active = undefined;
    });
    return this.active;
  }

  private async runUntilSettled(): Promise<void> {
    do {
      this.rerunRequested = false;
      await this.task();
    } while (this.rerunRequested);
  }
}
