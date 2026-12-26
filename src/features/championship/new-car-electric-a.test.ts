import { newCarTests } from './beginner.testkit';
import { share } from './race.testkit';

newCarTests('electric', share(0, 4));
