const FRAME_WAIT_MS = 100;

/** Run on the next animation frame, or shortly after if drawing has stopped. */
export function onNextFrame(callback: () => void): () => void {
  const run = () => {
    cancel();
    callback();
  };
  const frame = requestAnimationFrame(run);
  const timer = window.setTimeout(run, FRAME_WAIT_MS);
  const cancel = () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
  return cancel;
}
