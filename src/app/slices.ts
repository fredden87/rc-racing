import { audioSlice } from '@/features/audio';
import { cameraSlice } from '@/features/camera';
import { championshipSlice } from '@/features/championship';
import { dragNightSlice } from '@/features/drag-night';
import { effectsSlice } from '@/features/effects';
import { freestyleSlice } from '@/features/freestyle';
import { garageSlice } from '@/features/garage';
import { hudSlice } from '@/features/hud';
import { inputSlice } from '@/features/input';
import { marshalDutySlice } from '@/features/marshal-duty';
import { menuSlice } from '@/features/menu';
import { podiumSlice } from '@/features/podium';
import { progressionSlice } from '@/features/progression';
import { raceSlice } from '@/features/race';
import { racingLineSlice } from '@/features/racing-line';
import { rallySlice } from '@/features/rally';
import { replaySlice } from '@/features/replay';
import { driftNightSlice } from '@/features/drift-night';
import { rockCrawlSlice } from '@/features/rock-crawl';
import { saveLoadSlice } from '@/features/save-load';
import { timeTrialSlice } from '@/features/time-trial';
import { trackBuilderSlice } from '@/features/track-builder';
import { tutorialSlice } from '@/features/tutorial';
import { logbookSlice } from '@/features/logbook';
import { sponsorsSlice } from '@/features/sponsors';
import type { Slice } from '@/shared';

/** Every slice of the game, in registration order: providers before users, saving last. */
export const SLICES: readonly Slice[] = [
  inputSlice,
  raceSlice,
  cameraSlice,
  podiumSlice,
  audioSlice,
  effectsSlice,
  progressionSlice,
  sponsorsSlice,
  logbookSlice,
  garageSlice,
  championshipSlice,
  timeTrialSlice,
  replaySlice,
  racingLineSlice,
  hudSlice,
  trackBuilderSlice,
  tutorialSlice,
  marshalDutySlice,
  freestyleSlice,
  dragNightSlice,
  driftNightSlice,
  rockCrawlSlice,
  rallySlice,
  menuSlice,
  saveLoadSlice,
];
