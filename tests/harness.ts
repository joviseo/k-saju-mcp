/**
 * Tiny expect()-style matcher on top of node:test + node:assert, so the test
 * files read like typical spec files while running with zero extra tooling:
 *
 *   node --import tsx --test tests/*.test.ts
 */

import { describe, it as nodeIt, before, after } from 'node:test';
import assert from 'node:assert/strict';

class Matchers<T> {
  constructor(private readonly value: T) {}

  toBe(expected: unknown) {
    assert.ok(Object.is(this.value, expected), `expected ${fmt(expected)} but got ${fmt(this.value)}`);
  }

  toEqual(expected: unknown) {
    assert.deepStrictEqual(this.value, expected);
  }

  toBeCloseTo(expected: number, digits = 2) {
    const tolerance = 0.5 * Math.pow(10, -digits);
    const actual = this.value as unknown as number;
    assert.ok(
      Math.abs(actual - expected) < tolerance,
      `expected ${actual} to be close to ${expected} (digits=${digits}, tolerance=${tolerance})`,
    );
  }

  toBeGreaterThan(n: number) {
    assert.ok((this.value as unknown as number) > n, `expected ${fmt(this.value)} > ${n}`);
  }

  toBeGreaterThanOrEqual(n: number) {
    assert.ok((this.value as unknown as number) >= n, `expected ${fmt(this.value)} >= ${n}`);
  }

  toBeLessThan(n: number) {
    assert.ok((this.value as unknown as number) < n, `expected ${fmt(this.value)} < ${n}`);
  }

  toBeLessThanOrEqual(n: number) {
    assert.ok((this.value as unknown as number) <= n, `expected ${fmt(this.value)} <= ${n}`);
  }

  toContain(needle: unknown) {
    const v = this.value;
    if (typeof v === 'string') {
      assert.ok(v.includes(String(needle)), `expected string to contain ${fmt(needle)}\n  got: ${v}`);
    } else if (Array.isArray(v)) {
      assert.ok(v.includes(needle), `expected array to contain ${fmt(needle)}`);
    } else {
      assert.fail(`toContain() expects a string or array, got ${typeof v}`);
    }
  }

  toMatch(pattern: RegExp | string) {
    assert.match(String(this.value), pattern as RegExp);
  }

  toBeTruthy() {
    assert.ok(this.value, `expected truthy, got ${fmt(this.value)}`);
  }

  toBeFalsy() {
    assert.ok(!this.value, `expected falsy, got ${fmt(this.value)}`);
  }

  toBeDefined() {
    assert.notEqual(this.value, undefined, 'expected value to be defined');
  }

  toBeNull() {
    assert.equal(this.value, null, `expected null, got ${fmt(this.value)}`);
  }

  toThrow(errorClass?: new (...args: any[]) => Error) {
    assert.throws(this.value as unknown as () => unknown, errorClass);
  }
}

function fmt(v: unknown): string {
  if (typeof v === 'string') return JSON.stringify(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export function expect<T>(value: T): Matchers<T> {
  return new Matchers<T>(value);
}

export function it(name: string, fn: () => unknown | Promise<unknown>, timeout = 20000) {
  return nodeIt(name, { timeout }, fn as any);
}

export { describe, before, after };
export const beforeAll = before;
export const afterAll = after;
