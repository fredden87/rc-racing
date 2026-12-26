export type { BodyStyle, CarLook, CarSetup, CarSpec, Livery, LiveryPattern, RimDye } from './types';
export { CARS, carById, CRAWLER, DRIFTER } from './catalog';
export { buildCar, defaultSetup, gripTable, isRoadCar, powertrainSpec, ruggedGrip, ruggedness, setupGrip, vehicleParams } from './build';
export { liveryOf, paintOf, RIMS } from './paint';
export type { CarModel } from './view/car-model';
export { createCarModel } from './view/car-model';
