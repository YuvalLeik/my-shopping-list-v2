// Choosing the Shufersal product for one list item, from Shufersal's own
// search results (GET /online/he/search/results?q=…). Pure; tested by
// extension/shufersal-cart/match.test.cjs.
//
// Barcode first: products with a barcode have the code "P_<barcode>". Else
// the most relevant in-stock product sold by unit or package. Loose produce
// sold by weight is never guessed: the grams are the user's call.
var ShufersalMatch = (function () {
  var barcodeCode = function (barcode) { return 'P_' + String(barcode).trim(); };
  var method = function (p) { return (p.sellingMethod && p.sellingMethod.code) || 'BY_UNIT'; };
  var inStock = function (p) {
    var s = p.stock && p.stock.stockLevelStatus && p.stock.stockLevelStatus.code;
    return !s || s !== 'outOfStock';
  };
  var countable = function (p) { return method(p) !== 'BY_WEIGHT'; };
  var cartQuantity = function (q) {
    var n = Number(q);
    return isFinite(n) && n >= 1 ? Math.round(n) : 1;
  };

  /** The barcode product, if the item has a barcode and Shufersal sells it by count. */
  function exactMatch(item, barcodeResults) {
    if (!item.barcode) return null;
    var code = barcodeCode(item.barcode);
    for (var i = 0; i < barcodeResults.length; i++) if (barcodeResults[i].code === code) return barcodeResults[i];
    return null;
  }

  /** -> { kind: 'add', product, qty, sellingMethod, byBarcode } | { kind: 'skip', note } */
  function chooseProduct(item, barcodeResults, nameResults) {
    var qty = cartQuantity(item.quantity);
    var exact = exactMatch(item, barcodeResults);
    if (exact) {
      if (!inStock(exact)) return { kind: 'skip', note: 'אזל במלאי בשופרסל אונליין' };
      if (countable(exact)) return { kind: 'add', product: exact, qty: qty, sellingMethod: method(exact), byBarcode: true };
    }
    var candidates = nameResults.filter(inStock);
    var pick = candidates.filter(countable)[0];
    if (pick) return { kind: 'add', product: pick, qty: qty, sellingMethod: method(pick), byBarcode: false };
    if (candidates.length > 0) return { kind: 'skip', note: 'נמכר לפי משקל — להוסיף ידנית' };
    if (nameResults.length > 0) return { kind: 'skip', note: 'אזל במלאי בשופרסל אונליין' };
    return { kind: 'skip', note: 'לא נמצא בשופרסל אונליין' };
  }

  function estimatedTotal(lines) {
    return lines.reduce(function (sum, l) {
      return (l.status === 'added' || l.status === 'guessed') && l.price != null ? sum + l.price * l.quantity : sum;
    }, 0);
  }

  return { barcodeCode: barcodeCode, exactMatch: exactMatch, chooseProduct: chooseProduct, estimatedTotal: estimatedTotal, countable: countable };
})();

if (typeof module !== 'undefined') module.exports = ShufersalMatch;
