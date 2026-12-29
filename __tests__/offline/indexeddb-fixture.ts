// Provide browser transaction semantics in jsdom, including indexes and abort events.
import 'fake-indexeddb/auto';
import { deserialize, serialize } from 'node:v8';

if (typeof globalThis.structuredClone === 'undefined') {
  Object.defineProperty(globalThis, 'structuredClone', {
    configurable: true,
    value: <T>(value: T): T => deserialize(serialize(value)),
  });
}
