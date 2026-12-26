(async () => {
  const out = [];
  const check = (what, ok, more = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : ` (${more})`}`);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => { for (let i = 0; i < ms / 100 && !ok(); i++) await wait(100); return ok(); };
  const $ = (q) => document.querySelector(q);
  const clay = () => JSON.parse(localStorage.getItem('kiln-clay'));
  const key = (k) => $('#wheel').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const played = [];
  const begin = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) played.push(this); return begin.apply(this, a); };

  const before = clay();
  for (let i = 0; i < 6; i++) key('ArrowRight');
  check('the right arrow pulls the clay out', Math.max(...clay().widths) > Math.max(...before.widths) + 0.1);
  for (let i = 0; i < 6; i++) key('-');
  check('minus makes it shorter', clay().height < before.height - 0.1);
  for (let i = 0; i < 200; i++) { key('ArrowRight'); key('+'); }
  check('clay stays within its limits', Math.max(...clay().widths) <= 1.2 && clay().height <= 2.15);

  const box = $('#wheel').getBoundingClientRect();
  const point = (type, x, y) => $('#wheel').dispatchEvent(new PointerEvent(type, { clientX: box.x + box.width * x, clientY: box.y + box.height * y, pointerId: 1, bubbles: true }));
  $('#wheel').setPointerCapture = () => {};
  const wide = clay().widths;
  point('pointerdown', 0.6, 0.55); point('pointermove', 0.52, 0.55); await wait(2500); point('pointerup', 0.52, 0.55);
  check('a finger presses the clay in', Math.max(...clay().widths.map((w, i) => wide[i] - w)) > 0.05, Math.max(...clay().widths.map((w, i) => wide[i] - w)));

  $('[aria-label="Porcelain"]').click(); $('[aria-label="Honey"]').click();
  check('clay and glaze are kept', clay().clay === 2 && clay().coats[0].glaze === 4);
  Math.random = () => 0.5; // no surprises
  $('#fire').click();
  check('nothing can change during the fire', $('#panels').disabled && $('#fire').disabled);
  check('the fire ends', await until(() => document.body.dataset.state === 'fired', 24000));
  check('the pot goes on the shelf', document.querySelectorAll('.stand').length === 1);
  check('it is described', /^Porcelain, honey\. Rings /.test($('.stand').getAttribute('aria-label')), $('.stand')?.getAttribute('aria-label'));
  const picture = $('.stand canvas'), d = picture.getContext('2d').getImageData(0, 0, picture.width, picture.height).data;
  let solid = 0; for (let i = 3; i < d.length; i += 4) solid += d[i] > 0;
  check('its picture has a pot and an empty background', solid > d.length / 4 * 0.05 && solid < d.length / 4 * 0.9, solid);
  check('it rings by itself when done', await until(() => played.length > 0, 2000));
  const n = played.length; key(' ');
  check('space rings it', await until(() => played.length > n, 2000));

  $('#remove').click();
  check('a pot can come off the shelf', JSON.parse(localStorage.getItem('kiln-shelf')).length === 0 && !$('#empty').hidden);
  $('#undo').click();
  check('and go back', JSON.parse(localStorage.getItem('kiln-shelf')).length === 1 && $('#undo').hidden);
  $('#fresh').click();
  check('new clay is a plain lump', document.body.dataset.state === 'wet' && clay().height === 0.8 && !$('#making').hidden);
  return out.join('\n');
})()
