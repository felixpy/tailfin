export class LruMap<K, V> {
  private readonly map = new Map<K, V>();
  private readonly maxSize: number;
  private readonly onEvict: ((val: V) => void) | undefined;

  constructor(maxSize: number, onEvict?: (val: V) => void) {
    this.maxSize = maxSize;
    this.onEvict = onEvict;
  }

  get(key: K): V | undefined {
    const val = this.map.get(key);
    if (val !== undefined) {
      this.map.delete(key);
      this.map.set(key, val);
    }
    return val;
  }

  peek(key: K): V | undefined {
    return this.map.get(key);
  }

  set(key: K, val: V): void {
    const prev = this.map.get(key);
    if (prev !== undefined) {
      this.map.delete(key);
      if (prev !== val) {
        this.onEvict?.(prev);
      }
    }
    this.map.set(key, val);
    while (this.map.size > this.maxSize) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestVal = this.map.get(oldestKey);
      this.map.delete(oldestKey);
      if (oldestVal !== undefined) {
        this.onEvict?.(oldestVal);
      }
    }
  }

  clear(): void {
    if (this.onEvict) {
      for (const val of this.map.values()) {
        this.onEvict(val);
      }
    }
    this.map.clear();
  }
}
