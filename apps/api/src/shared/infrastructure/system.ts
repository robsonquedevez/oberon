import { v7 as uuidv7 } from 'uuid';
import type { Clock, IdGenerator } from '../application/ports.js';

export const systemClock: Clock = { now: () => new Date() };

/** UUIDv7 cresce com o tempo, então ordenar por id segue a ordem de criação. */
export const uuidGenerator: IdGenerator = { next: () => uuidv7() };
