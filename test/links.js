(async () => {
  const out = [];
  const check = (what, ok, more = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : ` (${more})`}`);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => { for (let i = 0; i < ms / 50 && !ok(); i++) await wait(50); return ok(); };
  const $ = (id) => document.getElementById(id);
  const seen = (id) => !!$(id).offsetParent;
  const stands = () => [...document.querySelectorAll('.stand')];
  const hint = () => $('hint').textContent;
  const rung = [];
  const begin = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop && this.context instanceof AudioContext) rung.push({ at: performance.now() + Math.max(0, (a[0] ?? 0) - this.context.currentTime) * 1000, rate: this.playbackRate.value }); return begin.apply(this, a); };
  let link = '';
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { link = t; } } });
  await until(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('.mp3')).length === 13, 20000);
  await wait(500);

  // A tune.
  stands()[0].click();
  await until(() => seen('record'), 3000);
  check('there is nothing to play before a tune is recorded', !seen('play') && !seen('send'));
  $('record').click();
  await wait(700); // waiting before the first note is not part of the tune
  const order = [0, 1, 2, 1];
  let from = rung.length;
  for (const i of order) { stands()[i].click(); await wait(300); }
  await until(() => rung.length === from + 4, 2000);
  const played = rung.slice(from);
  $('record').click();
  const tune = JSON.parse(localStorage.getItem('kiln-tune'));
  check('a tune keeps its notes and pots', tune?.notes.length === 4 && tune.pots.length === 3, localStorage.getItem('kiln-tune')?.slice(-80));
  check('it starts at its first note', tune.notes[0][0] === 0, tune.notes[0][0]);
  from = rung.length;
  $('play').click();
  check('playing it can be stopped', $('play').textContent === 'Stop');
  await until(() => $('play').textContent !== 'Stop', 6000);
  const again = rung.slice(from);
  const off = Math.max(...again.map((n, i) => Math.abs(n.at - again[0].at - tune.notes[i][0])));
  check('it plays the same notes', again.length === 4 && again.every((n, i) => n.rate === played[i].rate), again.length);
  check('at the times they were recorded', off < 120, off);
  $('record').click(); $('record').click();
  check('an empty recording leaves the tune alone', JSON.parse(localStorage.getItem('kiln-tune')).notes.length === 4 && seen('play'));

  // Links.
  const open = async (hash) => { location.hash = hash; await until(() => !location.hash, 3000); await wait(100); };
  $('send').click();
  await wait(100);
  const tuneLink = link;
  stands()[2].click();
  check('a pot on your shelf need not be kept again', !seen('keep'));
  $('share').click();
  await wait(100);
  const potLink = link;
  check('a link holds a pot', /#pot=[\w-]+$/.test(potLink) && potLink.length < 400, potLink.length);
  $('remove').click();
  check('a pot can be taken off', stands().length === 2, stands().length);
  await open(potLink.split('#')[1]);
  check('the link leaves the address bar', !location.href.includes('#'), location.href);
  check('a sent pot opens', hint().startsWith('Someone sent you this pot') && seen('keep'), hint());
  $('keep').click();
  const kept = JSON.parse(localStorage.getItem('kiln-shelf'));
  check('it can be kept', stands().length === 3 && !seen('keep') && kept[0].clay === 2 && kept[0].height === 2, stands().length);
  $('share').click();
  await wait(100);
  check('it is the same pot', link === potLink);
  await open(tuneLink.split('#')[1]);
  check('a sent tune brings its pots', stands().length === 3 && seen('home') && seen('play'), stands().length);
  from = rung.length;
  $('play').click();
  await until(() => rung.length === from + 4, 5000);
  check('and plays', rung.length === from + 4, rung.length - from);
  $('home').click();
  check('your own shelf comes back', !seen('home') && JSON.parse(localStorage.getItem('kiln-shelf')).length === 3);
  await open('pot=ATCYEQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA0A8CArgXAwHKAgDYBAC0BgEGAgCQA7QBdw');
  check('a pot link from the first version still opens', hint().startsWith('Someone sent you this pot') && hint().includes('Porcelain') && hint().includes('oil spots'), hint());
  await open('tune=AQEwmBEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAANAPAgK4FwMBygIA2AQAtAYBBgIAkAO0AXcBAAA');
  check('and so does a tune', hint().startsWith('Someone sent you a tune') && stands().length === 1, hint());
  $('home').click();
  const state = document.body.dataset.state;
  for (const bad of [potLink.split('#')[1].slice(0, -9), 'pot=', 'pot=%%%', 'tune=AQAA', 'pot=' + 'zzzz'.repeat(500)]) {
    await open(bad);
    check(`a damaged link is refused: ${bad.slice(0, 9)}`, hint().startsWith('This link is damaged') && document.body.dataset.state === state, hint());
  }
  return out.join('\n');
})()
