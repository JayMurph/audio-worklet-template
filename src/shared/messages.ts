// Messages the page sends to the worklet over node.port.
// `type` is the tag: switching on it narrows the message to the matching shape.
export type NoteOnMessage = { type: "noteOn"; noteKey: number; velocity: number }; // velocity 0..1
export type NoteOffMessage = { type: "noteOff"; noteKey: number };

export type SynthMessage = NoteOnMessage | NoteOffMessage;
