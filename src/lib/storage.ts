import type { Account, Preferences } from '../types';

const ACCOUNT_KEY = 'tradegame.account.v1';
const PREFERENCES_KEY = 'tradegame.preferences.v1';
export const ACCOUNT_SCHEMA_VERSION = 1;

export const defaultAccount = (balance = 10_000): Account => ({
  schemaVersion: ACCOUNT_SCHEMA_VERSION,
  cash: balance,
  startingBalance: balance,
  holdings: [],
  trades: [],
  watchlist: [],
  onboarded: false,
  commission: 0.001,
  slippage: 0.0005,
});

export const defaultPreferences = (): Preferences => ({
  finnhubKey: '',
  twelveDataKey: '',
  defaultBalance: 10_000,
  theme: 'system',
  stockProvider: 'finnhub',
  refreshInterval: 'live',
});

function read<T>(key: string, validate: (value: unknown) => value is T, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return validate(parsed) ? parsed : fallback;
  } catch (error) {
    console.warn(`TradeGame could not read ${key} from browser storage.`, error);
    return fallback;
  }
}

function write<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`TradeGame could not save ${key} to browser storage.`, error);
    return false;
  }
}

const isAccount = (value: unknown): value is Account =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as Account).cash === 'number' &&
  Array.isArray((value as Account).holdings) &&
  Array.isArray((value as Account).trades);

const isAsset = (value: unknown): value is Account['watchlist'][number] =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as Account['watchlist'][number]).id === 'string' &&
  typeof (value as Account['watchlist'][number]).symbol === 'string' &&
  typeof (value as Account['watchlist'][number]).name === 'string' &&
  ['crypto', 'stock'].includes((value as Account['watchlist'][number]).type);

const isPreferences = (value: unknown): value is Preferences =>
  !!value &&
  typeof value === 'object' &&
  typeof (value as Preferences).defaultBalance === 'number' &&
  typeof (value as Preferences).theme === 'string' &&
  ((value as Partial<Preferences>).refreshInterval === undefined ||
    ['live', 'hourly'].includes((value as Partial<Preferences>).refreshInterval ?? ''));

export const loadAccount = (): Account => {
  const saved = read('tradegame.account.v1', isAccount, defaultAccount());
  if (saved.schemaVersion > ACCOUNT_SCHEMA_VERSION) return defaultAccount();
  return {
    ...defaultAccount(saved.startingBalance ?? saved.cash ?? 10_000),
    ...saved,
    schemaVersion: ACCOUNT_SCHEMA_VERSION,
    startingBalance: saved.startingBalance ?? saved.cash,
    watchlist: saved.watchlist ?? [],
    commission: saved.commission ?? 0.001,
    slippage: saved.slippage ?? 0.0005,
    onboarded: saved.onboarded ?? saved.cash !== 10_000,
  };
};

export const saveAccount = (account: Account): boolean =>
  write(ACCOUNT_KEY, { ...account, schemaVersion: ACCOUNT_SCHEMA_VERSION });

export const loadPreferences = (): Preferences => ({
  ...defaultPreferences(),
  ...read(PREFERENCES_KEY, isPreferences, defaultPreferences()),
});

export const savePreferences = (preferences: Preferences): boolean =>
  write(PREFERENCES_KEY, preferences);

export function exportAccount(account: Account, preferences: Preferences): string {
  const { finnhubKey: _finnhubKey, twelveDataKey: _twelveDataKey, ...safePreferences } = preferences;
  return JSON.stringify({ app: 'TradeGame', schemaVersion: ACCOUNT_SCHEMA_VERSION, exportedAt: new Date().toISOString(), account, preferences: safePreferences }, null, 2);
}

export function importAccount(text: string): { account: Account; preferences?: Preferences } {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') throw new Error('This file is not a valid TradeGame backup.');
  const payload = parsed as { app?: unknown; schemaVersion?: unknown; account?: unknown; preferences?: unknown };
  if (payload.app !== 'TradeGame' || !isAccount(payload.account)) {
    throw new Error('This file does not contain a valid TradeGame account.');
  }
  if (payload.schemaVersion !== ACCOUNT_SCHEMA_VERSION || payload.account.schemaVersion !== ACCOUNT_SCHEMA_VERSION) {
    throw new Error('This backup version is not supported by this version of TradeGame.');
  }
  if (
    !Number.isFinite(payload.account.cash) ||
    payload.account.cash < 0 ||
    !Number.isFinite(payload.account.startingBalance) ||
    payload.account.startingBalance < 0 ||
    !Number.isFinite(payload.account.commission) ||
    payload.account.commission < 0 ||
    payload.account.commission > 0.1 ||
    !Number.isFinite(payload.account.slippage) ||
    payload.account.slippage < 0 ||
    payload.account.slippage > 0.1 ||
    payload.account.holdings.some((h) => !isAsset(h.asset) || !Number.isFinite(h.quantity) || h.quantity <= 0 || !Number.isFinite(h.averageCost) || h.averageCost < 0) ||
    (payload.account.watchlist ?? []).some((asset) => !isAsset(asset)) ||
    payload.account.trades.some((trade) =>
      !trade ||
      typeof trade.id !== 'string' ||
      !isAsset(trade.asset) ||
      !['buy', 'sell'].includes(trade.side) ||
      !Number.isFinite(trade.quantity) ||
      trade.quantity <= 0 ||
      !Number.isFinite(trade.price) ||
      trade.price <= 0 ||
      !Number.isFinite(trade.fee) ||
      trade.fee < 0 ||
      !Number.isFinite(trade.total) ||
      trade.total < 0 ||
      !Number.isFinite(trade.timestamp)
    )
  ) {
    throw new Error('The backup contains invalid balance or holding values.');
  }
  const preferences = isPreferences(payload.preferences) ? payload.preferences : undefined;
  return { account: payload.account, preferences };
}

interface CacheRecord<T = unknown> {
  key: string;
  value: T;
  timestamp: number;
}

let database: Promise<IDBDatabase> | undefined;
function openCache(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is unavailable'));
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('tradegame-cache', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('responses', { keyPath: 'key' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open market cache'));
    });
  }
  return database;
}

export async function readCache<T>(key: string): Promise<CacheRecord<T> | undefined> {
  const db = await openCache();
  return new Promise((resolve, reject) => {
    const request = db.transaction('responses', 'readonly').objectStore('responses').get(key);
    request.onsuccess = () => resolve(request.result as CacheRecord<T> | undefined);
    request.onerror = () => reject(request.error ?? new Error('Could not read market cache'));
  });
}

export async function writeCache(key: string, value: unknown): Promise<void> {
  const db = await openCache();
  return new Promise((resolve, reject) => {
    const request = db.transaction('responses', 'readwrite').objectStore('responses').put({ key, value, timestamp: Date.now() });
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Could not write market cache'));
  });
}
