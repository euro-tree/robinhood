export type AssetType = 'stock' | 'crypto';

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  type: AssetType;
  exchange?: string;
}

export interface Quote {
  price: number;
  change: number;
  changePercent: number;
  timestamp: number;
  delayed?: boolean;
  changePeriod?: '1h' | '24h';
}

export interface Candle {
  time: number;
  value: number;
}

export interface Holding {
  asset: Asset;
  quantity: number;
  averageCost: number;
}

export interface Trade {
  id: string;
  asset: Asset;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  fee: number;
  total: number;
  timestamp: number;
}

export interface Account {
  schemaVersion: number;
  cash: number;
  startingBalance: number;
  holdings: Holding[];
  trades: Trade[];
  watchlist: Asset[];
  onboarded: boolean;
  commission: number;
  slippage: number;
}

export interface Preferences {
  finnhubKey: string;
  twelveDataKey: string;
  defaultBalance: number;
  theme: 'light' | 'dark' | 'system';
  stockProvider: 'finnhub' | 'twelveData';
  refreshInterval: 'live' | 'hourly';
}
