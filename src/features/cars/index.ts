export type { BodyStyle, CarLook, CarSetup, CarSpec, Livery, LiveryPattern } from './types';
export { CARS, carById, isRoadCar } from './catalog';
export { buildCar, defaultSetup, gripTable, powertrainSpec, ruggedGrip, ruggedness, setupGrip, vehicleParams } from './build';
export { paintOf } from './paint';
export type { CarModel } from './view/car-model';
export { createCarModel } from './view/car-model';
