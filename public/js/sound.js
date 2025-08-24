const sounds = {
  buddyin: new Howl({ src: ['sounds/aim7sfx/buddyin.wav'] }),
  buddyout: new Howl({ src: ['sounds/aim7sfx/buddyout.wav'] }),
  message: new Howl({ src: ['sounds/aim7sfx/imrcv.wav'] }),
};

let soundEnabled = true;

export function playSound(type) {
  if (!soundEnabled) return;
  if (sounds[type]) sounds[type].play();
}

export function setSoundEnabled(val) {
  soundEnabled = val;
}