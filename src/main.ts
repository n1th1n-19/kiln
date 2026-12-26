import '@fontsource/caprasimo/latin.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './style.css';
import { CLAYS, GLAZES } from './clays';
import { copy, lump, readPot, type Pot } from './pot';
import { Renderer } from './renderer';
import { describe, ROOM, Shelf } from './shelf';
import { Sound } from './sound';
import { Wheel } from './wheel';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hint = $('hint');
const say = (text: string) => {
  if (hint.textContent !== text) hint.textContent = text;
};
const HOW = 'Press the spinning clay in, or pull it out. Drag the rim up to make it taller.';
const WET = 'kiln-clay';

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
  const wheel = new Wheel(canvas, renderer, sound, remembered() ?? lump(0, 2, true));
  const shelf = new Shelf($('shelf'), renderer, sound);
  const [fire, fresh, back, remove, undo, mute, mark] = ['fire', 'fresh', 'back', 'remove', 'undo', 'mute', 'mark'].map((id) => $<HTMLButtonElement>(id));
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
    wheel.pot.glaze = i;
    say(i ? `${GLAZES[i].name}. A glaze shows its real colour after the fire.` : 'Bare clay, with no glaze.');
    keepClay();
  });

  const show = () => {
    const { state, waiting, pot } = wheel;
    document.body.dataset.state = state;
    for (const set of [$<HTMLFieldSetElement>('clay-set'), $<HTMLFieldSetElement>('glaze-set')]) {
      set.disabled = state === 'firing';
      set.hidden = state === 'fired';
    }
    chooseClay(pot.clay);
    chooseGlaze(pot.glaze);
    fire.hidden = state === 'fired';
    fire.disabled = state === 'firing';
    fire.textContent = state === 'firing' ? 'Firing' : 'Fire it';
    fresh.hidden = state === 'firing' || !!waiting;
    back.hidden = !waiting;
    remove.hidden = state !== 'fired' || !shelf.pots.includes(pot);
    undo.hidden = !removed;
    $('empty').hidden = shelf.pots.length > 0;
    if (state === 'wet') say(HOW);
    if (state === 'firing') say('In the kiln, at 1,200 degrees.');
    shelf.mark(state === 'fired' ? pot : undefined);
    keepClay();
  };
  wheel.onChange = show;
  wheel.onShaped = keepClay;
  wheel.onFired = (pot) => {
    removed = undefined;
    const full = shelf.pots.length >= ROOM;
    const kept = !full && shelf.add(pot);
    show();
    if (full) say(`Your shelf is full, with ${ROOM} pots. Take one off to keep the next.`);
    else say(kept ? `${describe(pot)}. Tap it, or play the pots on your shelf.` : 'This browser will not save your pots, so they go when you close the page.');
  };
  shelf.onPick = (pot) => {
    removed = undefined;
    wheel.show(pot);
    if (wheel.state === 'fired') say(`${describe(pot)}.`);
  };

  fire.addEventListener('click', () => {
    sound.wake();
    wheel.fire();
  });
  fresh.addEventListener('click', () => {
    sound.wake();
    removed = undefined;
    wheel.fresh();
  });
  back.addEventListener('click', () => {
    removed = undefined;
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
  mute.addEventListener('click', () => {
    sound.muted = !sound.muted;
    mute.textContent = sound.muted ? 'Sound off' : 'Sound on';
    mute.setAttribute('aria-pressed', String(!sound.muted));
  });

  show();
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
  document.addEventListener('visibilitychange', () => sound.rest(document.hidden));
}

try {
  start();
} catch (error) {
  console.error(error);
  document.body.dataset.state = 'broken';
  say('Kiln needs WebGL 2, and this browser does not have it or has it turned off.');
}
