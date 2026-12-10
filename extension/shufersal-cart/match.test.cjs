// node extension/shufersal-cart/match.test.cjs
const assert = require('node:assert/strict');
const M = require('./match.js');

const p = (code, method = 'BY_UNIT', stock = 'inStock', price = 5) => ({
  code, name: code, price: { value: price }, sellingMethod: { code: method }, stock: { stockLevelStatus: { code: stock } },
});

let d = M.chooseProduct({ name: 'קולה', quantity: 2, barcode: ' 7290011018832 ' }, [p('P_7290011018832')], []);
assert.ok(d.kind === 'add' && d.byBarcode && d.qty === 2, 'barcode match, trimmed');

d = M.chooseProduct({ name: 'עגבניה', quantity: 3 }, [], [p('P_22', 'BY_WEIGHT'), p('P_729607', 'BY_PACKAGE')]);
assert.ok(d.kind === 'add' && d.product.code === 'P_729607' && !d.byBarcode, 'skips weighed produce for a package');

d = M.chooseProduct({ name: 'עגבניה', quantity: 1 }, [], [p('P_22', 'BY_WEIGHT')]);
assert.ok(d.kind === 'skip' && d.note.includes('משקל'), 'weight-only is left to the user');

d = M.chooseProduct({ name: 'x', quantity: 1, barcode: '1' }, [p('P_1', 'BY_UNIT', 'outOfStock')], [p('P_2')]);
assert.ok(d.kind === 'skip' && d.note.includes('אזל'), 'exact product out of stock is reported, not swapped');

d = M.chooseProduct({ name: 'x', quantity: 1, barcode: '1' }, [p('P_1', 'BY_WEIGHT')], [p('P_3')]);
assert.ok(d.kind === 'add' && d.product.code === 'P_3' && !d.byBarcode, 'barcode sold by weight falls back to name');

d = M.chooseProduct({ name: 'x', quantity: 0 }, [], []);
assert.ok(d.kind === 'skip' && d.note.includes('לא נמצא'), 'nothing found');

d = M.chooseProduct({ name: 'x', quantity: 0 }, [], [p('P_9')]);
assert.ok(d.kind === 'add' && d.qty === 1, 'quantity at least 1');

assert.equal(M.estimatedTotal([
  { name: 'a', quantity: 2, status: 'added', price: 3 },
  { name: 'b', quantity: 1, status: 'guessed', price: 4 },
  { name: 'c', quantity: 1, status: 'not_found', price: 9 },
]), 10);

console.log('match.js: all checks passed');
