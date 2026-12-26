(async () => {
  const out = [];
  const check = (what, ok, more = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : ` (${more})`}`);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => { for (let i = 0; i < ms / 50 && !ok(); i++) await wait(50); return ok(); };
  const $ = (id) => document.getElementById(id);
  const hint = () => $('hint').textContent;
  let file, name;
  const url = URL.createObjectURL;
  URL.createObjectURL = (b) => { file = b; return url.call(URL, b); };
  HTMLAnchorElement.prototype.click = function () { name = this.download; };
  await until(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('.mp3')).length === 13, 20000);
  await wait(500);

  document.querySelector('.stand').click();
  await until(() => $('save').offsetParent, 3000);
  // A 3D print file: every edge must be shared by two faces that run along it in opposite ways.
  $('print').click();
  const stl = new DataView(await file.arrayBuffer());
  const count = stl.getUint32(80, true);
  const edges = new Map();
  let volume = 0, tall = 0, wide = 0;
  for (let i = 0; i < count; i++) {
    const c = [0, 1, 2].map((k) => [0, 1, 2].map((v) => stl.getFloat32(84 + i * 50 + 12 + k * 12 + v * 4, true)));
    const [a, b, d] = c;
    volume += (a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    for (const p of c) { tall = Math.max(tall, p[2]); wide = Math.max(wide, Math.abs(p[0])); }
    const names = c.map((p) => p.map((v) => Math.round(v * 1000) || 0).join());
    names.forEach((p, k) => { const q = names[(k + 1) % 3]; edges.set(p + '|' + q, (edges.get(p + '|' + q) ?? 0) + 1); });
  }
  const open = [...edges].filter(([e, n]) => n !== 1 || edges.get(e.split('|').reverse().join('|')) !== 1).length;
  check('a 3D print file is saved', name === 'kiln-pot.stl' && stl.byteLength === 84 + count * 50, name);
  check('it is a closed solid', open === 0, open);
  check('its faces point outwards, and it is hollow', volume > 0 && volume < Math.PI * wide * wide * tall * 0.35, volume / (Math.PI * wide * wide * tall));
  check('it has the right size', Math.abs(tall - 100) < 0.5 && Math.abs(wide - 55) < 0.5, `${tall} ${wide}`);

  // A picture and a video.
  name = '';
  $('picture').click();
  await until(() => name, 20000);
  const picture = await createImageBitmap(file);
  check('a picture is saved', name === 'kiln-pot.jpg' && picture.width === 2000 && picture.height === 2500, `${name} ${picture.width}`);
  const small = Object.assign(document.createElement('canvas'), { width: 20, height: 25 }).getContext('2d');
  small.drawImage(picture, 0, 0, 20, 25);
  const shades = new Set(small.getImageData(0, 0, 20, 25).data);
  check('it is not blank', shades.size > 40, shades.size);

  name = '';
  $('video').click();
  await until(() => /%/.test(hint()), 30000);
  $('halt').click();
  await until(() => $('halt').hidden, 10000);
  check('a video can be stopped', !name && hint().startsWith('Stopped'), hint());
  $('video').click();
  await wait(100);
  await until(() => $('halt').hidden, 60000);
  check('a video is saved', /^kiln-pot\.(mp4|webm)$/.test(name), hint());
  const film = Object.assign(document.createElement('video'), { src: url.call(URL, file), muted: true });
  await new Promise((r) => { film.onloadeddata = film.onerror = r; });
  check('it is square and one turn long', film.videoWidth === film.videoHeight && film.videoWidth >= 540 && Math.abs(film.duration - 8) < 0.2, `${film.videoWidth} ${film.duration}`);
  const heard = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer());
  const loud = (a, b) => heard.getChannelData(0).slice(a * heard.sampleRate, b * heard.sampleRate).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  check('the pot rings in it, at the right moment', loud(0.4, 0.9) > 0.05 && loud(0, 0.3) < 0.01 && loud(0, 8) <= 1, [loud(0, 0.3), loud(0.4, 0.9), loud(0, 8)]);
  out.push(`(${name}, ${film.videoWidth} px, ${Math.round(file.size / 1000)} kB)`);
  return out.join('\n');
})()
