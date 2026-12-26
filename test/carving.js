(async () => {
  const out = [];
  const check = (what, ok, more = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : ` (${more})`}`);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => { for (let i = 0; i < ms / 100 && !ok(); i++) await wait(100); return ok(); };
  const $ = (q) => document.querySelector(q);
  const clay = () => JSON.parse(localStorage.getItem('kiln-clay'));
  const wheel = $('#wheel');
  const key = (type, k) => wheel.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
  const box = wheel.getBoundingClientRect();
  wheel.setPointerCapture = () => {};
  // Across and down in points, from the middle of the picture.
  const point = (type, x, y) => wheel.dispatchEvent(new PointerEvent(type, { clientX: box.x + box.width / 2 + x, clientY: box.y + box.height / 2 + y, pointerId: 1, bubbles: true }));
  const draw = async (...places) => { point('pointerdown', ...places[0]); await wait(400); for (const p of places.slice(1)) { point('pointermove', ...p); await wait(400); } point('pointerup', ...places.at(-1)); };

  const shape = clay().widths.join();
  $('#tab-carve').click();
  check('one set of tools shows at a time', $('#panel-shape').hidden && !$('#panel-carve').hidden && $('#panel-glaze').hidden);
  check('there is nothing to undo yet', $('#uncut').disabled && $('#smooth').disabled);
  await draw([0, 0], [0, 0], [0, 0], [0, 0], [0, 0]);
  const ring = clay().marks[0]?.at;
  check('holding still on a turning pot cuts a level line', !!ring && ring.length >= 4 && new Set(ring.filter((_, i) => i % 2)).size === 1 && Math.abs(ring.at(-2) - ring[0]) > 15, ring);

  $('[name=still][value=yes]').click(); $('[name=repeat][value="6"]').click();
  await wait(3000); // the wheel slows down
  await draw([-20, 0], [0, -20], [20, 0]);
  check('a still pot can be drawn on, six times round', clay().marks.length === 2 && clay().marks[1].repeat === 6 && clay().marks[1].at.length >= 6, JSON.stringify(clay().marks[1]));
  check('carving leaves the shape alone', clay().widths.join() === shape);
  await draw([box.width / 2 - 20, 0], [box.width / 2 - 90, 0]);
  check('dragging beside the pot only turns it', clay().marks.length === 2);
  key('keydown', ' '); await wait(300); key('keydown', 'ArrowUp'); key('keydown', 'ArrowUp'); await wait(400); key('keyup', ' ');
  check('the keyboard can carve', clay().marks.length === 3, clay().marks.length);
  $('#uncut').click();
  check('undo takes back one line', clay().marks.length === 2);
  $('#smooth').click();
  check('smooth takes them all', clay().marks.length === 0 && !$('#uncut').disabled);
  $('#uncut').click();
  check('and undo brings them back', clay().marks.length === 2);

  $('#tab-glaze').click(); $('[name=coat][value="1"]').click(); $('[aria-label="Honey"]').click();
  const before = clay().coats[1].edge;
  await draw([0, 0], [0, 40]);
  check('dragging moves the edge of that coat only', clay().coats[1].edge < before - 0.03 && clay().coats[0].edge === 0.33, JSON.stringify(clay().coats));
  const edge = clay().coats[1].edge;
  key('keydown', 'ArrowUp');
  check('and so do the arrow keys', Math.abs(clay().coats[1].edge - edge - 0.03) < 0.002);

  $('#fire').click();
  check('the fire ends', await until(() => document.body.dataset.state === 'fired', 24000));
  const pot = JSON.parse(localStorage.getItem('kiln-shelf'))[0];
  check('the kiln gives something at least every fifth time', pot.gift >= 1 && pot.gift <= 5, pot.gift);
  check('and says so', /^A surprise! /.test($('#hint').textContent), $('#hint').textContent);
  check('lines and coats are kept', pot.marks.length === 2 && pot.coats[1].glaze === 4);
  check('the pot is described', /^Earthenware, honey over cobalt, with .+\. Rings /.test($('.stand').getAttribute('aria-label')), $('.stand').getAttribute('aria-label'));
  $('#fresh').click();
  check('new clay is smooth, with the same glazes', clay().marks.length === 0 && clay().gift === 0 && clay().coats[1].glaze === 4 && !$('#panel-shape').hidden);
  return out.join('\n');
})()
