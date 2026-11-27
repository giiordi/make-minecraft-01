// The DOM side of Updrift: title and end screens, the HUD (crystals, timer, altitude, gravity),
// the hotbar, the flip button, toasts and the "click to look" hint. No game rules live here.
import { BLOCKS, CRYSTALS_TOTAL, HOTBAR } from './config.js';

const $ = (id) => document.getElementById(id);

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function createUI(handlers) {
  const titleScreen = $('title-screen');
  const endScreen = $('end-screen');
  const hud = $('hud');
  const hotbar = $('hotbar');
  const pips = $('pips');
  const slotName = $('slotname');
  let toastTimer = 0;
  let slotNameTimer = 0;

  HOTBAR.forEach((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<i style="background:#${BLOCKS[id].top.toString(16).padStart(6, '0')}"></i><b>${index + 1}</b>`;
    slot.title = BLOCKS[id].name;
    hotbar.appendChild(slot);
  });

  for (let i = 0; i < CRYSTALS_TOTAL; i += 1) {
    const pip = document.createElement('div');
    pip.className = 'pip';
    pips.appendChild(pip);
  }
  $('crystal-total').textContent = String(CRYSTALS_TOTAL);

  $('start').addEventListener('click', () => handlers.onStart());
  $('again').addEventListener('click', () => handlers.onAgain());
  $('flip').addEventListener('click', () => handlers.onFlip());

  return {
    setMode(mode) {
      titleScreen.classList.toggle('hidden', mode !== 'title');
      endScreen.classList.toggle('hidden', mode !== 'won' && mode !== 'lost');
      hud.classList.toggle('hidden', mode === 'title');
      document.body.classList.toggle('playing', mode === 'play');
    },
    setSeed(seed) {
      $('seed-label').textContent = String(seed);
    },
    setBest(seconds) {
      $('best-label').textContent = seconds > 0 ? formatTime(seconds) : '—';
    },
    updateHud(state) {
      $('crystal-count').textContent = String(state.crystals);
      Array.from(pips.children).forEach((pip, index) => pip.classList.toggle('on', index < state.crystals));
      $('timer').textContent = formatTime(state.time);
      $('altitude').textContent = String(Math.round(state.altitude));
      const gravity = $('gravity');
      const up = state.gravity > 0;
      gravity.textContent = up ? 'UP ↑' : 'DOWN ↓';
      gravity.className = 'v ' + (up ? 'gravity-up' : 'gravity-down');
    },
    setSlot(index) {
      Array.from(hotbar.children).forEach((slot, i) => slot.classList.toggle('sel', i === index));
      slotName.textContent = BLOCKS[HOTBAR[index]].name;
      slotName.style.opacity = '1';
      window.clearTimeout(slotNameTimer);
      slotNameTimer = window.setTimeout(() => { slotName.style.opacity = '0'; }, 1400);
    },
    toast(text, seconds = 2.2) {
      const toast = $('toast');
      toast.textContent = text;
      toast.classList.add('show');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toast.classList.remove('show'), seconds * 1000);
    },
    setLockHint(visible) {
      $('lockhint').classList.toggle('hidden', !visible || $('hud').classList.contains('hidden'));
    },
    showEnd(win, state) {
      endScreen.className = 'screen ' + (win ? 'win' : 'lose');
      $('end-title').textContent = win ? 'BOTH FACES CLEARED' : 'LOST TO THE VOID';
      $('end-sub').textContent = win
        ? 'Six sky crystals, one impossible skyline. The drift is yours.'
        : state.gravity > 0
          ? 'You drifted past the inverted island and kept going. The void is patient.'
          : 'You fell below the warm island. Next time, flip before the drop.';
      $('end-crystals').textContent = `${state.crystals} / ${CRYSTALS_TOTAL}`;
      $('end-time').textContent = formatTime(state.time);
      $('end-height').textContent = String(Math.round(state.maxAltitude));
    },
  };
}
