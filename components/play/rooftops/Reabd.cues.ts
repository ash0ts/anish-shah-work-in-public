// Red Eyes production guide, camera cue table. The timeline is one-based.
// These mark the start of each cue, not the peak of its visual effect.
export const production = {
  revision: "e7b5cc6e176afc1c131454f53205d7317e81c84d",
  source: "songs/red_eyes/README_SETUP.md#L100-L101",
  fps: 60,
  pushIn: 1.06,
  cues: [
    { id: "lead", frame: 893 },
    { id: "drop", frame: 927 },
  ],
} as const;

export const frameGap = production.cues[1].frame - production.cues[0].frame;
export function cueSeconds(frame: number) {
  return ((frame - 1) / production.fps).toFixed(3);
}
