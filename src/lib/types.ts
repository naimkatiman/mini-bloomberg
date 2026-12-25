export type Quote = {
  s: string;
  price: number;
  prev: number;
  pct: number; // % change vs previous close
  spark: number[]; // intraday closes, oldest first
  cap?: number; // USD bn
  name?: string;
  vol?: number;
  live?: boolean;
  saved?: boolean; // a real price, but not from the latest answer
  t?: number; // when a real price was read; for a saved one, the oldest it can be
  earn?: number; // next earnings date (ms), when the source gives one
  cur?: string; // trading currency, when the source gives one
  div?: number; // next dividend payment date (ms), when the source gives one
  daily?: string; // set when a real rate is published once a day, not through the day: the day it is for
  via?: string; // set when a backup source answered instead of the main one
};
export type Holding = { qty: number; cost: number }; // cost = average price paid per unit
export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Tone = 'pos' | 'neg' | 'neu';
export type NewsItem = { id: string; title: string; src: string; url?: string; t: number; syms: string[]; tone: Tone; kind: 'news' | 'macro' | 'filing' | 'signal' | 'alert'; demo?: boolean; region?: string };
export type CalEvent = { id: string; t: number; title: string; country: string; impact: 1 | 2 | 3; src: string };
export type YieldGrid = { dates: string[]; tenors: string[]; grid: (number | null)[][] }; // grid[dateIdx][tenorIdx]
export type Feed<T> = { data: T; live: boolean; src: string; t: number; note?: string };
export type View = 'map' | 'curve' | 'globe';
export type Range = '1D' | '5D' | '1M' | '6M' | '1Y' | '5Y';
export type Alert = { id: string; s: string; op: '>' | '<'; px: number; created: number; fired?: number };
