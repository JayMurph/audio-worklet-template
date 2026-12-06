import './style.css'
// `?worker&url` builds the processor as its own bundle (compiled, imports inlined) and returns
// its URL for audioWorklet.addModule(). Plain `?url` would copy the raw .ts file into the build.
import processorUrl from '../dsp/SynthProcessor.ts?worker&url';
import { PARAMS, ALL_PARAM_SPECS, MOD_SLOTS, fromNormalized, toNormalized, type ParamSpec } from '../shared/params';
import { ModSource, ModDest } from '../shared/enums';
import type { SynthMessage } from '../shared/messages';

const IDLE_STATE = "idle";
const PLAY_STATE = "play";
const PAUSE_STATE = "pause";

let audioContext: AudioContext;
let node: AudioWorkletNode | null;
let gainParam: AudioParam | null | undefined;
let state: string = IDLE_STATE;

const getHtmlInputElement = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
const getHtmlSelectElement = (id: string): HTMLSelectElement => document.getElementById(id) as HTMLSelectElement;
const getSliderValue = (p: ParamSpec, slider: HTMLInputElement): number => fromNormalized(p, slider.valueAsNumber);

const getDomGainSlider = (): HTMLInputElement => getHtmlInputElement(PARAMS.gain.elementId);
const getDomGainValue = (): number => getSliderValue(PARAMS.gain, getDomGainSlider());
const onGainChange = () => { if (state == PLAY_STATE) gainParam?.setTargetAtTime(getDomGainValue(), audioContext!.currentTime, 0.01); };

// Generic binding for a control described by a ParamSpec: reads the control's current
// value (slider / select / checkbox), pushes it to the AudioParam now, and on every change.
// `smooth` glides continuous values with setTargetAtTime; discrete values jump.
function bindParam(spec: ParamSpec, smooth: boolean) {
  const el = document.getElementById(spec.elementId!) as HTMLInputElement | HTMLSelectElement;
  const param = node?.parameters.get(spec.name);
  const read = (): number => {
    if (el instanceof HTMLSelectElement) return el.selectedIndex;
    if (el.type === "checkbox") return el.checked ? 1 : 0;
    return getSliderValue(spec, el);
  };
  param?.setValueAtTime(read(), audioContext.currentTime);
  const eventName = el instanceof HTMLInputElement && el.type === "range" ? "input" : "change";
  el.addEventListener(eventName, () => {
    if (smooth) param?.setTargetAtTime(read(), audioContext.currentTime, 0.01);
    else param?.setValueAtTime(read(), audioContext.currentTime);
  });
}

// Creates one row per mod slot (source -> destination, amount) inside #mod-matrix.
// Must run before initControlsFromSpec() so the new controls get their options/defaults.
function buildModMatrixRows() {
  const container = document.getElementById("mod-matrix")!;
  for (const slot of MOD_SLOTS) {
    const row = document.createElement("div");
    row.className = "mod-row";

    const source = document.createElement("select");
    source.id = slot.source.elementId!;
    const arrow = document.createElement("span");
    arrow.textContent = "→";
    const dest = document.createElement("select");
    dest.id = slot.dest.elementId!;
    const amount = document.createElement("input");
    amount.type = "range";
    amount.id = slot.amount.elementId!;

    row.append(source, arrow, dest, amount);
    container.append(row);
  }
}

// Shows, next to each modulatable section, how many slots currently modulate it
// (source and destination set, non-zero amount).
function updateModBadges() {
  const counts = new Map<number, number>();
  for (const slot of MOD_SLOTS) {
    const source = getHtmlSelectElement(slot.source.elementId!).selectedIndex;
    const dest = getHtmlSelectElement(slot.dest.elementId!).selectedIndex;
    const amount = getSliderValue(slot.amount, getHtmlInputElement(slot.amount.elementId!));
    if (source !== ModSource.None && dest !== ModDest.None && Math.abs(amount) > 0.005) {
      counts.set(dest, (counts.get(dest) ?? 0) + 1);
    }
  }
  document.querySelectorAll<HTMLElement>(".mod-badge").forEach(badge => {
    const key = badge.dataset.modDest as keyof typeof ModDest;
    const count = counts.get(ModDest[key]) ?? 0;
    badge.textContent = String(count);
    badge.title = `${count} mod matrix slot${count === 1 ? "" : "s"}`;
    badge.hidden = count === 0;
  });
}

function initModMatrixUi() {
  for (const slot of MOD_SLOTS) {
    getHtmlSelectElement(slot.source.elementId!).addEventListener("change", updateModBadges);
    getHtmlSelectElement(slot.dest.elementId!).addEventListener("change", updateModBadges);
    getHtmlInputElement(slot.amount.elementId!).addEventListener("input", updateModBadges);
  }
  updateModBadges();
}

// Configure every GUI control from its ParamSpec: sliders become normalized 0..1 and
// start at the spec default, selects get their <option>s, checkboxes their default state.
function initControlsFromSpec() {
  for (const p of ALL_PARAM_SPECS) {
    if (!p.elementId) continue;
    const el = document.getElementById(p.elementId);

    if (el instanceof HTMLSelectElement) {
      el.replaceChildren(...(p.options ?? []).map(label => new Option(label)));
      el.selectedIndex = p.default;
    }
    else if (el instanceof HTMLInputElement && el.type === "range") {
      el.min = "0";
      el.max = "1";
      el.step = String(p.step ?? 0.001);
      const defaultValue = String(toNormalized(p, p.default));
      el.value = defaultValue;
      el.addEventListener("dblclick", () => {
        el.value = defaultValue;
        el.dispatchEvent(new Event("input", {bubbles:true}));
      });
    }
    else if (el instanceof HTMLInputElement && el.type === "checkbox") {
      el.checked = p.default === 1;
    }
  }
}

buildModMatrixRows();
initControlsFromSpec();
initModMatrixUi();

function initAudioContext() : boolean {
  if (!audioContext) {
    try {
      audioContext = new AudioContext();
    }
    catch (e) {
      console.log("Failed initAudioContext");
      console.log(e);
      return false;
    }
  }

  return true;
}

async function initProcessNode() : Promise<boolean> {

  try {
    await audioContext.audioWorklet.addModule(processorUrl);
    node = new AudioWorkletNode(
      audioContext, 
      "synth-processor",
      {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2]
      }
    );
    node.connect(audioContext.destination);
    await audioContext.resume();
  } 
  catch (e) {
    console.log("Failed InitProcessNode");
    console.log(e);
    return false;
  }

  return true;
}

async function startAudio() : Promise<boolean> {
  if (!initAudioContext()) {
    return false;
  }

  if (await initProcessNode() == false) {
    return false;
  }

  const currentTime = audioContext!.currentTime;

  gainParam = node?.parameters.get(PARAMS.gain.name);
  gainParam?.setValueAtTime(getDomGainValue(), currentTime);
  getDomGainSlider().addEventListener("input", onGainChange);

  // Everything else is bound generically from its ParamSpec. Gain is excluded above
  // because play/pause drives it directly.
  for (const spec of ALL_PARAM_SPECS) {
    if (spec === PARAMS.gain || !spec.elementId) continue;
    bindParam(spec, spec.rate === "a-rate");
  }

  return true;
}

async function handlePlayClick() {
  if (state == IDLE_STATE) {
    if (await startAudio()) {
      state = PLAY_STATE;
      document.getElementById("play-button")!.textContent = "Stop";
    }
    console.log("Activate");
    return;
  }

  if (state == PLAY_STATE) {
    gainParam?.setValueAtTime(0, audioContext!.currentTime);
    document.getElementById("play-button")!.textContent = "Activate";
    state = PAUSE_STATE;
    console.log("Stop");
    return;
  }

  if (state == PAUSE_STATE) {
    gainParam?.setValueAtTime(getDomGainValue(), audioContext!.currentTime);
    document.getElementById("play-button")!.textContent = "Stop";
    state = PLAY_STATE;
    console.log("Activate");
    return;
  }
}

document.getElementById("play-button")?.addEventListener("click", handlePlayClick);

// Typed sends to the worklet. Velocity is normalized here (MIDI 0..127 -> 0..1),
// so the worklet receives a value it can use directly.
const send = (msg: SynthMessage) => node?.port.postMessage(msg);
const noteOn = (noteKey: number, velocity127: number) =>
  send({ type: "noteOn", noteKey, velocity: velocity127 / 127 });
const noteOff = (noteKey: number) =>
  send({ type: "noteOff", noteKey });

const KEYBOARD_VELOCITY = 100; // computer keys have no velocity; MIDI scale

const noteKeyValues = new Map<string, number>([
  ['KeyA', 36],
  ['KeyW', 37],
  ['KeyS', 38],
  ['KeyE', 39],
  ['KeyD', 40],
  ['KeyF', 41],
  ['KeyT', 42],
  ['KeyG', 43],
  ['KeyY', 44],
  ['KeyH', 45],
  ['KeyU', 46],
  ['KeyJ', 47],
  ['KeyK', 48]
]);

const heldKeys = new Set<string>();

function releaseAllNotes() {
  for (const code of heldKeys) {
    const noteKey = noteKeyValues.get(code);
    if (noteKey !== undefined) noteOff(noteKey);
  }
  heldKeys.clear();
}

// Listen for key presses on the main thread
window.addEventListener('keydown', (e) => {
  if (e.repeat) return; // Ignore held-down key auto-repeats

  const noteKey = noteKeyValues.get(e.code);
  if (noteKey === undefined) return;

  if (state != PLAY_STATE) return;

  e.preventDefault();
  heldKeys.add(e.code);
  noteOn(noteKey, KEYBOARD_VELOCITY);
});

window.addEventListener('keyup', (e) => {
  if (state != PLAY_STATE) return;

  const noteKey = noteKeyValues.get(e.code);
  if (noteKey === undefined) return;

  if (!heldKeys.delete(e.code)) return;

  noteOff(noteKey);
});

window.addEventListener("blur", releaseAllNotes);
document.addEventListener("visibilitychange", releaseAllNotes);
document.addEventListener("pointerdown", releaseAllNotes);   // clicking any control while holding

const isNoteOnMidi = (status: number) : boolean => (status & 0xF0) === 0x90;
const isNoteOffMidi = (status: number, data2: number) : boolean => (status & 0xF0) === 0x80 || (isNoteOnMidi(status) && data2 === 0);

try {
  const access = await navigator.requestMIDIAccess();   // shows a permission prompt the first time

  for (const input of access.inputs.values()) {
    input.onmidimessage = (e) => {
      const [status, data1, data2] = e.data!;          // raw bytes
      if (isNoteOffMidi(status, data2)) {
        noteOff(data1);
      }
      else if (isNoteOnMidi(status)) {
        noteOn(data1, data2);
      }
    };
  }

  access.onstatechange = (e) => {
    console.log(e.port);
    /* device plugged in or unplugged; attach handlers to new inputs */ 
  };
}
catch (err) {
  console.log(err);
}