// Estimate the retained immutable patch graph. Forward/inverse operations,
// adjacent edits and unchanged table rows frequently share the same objects.
// Count their children only on the first retain and the final release.
export class HistoryBudget {
  private readonly references = new WeakMap<object, number>();
  public bytes = 0;

  public account(value: unknown, change: 1 | -1): void {
    if (typeof value === 'string') {
      this.bytes += change * (16 + 2 * value.length);
      return;
    }
    if (typeof value !== 'object' || value === null) return;

    const previous = this.references.get(value) ?? 0;
    const count = previous + change;
    if (count) this.references.set(value, count);
    else this.references.delete(value);
    if (previous && count) return;

    const children = Array.isArray(value) ? value : Object.values(value);
    this.bytes += change * (32 + children.length * 8);
    for (const child of children) this.account(child, change);
  }
}
