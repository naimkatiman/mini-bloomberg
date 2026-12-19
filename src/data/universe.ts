// Static reference data. Market caps are rough sizes (USD bn) used only to lay out the
// 3D map when no live data is available; live mode replaces them with Yahoo market caps.

export type Sector = { id: string; name: string; etf: string; hue: number };
export type Stock = { s: string; n: string; sec: string; cap: number };
export type Market = { s: string; n: string; city: string; lat: number; lon: number; tz: string; open: string; close: string; ccy: string };

export const SECTORS: Sector[] = [
  { id: 'tech', name: 'Technology', etf: 'XLK', hue: 210 },
  { id: 'comm', name: 'Communication', etf: 'XLC', hue: 265 },
  { id: 'disc', name: 'Consumer Disc.', etf: 'XLY', hue: 320 },
  { id: 'fin', name: 'Financials', etf: 'XLF', hue: 150 },
  { id: 'health', name: 'Health Care', etf: 'XLV', hue: 175 },
  { id: 'ind', name: 'Industrials', etf: 'XLI', hue: 35 },
  { id: 'staples', name: 'Staples', etf: 'XLP', hue: 95 },
  { id: 'energy', name: 'Energy', etf: 'XLE', hue: 20 },
  { id: 'util', name: 'Utilities', etf: 'XLU', hue: 55 },
  { id: 're', name: 'Real Estate', etf: 'XLRE', hue: 190 },
  { id: 'mat', name: 'Materials', etf: 'XLB', hue: 0 },
];

const raw: Record<string, [string, string, number][]> = {
  tech: [
    ['NVDA', 'NVIDIA', 4400], ['AAPL', 'Apple', 3900], ['MSFT', 'Microsoft', 3700], ['AVGO', 'Broadcom', 1600],
    ['ORCL', 'Oracle', 700], ['PLTR', 'Palantir', 420], ['AMD', 'AMD', 380], ['CRM', 'Salesforce', 250],
    ['CSCO', 'Cisco', 270], ['IBM', 'IBM', 270], ['MU', 'Micron', 220], ['INTU', 'Intuit', 190],
    ['QCOM', 'Qualcomm', 180], ['NOW', 'ServiceNow', 190], ['ADBE', 'Adobe', 150], ['TXN', 'Texas Instr.', 160],
    ['ANET', 'Arista', 170], ['AMAT', 'Applied Mat.', 170], ['LRCX', 'Lam Research', 160], ['INTC', 'Intel', 150],
  ],
  comm: [
    ['GOOGL', 'Alphabet', 3400], ['META', 'Meta', 1800], ['NFLX', 'Netflix', 480], ['TMUS', 'T-Mobile', 260],
    ['DIS', 'Disney', 200], ['VZ', 'Verizon', 170], ['T', 'AT&T', 190], ['CMCSA', 'Comcast', 120],
  ],
  disc: [
    ['AMZN', 'Amazon', 2400], ['TSLA', 'Tesla', 1400], ['HD', 'Home Depot', 380], ['MCD', "McDonald's", 220],
    ['BKNG', 'Booking', 170], ['TJX', 'TJX', 150], ['LOW', "Lowe's", 140], ['SBUX', 'Starbucks', 100], ['NKE', 'Nike', 95],
  ],
  fin: [
    ['BRK-B', 'Berkshire', 1050], ['JPM', 'JPMorgan', 830], ['V', 'Visa', 680], ['MA', 'Mastercard', 530],
    ['BAC', 'Bank of America', 380], ['WFC', 'Wells Fargo', 270], ['GS', 'Goldman Sachs', 240], ['MS', 'Morgan Stanley', 240],
    ['AXP', 'AmEx', 240], ['C', 'Citigroup', 180], ['BLK', 'BlackRock', 170], ['SCHW', 'Schwab', 170], ['SPGI', 'S&P Global', 160],
  ],
  health: [
    ['LLY', 'Eli Lilly', 900], ['JNJ', 'J&J', 480], ['ABBV', 'AbbVie', 400], ['UNH', 'UnitedHealth', 300],
    ['MRK', 'Merck', 240], ['ABT', 'Abbott', 230], ['TMO', 'Thermo Fisher', 210], ['ISRG', 'Intuitive Surg.', 190],
    ['AMGN', 'Amgen', 170], ['PFE', 'Pfizer', 145], ['GILD', 'Gilead', 150], ['DHR', 'Danaher', 150],
  ],
  ind: [
    ['GE', 'GE Aerospace', 320], ['CAT', 'Caterpillar', 260], ['RTX', 'RTX', 230], ['UBER', 'Uber', 200],
    ['BA', 'Boeing', 170], ['HON', 'Honeywell', 140], ['UNP', 'Union Pacific', 140], ['DE', 'Deere', 130],
    ['ETN', 'Eaton', 140], ['LMT', 'Lockheed', 110],
  ],
  staples: [
    ['WMT', 'Walmart', 830], ['COST', 'Costco', 420], ['PG', 'P&G', 360], ['KO', 'Coca-Cola', 300],
    ['PM', 'Philip Morris', 260], ['PEP', 'PepsiCo', 200], ['MDLZ', 'Mondelez', 80], ['CL', 'Colgate', 70],
  ],
  energy: [
    ['XOM', 'Exxon', 480], ['CVX', 'Chevron', 300], ['COP', 'Conoco', 115], ['EOG', 'EOG', 65], ['SLB', 'SLB', 55], ['PSX', 'Phillips 66', 55],
  ],
  util: [
    ['NEE', 'NextEra', 160], ['SO', 'Southern', 100], ['CEG', 'Constellation', 100], ['DUK', 'Duke', 95], ['VST', 'Vistra', 65],
  ],
  re: [
    ['PLD', 'Prologis', 110], ['AMT', 'American Tower', 90], ['WELL', 'Welltower', 110], ['EQIX', 'Equinix', 80], ['SPG', 'Simon', 60],
  ],
  mat: [
    ['LIN', 'Linde', 210], ['SHW', 'Sherwin-Williams', 85], ['NEM', 'Newmont', 90], ['FCX', 'Freeport', 65], ['ECL', 'Ecolab', 75],
  ],
};

export const STOCKS: Stock[] = Object.entries(raw).flatMap(([sec, list]) => list.map(([s, n, cap]) => ({ s, n, sec, cap })));
export const STOCK_BY_SYMBOL = new Map(STOCKS.map((x) => [x.s, x]));

// Cross-asset strip (the "top of the terminal").
export type Macro = { s: string; label: string; kind: 'index' | 'rate' | 'fx' | 'cmdty' | 'crypto' | 'vol'; base: number; vol: number; dp: number };
export const MACRO: Macro[] = [
  { s: 'SPY', label: 'SPY', kind: 'index', base: 682, vol: 0.9, dp: 2 },
  { s: 'QQQ', label: 'QQQ', kind: 'index', base: 615, vol: 1.2, dp: 2 },
  { s: 'IWM', label: 'IWM', kind: 'index', base: 248, vol: 1.3, dp: 2 },
  { s: '^VIX', label: 'VIX', kind: 'vol', base: 15.8, vol: 6, dp: 2 },
  { s: 'DX-Y.NYB', label: 'Dollar', kind: 'fx', base: 98.4, vol: 0.3, dp: 2 },
  { s: '^TNX', label: 'US 10Y', kind: 'rate', base: 4.12, vol: 1.2, dp: 3 },
  { s: 'GC=F', label: 'Gold', kind: 'cmdty', base: 4180, vol: 1.1, dp: 1 },
  { s: 'CL=F', label: 'WTI', kind: 'cmdty', base: 61.2, vol: 1.8, dp: 2 },
  { s: 'BTC-USD', label: 'Bitcoin', kind: 'crypto', base: 98500, vol: 2.4, dp: 0 },
  { s: 'ETH-USD', label: 'Ether', kind: 'crypto', base: 3420, vol: 3, dp: 1 },
  { s: 'EURUSD=X', label: 'EUR/USD', kind: 'fx', base: 1.162, vol: 0.35, dp: 4 },
  { s: 'MYR=X', label: 'USD/MYR', kind: 'fx', base: 4.18, vol: 0.3, dp: 4 },
];

// World markets for the globe. Hours are local exchange time (regular session, no lunch breaks modelled).
export const MARKETS: Market[] = [
  { s: '^GSPC', n: 'S&P 500', city: 'New York', lat: 40.71, lon: -74.01, tz: 'America/New_York', open: '09:30', close: '16:00', ccy: 'USD' },
  { s: '^IXIC', n: 'Nasdaq', city: 'New York', lat: 40.76, lon: -73.98, tz: 'America/New_York', open: '09:30', close: '16:00', ccy: 'USD' },
  { s: '^GSPTSE', n: 'TSX', city: 'Toronto', lat: 43.65, lon: -79.38, tz: 'America/Toronto', open: '09:30', close: '16:00', ccy: 'CAD' },
  { s: '^BVSP', n: 'Bovespa', city: 'São Paulo', lat: -23.55, lon: -46.63, tz: 'America/Sao_Paulo', open: '10:00', close: '17:00', ccy: 'BRL' },
  { s: '^MXX', n: 'IPC', city: 'Mexico City', lat: 19.43, lon: -99.13, tz: 'America/Mexico_City', open: '08:30', close: '15:00', ccy: 'MXN' },
  { s: '^FTSE', n: 'FTSE 100', city: 'London', lat: 51.51, lon: -0.09, tz: 'Europe/London', open: '08:00', close: '16:30', ccy: 'GBP' },
  { s: '^GDAXI', n: 'DAX', city: 'Frankfurt', lat: 50.11, lon: 8.68, tz: 'Europe/Berlin', open: '09:00', close: '17:30', ccy: 'EUR' },
  { s: '^FCHI', n: 'CAC 40', city: 'Paris', lat: 48.86, lon: 2.35, tz: 'Europe/Paris', open: '09:00', close: '17:30', ccy: 'EUR' },
  { s: '^SSMI', n: 'SMI', city: 'Zurich', lat: 47.37, lon: 8.54, tz: 'Europe/Zurich', open: '09:00', close: '17:30', ccy: 'CHF' },
  { s: '^TASI.SR', n: 'Tadawul', city: 'Riyadh', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh', open: '10:00', close: '15:00', ccy: 'SAR' },
  { s: '^J203.JO', n: 'JSE All Share', city: 'Johannesburg', lat: -26.2, lon: 28.05, tz: 'Africa/Johannesburg', open: '09:00', close: '17:00', ccy: 'ZAR' },
  { s: '^BSESN', n: 'Sensex', city: 'Mumbai', lat: 19.08, lon: 72.88, tz: 'Asia/Kolkata', open: '09:15', close: '15:30', ccy: 'INR' },
  { s: '^KLSE', n: 'FBM KLCI', city: 'Kuala Lumpur', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur', open: '09:00', close: '17:00', ccy: 'MYR' },
  { s: '^STI', n: 'STI', city: 'Singapore', lat: 1.28, lon: 103.85, tz: 'Asia/Singapore', open: '09:00', close: '17:00', ccy: 'SGD' },
  { s: '^JKSE', n: 'IDX Composite', city: 'Jakarta', lat: -6.21, lon: 106.85, tz: 'Asia/Jakarta', open: '09:00', close: '16:00', ccy: 'IDR' },
  { s: '^HSI', n: 'Hang Seng', city: 'Hong Kong', lat: 22.28, lon: 114.16, tz: 'Asia/Hong_Kong', open: '09:30', close: '16:00', ccy: 'HKD' },
  { s: '000001.SS', n: 'Shanghai Comp.', city: 'Shanghai', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai', open: '09:30', close: '15:00', ccy: 'CNY' },
  { s: '^KS11', n: 'KOSPI', city: 'Seoul', lat: 37.57, lon: 126.98, tz: 'Asia/Seoul', open: '09:00', close: '15:30', ccy: 'KRW' },
  { s: '^N225', n: 'Nikkei 225', city: 'Tokyo', lat: 35.68, lon: 139.69, tz: 'Asia/Tokyo', open: '09:00', close: '15:30', ccy: 'JPY' },
  { s: '^AXJO', n: 'ASX 200', city: 'Sydney', lat: -33.87, lon: 151.21, tz: 'Australia/Sydney', open: '10:00', close: '16:00', ccy: 'AUD' },
];

export const MATURITIES: { k: string; label: string; years: number }[] = [
  { k: '1M', label: '1M', years: 1 / 12 }, { k: '2M', label: '2M', years: 2 / 12 }, { k: '3M', label: '3M', years: 0.25 },
  { k: '6M', label: '6M', years: 0.5 }, { k: '1Y', label: '1Y', years: 1 }, { k: '2Y', label: '2Y', years: 2 },
  { k: '3Y', label: '3Y', years: 3 }, { k: '5Y', label: '5Y', years: 5 }, { k: '7Y', label: '7Y', years: 7 },
  { k: '10Y', label: '10Y', years: 10 }, { k: '20Y', label: '20Y', years: 20 }, { k: '30Y', label: '30Y', years: 30 },
];

export const DEFAULT_WATCHLIST = ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'AMZN', 'META', 'JPM', 'XOM', 'BTC-USD', 'GC=F'];

export function nameOf(sym: string): string {
  return STOCK_BY_SYMBOL.get(sym)?.n ?? MACRO.find((m) => m.s === sym)?.label ?? MARKETS.find((m) => m.s === sym)?.n ?? sym;
}

// 2027 FOMC meeting dates as published on the Federal Reserve FOMC calendar page (tentative until confirmed).
// The decision lands on the second day at 14:00 ET.
export const FOMC_2027 = ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'];
