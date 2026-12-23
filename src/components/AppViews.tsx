import { createContext, useContext, useState } from 'react';
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, Bitcoin,
  BriefcaseBusiness, Check, CircleHelp, Clock3, Coins, Compass, Download, Eye, EyeOff,
  FileUp, HelpCircle, Landmark, Layers, LineChart, Plus, RefreshCw, Search, ShieldCheck,
  Sparkles, Star, TrendingDown, TrendingUp, Wallet, X, Zap,
} from 'lucide-react';
import type { Account, Asset, Candle, Preferences, Quote, Trade } from '../types';
import { cents, currency, percent, quantityFormat, signedCurrency } from '../lib/money';
import { assetKey, featured, formatChartTime } from '../lib/appConfig';
import type { Page, Range } from '../lib/appConfig';

export const StockLogosContext = createContext<Record<string, string>>({});

const ALLOCATION_COLORS = ['#0075eb', '#7c3aed', '#00a86b', '#f59e0b', '#ec4899', '#06b6d4'];

function SplitMoney({ value, className = '' }: { value: number; className?: string }) {
  const formatted = currency(value);
  const dotIndex = formatted.lastIndexOf('.');
  if (dotIndex === -1) return <span className={`split-money ${className}`}>{formatted}</span>;
  return (
    <span className={`split-money ${className}`}>
      <span>{formatted.slice(0, dotIndex)}</span>
      <span className="split-decimals">{formatted.slice(dotIndex)}</span>
    </span>
  );
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function Onboarding({ balance, setBalance, onSubmit }: { balance: string; setBalance: (value: string) => void; onSubmit: () => void }) {
  const presets = [1000, 10000, 25000, 100000];
  return (
    <div className="onboarding-shade">
      <section className="onboarding-card">
        <div className="onboarding-hero-band" aria-hidden="true">
          <div className="onboarding-orb orb-1" />
          <div className="onboarding-orb orb-2" />
          <div className="onboarding-icon">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none">
              <path d="M4.5 17.5L10 11.5L14 14.8L19.5 6.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M14.5 6.5H19.5V11.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="onboarding-badge">PAPER TRADING</span>
        </div>
        <div className="onboarding-body">
          <span className="eyebrow">WELCOME TO TRADEGAME</span>
          <h1>Invest smarter,<br />risk nothing.</h1>
          <p>Trade real stocks, ETFs, and crypto with live market prices and virtual funds built for learning.</p>
          <label className="field-label" htmlFor="starting-balance">Choose your starting balance</label>
          <div className="input-with-prefix large-input">
            <span>$</span>
            <input id="starting-balance" type="number" min="100" max="1000000000" step="100" value={balance} onChange={(event) => setBalance(event.target.value)} />
          </div>
          <div className="preset-chips">
            {presets.map((amount) => (
              <button
                key={amount}
                type="button"
                className={Number(balance) === amount ? 'active' : ''}
                onClick={() => setBalance(String(amount))}
              >
                ${amount.toLocaleString('en-US')}
              </button>
            ))}
          </div>
          <button className="button button-primary full-button" onClick={onSubmit}>Launch portfolio <ArrowRight size={17} /></button>
          <div className="onboarding-safety"><ShieldCheck size={15} /> Virtual money · Real market data · Zero risk</div>
          <small>Simulation only, not financial advice.</small>
        </div>
      </section>
    </div>
  );
}

export function Dashboard({ account, quotes, portfolioValue, holdingsValue, totalReturn, totalReturnPercent, loading, quoteError, onOpen, onNavigate, onAdd }: {
  account: Account; quotes: Record<string, Quote>; portfolioValue: number; holdingsValue: number; totalReturn: number; totalReturnPercent: number;
  loading: boolean; quoteError: string; onOpen: (asset: Asset) => void; onNavigate: (page: Page) => void; onAdd: (asset: Asset) => void;
}) {
  const [popularFilter, setPopularFilter] = useState<'all' | 'crypto' | 'stock'>('all');
  const valueSeries = account.trades.slice(0, 12).reverse();
  const isUp = totalReturn >= 0;
  const investedPct = portfolioValue > 0 ? Math.min(100, Math.round((holdingsValue / portfolioValue) * 100)) : 0;
  const cashPct = Math.max(0, 100 - investedPct);
  const filteredPopular = featured.filter((asset) => popularFilter === 'all' || asset.type === popularFilter);

  const sparkPoints = valueSeries.length > 1
    ? valueSeries.map((trade, index) => {
      const x = index * (320 / (valueSeries.length - 1));
      const y = 50 - Math.min(40, Math.max(4, (trade.total / Math.max(account.startingBalance, 1)) * 38));
      return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ')
    : 'M0 44 C36 42 54 33 88 36 S140 20 176 28 S218 14 252 20 S288 8 320 10';

  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</span>
          <h1>{getGreeting()}</h1>
          <p>Your live simulation portfolio at a glance.</p>
        </div>
        <div className="welcome-actions">
          <button className="button button-secondary" onClick={() => onNavigate('portfolio')}><BriefcaseBusiness size={16} /> Portfolio</button>
          <button className="button button-primary" onClick={() => onNavigate('market')}><Plus size={17} /> New trade</button>
        </div>
      </div>

      <section className="hero-bento">
        <div className="hero-wealth-card">
          <div className="hero-mesh" aria-hidden="true" />
          <div className="hero-card-top">
            <div>
              <span className="hero-label">Total balance · USD</span>
              {loading ? <div className="skeleton hero-skeleton" /> : <div className="hero-value"><SplitMoney value={portfolioValue} /></div>}
              <div className={`hero-return-pill ${isUp ? 'pill-up' : 'pill-down'}`}>
                {isUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                <strong>{signedCurrency(totalReturn)}</strong>
                <span>({percent(totalReturnPercent)})</span>
              </div>
            </div>
            <div className="hero-live-badge"><span className="status-dot" /> Live SIM</div>
          </div>

          <div className={`hero-sparkline ${isUp ? 'spark-up' : 'spark-down'}`} aria-hidden="true">
            <svg viewBox="0 0 320 60" preserveAspectRatio="none">
              <defs>
                <linearGradient id="heroSparkGrad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={`${sparkPoints} L320,60 L0,60 Z`} fill="url(#heroSparkGrad)" />
              <path d={sparkPoints} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>

          <div className="quick-actions-row">
            <button className="quick-circle-btn" onClick={() => onNavigate('market')}>
              <span className="circle-icon circle-accent"><Plus size={19} /></span>
              <span>Trade</span>
            </button>
            <button className="quick-circle-btn" onClick={() => onNavigate('market')}>
              <span className="circle-icon"><Compass size={18} /></span>
              <span>Markets</span>
            </button>
            <button className="quick-circle-btn" onClick={() => onNavigate('portfolio')}>
              <span className="circle-icon"><BarChart3 size={18} /></span>
              <span>Holdings</span>
            </button>
            <button className="quick-circle-btn" onClick={() => onNavigate('activity')}>
              <span className="circle-icon"><Activity size={18} /></span>
              <span>Activity</span>
            </button>
          </div>
        </div>

        <div className="account-split-card">
          <div className="virtual-card-header">
            <div className="virtual-card-brand">
              <span className="v-chip" aria-hidden="true" />
              <span>TradeGame Card</span>
            </div>
            <span className="v-digits">•••• 4242</span>
          </div>

          <div className="split-metrics">
            <div className="split-metric-box">
              <div className="split-metric-head">
                <span className="metric-icon-chip chip-blue"><Coins size={15} /></span>
                <span>Buying power</span>
              </div>
              {loading ? <div className="skeleton skeleton-number" /> : <strong className="metric-amount"><SplitMoney value={account.cash} /></strong>}
              <small>{cashPct}% liquid cash</small>
            </div>
            <div className="split-metric-box">
              <div className="split-metric-head">
                <span className="metric-icon-chip chip-violet"><Layers size={15} /></span>
                <span>Invested</span>
              </div>
              {loading ? <div className="skeleton skeleton-number" /> : <strong className="metric-amount"><SplitMoney value={holdingsValue} /></strong>}
              <small>{account.holdings.length} {account.holdings.length === 1 ? 'position' : 'positions'}</small>
            </div>
          </div>

          <div className="ratio-bar-wrap">
            <div className="ratio-bar-labels">
              <span>Portfolio split</span>
              <span>{cashPct}% Cash · {investedPct}% Invested</span>
            </div>
            <div className="ratio-bar">
              <span className="ratio-cash" style={{ width: `${cashPct}%` }} />
              <span className="ratio-invested" style={{ width: `${investedPct}%` }} />
            </div>
          </div>

          <button className="account-card-link" onClick={() => onNavigate('portfolio')}>
            <span>Inspect portfolio allocation</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <section className="ticker-strip" aria-label="Featured live tickers">
        {featured.map((asset) => {
          const quote = quotes[assetKey(asset)];
          const positive = (quote?.changePercent ?? 0) >= 0;
          return (
            <button key={assetKey(asset)} className="ticker-chip" onClick={() => onOpen(asset)}>
              <AssetAvatar asset={asset} size="small" />
              <div className="ticker-chip-meta">
                <strong>{asset.symbol}</strong>
                <span>{quote ? currency(quote.price) : '—'}</span>
              </div>
              {quote ? (
                <span className={`delta-pill ${positive ? 'pill-up' : 'pill-down'}`}>
                  {positive ? '▲' : '▼'} {Math.abs(quote.changePercent).toFixed(2)}%
                </span>
              ) : (
                <span className="skeleton skeleton-chip" />
              )}
            </button>
          );
        })}
      </section>

      {quoteError && <div className="inline-notice"><CircleHelp size={16} />{quoteError}<span className="delayed-badge">Delayed</span></div>}

      <div className="content-grid dashboard-grid">
        <section className="panel watchlist-panel">
          <div className="panel-header">
            <div>
              <h2>Your watchlist</h2>
              <p>Assets you're tracking closely.</p>
            </div>
            <button className="pill-link-btn" onClick={() => onNavigate('market')}>Explore <ArrowRight size={14} /></button>
          </div>
          {account.watchlist.length === 0 ? (
            <div className="empty-watchlist">
              <div className="empty-icon"><Star size={20} /></div>
              <strong>Build your watchlist</strong>
              <span>Pin stocks or crypto to track prices in real time.</span>
              <button className="button button-secondary" onClick={() => onNavigate('market')}><Plus size={15} /> Browse markets</button>
            </div>
          ) : (
            <div className="asset-list">
              {account.watchlist.map((asset) => (
                <AssetRow key={assetKey(asset)} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched />
              ))}
            </div>
          )}
        </section>

        <section className="panel movers-panel">
          <div className="panel-header panel-header-wrap">
            <div>
              <h2>Popular markets</h2>
              <p>Tap any asset to view chart & trade.</p>
            </div>
            <div className="mini-segment">
              {(['all', 'crypto', 'stock'] as const).map((tab) => (
                <button key={tab} className={popularFilter === tab ? 'active' : ''} onClick={() => setPopularFilter(tab)}>
                  {tab === 'all' ? 'All' : tab === 'crypto' ? 'Crypto' : 'Stocks'}
                </button>
              ))}
            </div>
          </div>
          <div className="asset-list">
            {filteredPopular.map((asset) => (
              <AssetRow
                key={asset.id}
                asset={asset}
                quote={quotes[assetKey(asset)]}
                onOpen={() => onOpen(asset)}
                onAdd={() => onAdd(asset)}
                isWatched={account.watchlist.some((item) => assetKey(item) === assetKey(asset))}
              />
            ))}
          </div>
        </section>
      </div>

      <div className="disclaimer-banner">
        <div className="disclaimer-icon"><Zap size={17} /></div>
        <div>
          <strong>Practice like a pro, zero downside</strong>
          <p>All orders use virtual funds with simulated slippage & fees. Market prices come from public providers.</p>
        </div>
        <span className="disclaimer-tag">SIMULATION</span>
      </div>
    </>
  );
}

export function AssetAvatar({ asset, size = 'normal' }: { asset: Asset; size?: 'small' | 'normal' | 'large' }) {
  const logos = useContext(StockLogosContext);
  const colors: Record<string, string> = { BTC: 'orange', ETH: 'purple', SOL: 'indigo', SPY: 'blue', QQQ: 'blue', AAPL: 'slate', NVDA: 'green' };
  const color = colors[asset.symbol] ?? (asset.type === 'crypto' ? 'purple' : 'blue');
  const logo = logos[assetKey(asset)];
  const [failedLogo, setFailedLogo] = useState<string>();
  const showLogo = logo && failedLogo !== logo;
  const sizeClass = size === 'large' ? 'avatar-large' : size === 'small' ? 'avatar-small' : '';
  return (
    <div className={`asset-avatar ${sizeClass} avatar-${color}`}>
      {showLogo
        ? <img src={logo} alt="" loading="lazy" onError={() => setFailedLogo(logo)} />
        : asset.symbol === 'BTC' ? <Bitcoin size={size === 'large' ? 24 : size === 'small' ? 14 : 18} /> : asset.symbol.slice(0, size === 'small' ? 1 : 2)}
    </div>
  );
}

export function AssetRow({ asset, quote, onOpen, onAdd, isWatched }: { asset: Asset; quote?: Quote; onOpen: () => void; onAdd: () => void; isWatched: boolean }) {
  const positive = (quote?.changePercent ?? 0) >= 0;
  return (
    <div className="asset-row" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(); } }}>
      <div className="asset-main">
        <AssetAvatar asset={asset} />
        <span className="asset-names">
          <strong>{asset.name}</strong>
          <small>{asset.symbol}<i />{asset.type === 'crypto' ? 'Crypto' : asset.exchange ?? 'Stock'}</small>
        </span>
      </div>
      <div className="asset-quote">
        {quote ? (
          <>
            <strong>{currency(quote.price)}</strong>
            <span className={`row-delta ${positive ? 'positive' : 'negative'}`}>
              {positive ? '▲' : '▼'} {percent(Math.abs(quote.changePercent)).replace('+', '')}
              <small className="change-period">{quote.changePeriod === '1h' ? '1h' : '24h'}</small>
              {quote.delayed && <i className="delayed-badge">Delayed</i>}
            </span>
          </>
        ) : (
          <>
            <div className="skeleton skeleton-price" />
            <div className="skeleton skeleton-percent" />
          </>
        )}
      </div>
      <button
        className={`row-action ${isWatched ? 'watched' : ''}`}
        aria-label={isWatched ? 'Remove from watchlist' : 'Add to watchlist'}
        onClick={(event) => { event.stopPropagation(); onAdd(); }}
      >
        {isWatched ? <Check size={15} /> : <Plus size={16} />}
      </button>
    </div>
  );
}

export function MarketPage({ query, setQuery, results, searching, refreshing, error, quoteError, quotes, onOpen, onAdd, onRefresh, watchlist }: {
  query: string; setQuery: (value: string) => void; results: Asset[]; searching: boolean; refreshing: boolean; error: string; quoteError: string; quotes: Record<string, Quote>;
  onOpen: (asset: Asset) => void; onAdd: (asset: Asset) => void; onRefresh: () => void; watchlist: Asset[];
}) {
  const [marketFilter, setMarketFilter] = useState<'all' | 'crypto' | 'stocks'>('all');
  const matchingFeatured = featured.filter((asset) => marketFilter === 'all' || asset.type === (marketFilter === 'stocks' ? 'stock' : marketFilter));
  const displayedResults = results.filter((asset) => marketFilter === 'all' || asset.type === (marketFilter === 'stocks' ? 'stock' : marketFilter)).slice(0, 8);
  return (
    <>
      <div className="page-heading market-heading">
        <div>
          <span className="eyebrow">DISCOVER</span>
          <h1>Markets</h1>
          <p>Search stocks, ETFs, and crypto with live pricing.</p>
        </div>
        <div className="market-heading-actions">
          <div className="live-tag"><span className="status-dot" /> Live market data</div>
          <button className="button button-secondary refresh-button" disabled={refreshing} onClick={onRefresh}>
            {refreshing ? <span className="spinner" /> : <RefreshCw size={14} />}
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="market-search">
        <Search size={19} />
        <input
          id="market-search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search Apple, Bitcoin, SPY, NVDA..."
          aria-label="Search assets"
        />
        {query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={17} /></button>}
        <span className="search-shortcut">⌘ K</span>
      </div>

      <div className="filter-tabs market-tabs">
        {(['all', 'crypto', 'stocks'] as const).map((item) => (
          <button key={item} className={marketFilter === item ? 'selected' : ''} onClick={() => setMarketFilter(item)}>
            {item === 'all' ? 'All assets' : item === 'crypto' ? 'Crypto' : 'Stocks & ETFs'}
          </button>
        ))}
      </div>

      {searching && <div className="inline-notice"><span className="spinner" /> Searching market data...</div>}
      {error && !searching && (
        <div className="inline-notice error-notice">
          <CircleHelp size={16} />{error}
          <a href="#settings" onClick={(event) => { event.preventDefault(); window.dispatchEvent(new CustomEvent('tradegame-settings')); }}>Open Settings</a>
        </div>
      )}
      {quoteError && !error && !searching && (
        <div className="inline-notice"><CircleHelp size={16} />{quoteError}<span className="delayed-badge">Delayed</span></div>
      )}

      {displayedResults.length > 0 ? (
        <section className="panel market-results">
          <div className="panel-header">
            <div><h2>Search results</h2><p>{displayedResults.length} matching assets</p></div>
          </div>
          <div className="asset-list">
            {displayedResults.map((asset) => (
              <AssetRow key={assetKey(asset)} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched={watchlist.some((item) => assetKey(item) === assetKey(asset))} />
            ))}
          </div>
        </section>
      ) : !query ? (
        <div className="market-columns">
          <section className="panel market-featured">
            <div className="panel-header">
              <div><h2>Trending today</h2><p>Popular crypto, ETFs, and equities.</p></div>
              <span className="panel-count">{matchingFeatured.length} ASSETS</span>
            </div>
            <div className="asset-list">
              {matchingFeatured.map((asset) => (
                <AssetRow key={assetKey(asset)} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched={watchlist.some((item) => assetKey(item) === assetKey(asset))} />
              ))}
            </div>
          </section>
          <aside className="market-side-card">
            <div className="side-card-aurora" aria-hidden="true" />
            <div className="market-card-icon"><Sparkles size={19} /></div>
            <span className="eyebrow">GLOBAL ACCESS</span>
            <h3>Stocks, ETFs,<br />and crypto.</h3>
            <p>Search by ticker or company name. Connect a free Finnhub or Twelve Data key in Settings to unlock live equities.</p>
            <div className="market-card-tags"><span>BTC</span><span>ETH</span><span>SPY</span><span>NVDA</span><span>AAPL</span></div>
            <button className="market-side-cta" onClick={() => window.dispatchEvent(new CustomEvent('tradegame-settings'))}>
              Configure data keys <ArrowRight size={14} />
            </button>
          </aside>
        </div>
      ) : !searching && !error && (
        <div className="empty-state">
          <div className="empty-icon"><Search size={22} /></div>
          <h3>No matching assets</h3>
          <p>Try a different ticker symbol or company name.</p>
        </div>
      )}

      <div className="api-footnote"><ShieldCheck size={15} /> Market data via CoinGecko, Finnhub, or Twelve Data. <span>Simulation only, not financial advice.</span></div>
    </>
  );
}

export function PriceChart({ data, range, onRange, loading, positive }: { data: Candle[]; range: Range; onRange: (range: Range) => void; loading: boolean; positive: boolean }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const width = 760;
  const height = 240;
  const values = data.map((item) => item.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || max * 0.01 || 1;
  const points = data.map((item, index) => ({
    x: data.length === 1 ? width / 2 : (index / (data.length - 1)) * width,
    y: height - ((item.value - min) / spread) * (height - 32) - 16,
  }));
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
  const hovered = hoverIndex !== null ? data[hoverIndex] : data[data.length - 1];
  return (
    <div className="chart-wrap">
      <div className="chart-toolbar">
        <div className="chart-value-date">
          {hovered ? (
            <>
              <strong>{currency(hovered.value)}</strong>
              <span>{new Date(hovered.time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: range === '1H' || range === '1D' ? 'numeric' : undefined, minute: range === '1H' || range === '1D' ? '2-digit' : undefined })}</span>
            </>
          ) : <span>Price history</span>}
        </div>
        <div className="range-picker" role="tablist" aria-label="Chart timeframe">
          {(['1H', '1D', '1W', '1M', '1Y'] as const).map((item) => (
            <button key={item} role="tab" aria-selected={range === item} className={range === item ? 'active' : ''} onClick={() => onRange(item)}>{item}</button>
          ))}
        </div>
      </div>

      {loading && !data.length ? (
        <div className="chart-skeleton">
          <div className="skeleton chart-shimmer" />
          <div className="chart-loading-label"><span className="spinner" /> Loading price history</div>
        </div>
      ) : data.length ? (
        <div className={`chart-canvas ${positive ? 'chart-up' : 'chart-down'}`} onMouseLeave={() => setHoverIndex(null)}>
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${range} price chart`}>
            <defs>
              <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".22" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[.25, .5, .75].map((line) => <line key={line} x1="0" x2={width} y1={height * line} y2={height * line} className="chart-gridline" />)}
            <path d={`${path} L${width},${height} L0,${height} Z`} fill="url(#chartFill)" stroke="none" />
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {hoverIndex !== null && points[hoverIndex] && (
              <>
                <line x1={points[hoverIndex].x} x2={points[hoverIndex].x} y1="0" y2={height} className="chart-crosshair" />
                <circle cx={points[hoverIndex].x} cy={points[hoverIndex].y} r="7" className="chart-point-halo" />
                <circle cx={points[hoverIndex].x} cy={points[hoverIndex].y} r="4" className="chart-point" />
              </>
            )}
            {points.map((point, index) => (
              <rect key={index} x={point.x - width / Math.max(points.length, 1) / 2} y="0" width={width / Math.max(points.length, 1)} height={height} fill="transparent" onMouseEnter={() => setHoverIndex(index)} />
            ))}
          </svg>
          <div className="chart-axis">
            <span>{data[0] && formatChartTime(data[0].time, range)}</span>
            <span>{data[Math.floor(data.length / 2)] && formatChartTime(data[Math.floor(data.length / 2)].time, range)}</span>
            <span>{data[data.length - 1] && formatChartTime(data[data.length - 1].time, range)}</span>
          </div>
        </div>
      ) : (
        <div className="chart-empty"><LineChart size={26} /><span>Chart data is temporarily unavailable.</span></div>
      )}
    </div>
  );
}

export function AssetDetail({ asset, quote, history, range, setRange, loading, error, isWatched, onBack, onToggleWatch, onTradeSide, onQuantity, onSubmit, reviewingOrder, onReviewOrder, onCancelReview, tradeSide, quantity, owned, cash, maxBuyQuantity, estimatedTotal, fee, executionPrice, tradeProblem, tradeMessage, commission, onSettings }: {
  asset: Asset; quote: Quote | null; history: Candle[]; range: Range; setRange: (range: Range) => void; loading: boolean; error: string; isWatched: boolean; onBack: () => void;
  onToggleWatch: () => void; onTradeSide: (side: 'buy' | 'sell') => void; onQuantity: (quantity: string) => void; onSubmit: () => void; reviewingOrder: boolean;
  onReviewOrder: () => void; onCancelReview: () => void; tradeSide: 'buy' | 'sell';
  quantity: string; owned: number; cash: number; maxBuyQuantity: number; estimatedTotal: number; fee: number; executionPrice: number; tradeProblem: string; tradeMessage: string; commission: number; onSettings: () => void;
}) {
  const positive = (quote?.changePercent ?? 0) >= 0;
  const gross = cents((Number(quantity) || 0) * executionPrice);
  return (
    <>
      <button className="back-button" onClick={onBack}><ArrowLeft size={15} /> Back to markets</button>
      <div className="detail-layout">
        <div className="detail-main">
          <section className="panel asset-overview-card">
            <div className="asset-overview-title">
              <AssetAvatar asset={asset} size="large" />
              <div>
                <div className="asset-title-line">
                  <h1>{asset.name}</h1>
                  <span className={`asset-type-pill ${asset.type}`}>{asset.type === 'crypto' ? 'Crypto' : 'Stock'}</span>
                </div>
                <span className="asset-ticker">{asset.symbol}{asset.exchange && ` · ${asset.exchange}`}</span>
              </div>
              <button className={`watch-button ${isWatched ? 'in-watchlist' : ''}`} onClick={onToggleWatch}>
                {isWatched ? <Check size={15} /> : <Star size={15} />}
                {isWatched ? 'Watching' : 'Watch'}
              </button>
            </div>
            {quote ? (
              <div className="asset-current-price">
                <strong><SplitMoney value={quote.price} /></strong>
                <span className={`delta-pill delta-pill-lg ${positive ? 'pill-up' : 'pill-down'}`}>
                  {positive ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                  {signedCurrency(quote.change)} ({percent(quote.changePercent)})
                </span>
                <small className="price-period-label">{quote.changePeriod === '1h' ? 'last hour' : 'past 24h'}</small>
                {quote.delayed && <span className="delayed-badge">Delayed</span>}
              </div>
            ) : (
              <>
                <div className="skeleton detail-price-skeleton" />
                <div className="skeleton detail-change-skeleton" />
              </>
            )}
            {error && (
              <div className="inline-notice error-notice detail-error">
                <CircleHelp size={15} />{error}
                {asset.type === 'stock' && <button className="text-button" onClick={onSettings}>Add API key</button>}
              </div>
            )}
          </section>

          <section className="panel detail-chart-panel">
            <PriceChart data={history} range={range} onRange={setRange} loading={loading} positive={positive} />
            <div className="chart-provider-note">
              <span className="status-dot" /> Live chart · {asset.type === 'crypto' ? 'CoinGecko' : 'Stock market feed'}
              {quote?.delayed && <span className="delayed-badge">Delayed data</span>}
            </div>
          </section>

          <section className="panel about-panel">
            <div className="panel-header">
              <div><h2>Snapshot</h2><p>Key asset details</p></div>
            </div>
            <div className="about-grid">
              <div className="about-stat"><span>Ticker</span><strong>{asset.symbol}</strong></div>
              <div className="about-stat"><span>Class</span><strong>{asset.type === 'crypto' ? 'Cryptocurrency' : 'Stock / ETF'}</strong></div>
              <div className="about-stat"><span>Status</span><strong className={asset.type === 'crypto' ? 'market-open' : 'market-closed'}><i />{asset.type === 'crypto' ? 'Open 24/7' : 'Market hours'}</strong></div>
              <div className="about-stat"><span>Your position</span><strong>{quantityFormat(owned)} {asset.symbol}</strong></div>
            </div>
          </section>
        </div>

        <aside className="panel trade-panel">
          <div className="trade-panel-head">
            <div>
              <span className="eyebrow">ORDER TICKET</span>
              <h2>Trade {asset.symbol}</h2>
            </div>
            <span className="sim-tag">VIRTUAL</span>
          </div>
          <div className="trade-switch">
            <button className={tradeSide === 'buy' ? 'buy-active' : ''} onClick={() => onTradeSide('buy')}>Buy</button>
            <button className={tradeSide === 'sell' ? 'sell-active' : ''} onClick={() => onTradeSide('sell')}>Sell</button>
          </div>
          <div className="trade-field-label">
            <label htmlFor="order-quantity">Quantity</label>
            <span>Fractional supported</span>
          </div>
          <div className="quantity-input">
            <input id="order-quantity" type="number" min="0" step="any" placeholder="0.00" value={quantity} onChange={(event) => onQuantity(event.target.value)} />
            <span className="unit-pill">{asset.symbol}</span>
          </div>
          <div className="quick-amounts">
            <button onClick={() => onQuantity('0.1')}>0.1</button>
            <button onClick={() => onQuantity('0.5')}>0.5</button>
            <button onClick={() => onQuantity('1')}>1</button>
            <button onClick={() => onQuantity(String(Math.floor((tradeSide === 'buy' ? maxBuyQuantity : owned) * 100_000_000) / 100_000_000))}>{tradeSide === 'buy' ? 'Max $' : 'Max'}</button>
          </div>
          <div className="trade-separator" />
          <div className="order-info-row"><span>Market price</span><strong>{quote ? currency(quote.price) : '—'}</strong></div>
          {quantity && Number(quantity) > 0 && (
            <>
              <div className="order-info-row"><span>Est. {tradeSide === 'buy' ? 'cost' : 'proceeds'}</span><strong>{currency(gross)}</strong></div>
              <div className="order-info-row"><span>Sim. fee ({(commission * 100).toFixed(2)}%)</span><strong>{currency(fee)}</strong></div>
            </>
          )}
          <div className="order-total">
            <span>{tradeSide === 'buy' ? 'Estimated total' : 'Estimated proceeds'}</span>
            <strong>{quantity && Number(quantity) > 0 ? currency(estimatedTotal) : '—'}</strong>
          </div>
          {tradeSide === 'buy' && <div className="buying-power-line"><span>Buying power</span><strong>{currency(cash)}</strong></div>}
          {reviewingOrder && (
            <div className="order-review">
              <strong>Confirm {tradeSide} order</strong>
              <span>{quantityFormat(Number(quantity))} {asset.symbol} @ est. {currency(executionPrice)}</span>
              <span>Total with fees: <b>{currency(estimatedTotal)}</b></span>
            </div>
          )}
          {tradeProblem && quantity && <div className="order-problem"><CircleHelp size={14} />{tradeProblem}</div>}
          {tradeMessage && <div className="trade-success"><Check size={15} />{tradeMessage}</div>}
          {reviewingOrder && <button className="text-button cancel-review" onClick={onCancelReview}>Edit order</button>}
          <button
            className={`button trade-submit ${tradeSide === 'sell' ? 'sell-submit' : 'button-primary'}`}
            disabled={!quantity || !!tradeProblem || !quote?.price}
            onClick={reviewingOrder ? onSubmit : onReviewOrder}
          >
            {reviewingOrder ? `Confirm ${tradeSide} · ${currency(estimatedTotal)}` : `Review ${tradeSide} order`}
            <ArrowRight size={16} />
          </button>
          <p className="trade-disclaimer">Simulated order · Includes {(commission * 100).toFixed(2)}% fee & estimated slippage.</p>
          {asset.type === 'stock' && <div className="market-hours-note"><Clock3 size={14} />Stock orders are simulations; market hours may affect prices.</div>}
        </aside>
      </div>
    </>
  );
}

export function PortfolioPage({ holdings, quotes, cash, totalValue, refreshInterval, refreshing, onRefresh, onOpen }: {
  holdings: Account['holdings']; quotes: Record<string, Quote>; cash: number; totalValue: number; refreshInterval: Preferences['refreshInterval']; refreshing: boolean; onRefresh: () => void; onOpen: (asset: Asset) => void;
}) {
  const totalCost = cents(holdings.reduce((sum, holding) => sum + holding.quantity * holding.averageCost, 0));
  const marketHoldingsValue = cents(holdings.reduce((sum, holding) => sum + holding.quantity * (quotes[assetKey(holding.asset)]?.price ?? holding.averageCost), 0));
  const totalUnrealized = cents(marketHoldingsValue - totalCost);
  const totalUnrealizedPct = totalCost > 0 ? (totalUnrealized / totalCost) * 100 : 0;
  const updatedAt = holdings.reduce((latest, holding) => Math.max(latest, quotes[assetKey(holding.asset)]?.timestamp ?? 0), 0);

  const segments = [
    ...holdings.map((holding, idx) => {
      const value = cents((quotes[assetKey(holding.asset)]?.price ?? holding.averageCost) * holding.quantity);
      return { key: assetKey(holding.asset), label: holding.asset.symbol, value, color: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length] };
    }),
    ...(cash > 0 ? [{ key: 'cash', label: 'Cash', value: cash, color: '#94a3b8' }] : []),
  ];

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">WEALTH OVERVIEW</span>
          <h1>Portfolio</h1>
          <p>Allocation and live performance across your holdings.</p>
        </div>
        <button className="button button-secondary refresh-button" disabled={refreshing || holdings.length === 0} onClick={onRefresh}>
          {refreshing ? <span className="spinner" /> : <RefreshCw size={14} />}
          {refreshing ? 'Refreshing' : 'Refresh prices'}
        </button>
      </div>

      <section className="hero-portfolio-card">
        <div className="portfolio-hero-top">
          <div>
            <span className="hero-label">Net portfolio value</span>
            <div className="hero-value"><SplitMoney value={totalValue} /></div>
            {holdings.length > 0 && (
              <div className={`hero-return-pill ${totalUnrealized >= 0 ? 'pill-up' : 'pill-down'}`}>
                {totalUnrealized >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                <strong>{signedCurrency(totalUnrealized)}</strong>
                <span>({percent(totalUnrealizedPct)}) unrealized</span>
              </div>
            )}
          </div>
          {holdings.length > 0 && (
            <div className="portfolio-price-status">
              {updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'Waiting for prices'} · {refreshInterval === 'live' ? '60s polling' : 'Hourly'}
            </div>
          )}
        </div>

        <div className="allocation-bar" aria-label="Portfolio allocation">
          {segments.map((seg) => {
            const width = totalValue > 0 ? (seg.value / totalValue) * 100 : 0;
            if (width <= 0) return null;
            return <span key={seg.key} style={{ width: `${width}%`, background: seg.color }} title={`${seg.label}: ${width.toFixed(1)}%`} />;
          })}
        </div>

        <div className="allocation-legend">
          {segments.slice(0, 6).map((seg) => {
            const pct = totalValue > 0 ? (seg.value / totalValue) * 100 : 0;
            return (
              <span key={seg.key} className="legend-item">
                <i style={{ background: seg.color }} />
                <strong>{seg.label}</strong>
                <span>{pct.toFixed(1)}%</span>
              </span>
            );
          })}
        </div>
      </section>

      <div className="portfolio-stats">
        <div>
          <span className="stat-label"><Coins size={14} /> Cash balance</span>
          <strong>{currency(cash)}</strong>
          <small>Ready to deploy</small>
        </div>
        <div>
          <span className="stat-label"><Layers size={14} /> Cost basis</span>
          <strong>{currency(totalCost)}</strong>
          <small>Total invested</small>
        </div>
        <div>
          <span className="stat-label"><BriefcaseBusiness size={14} /> Active positions</span>
          <strong>{holdings.length}</strong>
          <small>Distinct assets</small>
        </div>
      </div>

      <section className="panel positions-panel">
        <div className="panel-header">
          <div><h2>Your positions</h2><p>Click any holding to view its chart or trade.</p></div>
          <span className="panel-count">{holdings.length} {holdings.length === 1 ? 'POSITION' : 'POSITIONS'}</span>
        </div>
        {holdings.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Asset</th><th>Quantity</th><th>Avg. cost</th><th>Price</th><th>Market value</th><th>Unrealized P&L</th></tr>
              </thead>
              <tbody>
                {holdings.map((holding) => {
                  const quote = quotes[assetKey(holding.asset)];
                  const current = quote?.price ?? holding.averageCost;
                  const value = cents(current * holding.quantity);
                  const pnl = cents(value - holding.averageCost * holding.quantity);
                  const pnlPercent = holding.averageCost ? (current / holding.averageCost) * 100 - 100 : 0;
                  return (
                    <tr key={assetKey(holding.asset)} onClick={() => onOpen(holding.asset)}>
                      <td>
                        <span className="table-asset">
                          <AssetAvatar asset={holding.asset} />
                          <span><strong>{holding.asset.name}</strong><small>{holding.asset.symbol}</small></span>
                        </span>
                      </td>
                      <td className="tabular">{quantityFormat(holding.quantity)}</td>
                      <td className="tabular">{currency(holding.averageCost)}</td>
                      <td className="tabular">{quote ? <>{currency(current)}{quote.delayed && <i className="delayed-badge">Delayed</i>}</> : <span className="price-unavailable">Unavailable</span>}</td>
                      <td className="tabular"><strong>{currency(value)}</strong></td>
                      <td>
                        <span className={`delta-pill ${pnl >= 0 ? 'pill-up' : 'pill-down'}`}>
                          {signedCurrency(pnl)} ({percent(pnlPercent)})
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon"><BriefcaseBusiness size={22} /></div>
            <h3>Your portfolio is a blank canvas</h3>
            <p>Place your first virtual trade to start tracking positions.</p>
            <button className="button button-primary" onClick={() => window.dispatchEvent(new CustomEvent('tradegame-market'))}>
              <Compass size={16} /> Explore markets
            </button>
          </div>
        )}
      </section>
      <div className="portfolio-note"><ShieldCheck size={15} /> Simulated portfolio. No real money or trades are placed.</div>
    </>
  );
}

export function ActivityPage({ trades, allTrades, filter, setFilter, historyAsset, setHistoryAsset, historyDate, setHistoryDate }: {
  trades: Trade[]; allTrades: Trade[]; filter: 'all' | 'buy' | 'sell'; setFilter: (filter: 'all' | 'buy' | 'sell') => void;
  historyAsset: string; setHistoryAsset: (asset: string) => void; historyDate: string; setHistoryDate: (date: string) => void;
}) {
  const tradeAssets = [...new Map(allTrades.map((trade) => [assetKey(trade.asset), trade.asset])).values()];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">TRANSACTION FEED</span>
          <h1>Activity</h1>
          <p>Every simulated buy and sell recorded neatly.</p>
        </div>
        <div className="activity-count">
          <strong>{allTrades.length}</strong>
          <span>{allTrades.length === 1 ? 'order' : 'orders'}</span>
        </div>
      </div>

      <section className="panel activity-panel">
        <div className="activity-toolbar">
          <div className="filter-tabs">
            {(['all', 'buy', 'sell'] as const).map((item) => (
              <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>
                {item === 'all' ? 'All activity' : item === 'buy' ? 'Buys' : 'Sells'}
              </button>
            ))}
          </div>
          <div className="activity-filters">
            <select aria-label="Filter by asset" value={historyAsset} onChange={(event) => setHistoryAsset(event.target.value)}>
              <option value="all">All assets</option>
              {tradeAssets.map((asset) => <option key={assetKey(asset)} value={assetKey(asset)}>{asset.symbol} · {asset.name}</option>)}
            </select>
            <input aria-label="Filter by date" type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} />
          </div>
        </div>
        {trades.length ? (
          <div className="trade-list">{trades.map((trade) => <TradeRow key={trade.id} trade={trade} />)}</div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon"><Clock3 size={22} /></div>
            <h3>{allTrades.length ? 'No matching orders' : 'No activity yet'}</h3>
            <p>{allTrades.length ? 'Adjust your filters to see more transactions.' : 'Completed simulated trades will appear here.'}</p>
          </div>
        )}
      </section>
    </>
  );
}

export function TradeRow({ trade }: { trade: Trade }) {
  const buy = trade.side === 'buy';
  return (
    <div className="trade-row">
      <div className={`trade-icon ${buy ? 'trade-buy' : 'trade-sell'}`}>
        {buy ? <ArrowDownLeft size={18} strokeWidth={2.2} /> : <ArrowUpRight size={18} strokeWidth={2.2} />}
      </div>
      <div className="trade-description">
        <strong>{buy ? 'Bought' : 'Sold'} {trade.asset.name}</strong>
        <span>{quantityFormat(trade.quantity)} {trade.asset.symbol} · {currency(trade.price)} · {new Date(trade.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      <div className="trade-value">
        <strong className={buy ? '' : 'positive'}>{buy ? '−' : '+'}{currency(trade.total)}</strong>
        <small>{buy ? 'Purchase' : 'Proceeds'}</small>
      </div>
    </div>
  );
}

export function SettingsPage({ preferences, account, showKeys, setShowKeys, onPreferences, onAccount, onExport, onImport, onReset, onTheme, notify }: {
  preferences: Preferences; account: Account; showKeys: boolean; setShowKeys: (value: boolean) => void; onPreferences: (value: Preferences) => void; onAccount: (value: Account) => void;
  onExport: () => void; onImport: (file?: File) => void; onReset: () => void; onTheme: (theme: Preferences['theme']) => void; notify: (message: string) => void;
}) {
  const [balance, setBalance] = useState(String(preferences.defaultBalance));
  const [commission, setCommission] = useState(String(account.commission * 100));
  const [slippage, setSlippage] = useState(String(account.slippage * 100));
  const [finnhubKey, setFinnhubKey] = useState(preferences.finnhubKey);
  const [twelveDataKey, setTwelveDataKey] = useState(preferences.twelveDataKey);
  const updateStockProvider = (value: Preferences['stockProvider']) => onPreferences({ ...preferences, stockProvider: value });
  const updateRefreshInterval = (value: Preferences['refreshInterval']) => onPreferences({ ...preferences, refreshInterval: value });
  const saveApiKeys = () => {
    onPreferences({ ...preferences, finnhubKey: finnhubKey.trim(), twelveDataKey: twelveDataKey.trim() });
    setFinnhubKey(finnhubKey.trim());
    setTwelveDataKey(twelveDataKey.trim());
    notify('API keys saved. Stock prices are refreshing now.');
  };
  const saveTrading = () => {
    const newBalance = Number(balance);
    const newCommission = Number(commission);
    const newSlippage = Number(slippage);
    if (!Number.isFinite(newBalance) || newBalance < 100 || newBalance > 1_000_000_000 || !Number.isFinite(newCommission) || newCommission < 0 || newCommission > 10 || !Number.isFinite(newSlippage) || newSlippage < 0 || newSlippage > 10) {
      notify('Check your balance, commission, and slippage values.');
      return;
    }
    onPreferences({ ...preferences, defaultBalance: cents(newBalance) });
    onAccount({ ...account, commission: newCommission / 100, slippage: newSlippage / 100 });
    notify('Trading preferences saved.');
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">PREFERENCES</span>
          <h1>Settings</h1>
          <p>Customize data feeds, trading rules, and appearance.</p>
        </div>
      </div>
      <div className="settings-layout">
        <section className="panel settings-section">
          <div className="settings-title">
            <div className="settings-icon"><Landmark size={18} /></div>
            <div><h2>Market data</h2><p>Connect free APIs for live stock quotes.</p></div>
          </div>
          <div className="settings-field">
            <label htmlFor="provider-select">Primary stock provider</label>
            <select id="provider-select" value={preferences.stockProvider} onChange={(event) => updateStockProvider(event.target.value as Preferences['stockProvider'])}>
              <option value="finnhub">Finnhub</option>
              <option value="twelveData">Twelve Data</option>
            </select>
            <small>Falls back automatically to your secondary provider if available.</small>
          </div>
          <div className="settings-field">
            <label htmlFor="refresh-frequency">Update frequency</label>
            <select id="refresh-frequency" value={preferences.refreshInterval} onChange={(event) => updateRefreshInterval(event.target.value as Preferences['refreshInterval'])}>
              <option value="live">Live polling · every 60 seconds</option>
              <option value="hourly">Hourly · every 60 minutes</option>
            </select>
            <small>Periodic polling respects free-tier provider limits.</small>
          </div>
          <div className="settings-field">
            <label htmlFor="finnhub-key">Finnhub API key</label>
            <div className="secret-input">
              <input id="finnhub-key" type={showKeys ? 'text' : 'password'} autoComplete="off" placeholder="Paste your free API key" value={finnhubKey} onChange={(event) => setFinnhubKey(event.target.value)} />
              <button className="icon-button" aria-label={showKeys ? 'Hide API keys' : 'Show API keys'} onClick={() => setShowKeys(!showKeys)}>{showKeys ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
            <small>Get a free key at <a href="https://finnhub.io/register" target="_blank" rel="noreferrer">finnhub.io</a></small>
          </div>
          <div className="settings-field">
            <label htmlFor="twelve-key">Twelve Data API key</label>
            <div className="secret-input">
              <input id="twelve-key" type={showKeys ? 'text' : 'password'} autoComplete="off" placeholder="Paste your free API key" value={twelveDataKey} onChange={(event) => setTwelveDataKey(event.target.value)} />
              <button className="icon-button" aria-label={showKeys ? 'Hide API keys' : 'Show API keys'} onClick={() => setShowKeys(!showKeys)}>{showKeys ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
            <small>Get a free key at <a href="https://twelvedata.com" target="_blank" rel="noreferrer">twelvedata.com</a></small>
          </div>
          <button className="button button-primary settings-save" onClick={saveApiKeys}>Save keys & refresh</button>
          <div className="key-security"><ShieldCheck size={16} /><span>Keys remain strictly in your browser's local storage and are never sent to TradeGame servers.</span></div>
        </section>

        <section className="panel settings-section">
          <div className="settings-title">
            <div className="settings-icon"><Wallet size={18} /></div>
            <div><h2>Trading defaults</h2><p>Tune your simulated execution parameters.</p></div>
          </div>
          <div className="settings-field">
            <label htmlFor="default-balance">Default starting balance</label>
            <div className="input-with-prefix settings-money-input">
              <span>$</span>
              <input id="default-balance" type="number" min="100" step="100" value={balance} onChange={(event) => setBalance(event.target.value)} />
            </div>
            <small>Applied when creating or resetting your simulated account.</small>
          </div>
          <div className="settings-two-fields">
            <div className="settings-field">
              <label htmlFor="commission">Commission</label>
              <div className="input-with-suffix">
                <input id="commission" type="number" min="0" max="10" step=".01" value={commission} onChange={(event) => setCommission(event.target.value)} />
                <span>%</span>
              </div>
            </div>
            <div className="settings-field">
              <label htmlFor="slippage">Slippage</label>
              <div className="input-with-suffix">
                <input id="slippage" type="number" min="0" max="10" step=".01" value={slippage} onChange={(event) => setSlippage(event.target.value)} />
                <span>%</span>
              </div>
            </div>
          </div>
          <button className="button button-primary settings-save" onClick={saveTrading}>Save trading settings</button>
        </section>

        <section className="panel settings-section">
          <div className="settings-title">
            <div className="settings-icon"><Sparkles size={18} /></div>
            <div><h2>Appearance</h2><p>Choose your preferred visual theme.</p></div>
          </div>
          <div className="theme-options">
            {(['system', 'light', 'dark'] as const).map((theme) => (
              <button key={theme} className={preferences.theme === theme ? 'theme-selected' : ''} onClick={() => onTheme(theme)}>
                <span className={`theme-preview theme-${theme}`}><i /><i /><i /></span>
                <span>{theme === 'system' ? 'System' : theme === 'light' ? 'Light' : 'Dark'}</span>
                {preferences.theme === theme && <span className="theme-check"><Check size={12} /></span>}
              </button>
            ))}
          </div>
        </section>

        <section className="panel settings-section">
          <div className="settings-title">
            <div className="settings-icon"><Download size={18} /></div>
            <div><h2>Data & privacy</h2><p>Export, restore, or reset your local account.</p></div>
          </div>
          <div className="backup-actions">
            <button className="button button-secondary" onClick={onExport}><Download size={15} /> Export backup</button>
            <label className="button button-secondary upload-button">
              <FileUp size={15} /> Import backup
              <input type="file" accept="application/json,.json" onChange={(event) => { void onImport(event.target.files?.[0]); event.currentTarget.value = ''; }} />
            </label>
          </div>
          <div className="reset-row">
            <div><strong>Reset account</strong><span>Removes balance, holdings, and trade history.</span></div>
            <button className="button button-danger" onClick={onReset}>Reset</button>
          </div>
        </section>
      </div>
      <div className="api-footnote"><HelpCircle size={15} /> Changing default balance won't affect your current balance.</div>
    </>
  );
}
