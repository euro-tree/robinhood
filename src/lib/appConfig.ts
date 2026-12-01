import { BriefcaseBusiness, Clock3, Compass, Home, LayoutDashboard } from 'lucide-react';
import type { Asset } from '../types';

export type Page = 'home' | 'market' | 'portfolio' | 'activity' | 'settings';
export type Range = '1H' | '1D' | '1W' | '1M' | '1Y';
export const formatChartTime = (timestamp: number, range: Range) =>
  range === '1H' || range === '1D'
    ? new Date(timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const featured: Asset[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', type: 'crypto' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', type: 'crypto' },
  { id: 'solana', symbol: 'SOL', name: 'Solana', type: 'crypto' },
  { id: 'SPY', symbol: 'SPY', name: 'SPDR S&P 500 ETF', type: 'stock' },
  { id: 'AAPL', symbol: 'AAPL', name: 'Apple Inc.', type: 'stock' },
  { id: 'NVDA', symbol: 'NVDA', name: 'NVIDIA Corporation', type: 'stock' },
];

export const navItems: { id: Page; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Overview', icon: LayoutDashboard },
  { id: 'market', label: 'Markets', icon: Compass },
  { id: 'portfolio', label: 'Portfolio', icon: BriefcaseBusiness },
  { id: 'activity', label: 'Activity', icon: Clock3 },
];

export const assetKey = (asset: Asset) => `${asset.type}:${asset.id}`;
export const localDateKey = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
