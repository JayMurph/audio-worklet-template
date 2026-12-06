// Single source of truth for every AudioParam: range, default, automation rate,
// and how its GUI control maps onto that range.
//
// Imported by BOTH the worklet (SynthProcessor) and the page (main.ts),
// so it must stay plain data + pure functions: no `document`, no `AudioWorkletProcessor`.
import { LfoShape, Waveform, type SubWaveform, WarpType, FoldType, FilterType, ChorusShape, GlideMode, NoiseType, ModSource, ModDest } from "./enums";

export type Scale = "linear" | "exp" | "quadratic";

export interface ParamSpec {
    name: string;                  // AudioParam name in the worklet
    elementId?: string;            // DOM id of the control bound to it
    min: number;
    max: number;
    default: number;
    rate: "a-rate" | "k-rate";
    scale?: Scale;                 // slider 0..1 -> [min, max] curve (default "linear")
    step?: number;                 // slider step, in normalized 0..1 units
    options?: readonly string[];   // <select> option labels; index == param value
}

// <select> labels, keyed by enum value. Record<X, string> makes a missing label a compile error,
// and Object.values walks integer keys in ascending order, so array index == param value.
const WAVEFORM_LABELS: Record<Waveform, string> = {
    [Waveform.Square]: "Square",
    [Waveform.Saw]: "Saw",
    [Waveform.Triangle]: "Triangle",
    [Waveform.Sine]: "Sine",
    [Waveform.Pulse34]: "Pulse 3/4",
    [Waveform.Pulse78]: "Pulse 7/8",
};
const WAVEFORM_OPTIONS = Object.values(WAVEFORM_LABELS);

const SUB_WAVEFORM_LABELS: Record<SubWaveform, string> = {
    [Waveform.Square]: WAVEFORM_LABELS[Waveform.Square],
    [Waveform.Saw]: WAVEFORM_LABELS[Waveform.Saw],
    [Waveform.Triangle]: WAVEFORM_LABELS[Waveform.Triangle],
    [Waveform.Sine]: WAVEFORM_LABELS[Waveform.Sine],
};
const SUB_WAVEFORM_OPTIONS = Object.values(SUB_WAVEFORM_LABELS);

const WARP_LABELS: Record<WarpType, string> = {
    [WarpType.Bend]: "Warp Bend",
    [WarpType.SineBend]: "Warp Sine Bend 512",
};
const WARP_OPTIONS = Object.values(WARP_LABELS);

// Shared by osc1/osc2 warp amount. Normalized; each warp type maps it onto its own
// native range (WARP_RANGES in warp.ts). `neutral` = no warp, and modulation is off there.
export const WARP_AMOUNT = { min: 0, max: 1, neutral: 0.5 } as const;

const FOLD_LABELS: Record<FoldType, string> = {
    [FoldType.Sine]: "Sine",
    [FoldType.Triangle]: "Triangle",
};
const FOLD_OPTIONS = Object.values(FOLD_LABELS);

const FILTER_LABELS: Record<FilterType, string> = {
    [FilterType.LowPass]: "LP",
    [FilterType.BandPass]: "BP",
    [FilterType.HighPass]: "HP",
};
const FILTER_OPTIONS = Object.values(FILTER_LABELS);

const CHORUS_SHAPE_LABELS: Record<ChorusShape, string> = {
    [ChorusShape.Sine]: "Sine",
    [ChorusShape.Triangle]: "Triangle",
};
const CHORUS_SHAPE_OPTIONS = Object.values(CHORUS_SHAPE_LABELS);

const LFO_SHAPE_LABELS: Record<LfoShape, string> = {
    [LfoShape.Square]: "Square",
    [LfoShape.SawUp]: "Saw Up",
    [LfoShape.SawDown]: "Saw Down",
    [LfoShape.Triangle]: "Triangle",
    [LfoShape.Sine]: "Sine",
    [LfoShape.Random]: "Random",
};
const LFO_SHAPE_OPTIONS = Object.values(LFO_SHAPE_LABELS);

const GLIDE_MODE_LABELS: Record<GlideMode, string> = {
    [GlideMode.Off]: "Off",
    [GlideMode.Always]: "Always",
    [GlideMode.LegatoOnly]: "Legato-Only",
};
const GLIDE_MODE_OPTIONS = Object.values(GLIDE_MODE_LABELS);

const NOISE_TYPE_LABELS: Record<NoiseType, string> = {
    [NoiseType.White]: "White",
    [NoiseType.Pink]: "Pink",
    [NoiseType.Brown]: "Brown",
};
const NOISE_TYPE_OPTIONS = Object.values(NOISE_TYPE_LABELS);

export const PARAMS = {
    // Gains are linear amplitude; the "quadratic" slider gives the perceptual taper.
    gain:             { name: "gain",             elementId: "gain-slider",         min: 0,     max: 1,     default: 0.25,  rate: "a-rate", scale: "quadratic" },
    retrigger:        { name: "retrigger",        elementId: "retrigger-checkbox",  min: 0,     max: 1,     default: 1,     rate: "k-rate" },
    subGain:          { name: "subGain",          elementId: "sub-gain-slider",     min: 0,     max: 1,     default: 0,     rate: "a-rate", scale: "quadratic" },
    subWaveform:      { name: "subWaveform",      elementId: "sub-waveform-select", min: 0,     max: SUB_WAVEFORM_OPTIONS.length - 1, default: Waveform.Square, rate: "k-rate", options: SUB_WAVEFORM_OPTIONS },
    subDivision:      { name: "subDivision",      elementId: "sub-division",        min: 2,     max: 4,     default:2,      rate: "k-rate", step:0.5},
    glideMode:        { name: "glideMode",        elementId: "glide-mode",          min: 0,     max: GLIDE_MODE_OPTIONS.length  -1, default: GlideMode.Off, rate: "k-rate", options: GLIDE_MODE_OPTIONS },
    glideDuration:    { name: "glideDuration",    elementId: "glide-duration",      min: 0,     max: 1,     default: 0.5,   rate: "k-rate" }, // seconds; only read at note-on

    osc1Gain:         { name: "osc1Gain",         elementId: "osc-1-gain-slider",   min: 0,     max: 1,     default: 0.25,  rate: "a-rate", scale: "quadratic" },
    osc1Waveform:     { name: "osc1Waveform",     elementId: "osc-1-waveform-select", min: 0,     max: WAVEFORM_OPTIONS.length - 1, default: Waveform.Square, rate: "k-rate", options: WAVEFORM_OPTIONS },
    osc1Octave:       { name: "osc1Octave",       elementId: "osc-1-octave",        min: 0,     max: 2,     default:0,      rate: "k-rate", step:0.5 },
    osc1Retrigger:    { name: "osc1Retrigger",    elementId: "osc-1-retrigger",     min: 0,     max: 1,     default:1,      rate: "k-rate" },
    osc1WarpType:      { name: "osc1WarpType",      elementId: "osc-1-warp-select",       min: 0,     max: WARP_OPTIONS.length - 1,     default: WarpType.Bend, rate: "k-rate", options: WARP_OPTIONS },
    osc1WarpAmount:    { name: "osc1WarpAmount",    elementId: "osc-1-warp-amount",       min: WARP_AMOUNT.min, max: WARP_AMOUNT.max, default: WARP_AMOUNT.neutral, rate: "a-rate" },

    osc2Gain:          { name: "osc2Gain",          elementId: "osc-2-gain-slider",        min: 0,     max: 1,     default: 0,     rate: "a-rate", scale: "quadratic" },
    osc2Waveform:      { name: "osc2Waveform",      elementId: "osc-2-waveform-select",    min: 0,     max: WAVEFORM_OPTIONS.length - 1, default: Waveform.Square, rate: "k-rate", options: WAVEFORM_OPTIONS },
    osc2HardSync:      { name: "osc2HardSync",      elementId: "osc-2-hard-sync-checkbox", min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    osc2Octave:        { name: "osc2Octave",        elementId: "osc-2-octave",             min: 0,     max: 2,     default: 0,     rate: "k-rate", step: 0.5 },
    osc2Retrigger:     { name: "osc2Retrigger",     elementId: "osc-2-retrigger",          min: 0,     max: 1,     default:1,      rate: "k-rate" },
    osc2CoarseTune:    { name: "osc2CoarseTune",    elementId: "osc-2-coarse-tuning",      min: -12,   max: 12,    default: 0,     rate: "k-rate", step: 1 / 24 }, // semitones
    osc2FineTune:      { name: "osc2FineTune",      elementId: "osc-2-fine-tuning",        min: -50,   max: 50,    default: 0,     rate: "a-rate" },               // cents
    osc2WarpType:      { name: "osc2WarpType",      elementId: "osc-2-warp-select",        min: 0,     max: WARP_OPTIONS.length - 1,     default: WarpType.Bend, rate: "k-rate", options: WARP_OPTIONS },
    osc2WarpAmount:    { name: "osc2WarpAmount",    elementId: "osc-2-warp-amount",        min: WARP_AMOUNT.min, max: WARP_AMOUNT.max, default: WARP_AMOUNT.neutral, rate: "a-rate" },

    noiseGain:         { name: "noiseGain",         elementId: "noise-gain",               min:0,      max: 1,     default:0,      rate: "a-rate", scale: "quadratic" },
    noiseType:         { name: "noiseType",         elementId: "noise-type-select",        min:0,      max: NOISE_TYPE_OPTIONS.length - 1, default: NoiseType.White, rate: "k-rate", options: NOISE_TYPE_OPTIONS },

    foldEnable:       { name: "foldEnable",       elementId: "fold-checkbox",       min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    foldType:         { name: "foldType",         elementId: "fold-select",         min: 0,     max: FOLD_OPTIONS.length - 1,     default: FoldType.Sine, rate: "k-rate", options: FOLD_OPTIONS },
    foldDrive:        { name: "foldDrive",        elementId: "fold-drive",          min: 2,     max: 8,     default: 5,     rate: "a-rate" }, // fold gain (modulation can push it to 1..10)
    foldBias:         { name: "foldBias",         elementId: "fold-bias",           min: -0.5,  max: 0.5,   default: 0,     rate: "a-rate" },

    filterEnable:     { name: "filterEnable",     elementId: "filter-checkbox",     min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    filterType:       { name: "filterType",       elementId: "filter-select",       min: 0,     max: FILTER_OPTIONS.length - 1,   default: FilterType.LowPass, rate: "k-rate", options: FILTER_OPTIONS },
    filterFreq:       { name: "filterFreq",       elementId: "filter-freq",         min: 50,    max: 20000, default: 1000,  rate: "a-rate", scale: "exp" },
    filterQ:          { name: "filterQ",          elementId: "filter-q",            min: 0.1,   max: 10,    default: 1,     rate: "a-rate" },
    filterDrive:      { name: "filterDrive",      elementId: "filter-drive",        min: 1,     max: 15,    default: 1,     rate: "a-rate", scale: "exp" },
    filterKeyTrackEnable: { name: "filterKeyTrackEnable", elementId: "filter-key-track-checkbox", min: 0, max: 1, default: 0,   rate: "k-rate" },
    filterKeyTrackAmount: { name: "filterKeyTrackAmount", elementId: "filter-key-track-amount",   min: 0, max: 1, default: 0.5, rate: "k-rate" }, // 0 = none, 1 = 100% (cutoff follows pitch)

    chorusEnable:     { name: "chorusEnable",     elementId: "chorus-checkbox",     min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    chorusRate:       { name: "chorusRate",       elementId: "chorus-rate",         min: 0.1,   max: 3,     default: 0.825, rate: "k-rate", scale: "quadratic" }, // Hz
    chorusShape:      { name: "chorusShape",      elementId: "chorus-shape-select", min: 0,     max: CHORUS_SHAPE_OPTIONS.length - 1, default: ChorusShape.Sine, rate: "k-rate", options: CHORUS_SHAPE_OPTIONS },
    chorusMix:        { name: "chorusMix",        elementId: "chorus-mix",          min: 0,     max: 1,     default: 1,     rate: "a-rate", step: 0.01, scale: "linear" },
    chorusWidth:      { name: "chorusWidth",      elementId: "chorus-width",        min: 0.2,   max: 4,     default: 2,     rate: "a-rate", step: 0.01, scale: "linear" }, // ms of delay-time swing

    dynamicBiasEnable: { name: "dynamicBiasEnable", elementId: "dynamic-bias-checkbox", min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    dynamicBiasGain:   { name: "dynamicBiasGain",   elementId: "dynamic-bias-gain",     min: 0,     max: 20,    default: 10,    rate: "a-rate", step: 0.01, scale: "linear" },
    dynamicBiasK:      { name: "dynamicBiasK",      elementId: "dynamic-bias-k",        min: -5,    max: 5,     default: 0,     rate: "a-rate", step: 0.01, scale: "linear" },
    dynamicBiasMix:    { name: "dynamicBiasMix",    elementId: "dynamic-bias-mix",      min: 0,     max: 1,     default: 1,     rate: "a-rate", step: 0.01, scale: "linear" },

    ampSimEnable: { name: "ampSimEnable", elementId: "amp-sim-checkbox", min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    // Amp sim voicing. Real units (Hz, dB, Q), passed straight to HighGainAmp's setters once per block.
    ampSimInputTrim:      { name: "ampSimInputTrim",      elementId: "amp-sim-input-trim",       min: 0.1,  max: 1,    default: 0.35,   rate: "k-rate" },
    ampSimOutput:         { name: "ampSimOutput",         elementId: "amp-sim-output",           min: 0,    max: 1,    default: 0.6,    rate: "k-rate" },
    ampSimCarveAmount:    { name: "ampSimCarveAmount",    elementId: "amp-sim-carve-amount",     min: 0,    max: 0.15, default: 0.1,    rate: "k-rate" },
    ampSimAggroAmount:    { name: "ampSimAggroAmount",    elementId: "amp-sim-aggro-amount",     min: 0,    max: 0.15, default: 0.12,   rate: "k-rate" },
    ampSimHpfCutoff:      { name: "ampSimHpfCutoff",      elementId: "amp-sim-hpf-cutoff",       min: 150,  max: 250,  default: 150,    rate: "k-rate", scale: "exp" },
    ampSimLpfCutoff:      { name: "ampSimLpfCutoff",      elementId: "amp-sim-lpf-cutoff",       min: 4500, max: 6500, default: 5500,   rate: "k-rate", scale: "exp" },
    ampSimMidPeakFreq:    { name: "ampSimMidPeakFreq",    elementId: "amp-sim-mid-peak-freq",    min: 750,  max: 1200, default: 850,    rate: "k-rate", scale: "exp" },
    ampSimMidPeakGain:    { name: "ampSimMidPeakGain",    elementId: "amp-sim-mid-peak-gain",    min: 4,    max: 8,    default: 5,      rate: "k-rate" },
    ampSimLowPeakFreq:    { name: "ampSimLowPeakFreq",    elementId: "amp-sim-low-peak-freq",    min: 100,  max: 130,  default: 115,    rate: "k-rate", scale: "exp" },
    ampSimLowPeakGain:    { name: "ampSimLowPeakGain",    elementId: "amp-sim-low-peak-gain",    min: 3,    max: 6,    default: 3,      rate: "k-rate" },
    ampSimTightenFreq:    { name: "ampSimTightenFreq",    elementId: "amp-sim-tighten-freq",     min: 40,   max: 120,  default: 60,     rate: "k-rate", scale: "exp" },
    ampSimSagFreq:        { name: "ampSimSagFreq",        elementId: "amp-sim-sag-freq",         min: 15,   max: 40,   default: 30,     rate: "k-rate", scale: "exp" },
    ampSimMiller1Freq:    { name: "ampSimMiller1Freq",    elementId: "amp-sim-miller1-freq",     min: 5000, max: 8000, default: 8000,   rate: "k-rate", scale: "exp" },
    ampSimMiller2Freq:    { name: "ampSimMiller2Freq",    elementId: "amp-sim-miller2-freq",     min: 5000, max: 8000, default: 5000,   rate: "k-rate", scale: "exp" },
    ampSimCarveFreq:      { name: "ampSimCarveFreq", elementId: "amp-sim-carve-freq", min: 400,  max: 600,  default: 400,    rate: "k-rate", scale: "exp" },
    ampSimCarveQ:         { name: "ampSimCarveQ",    elementId: "amp-sim-carve-q",    min: 0.7,  max: 1.2,  default: 0.7071, rate: "k-rate" },
    ampSimAggroFreq:      { name: "ampSimAggroFreq",      elementId: "amp-sim-aggro-freq",       min: 1200, max: 2200, default: 1750,   rate: "k-rate", scale: "exp" },
    ampSimAggroQ:         { name: "ampSimAggroQ",         elementId: "amp-sim-aggro-q",          min: 1.5,  max: 3,    default: 2,      rate: "k-rate" },
    ampSimStage1Gain:     { name: "ampSimStage1Gain",     elementId: "amp-sim-stage1-gain",      min: 1,    max: 4,    default: 2,      rate: "k-rate" },
    ampSimStage1K:        { name: "ampSimStage1K",        elementId: "amp-sim-stage1-k",         min: 0,    max: 3,    default: 1.5,    rate: "k-rate" },

    lfoRate:       { name: "lfoRate",       elementId: "lfo-rate",         min: 0.01,  max: 10,    default: 2.5,   rate: "a-rate", scale: "quadratic" }, // Hz
    lfoDepth:      { name: "lfoDepth",      elementId: "lfo-depth",        min: 0,     max: 1,     default: 1,     rate: "a-rate" },
    lfoShape:      { name: "lfoShape",      elementId: "lfo-shape-select", min: 0,     max: LFO_SHAPE_OPTIONS.length - 1, default: LfoShape.Sine, rate: "k-rate", options: LFO_SHAPE_OPTIONS },
    lfoStartPhase:  { name: "lfoStartPhase",  elementId: "lfo-start-phase", min: 0,     max: 1,     default: 0,       rate: "k-rate" }, // cycles (0.25 = 90°)
    lfoDelay:       { name: "lfoDelay",       elementId: "lfo-delay",       min: 0,     max: 5,     default: 0,       rate: "k-rate", scale: "quadratic" }, // seconds; read at note start
    lfoFadeIn:      { name: "lfoFadeIn",      elementId: "lfo-fade-in",     min: 0,     max: 5,     default: 0,       rate: "k-rate", scale: "quadratic" }, // seconds; read at note start
    lfoOneShot:     { name: "lfoOneShot",     elementId: "lfo-one-shot",    min: 0,     max: 1,     default: 0,       rate: "k-rate" },
    lfoRetrigger:   { name: "lfoRetrigger",   elementId: "lfo-retrigger",   min: 0,     max: 1,     default: 1,       rate: "k-rate" },

    lfo2Rate:       { name: "lfo2Rate",       elementId: "lfo-2-rate",         min: 0.01,  max: 10,    default: 0.5,   rate: "a-rate", scale: "quadratic" }, // Hz
    lfo2Depth:      { name: "lfo2Depth",      elementId: "lfo-2-depth",        min: 0,     max: 1,     default: 1,     rate: "a-rate" },
    lfo2Shape:      { name: "lfo2Shape",      elementId: "lfo-2-shape-select", min: 0,     max: LFO_SHAPE_OPTIONS.length - 1, default: LfoShape.Triangle, rate: "k-rate", options: LFO_SHAPE_OPTIONS },
    lfo2StartPhase: { name: "lfo2StartPhase", elementId: "lfo-2-start-phase",  min: 0,     max: 1,     default: 0,     rate: "k-rate" }, // cycles (0.25 = 90°)
    lfo2Delay:      { name: "lfo2Delay",      elementId: "lfo-2-delay",        min: 0,     max: 5,     default: 0,     rate: "k-rate", scale: "quadratic" }, // seconds; read at note start
    lfo2FadeIn:     { name: "lfo2FadeIn",     elementId: "lfo-2-fade-in",      min: 0,     max: 5,     default: 0,     rate: "k-rate", scale: "quadratic" }, // seconds; read at note start
    lfo2OneShot:    { name: "lfo2OneShot",    elementId: "lfo-2-one-shot",     min: 0,     max: 1,     default: 0,     rate: "k-rate" },
    lfo2Retrigger:  { name: "lfo2Retrigger",  elementId: "lfo-2-retrigger",    min: 0,     max: 1,     default: 1,     rate: "k-rate" },
        
    ampAttack:        { name: "ampAttack",        elementId: "amp-attack",          min: 0.002, max: 5,     default: 0.01,  rate: "k-rate", scale: "exp" },
    ampDecay:         { name: "ampDecay",         elementId: "amp-decay",           min: 0.002, max: 10,    default: 0.25,  rate: "k-rate", scale: "exp" },
    ampSustain:       { name: "ampSustain",       elementId: "amp-sustain",         min: 0,     max: 1,     default: 0.5,   rate: "k-rate" },
    ampRelease:       { name: "ampRelease",       elementId: "amp-release",         min: 0.02, max: 10,    default: 1.0,   rate: "k-rate", scale: "exp" },

    freeAdsrAttack:        { name: "freeAdsrAttack",        elementId: "free-adsr-attack",             min: 0.002, max: 5,     default: 0.01,  rate: "k-rate", scale: "exp" },
    freeAdsrDecay:         { name: "freeAdsrDecay",         elementId: "free-adsr-decay",              min: 0.002, max: 5,    default: 0.25,  rate: "k-rate", scale: "exp" },
    freeAdsrSustain:       { name: "freeAdsrSustain",       elementId: "free-adsr-sustain",            min: 0,     max: 1,     default: 0.5,   rate: "k-rate" },
    freeAdsrRelease:       { name: "freeAdsrRelease",       elementId: "free-adsr-release",            min: 0.02, max: 5,    default: 1.0,   rate: "k-rate", scale: "exp" },

    compressorEnable:      { name: "compressorEnable",      elementId: "compressor-checkbox",     min: 0,      max: 1,     default: 0,      rate: "k-rate" },
    compressorThresholdDb: { name: "compressorThresholdDb", elementId: "compressor-threshold-db", min: -60,    max: 0,     default: -18,     rate: "k-rate" },
    compressorAttackMs:    { name: "compressorAttackMs",    elementId: "compressor-attack-ms",    min: 0.1,    max: 20,    default: 10,    rate: "k-rate", scale:"linear" },
    compressorReleaseMs:   { name: "compressorReleaseMs",   elementId: "compressor-release-ms",   min: 25,     max: 250,   default: 100,     rate: "k-rate", scale:"linear" },
    compressorKneeDb:      { name: "compressorKneeDb",      elementId: "compressor-knee-db",      min: 0,    max: 60,     default: 6,     rate: "k-rate", scale: "linear" },
    compressorRatio:       { name: "compressorRatio",       elementId: "compressor-ratio",        min: 1,      max: 20,    default: 4,      rate: "k-rate", scale: "linear" },
    compressorAutoMakeup:  { name: "compressorAutoMakeup",  elementId: "compressor-auto-makeup",  min: 0,      max: 1,     default: 1,      rate: "k-rate" },
} as const satisfies Record<string, ParamSpec>;

// One LFO's controls, grouped so SynthProcessor can drive every LFO with the same code.
export interface LfoParamSet {
    rate: ParamSpec;
    depth: ParamSpec;
    shape: ParamSpec;
    startPhase: ParamSpec;
    delay: ParamSpec;
    fadeIn: ParamSpec;
    oneShot: ParamSpec;
    retrigger: ParamSpec;
}

export const LFO1_PARAMS: LfoParamSet = {
    rate: PARAMS.lfoRate, depth: PARAMS.lfoDepth, shape: PARAMS.lfoShape, startPhase: PARAMS.lfoStartPhase,
    delay: PARAMS.lfoDelay, fadeIn: PARAMS.lfoFadeIn, oneShot: PARAMS.lfoOneShot, retrigger: PARAMS.lfoRetrigger,
};

export const LFO2_PARAMS: LfoParamSet = {
    rate: PARAMS.lfo2Rate, depth: PARAMS.lfo2Depth, shape: PARAMS.lfo2Shape, startPhase: PARAMS.lfo2StartPhase,
    delay: PARAMS.lfo2Delay, fadeIn: PARAMS.lfo2FadeIn, oneShot: PARAMS.lfo2OneShot, retrigger: PARAMS.lfo2Retrigger,
};

// ---------------------------------------------------------------------------
// Mod matrix: MOD_SLOT_COUNT slots, each = source -> destination * amount.
// Kept outside PARAMS because the slot params are generated in a loop; everything
// that walks the parameter list (worklet descriptors, GUI init) uses ALL_PARAM_SPECS.
// ---------------------------------------------------------------------------

// Values (ModSource / ModDest) live in enums.ts; these are their <select> labels.
const MOD_SOURCE_LABELS: Record<ModSource, string> = {
    [ModSource.None]: "None",
    [ModSource.AmpEnv]: "Amp Env",
    [ModSource.FreeEnv]: "Free Env",
    [ModSource.Lfo1]: "LFO 1",
    [ModSource.Velocity]: "Velocity",
    [ModSource.Lfo2]: "LFO 2",
    [ModSource.KeyTrack]: "Key Track",
};
export const MOD_SOURCE_OPTIONS = Object.values(MOD_SOURCE_LABELS);

const MOD_DEST_LABELS: Record<ModDest, string> = {
    [ModDest.None]: "None",
    [ModDest.Osc1Warp]: "Osc A Warp",
    [ModDest.Osc2Warp]: "Osc B Warp",
    [ModDest.FoldDrive]: "Fold Drive",
    [ModDest.FilterCutoff]: "Filter Cutoff",
    [ModDest.Osc1Pitch]: "Osc A Pitch",
    [ModDest.Osc2Pitch]: "Osc B Pitch",
    [ModDest.Lfo1Rate]: "LFO 1 Rate",
    [ModDest.Lfo1Depth]: "LFO 1 Depth",
    [ModDest.Lfo2Rate]: "LFO 2 Rate",
    [ModDest.Lfo2Depth]: "LFO 2 Depth",
    [ModDest.FilterQ]: "Filter Q",
    [ModDest.FilterDrive]: "Filter Drive",
};
export const MOD_DEST_OPTIONS = Object.values(MOD_DEST_LABELS);

export const MOD_SLOT_COUNT = 8;

export interface ModSlotSpec {
    source: ParamSpec;
    dest: ParamSpec;
    amount: ParamSpec;
}

export const MOD_SLOTS: readonly ModSlotSpec[] = Array.from({ length: MOD_SLOT_COUNT }, (_, i) => {
    const n = i + 1;
    return {
        source: { name: `mod${n}Source`, elementId: `mod-${n}-source`, min: 0,  max: MOD_SOURCE_OPTIONS.length - 1, default: ModSource.None, rate: "k-rate", options: MOD_SOURCE_OPTIONS },
        dest:   { name: `mod${n}Dest`,   elementId: `mod-${n}-dest`,   min: 0,  max: MOD_DEST_OPTIONS.length - 1,   default: ModDest.None, rate: "k-rate", options: MOD_DEST_OPTIONS },
        amount: { name: `mod${n}Amount`, elementId: `mod-${n}-amount`, min: -1, max: 1,                             default: 0, rate: "a-rate" },
    };
});

// Every AudioParam: the hand-written PARAMS plus the generated mod-slot params.
export const ALL_PARAM_SPECS: readonly ParamSpec[] = [
    ...(Object.values(PARAMS) as ParamSpec[]),
    ...MOD_SLOTS.flatMap(slot => [slot.source, slot.dest, slot.amount]),
];

// slider position 0..1 -> param value
export const fromNormalized = (p: ParamSpec, x: number): number => {
    switch (p.scale) {
        case "exp":       return p.min * Math.pow(p.max / p.min, x);
        case "quadratic": return p.min + (x * x) * (p.max - p.min);
        default:          return p.min + x * (p.max - p.min);
    }
};

// param value -> slider position 0..1 (exact inverse of fromNormalized)
export const toNormalized = (p: ParamSpec, v: number): number => {
    switch (p.scale) {
        case "exp":       return Math.log(v / p.min) / Math.log(p.max / p.min);
        case "quadratic": return Math.sqrt((v - p.min) / (p.max - p.min));
        default:          return (v - p.min) / (p.max - p.min);
    }
};
