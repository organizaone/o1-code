# LRUCache

`LRUCache` (in `src/lru.js`) keeps at most `capacity` entries and forgets the
least recently used one when a new entry would go over.

- `new LRUCache(capacity)`: `capacity` is a positive integer; anything else
  throws a `RangeError`.
- `get(key)`: the value, or `undefined` when the key is absent. A hit makes the
  entry the most recently used.
- `set(key, value)`: adds or replaces the entry and makes it the most recently
  used; when that puts the cache over capacity, the least recently used entry
  is removed. Returns the cache, so calls can be chained.
- `has(key)`: whether the key is present. It does **not** change the order.
- `delete(key)`: removes the entry; returns whether there was one.
- `size`: a read-only property with the number of entries.
- `keys()`: an array of the keys, from the least to the most recently used.
