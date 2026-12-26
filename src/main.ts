import '@fontsource/caprasimo/latin.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './style.css';
import { CLAYS, GLAZES } from './clays';
import { film, picture as portrait } from './film';
import { foundSoFar, GIFTS } from './gifts';
import { packPot, packTune, unpack } from './pack';
import { copy, inPieces, lump, readPot, type Pot } from './pot';
import { printable } from './print';
import { Renderer } from './renderer';
import { describe, ROOM, Shelf } from './shelf';
import { Sound } from './sound';
import { potOf, today } from './today';
import { Tape } from './tune';
import { Wheel, type Task } from './wheel';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hint = $('hint');
const say = (text: string) => {
  if (hint.textContent !== text) hint.textContent = text;
};
const HOW: Record<Task, string> = {
  shape: 'Press the spinning clay in, or pull it out. Drag the rim up to make it taller.',
  carve: 'Draw on the clay and the line is cut in.',
  glaze: 'Pick a glaze, then drag its edge up or down the pot. Add a second coat and they run together.',
};
const TASKS = ['shape', 'carve', 'glaze'] as const;
const WET = 'kiln-clay';
/** Some chat apps cut links that are longer than this. */
const LONGEST_LINK = 12_000;

function saveFile(name: string, file: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Hand a link to the phone's share sheet, or copy it. Returns what to tell the visitor. */
async function sendLink(hash: string, title: string): Promise<string> {
  const url = `${location.origin}${location.pathname}#${hash}`;
  if (url.length > LONGEST_LINK) return 'There is too much carving here to fit in one link.';
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    try {
      await navigator.share({ title, url });
      return 'Shared.';
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'Not shared.';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Link copied. Paste it to a friend and they can ring it too.';
  } catch {
    history.replaceState(null, '', url);
    return 'The link is in your address bar now. Copy it from there.';
  }
}

const remembered = (): Pot | undefined => {
  try {
    return readPot(JSON.parse(localStorage.getItem(WET) ?? 'null'));
  } catch {
    return undefined;
  }
};

/** A row of colours, one of them chosen. */
function swatches(box: HTMLElement, name: string, choices: readonly { name: string; css: string }[], pick: (i: number) => void) {
  const inputs = choices.map((choice, i) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.className = 'swatch';
    label.title = choice.name;
    if (choice.css) label.style.setProperty('--colour', choice.css);
    else label.classList.add('none');
    input.type = 'radio';
    input.name = name;
    input.className = 'sr-only';
    input.setAttribute('aria-label', choice.name);
    input.addEventListener('change', () => pick(i));
    label.append(input);
    box.append(label);
    return input;
  });
  return (i: number) => (inputs[i].checked = true);
}

function start() {
  const canvas = $<HTMLCanvasElement>('wheel');
  const renderer = new Renderer(canvas);
  const sound = new Sound();
  const wheel = new Wheel(canvas, renderer, sound, remembered() ?? lump(0, undefined, true));
  const shelf = new Shelf($('shelf'), renderer, sound);
  const [fire, fresh, freshWet, back, remove, undo, uncut, smooth, mute, mark] = ['fire', 'fresh', 'fresh-wet', 'back', 'remove', 'undo', 'uncut', 'smooth', 'mute', 'mark'].map((id) => $<HTMLButtonElement>(id));
  const [keep, share, picture, video, record, play, send, home] = ['keep', 'share', 'picture', 'video', 'record', 'play', 'send', 'home'].map((id) => $<HTMLButtonElement>(id));
  const [halt, print, smash, whole, daily] = ['halt', 'print', 'smash', 'whole', 'daily'].map((id) => $<HTMLButtonElement>(id));
  const save = $<HTMLDetailsElement>('save');
  const tape = new Tape(sound);
  /** A pot that is not yours yet: it came in a link, or it is the pot of the day. */
  let guest: Pot | undefined;
  let filming: AbortController | undefined;
  let removed: { pot: Pot; at: number } | undefined;

  const keepClay = () => {
    const clay = wheel.state === 'wet' ? wheel.pot : wheel.waiting;
    try {
      if (clay) localStorage.setItem(WET, JSON.stringify(copy(clay)));
      else localStorage.removeItem(WET);
    } catch {
      // The clay lasts until the page closes.
    }
  };
  const chooseClay = swatches($('clays'), 'clay', CLAYS, (i) => {
    wheel.pot.clay = i;
    say(['Red earthenware. It rings short and warm.', 'Stoneware. It rings firm and clear.', 'Porcelain. It rings the longest.'][i]);
    keepClay();
  });
  const chooseGlaze = swatches($('glazes'), 'glaze', GLAZES, (i) => {
    wheel.pot.coats[wheel.coat].glaze = i;
    say(i ? `${GLAZES[i].name}. It shows its real colour after the fire. Drag its edge on the pot.` : HOW.glaze);
    keepClay();
  });

  /** Show the marks can be undone, or not. */
  const carved = () => {
    uncut.disabled = !wheel.carver.canUndo(wheel.pot);
    smooth.disabled = !wheel.pot.marks.length;
  };
  const open = (task: Task) => {
    wheel.setTask(task);
    for (const name of TASKS) {
      const tab = $(`tab-${name}`);
      tab.setAttribute('aria-selected', String(name === task));
      tab.tabIndex = name === task ? 0 : -1;
      $(`panel-${name}`).hidden = name !== task;
    }
    if (wheel.state === 'wet') say(HOW[task]);
  };
  TASKS.forEach((task, i) => {
    const tab = $(`tab-${task}`);
    tab.addEventListener('click', () => open(task));
    tab.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = TASKS[(i + step + TASKS.length) % TASKS.length];
      open(next);
      $(`tab-${next}`).focus();
    });
  });
  const picked = (name: string, then: (value: string) => void) => {
    for (const input of document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)) input.addEventListener('change', () => then(input.value));
  };
  picked('still', (value) => {
    wheel.still = !!value;
    say(value ? 'Draw on the pot. Drag beside it to turn it.' : 'Hold still for a ring. Move up and down for a wave.');
  });
  picked('repeat', (value) => (wheel.carver.repeat = Number(value)));
  picked('coat', (value) => {
    wheel.coat = Number(value);
    chooseGlaze(wheel.pot.coats[wheel.coat].glaze);
  });
  uncut.addEventListener('click', () => {
    wheel.carver.undo(wheel.pot);
    wheel.onShaped();
  });
  smooth.addEventListener('click', () => {
    wheel.carver.wipe(wheel.pot);
    wheel.onShaped();
    say('Smooth again. Undo brings the lines back.');
  });
  wheel.onFull = () => say('This pot has no room for more lines. Undo some to carve again.');

  const showTape = () => {
    $('tunes').hidden = wheel.state !== 'fired' || !shelf.shown.length;
    record.textContent = tape.state === 'recording' ? 'Stop' : 'Record a tune';
    play.textContent = tape.state === 'playing' ? 'Stop' : 'Play it';
    record.classList.toggle('main', tape.state === 'recording');
    record.hidden = tape.state === 'playing' || !!shelf.guests;
    play.hidden = !tape.tune || tape.state === 'recording';
    send.hidden = !tape.tune || !!shelf.guests || tape.state !== 'idle';
    home.hidden = !shelf.guests || tape.state !== 'idle';
  };
  tape.onChange = showTape;
  tape.onNote = (pot, wait) => shelf.hop(pot, wait);
  tape.onFull = () => say('That is as long as a tune can be. It is kept.');

  const show = () => {
    const { state, waiting, pot } = wheel;
    document.body.dataset.state = state;
    $('making').hidden = state === 'fired';
    $('looking').hidden = state !== 'fired';
    $<HTMLFieldSetElement>('panels').disabled = state === 'firing';
    if (state !== 'fired') {
      chooseClay(pot.clay);
      chooseGlaze(pot.coats[wheel.coat].glaze);
      carved();
    }
    $('found').textContent = `${foundSoFar()} of its ${GIFTS.length} surprises`;
    fire.disabled = state === 'firing';
    fire.textContent = state === 'firing' ? 'Firing' : 'Fire it';
    fresh.hidden = !!waiting;
    back.hidden = !waiting;
    back.textContent = guest || shelf.guests ? 'Make one too' : 'Back to my clay';
    keep.hidden = state !== 'fired' || !!removed || shelf.has(pot);
    const able = state === 'fired' && !removed && !filming;
    halt.hidden = !filming;
    save.hidden = !!filming;
    smash.hidden = !able || pot.crack > 0 || !!shelf.guests;
    whole.hidden = !able || !inPieces(pot);
    daily.disabled = state === 'firing' || !!filming;
    for (const button of [fresh, back, keep, share, remove, undo, record, play, send, home]) button.disabled = !!filming;
    showTape();
    remove.hidden = state !== 'fired' || !shelf.pots.includes(pot);
    undo.hidden = !removed;
    $('empty').hidden = shelf.shown.length > 0;
    if (state === 'wet') say(HOW[wheel.task]);
    if (state === 'firing') say('In the kiln, at 1,200 degrees.');
    shelf.mark(state === 'fired' ? pot : undefined);
    keepClay();
  };
  wheel.onChange = show;
  wheel.onShaped = () => {
    keepClay();
    carved();
  };
  wheel.onFired = (pot) => {
    removed = undefined;
    const full = shelf.pots.length >= ROOM;
    const kept = !full && shelf.add(pot);
    show();
    const gift = pot.gift ? GIFTS[pot.gift - 1] : undefined;
    if (full) say(`Your shelf is full, with ${ROOM} pots. Take one off to keep the next.`);
    else if (!kept) say('This browser will not save your pots, so they go when you close the page.');
    else say(gift ? `A surprise! ${gift.said} You have found ${foundSoFar()} of ${GIFTS.length}.` : `${describe(pot)}. Tap it, or play the pots on your shelf.`);
  };
  shelf.onPick = (pot) => {
    if (filming) return;
    removed = undefined;
    if (pot !== guest) guest = undefined;
    if (pot !== wheel.pot || wheel.state !== 'fired') wheel.show(pot);
    if (wheel.state === 'fired' && tape.state !== 'recording') say(`${describe(pot)}.`);
  };

  fire.addEventListener('click', () => {
    sound.wake();
    wheel.fire();
  });
  for (const button of [fresh, freshWet])
    button.addEventListener('click', () => {
      sound.wake();
      removed = undefined;
      open('shape');
      goHome();
      wheel.fresh();
    });
  back.addEventListener('click', () => {
    removed = undefined;
    goHome();
    wheel.goBack();
  });
  remove.addEventListener('click', () => {
    const { pot } = wheel;
    removed = { pot, at: shelf.remove(pot) };
    show();
    say('Taken off the shelf.');
    undo.focus();
  });
  undo.addEventListener('click', () => {
    if (!removed) return;
    const { pot, at } = removed;
    removed = undefined;
    shelf.add(pot, at);
    show();
    say(`${describe(pot)}. Back on the shelf.`);
    remove.focus();
  });
  keep.addEventListener('click', () => {
    if (shelf.pots.length >= ROOM) return say(`Your shelf is full, with ${ROOM} pots. Take one off to keep this one.`);
    const kept = shelf.add(wheel.pot);
    show();
    say(kept ? 'It stands on your shelf now.' : 'This browser will not save it, so it goes when you close the page.');
  });
  share.addEventListener('click', async () => say(await sendLink(`pot=${packPot(wheel.pot)}`, 'A pot from Kiln')));
  send.addEventListener('click', async () => tape.tune && say(await sendLink(`tune=${packTune(tape.tune)}`, 'A tune played on pots')));
  picture.addEventListener('click', async () => {
    say('Making the picture.');
    picture.disabled = true;
    await new Promise((r) => setTimeout(r, 50)); // let the words show first
    try {
      saveFile('kiln-pot.jpg', await portrait(wheel.pot));
      say('Picture saved.');
    } catch {
      say('This device could not make the picture.');
    }
    picture.disabled = false;
  });
  print.addEventListener('click', () => {
    saveFile('kiln-pot.stl', printable(wheel.pot));
    say('3D print file saved, in millimetres. It has the shape and the carving, but no colour.');
  });
  halt.addEventListener('click', () => filming?.abort());
  // The menu closes when something is picked, or on a press elsewhere.
  save.addEventListener('click', (e) => (e.target as Element).closest('button') && (save.open = false));
  save.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !save.open) return;
    save.open = false;
    save.querySelector('summary')!.focus();
  });
  addEventListener('pointerdown', (e) => {
    if (!save.contains(e.target as Node)) save.open = false;
  });

  smash.addEventListener('click', () => {
    sound.wake();
    wheel.smash();
    shelf.changed(wheel.pot);
    show();
    say('It broke. Hold your finger on the pot to push it together and pour gold into the cracks.');
    whole.focus();
  });
  whole.addEventListener('click', () => {
    wheel.pot.crack = 0;
    shelf.changed(wheel.pot);
    show();
    say('As if nothing happened.');
    smash.focus();
  });
  wheel.onMended = (pot) => {
    shelf.changed(pot);
    show();
    say('Mended with gold. It rings more softly now, and nobody else has one like it.');
  };
  video.addEventListener('click', async () => {
    tape.stop();
    filming = new AbortController();
    wheel.resting = true;
    show();
    say('Making the video. Keep this page open.');
    let told = 0;
    try {
      const { file, type } = await film(wheel.pot, sound, filming.signal, (part) => {
        const tenths = Math.floor(part * 10);
        if (tenths > told) say(`Making the video, ${(told = tenths) * 10}%. Keep this page open.`);
      });
      saveFile(`kiln-pot.${type}`, file);
      say('Video saved. It turns once and loops.');
    } catch (error) {
      const stopped = filming.signal.aborted;
      if (!stopped) console.warn(error);
      say(stopped ? 'Stopped. No video was saved.' : 'This browser could not make the video. Picture may still work.');
    }
    filming = undefined;
    wheel.resting = false;
    show();
    save.querySelector('summary')!.focus();
  });
  record.addEventListener('click', () => {
    sound.wake();
    if (tape.state !== 'recording') {
      tape.record();
      return say('Recording starts with your first note. Play your pots, then press Stop.');
    }
    tape.stop();
    say(tape.tune ? 'Your tune is kept. Press Play it to hear it.' : 'Nothing was played.');
  });
  play.addEventListener('click', () => {
    sound.wake();
    if (tape.state === 'playing') tape.stop();
    else tape.play();
  });
  /** Send the visiting pots away. */
  const goHome = () => {
    tape.stop();
    tape.guest = shelf.guests = guest = undefined;
    shelf.draw();
  };
  home.addEventListener('click', () => {
    goHome();
    if (shelf.pots.length) shelf.onPick(shelf.pots[0]);
    else wheel.goBack();
  });
  /** Open what came in the link, if anything did. */
  const receive = () => {
    const parcel = unpack(location.hash);
    if (!parcel || filming || wheel.state === 'firing') return;
    history.replaceState(null, '', location.pathname + location.search);
    if (parcel === 'damaged') return say('This link is damaged, so its pot could not be opened. Ask for it to be sent again.');
    goHome();
    removed = undefined;
    if ('pot' in parcel) guest = parcel.pot;
    else {
      tape.guest = parcel.tune;
      shelf.guests = parcel.tune.pots;
      shelf.draw();
    }
    wheel.show('pot' in parcel ? parcel.pot : parcel.tune.pots[0]);
    say(guest ? `Someone sent you this pot. Tap it to hear it ring. ${describe(guest)}.` : 'Someone sent you a tune, and the pots it was played on. Press Play it.');
  };
  addEventListener('hashchange', receive);
  daily.addEventListener('click', () => {
    sound.wake();
    goHome();
    removed = undefined;
    guest = potOf(today());
    wheel.show(guest);
    say(`Pot of the day, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Everyone gets the same one. ${describe(guest)}.`);
  });
  mute.addEventListener('click', () => {
    sound.muted = !sound.muted;
    mute.textContent = sound.muted ? 'Sound off' : 'Sound on';
    mute.setAttribute('aria-pressed', String(!sound.muted));
  });

  open('shape');
  show();
  receive();
  void sound.prepare();
  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    wheel.frame(Math.min(0.05, (now - last) / 1000));
    last = now;
    const at = wheel.mark;
    mark.hidden = !at;
    if (at) mark.style.translate = `${at.x}px ${at.y}px`;
  };
  requestAnimationFrame(frame);
  // Leave no motor running in a hidden tab.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && tape.state === 'playing') tape.stop();
    if (!filming) sound.rest(document.hidden);
  });
}

try {
  start();
} catch (error) {
  console.error(error);
  document.body.dataset.state = 'broken';
  say('Kiln needs WebGL 2, and this browser does not have it or has it turned off.');
}
