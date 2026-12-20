import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whyMoved as why, isBait } from '../src/lib/why.ts';
import { nameOf } from '../src/data/universe.ts';
const whyMoved = (s, news) => why(s, news, nameOf);

const n = (title, syms = [], extra = {}) => ({ id: title, title, src: 'x', t: 0, syms, tone: 'neu', kind: 'news', ...extra });

test('why it moved: ticker tag or company name, never bait or demo', () => {
  const news = [n('2 No-Brainer AI Stocks to Buy Now', ['NVDA']), n('Demo line', ['NVDA'], { demo: true }), n('Nvidia shares jump after record data-centre sales'), n('Maybank posts higher quarterly profit')];
  assert.equal(whyMoved('NVDA', news)?.title, 'Nvidia shares jump after record data-centre sales');
  assert.equal(whyMoved('1155.KL', news)?.title, 'Maybank posts higher quarterly profit');
  assert.equal(whyMoved('AAPL', news), undefined);
  assert.ok(isBait("Here's the Nvidia Stock Price I Expect When 2031 Ends"));
  assert.ok(!isBait('Fed holds rates steady'));
});
