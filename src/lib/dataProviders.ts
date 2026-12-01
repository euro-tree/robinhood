import type { Asset, Candle, Quote } from '../types';
import { readCache, writeCache } from './storage';

export interface DataProvider {
  readonly name: string;
  search(query: string, apiKey?: string): Promise<Asset[]>;
  quote(asset: Asset, apiKey?: string, forceFresh?: boolean): Promise<Quote>;
  history(asset: Asset, range: '1H' | '1D' | '1W' | '1M' | '1Y', apiKey?: string): Promise<Candle[]>;
  quotes?(assets: Asset[], apiKey?: string, forceFresh?: boolean): Promise<Map<string, Quote>>;
}

let lastRequest = 0;
let requestQueue: Promise<void> = Promise.resolve();
function schedule<T>(task: () => Promise<T>): Promise<T> {
  const work = requestQueue.then(async () => {
    const wait = Math.max(0, 900 - (Date.now() - lastRequest));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequest = Date.now();
    return task();
  });
  requestQueue = work.then(() => undefined, () => undefined);
  return work;
}

function keyFingerprint(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
}

function responseTimestamp(value: object): number | undefined {
  const timestamp = (value as { __cacheTimestamp?: unknown }).__cacheTimestamp;
  return typeof timestamp === 'number' ? timestamp : undefined;
}

async function request<T>(url: string, cacheKey: string, ttl: number, forceFresh = false): Promise<T> {
  let cached;
  try {
    cached = await readCache<T>(cacheKey);
  } catch (error) {
    console.warn('TradeGame could not read cached market data.', error);
  }
  if (!forceFresh && cached && Date.now() - cached.timestamp < ttl) {
    if (typeof cached.value === 'object' && cached.value !== null && !Array.isArray(cached.value)) {
      return { ...cached.value, __cacheTimestamp: cached.timestamp } as T;
    }
    return cached.value as T;
  }
  try {
    const value = await schedule(async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Market data request failed (${response.status}).`);
      const body: unknown = await response.json();
      if (body && typeof body === 'object') {
        const apiError = body as { status?: unknown; error?: unknown; message?: unknown; code?: unknown };
        if (apiError.status === 'error' || apiError.error || (apiError.code && apiError.message)) {
          throw new Error(typeof apiError.message === 'string' ? apiError.message : typeof apiError.error === 'string' ? apiError.error : 'The market data provider rejected the request.');
        }
      }
      return body as T;
    });
    try {
      await writeCache(cacheKey, value);
    } catch (error) {
      console.warn('TradeGame could not cache market data.', error);
    }
    return value;
  } catch (error) {
    if (cached) {
      if (typeof cached.value === 'object' && cached.value !== null && !Array.isArray(cached.value)) {
        return { ...cached.value, __delayed: true, __cacheTimestamp: cached.timestamp } as T;
      }
    }
    throw error;
  }
}

const coinGecko: DataProvider = {
  name: 'CoinGecko',
  async search(query) {
    const rows = await request<{ coins: Array<{ id: string; symbol: string; name: string }> }>(
      `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(query)}`,
      `cg:search:${query.toLowerCase()}`,
      60_000,
    );
    return rows.coins.slice(0, 12).map((coin) => ({
      id: coin.id,
      symbol: coin.symbol.toUpperCase(),
      name: coin.name,
      type: 'crypto',
    }));
  },
  async quote(asset, _apiKey, forceFresh = false) {
    const rows = await request<Record<string, { usd: number; usd_24h_change: number }>>(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(asset.id)}&vs_currencies=usd&include_24hr_change=true`,
      `cg:quote:${asset.id}`,
      60_000,
      forceFresh,
    );
    const data = rows[asset.id];
    if (!data) throw new Error(`No current quote found for ${asset.symbol}.`);
    return { price: data.usd, change: (data.usd * data.usd_24h_change) / 100, changePercent: data.usd_24h_change, timestamp: responseTimestamp(rows) ?? Date.now(), delayed: '__delayed' in rows };
  },
  async quotes(assets, _apiKey, forceFresh = false) {
    if (!assets.length) return new Map();
    const ids = assets.map((asset) => asset.id).join(',');
    const rows = await request<Record<string, { usd: number; usd_24h_change: number }>>(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true`,
      `cg:batch:${ids}`,
      60_000,
      forceFresh,
    );
    return new Map(assets.flatMap((asset) => {
      const data = rows[asset.id];
      return data ? [[asset.id, { price: data.usd, change: (data.usd * data.usd_24h_change) / 100, changePercent: data.usd_24h_change, timestamp: Date.now(), delayed: '__delayed' in rows }] as const] : [];
    }));
  },
  async history(asset, range) {
    const days = range === '1H' ? 1 : { '1D': 1, '1W': 7, '1M': 30, '1Y': 365 }[range];
    const rows = await request<{ prices: [number, number][] }>(
      `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=usd&days=${days}`,
      `cg:history:${asset.id}:${range}`,
      range === '1H' || range === '1D' ? 60_000 : 86_400_000,
    );
    const candles = rows.prices.map(([time, value]) => ({ time, value }));
    return range === '1H' ? candles.filter((candle) => candle.time >= Date.now() - 60 * 60 * 1000) : candles;
  },
};

const coincap: DataProvider = {
  name: 'CoinCap',
  async search(query) {
    const rows = await request<{ data: Array<{ id: string; symbol: string; name: string }> }>(
      `https://api.coincap.io/v2/assets?search=${encodeURIComponent(query)}&limit=12`,
      `cc:search:${query.toLowerCase()}`,
      60_000,
    );
    return rows.data.map((coin) => ({ id: coin.id, symbol: coin.symbol.toUpperCase(), name: coin.name, type: 'crypto' }));
  },
  async quote(asset, _apiKey, forceFresh = false) {
    const row = await request<{ data: { priceUsd: string; changePercent24Hr: string } }>(
      `https://api.coincap.io/v2/assets/${encodeURIComponent(asset.id)}`,
      `cc:quote:${asset.id}`,
      60_000,
      forceFresh,
    );
    const price = Number(row.data.priceUsd);
    const changePercent = Number(row.data.changePercent24Hr);
    return { price, change: price * changePercent / 100, changePercent, timestamp: responseTimestamp(row) ?? Date.now(), delayed: '__delayed' in row };
  },
  async history(asset, range) {
    const interval = { '1H': 'm1', '1D': 'm5', '1W': 'h1', '1M': 'h6', '1Y': 'd1' }[range];
    const now = Date.now();
    const spans = { '1H': 1 / 24, '1D': 1, '1W': 7, '1M': 30, '1Y': 365 }[range];
    const rows = await request<{ data: Array<{ time: number; priceUsd: string }> }>(
      `https://api.coincap.io/v2/assets/${encodeURIComponent(asset.id)}/history?interval=${interval}&start=${now - spans * 86_400_000}&end=${now}`,
      `cc:history:${asset.id}:${range}`,
      range === '1H' || range === '1D' ? 60_000 : 86_400_000,
    );
    return rows.data.map((item) => ({ time: item.time, value: Number(item.priceUsd) }));
  },
};

const finnhub: DataProvider = {
  name: 'Finnhub',
  async search(query, apiKey) {
    if (!apiKey) throw new Error('Add a Finnhub API key in Settings to search stocks.');
    const rows = await request<{ result: Array<{ symbol: string; description: string; type: string }> }>(
      `https://finnhub.io/api/v1/search?q=${encodeURIComponent(query)}&token=${encodeURIComponent(apiKey)}`,
      `fh:search:${keyFingerprint(apiKey)}:${query.toLowerCase()}`,
      60_000,
    );
    return rows.result.filter((item) => item.type === 'Common Stock' || item.type === 'ETP').slice(0, 12)
      .map((item) => ({ id: item.symbol, symbol: item.symbol, name: item.description, type: 'stock' }));
  },
  async quote(asset, apiKey, forceFresh = false) {
    if (!apiKey) throw new Error('Add a Finnhub API key in Settings to view stock prices.');
    const row = await request<{ c: number; d: number; dp: number }>(
      `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(asset.symbol)}&token=${encodeURIComponent(apiKey)}`,
      `fh:quote:${keyFingerprint(apiKey)}:${asset.symbol}`,
      60_000,
      forceFresh,
    );
    if (!row.c) throw new Error(`No current quote found for ${asset.symbol}.`);
    return { price: row.c, change: row.d, changePercent: row.dp, timestamp: responseTimestamp(row) ?? Date.now(), delayed: '__delayed' in row };
  },
  async history(asset, range, apiKey) {
    if (!apiKey) throw new Error('Add a Finnhub API key in Settings to view stock charts.');
    const now = Math.floor(Date.now() / 1000);
    const spans = { '1H': 1 / 24, '1D': 1, '1W': 7, '1M': 30, '1Y': 365 }[range];
    const resolution = { '1H': '1', '1D': '5', '1W': '60', '1M': 'D', '1Y': 'W' }[range];
    const rows = await request<{ s: string; t?: number[]; c?: number[] }>(
      `https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(asset.symbol)}&resolution=${resolution}&from=${now - spans * 86_400}&to=${now}&token=${encodeURIComponent(apiKey)}`,
      `fh:history:${keyFingerprint(apiKey)}:${asset.symbol}:${range}`,
      range === '1H' || range === '1D' ? 60_000 : 86_400_000,
    );
    if (rows.s !== 'ok' || !rows.t || !rows.c) throw new Error(`No historical prices found for ${asset.symbol}.`);
    return rows.t.map((time, index) => ({ time: time * 1000, value: rows.c![index] }));
  },
};

const twelveData: DataProvider = {
  name: 'Twelve Data',
  async search(query, apiKey) {
    if (!apiKey) throw new Error('Add a Twelve Data API key in Settings to search stocks.');
    const rows = await request<{ data: Array<{ symbol: string; instrument_name: string; exchange: string }> }>(
      `https://api.twelvedata.com/symbol_search?symbol=${encodeURIComponent(query)}&apikey=${encodeURIComponent(apiKey)}`,
      `td:search:${keyFingerprint(apiKey)}:${query.toLowerCase()}`,
      60_000,
    );
    return rows.data.slice(0, 12).map((item) => ({ id: item.symbol, symbol: item.symbol, name: item.instrument_name, exchange: item.exchange, type: 'stock' }));
  },
  async quote(asset, apiKey, forceFresh = false) {
    if (!apiKey) throw new Error('Add a Twelve Data API key in Settings to view stock prices.');
    const row = await request<{ price?: string; close?: string; percent_change: string; change: string }>(
      `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(asset.symbol)}&apikey=${encodeURIComponent(apiKey)}`,
      `td:quote:${keyFingerprint(apiKey)}:${asset.symbol}`,
      60_000,
      forceFresh,
    );
    const price = Number(row.price ?? row.close);
    if (!Number.isFinite(price) || price <= 0) throw new Error(`No current quote found for ${asset.symbol}.`);
    return { price, change: Number(row.change), changePercent: Number(row.percent_change), timestamp: responseTimestamp(row) ?? Date.now(), delayed: '__delayed' in row };
  },
  async history(asset, range, apiKey) {
    if (!apiKey) throw new Error('Add a Twelve Data API key in Settings to view stock charts.');
    const interval = { '1H': '1min', '1D': '5min', '1W': '1h', '1M': '1day', '1Y': '1week' }[range];
    const rows = await request<{ values: Array<{ datetime: string; close: string }> }>(
      `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(asset.symbol)}&interval=${interval}&outputsize=${range === '1H' ? 100 : 500}&apikey=${encodeURIComponent(apiKey)}`,
      `td:history:${keyFingerprint(apiKey)}:${asset.symbol}:${range}`,
      range === '1H' || range === '1D' ? 60_000 : 86_400_000,
    );
    return rows.values.map((item) => ({ time: new Date(item.datetime).getTime(), value: Number(item.close) })).reverse();
  },
};

async function fallback<T>(providers: DataProvider[], run: (provider: DataProvider) => Promise<T>): Promise<T> {
  let error: unknown;
  for (const provider of providers) {
    try {
      return await run(provider);
    } catch (caught) {
      error = caught;
    }
  }
  throw error instanceof Error ? error : new Error('Market data is currently unavailable.');
}

export async function searchAssets(query: string, finnhubKey: string, twelveDataKey: string, stockProvider: 'finnhub' | 'twelveData' = 'finnhub'): Promise<Asset[]> {
  const stockProviders = stockProvider === 'finnhub' ? [finnhub, twelveData] : [twelveData, finnhub];
  const [crypto, stock] = await Promise.allSettled([
    fallback([coinGecko, coincap], (provider) => provider.search(query)),
    fallback(stockProviders, (provider) => provider.search(query, provider === finnhub ? finnhubKey : twelveDataKey)),
  ]);
  const results = [...(crypto.status === 'fulfilled' ? crypto.value : []), ...(stock.status === 'fulfilled' ? stock.value : [])];
  if (results.length) return results;
  const reason = stock.status === 'rejected' ? stock.reason : crypto.status === 'rejected' ? crypto.reason : null;
  throw reason instanceof Error ? reason : new Error('No matching assets found.');
}

async function getStockLogo(
  asset: Asset,
  finnhubKey: string,
  twelveDataKey: string,
  stockProvider: 'finnhub' | 'twelveData' = 'finnhub',
): Promise<string | undefined> {
  if (asset.type !== 'stock') return undefined;
  const providers = stockProvider === 'finnhub' ? [finnhub, twelveData] : [twelveData, finnhub];

  for (const provider of providers) {
    const apiKey = provider === finnhub ? finnhubKey : twelveDataKey;
    if (!apiKey) continue;

    try {
      let url: string | undefined;
      if (provider === finnhub) {
        const profile = await request<{ logo?: string }>(
          `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(asset.symbol)}&token=${encodeURIComponent(apiKey)}`,
          `fh:logo:${keyFingerprint(apiKey)}:${asset.symbol}`,
          86_400_000,
        );
        url = profile.logo;
      } else {
        const result = await request<{ url?: string }>(
          `https://api.twelvedata.com/logo?symbol=${encodeURIComponent(asset.symbol)}&apikey=${encodeURIComponent(apiKey)}`,
          `td:logo:${keyFingerprint(apiKey)}:${asset.symbol}`,
          86_400_000,
        );
        url = result.url;
      }
      if (url && URL.canParse(url) && new URL(url).protocol === 'https:') return url;
    } catch (error) {
      console.warn(`Could not load a logo for ${asset.symbol} from ${provider.name}.`, error);
    }
  }

  return undefined;
}

export async function getAssetLogos(
  assets: Asset[],
  finnhubKey: string,
  twelveDataKey: string,
  stockProvider: 'finnhub' | 'twelveData' = 'finnhub',
): Promise<Map<string, string>> {
  const logos = new Map<string, string>();
  const crypto = assets.filter((asset) => asset.type === 'crypto');

  if (crypto.length) {
    try {
      const ids = [...new Set(crypto.map((asset) => asset.id))];
      const rows = await request<Array<{ id: string; image?: string }>>(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids.join(','))}&order=market_cap_desc&per_page=${ids.length}&page=1&sparkline=false`,
        `cg:logos:${ids.sort().join(',')}`,
        86_400_000,
      );
      const assetsById = new Map(crypto.map((asset) => [asset.id, asset]));
      rows.forEach((row) => {
        const url = row.image;
        if (assetsById.has(row.id) && url && URL.canParse(url) && new URL(url).protocol === 'https:') {
          logos.set(`crypto:${row.id}`, url);
        }
      });
    } catch (error) {
      console.warn('Could not load cryptocurrency logos from CoinGecko.', error);
    }
  }

  const stocks = assets.filter((asset) => asset.type === 'stock');
  const stockLogos = await Promise.all(stocks.map(async (asset) => [
    `stock:${asset.id}`,
    await getStockLogo(asset, finnhubKey, twelveDataKey, stockProvider),
  ] as const));
  stockLogos.forEach(([key, url]) => {
    if (url) logos.set(key, url);
  });

  return logos;
}

export function getQuote(asset: Asset, finnhubKey: string, twelveDataKey: string, stockProvider: 'finnhub' | 'twelveData' = 'finnhub', forceFresh = false): Promise<Quote> {
  const providers = asset.type === 'crypto'
    ? [coinGecko, coincap]
    : stockProvider === 'finnhub' ? [finnhub, twelveData] : [twelveData, finnhub];
  return fallback(providers, async (provider) => {
    const apiKey = provider === finnhub ? finnhubKey : provider === twelveData ? twelveDataKey : undefined;
    const quote = await provider.quote(asset, apiKey, forceFresh);
    const candles = await provider.history(asset, '1D', apiKey);
    const oneHourAgo = quote.timestamp - 60 * 60 * 1000;
    const baseline = candles.reduce<{ time: number; value: number } | undefined>((latest, candle) =>
      candle.time <= oneHourAgo && (!latest || candle.time > latest.time) ? candle : latest, undefined);
    if (!baseline || baseline.value <= 0) {
      return { ...quote, changePeriod: '24h' };
    }
    return {
      ...quote,
      change: quote.price - baseline.value,
      changePercent: ((quote.price - baseline.value) / baseline.value) * 100,
      changePeriod: '1h',
    };
  });
}

export function getHistory(asset: Asset, range: '1H' | '1D' | '1W' | '1M' | '1Y', finnhubKey: string, twelveDataKey: string, stockProvider: 'finnhub' | 'twelveData' = 'finnhub'): Promise<Candle[]> {
  if (asset.type === 'crypto') return fallback([coinGecko, coincap], (provider) => provider.history(asset, range));
  const providers = stockProvider === 'finnhub' ? [finnhub, twelveData] : [twelveData, finnhub];
  return fallback(providers, (provider) => provider.history(asset, range, provider === finnhub ? finnhubKey : twelveDataKey));
}

export async function getBatchQuotes(assets: Asset[], finnhubKey: string, twelveDataKey: string, stockProvider: 'finnhub' | 'twelveData' = 'finnhub', forceFresh = false): Promise<Map<string, Quote>> {
  const result = new Map<string, Quote>();
  const crypto = assets.filter((asset) => asset.type === 'crypto');
  if (crypto.length) {
    try {
      const values = await coinGecko.quotes!(crypto, undefined, forceFresh);
      values.forEach((value, id) => result.set(`crypto:${id}`, value));
    } catch {
      await Promise.all(crypto.map(async (asset) => {
        try { result.set(`${asset.type}:${asset.id}`, await getQuote(asset, finnhubKey, twelveDataKey, stockProvider, forceFresh)); } catch (error) { console.warn(`Could not refresh ${asset.symbol}.`, error); }
      }));
    }
  }
  await Promise.all(assets.filter((asset) => asset.type === 'stock').map(async (asset) => {
    try { result.set(`${asset.type}:${asset.id}`, await getQuote(asset, finnhubKey, twelveDataKey, stockProvider, forceFresh)); } catch (error) { console.warn(`Could not refresh ${asset.symbol}.`, error); }
  }));
  return result;
}
