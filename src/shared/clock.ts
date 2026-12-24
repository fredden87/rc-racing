/** Physics runs at 240 Hz on every machine. */
export const FIXED_DT = 1 / 240;

/** Turns variable frame time into fixed steps. Returns the interpolation factor for rendering. */
export const createStepper = (step: (dt: number) => void, maxFrame = 0.1): ((frameDt: number) => number) => {
  let acc = 0;
  return (frameDt) => {
    acc += Math.min(frameDt, maxFrame);
    while (acc >= FIXED_DT) {
      step(FIXED_DT);
      acc -= FIXED_DT;
    }
    return acc / FIXED_DT;
  };
};
