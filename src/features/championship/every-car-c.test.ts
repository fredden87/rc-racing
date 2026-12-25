import { everyCarTests } from './every-car.testkit';
import { share } from './race.testkit';

everyCarTests(share(2, 3));
