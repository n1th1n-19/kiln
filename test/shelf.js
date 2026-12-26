(async () => {
  const out = [];
  const check = (what, ok, more = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : ` (${more})`}`);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => { for (let i = 0; i < ms / 100 && !ok(); i++) await wait(100); return ok(); };
  const stands = [...document.querySelectorAll('.stand')];
  const rung = [];
  const begin = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) rung.push({ rate: this.playbackRate.value, seconds: this.buffer.duration }); return begin.apply(this, a); };

  // A ring that would come late is skipped on purpose, so let the recordings load first.
  const loaded = () => performance.getEntriesByType('resource').filter((r) => r.name.includes('.mp3')).length;
  check('every recording loads before the first touch', await until(() => loaded() === 13, 20000), loaded());
  await wait(500);

  check('damaged pots are left out, good ones kept', stands.length === 3, stands.length);
  for (const s of stands) { const n = rung.length; s.click(); await until(() => rung.length > n, 4000); }
  check('every pot on the shelf rings', rung.length === 3, rung.length);
  check('a small pot rings higher than a large one', rung[1].rate > rung[0].rate * 1.5, `${rung[0].rate} ${rung[1].rate}`);
  check('porcelain rings longer than earthenware', rung[2].seconds > rung[0].seconds, `${rung[0].seconds} ${rung[2].seconds}`);
  check('the clay on the wheel waits', !document.getElementById('back').hidden);
  document.getElementById('back').click();
  check('and comes back', document.body.dataset.state === 'wet' && Math.abs(JSON.parse(localStorage.getItem('kiln-clay')).height - 1.65) < 1e-9);
  check('nothing is wider than the page', document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollWidth);
  const small = [...document.querySelectorAll('button, .swatch, summary')].filter((b) => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.textContent || b.title);
  check('everything is large enough to touch', !small.length, small);
  return out.join('\n');
})()
