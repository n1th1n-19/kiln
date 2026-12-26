#version 300 es
precision highp float;
uniform vec2 size;
uniform sampler2D widths, marks;
uniform float height, turn, fired, heat, carved, gift, ringing, time, seed, shift, portrait;
uniform vec3 wetClay, firedClay, eye, look;
// Three coats of glaze, a later one over an earlier one. x: is there one, y: where it stops.
uniform vec2 coat[3];
uniform vec3 glaze[3], thin[3];
uniform float lens;
// A broken pot. Each shard: a point on the wall, and how far it slipped. See cracks.ts.
uniform vec4 shard[12];
uniform float broken, apart, poured;
uniform vec3 pour; // where the gold began
uniform vec2 spin; // cosine and sine of the turn
out vec4 colour;

const float LAST = 47.;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float a = .5, s = 0.;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; }
  return s;
}
// Noise around the pot that joins up behind it.
float around(float a, float y, float n) { return noise(vec2(cos(a), sin(a)) * n + vec2(y, y * .7 + seed)); }

vec3 hash3(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// Scattered points: how far the nearest is (x) and the next (y), and the way to the nearest.
vec2 scatter(vec3 p, out vec3 way, out vec3 id) {
  vec3 i = floor(p), f = fract(p);
  vec2 d = vec2(9);
  for (int k = 0; k < 27; k++) {
    vec3 c = vec3(k % 3, (k / 3) % 3, k / 9) - 1., h = hash3(i + c), v = c + h - f;
    float l = dot(v, v);
    if (l < d.x) { d = vec2(l, d.x); way = v; id = h; } else if (l < d.y) d.y = l;
  }
  return sqrt(d);
}
float mark(float a, float y) { return textureLod(marks, vec2(a / 6.2831853, y), 0.).r; }

float widthAt(float y) {
  float k = clamp(y / height, 0., 1.) * LAST;
  int i = int(k);
  float f = k - float(i);
  f = f * f * (3. - 2. * f) * .5 + f * .5;
  return mix(texelFetch(widths, ivec2(i, 0), 0).r, texelFetch(widths, ivec2(min(i + 1, int(LAST)), 0), 0).r, f);
}
float softMax(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }

vec3 onPot(vec3 p) { return vec3(p.x * spin.x - p.z * spin.y, p.y, p.x * spin.y + p.z * spin.x); }
// How far a place on the pot is from the nearest crack, and which shard it is on.
float toCrack(vec3 q, out int mine) {
  q += .03 * sin(q.yzx * 6. + seed) + .011 * sin(q.zxy * 21.);
  float near = 1e9, d = 1e9;
  for (int i = 0; i < 12; i++) { vec3 v = q - shard[i].xyz; float l = dot(v, v); if (l < near) { near = l; mine = i; } }
  for (int i = 0; i < 12; i++) if (i != mine) d = min(d, dot((shard[i].xyz + shard[mine].xyz) * .5 - q, normalize(shard[i].xyz - shard[mine].xyz)));
  return d;
}

float pot(vec3 p) {
  float r = widthAt(p.y) + ringing * .012 * sin(atan(p.z, p.x) * 4.) * sin(time * 70.) * p.y / height;
  float outer = length(p.xz) - r;
  float gap = -1.;
  if (broken * apart > 0. && outer < .15) {
    int mine;
    gap = apart * .028 - toCrack(onPot(p), mine);
    outer -= shard[mine].w * apart;
  }
  float inner = outer + .085;
  float d = softMax(outer, -max(inner, .1 - p.y), .05);
  d = softMax(d, p.y - height, .055);
  return max(max(d, -p.y), gap) * .62;
}
float wheel(vec3 p) {
  vec2 q = vec2(length(p.xz) - 1.42, abs(p.y + .075) - .06);
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .015;
}
float scene(vec3 p) { return portrait > .5 ? pot(p) : min(pot(p), wheel(p)); }
vec3 facing(vec3 p) {
  vec2 e = vec2(.0035, -.0035);
  return normalize(e.xyy * scene(p + e.xyy) + e.yyx * scene(p + e.yyx) + e.yxy * scene(p + e.yxy) + e.xxx * scene(p + e.xxx));
}

vec3 wall(vec3 d) { return mix(vec3(.035, .085, .095), vec3(.11, .25, .26), smoothstep(-.5, .7, d.y - d.x * .35)); }
// What a shiny pot reflects: the studio, with one tall window on the left.
vec3 studio(vec3 d) {
  vec3 c = wall(d), w = normalize(vec3(-.72, .52, .46)), u = normalize(cross(w, vec3(0, 1, 0))), v = cross(u, w);
  float f = dot(d, w);
  if (f > 0.) {
    vec2 q = vec2(dot(d, u), dot(d, v)) / f, a = abs(q);
    c += vec3(1.5, 1.4, 1.2) * smoothstep(.30, .27, a.x) * smoothstep(.46, .43, a.y) * smoothstep(.012, .026, a.x) * smoothstep(.012, .026, abs(a.y - .14));
  }
  return c + vec3(.25, .11, .05) * pow(max(0., dot(d, normalize(vec3(.9, .1, .2)))), 6.);
}
float sunlit(vec3 p, vec3 l) {
  float s = 1., t = .05;
  for (int i = 0; i < 20; i++) {
    float d = scene(p + l * t);
    s = min(s, 9. * d / t);
    t += clamp(d, .03, .22);
    if (s < .01 || t > 3.) break;
  }
  return clamp(s, 0., 1.);
}

vec3 bench(vec3 p, vec3 L) {
  float grain = fbm(vec2(p.x * 1.1, p.z * 9.) + 3.), far = length(p.xz);
  vec3 c = mix(vec3(.16, .085, .05), vec3(.30, .17, .095), grain) * (.8 + .2 * smoothstep(0., .05, abs(fract(p.z * .55 + .2) - .5)));
  float sun = far < 4. ? sunlit(p + vec3(0, .01, 0), L) : 1.;
  c *= (.25 + 1.05 * sun) * mix(.45, 1., smoothstep(1.2, 2.3, far)) * smoothstep(16., 3., far);
  // Drops thrown off the wheel: many small, a few large, fewer farther out.
  float drops = 0.;
  for (float k = 3.; k < 13.; k *= 1.9) {
    vec2 g = p.xz * k, i = floor(g), at = vec2(hash(i + k), hash(i + k + 5.)) * .6 + .2;
    float r = .06 + .16 * hash(i + 11.) * hash(i + 3.);
    drops = max(drops, step(hash(i + 7.), .34 * smoothstep(3.3, 1.5, far)) * smoothstep(r, r * .75, length(fract(g) - at)));
  }
  return mix(c, wetClay * (.2 + .75 * sun), drops * .7);
}

vec3 wheelColour(vec3 p, vec3 n, vec3 rd, vec3 L, float a, float sun, float shade) {
  float l = length(p.xz), rings = .5 + .5 * sin(l * 90. + noise(vec2(a * 2., l * 8.)) * 2.);
  float slip = smoothstep(.42, .62, noise(vec2(cos(a), sin(a)) * 2.4 + l * 3.) + .35 * smoothstep(1.4, .6, l));
  vec3 c = mix(vec3(.2, .21, .21) * (.7 + .3 * rings), wetClay * 1.45, slip);
  float edge = pow(1. - max(0., dot(n, -rd)), 4.);
  return c * (.22 + 1.1 * max(0., dot(n, L)) * sun) * shade + studio(reflect(rd, n)) * (.10 + .3 * edge) * shade;
}

// What the fire sometimes does to a glaze. See gifts.ts for the numbers.
vec3 surprise(vec3 g, vec3 light, vec3 q, float a, float y, inout float gloss) {
  vec3 way, id;
  if (gift < 1.5) { // crackle
    vec2 big = scatter(q * 5.5 + noise(q.xy * 6.) * .5, way, id), small = scatter(q * 12., way, id);
    float line = max(smoothstep(.05, .015, big.y - big.x), smoothstep(.06, .02, small.y - small.x) * .5);
    return mix(mix(g, light, .25), vec3(.05, .028, .018), line * .85);
  }
  if (gift < 2.5) { // oil spots
    float d = scatter(q * 9., way, id).x, size = .2 + .2 * id.x, spot = smoothstep(size, size * .8, d);
    gloss += spot * .5;
    return mix(g * .55, vec3(.42, .46, .5) * (.7 + .5 * smoothstep(size, 0., d)), spot);
  }
  if (gift < 3.5) { // hare's fur
    float fur = around(a, y * 1.1, 30.) * .6 + around(a, y * 2.3 + 4., 60.) * .4;
    return mix(g * .7, light * 1.15, smoothstep(.42, .72, fur) * smoothstep(.05, .7, y));
  }
  if (gift < 4.5) { // crystals, each a fan of needles
    float d = scatter(q * 2.7, way, id).x, size = .28 + .3 * id.y;
    vec3 round = vec3(-sin(a), 0, cos(a));
    float t = atan(way.y, dot(way, round)), needles = .55 + .45 * sin(t * 34. + id.z * 20. + 5. * noise(vec2(t * 5., d * 9.)));
    float body = smoothstep(size, size * .93, d), rim = smoothstep(size * .8, size * .95, d) * body;
    gloss += body * .15;
    vec3 tint = mix(g * 1.7 + .10, light, .3);
    return mix(g * .85, tint * (.5 + .75 * needles) * (1.15 - .5 * d / size) + rim * .10, body * .85);
  }
  // flambe
  float flush = fbm(q.xy * 2.1 + q.z * 1.7), streak = around(a, y * 1.6, 14.);
  g = mix(g, vec3(.42, .012, .05), smoothstep(.38, .62, flush + (streak - .5) * .35));
  return mix(g, vec3(.24, .13, .46), smoothstep(.55, .75, around(a, y * 2.4 + 8., 9.) * .7 + flush * .4) * .8);
}

vec3 potColour(vec3 p, vec3 n, vec3 rd, vec3 L, float a, float sun, float shade) {
  float inside = step(length(p.xz), widthAt(p.y) - .045), y = p.y / height;
  // The marks that fingers leave, climbing in a spiral.
  float groove = sin(p.y * 62. + a), rough = around(a, p.y * 60., 3.);
  n = normalize(n + vec3(0, 1, 0) * cos(p.y * 62. + a) * .075 * (1. - inside * .4) * (1. - .45 * fired * step(.5, coat[0].x + coat[1].x + coat[2].x)) + (rough - .5) * .07 * vec3(cos(a), 0, sin(a)));
  // Carved lines are cut in, with a little raised clay beside them.
  float cutIn = 0., ridge = 0.;
  if (carved > .5 && inside < .5) {
    float da = .008 / max(.3, length(p.xz)), dy = .008 / height, around_ = mark(a + da, y) - mark(a - da, y), up = mark(a, y + dy) - mark(a, y - dy);
    cutIn = mark(a, y);
    ridge = 4. * cutIn * (1. - cutIn) * step(cutIn, .5);
    n = normalize(n + (vec3(-sin(a - turn), 0, cos(a - turn)) * around_ + vec3(0, 1, 0) * up) * 1.25);
    shade *= 1. - .5 * cutIn;
  }
  float sunny = max(0., dot(n, L)), edge = pow(1. - max(0., dot(n, -rd)), 4.);
  float grain = fbm(vec2(cos(a), sin(a)) * 4. + vec2(p.y * 26., p.y * 9.) + seed);
  vec3 c = mix(wetClay * (.8 + .4 * grain) * (.9 + .1 * groove), firedClay * (.84 + .32 * grain) * (.93 + .07 * groove), fired);
  float gloss = mix(.16, .015, fired);

  // Glaze runs down in drips, and pools in the grooves.
  float cover = 0.;
  vec3 g = vec3(0), light = vec3(0), powder = vec3(0);
  for (int k = 0; k < 3; k++) {
    if (coat[k].x < .5) continue;
    float s = float(k) * 5.;
    float lip = coat[k].y + .06 * sin(a * 2. + seed + s) + .24 * (around(a, 1. + s, 2.2) - .5) - .14 * pow(around(a, 7. + s, 5.), 3.);
    float sharp = smoothstep(lip - .008, lip + .008, y), roll = (1. - inside) * smoothstep(.05, 0., abs(y - lip));
    // Over another glaze it melts and runs down in streaks.
    float soft = smoothstep(lip - .06, lip + .07, y + (around(a, y * .9 + s, 24.) - .5) * .30 * fired);
    float on = mix(max(sharp, inside), mix(sharp, soft, fired), cover), meet = 4. * on * (1. - on) * cover;
    vec3 c1 = glaze[k] * glaze[k] * .55 + glaze[k] * (.22 + .5 * grain); // deep colours stay deep
    c1 = mix(c1, glaze[k] * .45, max(roll * (1. - cover) * .6, cutIn * .8));
    g = mix(g, c1, on * mix(1., .9, cover));
    light = mix(light, thin[k], on);
    g = mix(g, light, meet * .3);
    powder = mix(powder, glaze[k], on);
    cover = max(cover, max(sharp, inside));
  }
  vec3 q = vec3(cos(a) * length(p.xz), p.y, sin(a) * length(p.xz)) + seed; // turns with the pot
  if (gift > .5 && gift < 5.5 && cover > 0.) g = mix(g, surprise(g, light, q, a, y, gloss), smoothstep(.35, .6, fired));
  g = mix(g, light, max(smoothstep(.3, 1., groove) * .10, ridge * .45) * (1. - inside));
  g = mix(g, light, smoothstep(.93, 1., y) * .75 * (1. - inside));
  if (cover > 0.) { // specks of iron
    vec3 way, id;
    float d = scatter(q * 15., way, id).x, wide = .26 * id.x * id.y;
    g = mix(g, g * .3, smoothstep(wide, wide * .6, d) * .7);
  }
  // Cracks: raw clay on the broken faces, a dark line once they are pushed together, then gold.
  float seam = 0., gilt = 0.;
  vec3 rise = n;
  if (broken > .5) {
    int mine;
    vec3 at = onPot(p);
    float b = toCrack(at, mine), wide = .021 + .012 * noise(at.xy * 9. + at.z * 7.);
    if (apart > 0. && b < apart * .028 + .012 && length(p.xz) < widthAt(p.y) + shard[mine].w * apart - .014) cover = 0.;
    seam = smoothstep(.011, .004, b) * (1. - apart);
    gilt = smoothstep(wide, wide - .006, b) * smoothstep(0., .05, poured - distance(at, pour) + .16 * noise(at.zy * 8.));
    if (gilt > 0.) { // a bead of gold stands a little proud
      vec3 e = vec3(.006, 0, 0), slope = vec3(toCrack(at + e, mine), toCrack(at + e.yxy, mine), toCrack(at + e.yyx, mine)) - b;
      slope = vec3(slope.x * spin.x + slope.z * spin.y, slope.y, slope.z * spin.x - slope.x * spin.y) / .006;
      rise = normalize(n - slope * .9 * smoothstep(0., wide, b));
    }
  }
  vec3 chalk = mix(powder, vec3(.8), .45) * .75; // before the fire, glaze is a dull powder
  c *= 1. - .45 * cutIn;
  if (gift > 5.5) { // ash falls on the shoulders and runs from there
    float ash = smoothstep(.1, .55, n.y + (fbm(vec2(cos(a), sin(a)) * 3. + p.y * 4.) - .5) * .9) + smoothstep(.55, .75, around(a, p.y * .8, 11.)) * smoothstep(.3, .9, y) * .8;
    ash = clamp(ash, 0., 1.) * smoothstep(.35, .6, fired);
    c = mix(mix(c, c * vec3(.62, .42, .34), .6 * smoothstep(.35, .6, fired)), vec3(.27, .27, .10) * (.6 + .8 * grain), ash * .85);
    gloss = mix(gloss, .4, ash);
  }
  c = mix(c, mix(chalk, g, fired), cover);
  gloss = mix(gloss, mix(0., .42 + max(0., gloss - .1), fired), cover);

  vec3 sky = mix(vec3(.10, .08, .07), vec3(.17, .23, .24), n.y * .5 + .5);
  vec3 lit = c * (sky * 1.5 * shade + vec3(1.55, 1.38, 1.15) * sunny * sun + vec3(.35, .14, .06) * max(0., dot(n, normalize(vec3(.9, -.1, .3)))) * shade);
  lit += studio(reflect(rd, n)) * (gloss * .42 + edge * (.12 + gloss * .8)) * mix(shade, 1., .4) * mix(1., sun, .25);
  lit *= 1. - .75 * seam;
  if (gilt > 0.) {
    vec3 metal = vec3(1., .66, .22), seen = studio(reflect(rd, rise));
    lit = mix(lit, metal * (vec3(.20, .17, .13) * shade + .85 * max(0., dot(rise, L)) * sun + seen * 1.1) + pow(max(0., dot(reflect(rd, rise), L)), 24.) * sun * .8, gilt);
  }
  if (inside > .5) lit *= mix(.28, 1., smoothstep(height - .75, height, p.y));

  // In the kiln it lights itself.
  float h = heat * (.75 + .35 * fbm(vec2(cos(a), sin(a)) * 1.6 + vec2(0, p.y * 4. - time * 1.4)));
  vec3 glow = mix(vec3(.9, .10, .01), vec3(1.7, .95, .35), smoothstep(.35, 1., h));
  return mix(lit, glow * (.5 + .55 * max(0., dot(n, -rd)) + .12 * groove), smoothstep(.05, .75, h));
}

void main() {
  vec2 q = portrait > .5 ? (gl_FragCoord.xy * 2. - size) / size.y : (gl_FragCoord.xy * 2. - size) / min(size.y, size.x * 1.25);
  q.y += shift;
  vec3 f = normalize(look - eye), s = normalize(cross(f, vec3(0, 1, 0))), rd = normalize(f * lens + s * q.x + cross(s, f) * q.y);

  // Only walk the rays that pass near the pot and its wheel.
  vec3 middle = eye - vec3(0, .95, 0);
  float b = dot(middle, rd), reach = b * b - dot(middle, middle) + 4., t = 0.;
  bool hit = false;
  if (reach > 0.) {
    float end = -b + sqrt(reach);
    t = max(0., -b - sqrt(reach));
    for (int i = 0; i < 110 && t < end; i++) {
      float d = scene(eye + rd * t);
      if (d < .0012 * t) { hit = true; break; }
      t += d;
    }
  }

  vec3 L = normalize(vec3(-.72, .62, .5)), c = wall(rd) * (1. + .25 * noise(rd.xy * 9.));
  if (portrait > .5 && !hit) { colour = vec4(0); return; }
  if (hit) {
    vec3 p = eye + rd * t, n = facing(p);
    float a = atan(p.z, p.x) + turn, sun = sunlit(p + n * .02, L), shade = clamp(.35 + scene(p + n * .12) * 3.2 + scene(p + n * .35) * .7, 0., 1.);
    c = portrait > .5 || pot(p) < wheel(p) ? potColour(p, n, rd, L, a, sun, shade) : wheelColour(p, n, rd, L, a, sun, shade);
  } else {
    float down = (-.15 - eye.y) / rd.y;
    if (down > 0. && down < 30.) c = mix(wall(rd), bench(eye + rd * down, L), smoothstep(30., 12., down));
  }
  if (heat > 0.) {
    float flame = fbm(vec2(q.x * 2.2, q.y * 1.3 - time * 1.9)) * fbm(vec2(q.x * 4. - 3., q.y * 2. - time * 2.7));
    vec3 fire = mix(vec3(.55, .06, .01), vec3(1.6, .75, .2), smoothstep(.12, .42, flame)) * smoothstep(1.3, -1.1, q.y);
    if (hit) c += fire * heat * .18; else c = mix(c, fire * 1.1 + vec3(.12, .015, 0), heat);
  }
  if (portrait < .5) c *= 1. - .18 * dot(q * .55, q * .55);
  c = pow(max(c / (1. + c * .42), 0.), vec3(.4545));
  colour = vec4(c + (hash(gl_FragCoord.xy) - .5) * .012, 1);
}
