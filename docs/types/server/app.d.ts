import { Hono } from 'hono';
import { HomeEnergySystem } from '../domain/home';
export declare function createApp(home?: HomeEnergySystem): Hono;
