const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')

// Only the browser bindings used during startup need to exist here.
function element() {
  return {
    children: [], style: {}, classList: { toggle() {} },
    addEventListener() {}, getContext() { return {} },
    querySelector() { return { parentElement: this } },
    append(child) { child.parentElement = this }
  }
}
const elements = new Map()
const document = {
  createElement: element,
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, element())
    return elements.get(id)
  },
  querySelectorAll() { return [] }
}
const context = vm.createContext({ document })
vm.runInContext(read('app.js'), context)
const { instruction, features } = context

test('current position targets the preceding three and next one seconds', () => {
  const edit = instruction('这里有点晕', 23, 60)
  assert.equal(edit.a, 20)
  assert.equal(edit.b, 24)
  assert.equal(instruction('刚刚太晃', 1, 60).a, 0)
})

test('preserving rotation keeps its upper bound while reducing frequency', () => {
  const edit = instruction('15 到 20 秒太晃，但保留旋转', 0, 60)
  assert.deepEqual([edit.a, edit.b], [15, 20])
  const [, roll, frequency] = edit.change([60, 35, 50])
  assert.equal(roll, 35)
  assert.ok(frequency < 50)
})

test('invalid time ranges and unsupported action search are rejected', () => {
  assert.throws(() => instruction('30到40秒推近', 0, 15), /范围/)
  assert.throws(() => instruction('甩头时推近', 0, 15), /按动作/)
})

test('static frames produce no additional camera movement', () => {
  const pixels = new Float32Array(64 * 96)
  context.still = features(pixels, pixels)
  assert.equal(context.still.m, 0)
  const values = vm.runInContext('track = [still, still]; recommend(); vals()', context)
  assert.deepEqual(Array.from(values), [0, 0, 0])
})

test('off-centre movement shifts the estimated centre', () => {
  const before = new Float32Array(64 * 96)
  const after = before.slice()
  for (let y = 20; y < 60; y++) after.fill(200, y * 64 + 36, y * 64 + 48)
  const frame = features(before, after)
  assert.ok(frame.x > .5 && frame.m > 0)
})

test('the three published keyframe tables match the experiment', () => {
  const tables = [4, 5, 6].map(version =>
    read('examples/v' + version + '.csv').trim().split('\n').slice(1)
      .map(row => row.split(',').map(Number)))
  const stats = tables.map(rows => [
    rows.length, Math.max(...rows.map(r => r[1])), Math.max(...rows.map(r => Math.abs(r[4])))
  ])
  assert.deepEqual(stats, [[64, 2.12, 16], [34, 1.77, 0], [34, 1.77, 7]])
  const withoutRoll = rows => rows.map(row => row.slice(0, 4))
  assert.deepEqual(withoutRoll(tables[1]), withoutRoll(tables[2]))
})
