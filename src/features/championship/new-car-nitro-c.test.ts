import { newCarTests } from './beginner.testkit';
import { share } from './race.testkit';

newCarTests('nitro', share(2, 4));
