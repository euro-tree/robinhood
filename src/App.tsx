import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, Bell, Bitcoin, BriefcaseBusiness,
  Check, CircleHelp, Clock3, Coins, Compass, Download, Eye, EyeOff, FileUp, HelpCircle, Landmark,
  Home, LayoutDashboard, LineChart, Menu, MoreHorizontal, Plus, Search, Settings, ShieldCheck, Sparkles,
  TrendingDown, TrendingUp, Wallet, X,
} from 'lucide-react';
import type { Account, Asset, Candle, Preferences, Quote, Trade } from './types';
import { cents, currency, percent, precision, quantityFormat, signedCurrency } from './lib/money';
import { getBatchQuotes, getHistory, getQuote, searchAssets } from './lib/dataProviders';
import { defaultAccount, exportAccount, importAccount, loadAccount, loadPreferences, saveAccount, savePreferences } from './lib/storage';

type Page = 'home' | 'market' | 'portfolio' | 'activity' | 'settings';
type Range = '1H' | '1D' | '1W' | '1M' | '1Y';
const formatChartTime = (timestamp: number, range: Range) =>
  range === '1H' || range === '1D'
    ? new Date(timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const featured: Asset[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', type: 'crypto' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', type: 'crypto' },
  { id: 'solana', symbol: 'SOL', name: 'Solana', type: 'crypto' },
  { id: 'SPY', symbol: 'SPY', name: 'SPDR S&P 500 ETF', type: 'stock' },
  { id: 'AAPL', symbol: 'AAPL', name: 'Apple Inc.', type: 'stock' },
  { id: 'NVDA', symbol: 'NVDA', name: 'NVIDIA Corporation', type: 'stock' },
];

const navItems: { id: Page; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Overview', icon: LayoutDashboard },
  { id: 'market', label: 'Markets', icon: Compass },
  { id: 'portfolio', label: 'Portfolio', icon: BriefcaseBusiness },
  { id: 'activity', label: 'Activity', icon: Clock3 },
];

const assetKey = (asset: Asset) => `${asset.type}:${asset.id}`;
const localDateKey = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
function App() {
  const [account, setAccount] = useState<Account>(loadAccount);
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  const [page, setPage] = useState<Page>('home');
  const [selected, setSelected] = useState<Asset | null>(null);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Asset[]>([]);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [quoteError, setQuoteError] = useState('');
  const [history, setHistory] = useState<Candle[]>([]);
  const [range, setRange] = useState<Range>('1W');
  const [chartLoading, setChartLoading] = useState(false);
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [quantity, setQuantity] = useState('');
  const [tradeMessage, setTradeMessage] = useState('');
  const [reviewingOrder, setReviewingOrder] = useState(false);
  const [toast, setToast] = useState('');
  const [filter, setFilter] = useState<'all' | 'buy' | 'sell'>('all');
  const [historyAsset, setHistoryAsset] = useState('all');
  const [historyDate, setHistoryDate] = useState('');
  const [onboardingBalance, setOnboardingBalance] = useState(String(preferences.defaultBalance));
  const [showKeys, setShowKeys] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);

  const keyFor = useCallback((asset: Asset) => assetKey(asset), []);
  const visibleAssets = useMemo(() => {
    const all = [...featured, ...account.watchlist, ...account.holdings.map((holding) => holding.asset)];
    return [...new Map(all.map((asset) => [keyFor(asset), asset])).values()];
  }, [account.holdings, account.watchlist, keyFor]);
  const updateAssets = useMemo(() => {
    const all = [...visibleAssets, ...results, ...(selected ? [selected] : [])];
    return [...new Map(all.map((asset) => [keyFor(asset), asset])).values()];
  }, [keyFor, results, selected, visibleAssets]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3500);
  }, []);

  const persistAccount = useCallback((next: Account) => {
    setAccount(next);
    if (!saveAccount(next)) {
      setStorageAvailable(false);
      notify('Your browser could not save changes. Check storage permissions or export a backup.');
    }
  }, [notify]);

  const persistPreferences = useCallback((next: Preferences) => {
    setPreferences(next);
    if (!savePreferences(next)) {
      setStorageAvailable(false);
      notify('Settings could not be saved in this browser.');
    }
  }, [notify]);

  const refreshQuotes = useCallback(async (assets: Asset[], forceFresh = false) => {
    if (!assets.length) return;
    const fresh = await getBatchQuotes(assets, preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider, forceFresh);
    if (fresh.size) {
      setQuotes((current) => ({ ...current, ...Object.fromEntries(fresh) }));
      setQuoteError(fresh.size < assets.length ? 'Some prices could not be refreshed. Missing prices may be delayed or unavailable.' : '');
    } else {
      setQuoteError('Live prices could not be refreshed. Check your connection or API keys.');
    }
  }, [preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider]);

  const refreshVisiblePrices = useCallback(async (additionalAssets: Asset[] = []) => {
    const assets = [...new Map([...updateAssets, ...additionalAssets].map((asset) => [keyFor(asset), asset])).values()];
    setRefreshing(true);
    try {
      await refreshQuotes(assets, true);
    } finally {
      setRefreshing(false);
    }
  }, [keyFor, refreshQuotes, updateAssets]);

  useEffect(() => {
    try {
      localStorage.setItem('__tradegame_test__', '1');
      localStorage.removeItem('__tradegame_test__');
    } catch {
      setStorageAvailable(false);
    }
    void refreshQuotes(updateAssets);
  }, [refreshQuotes, updateAssets]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshQuotes(updateAssets);
    }, preferences.refreshInterval === 'hourly' ? 3_600_000 : 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshQuotes(updateAssets);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [preferences.refreshInterval, refreshQuotes, updateAssets]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setChartLoading(true);
    setQuoteError('');
    void Promise.all([
      getQuote(selected, preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider),
      getHistory(selected, range, preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider),
    ]).then(([quote, candles]) => {
      if (!active) return;
      setQuotes((current) => ({ ...current, [keyFor(selected)]: quote }));
      setHistory(candles);
    }).catch((error: unknown) => {
      if (!active) return;
      setQuoteError(error instanceof Error ? error.message : 'Market data is currently unavailable.');
      setHistory([]);
    }).finally(() => {
      if (active) setChartLoading(false);
    });
    return () => { active = false; };
  }, [selected, range, preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider, keyFor]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setSearchError('');
      setSearching(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError('');
      try {
        const found = await searchAssets(query.trim(), preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider);
        if (active) {
          setResults(found);
          void refreshQuotes(found.slice(0, 8));
        }
      } catch (error) {
        if (active) {
          setResults([]);
          setSearchError(error instanceof Error ? error.message : 'Search is temporarily unavailable.');
        }
      } finally {
        if (active) setSearching(false);
      }
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider, refreshQuotes]);

  const goTo = (next: Page) => {
    setSelected(null);
    setPage(next);
    setMenuOpen(false);
    if (next === 'portfolio') void refreshVisiblePrices();
  };

  useEffect(() => {
    const showSettings = () => goTo('settings');
    const showMarket = () => goTo('market');
    window.addEventListener('tradegame-settings', showSettings);
    window.addEventListener('tradegame-market', showMarket);
    return () => {
      window.removeEventListener('tradegame-settings', showSettings);
      window.removeEventListener('tradegame-market', showMarket);
    };
  });

  const openAsset = (asset: Asset) => {
    setSelected(asset);
    setPage('market');
    setQuantity('');
    setReviewingOrder(false);
    setTradeMessage('');
    setMenuOpen(false);
  };

  const currentQuote = selected ? quotes[keyFor(selected)] ?? null : null;
  const quantityNumber = Math.round((Number(quantity) || 0) * 100_000_000) / 100_000_000;
  const slippage = tradeSide === 'buy' ? 1 + account.slippage : 1 - account.slippage;
  const executionPrice = currentQuote ? currentQuote.price * slippage : 0;
  const gross = cents(quantityNumber * executionPrice);
  const fee = cents(gross * account.commission);
  const estimatedTotal = tradeSide === 'buy' ? cents(gross + fee) : cents(gross - fee);
  const owned = selected ? account.holdings.find((holding) => assetKey(holding.asset) === keyFor(selected))?.quantity ?? 0 : 0;
  const orderProblem = !quantityNumber || quantityNumber <= 0
    ? 'Enter a quantity to preview your order.'
    : tradeSide === 'buy' && estimatedTotal > account.cash
      ? 'This order exceeds your available cash.'
      : tradeSide === 'sell' && quantityNumber > owned
        ? `You only own ${quantityFormat(owned)} ${selected?.symbol ?? 'shares'}.`
        : '';

  const executeTrade = () => {
    if (!selected || !currentQuote || currentQuote.price <= 0 || orderProblem) return;
    const buy = tradeSide === 'buy';
    const trade: Trade = {
      id: crypto.randomUUID(),
      asset: selected,
      side: tradeSide,
      quantity: quantityNumber,
      price: cents(executionPrice),
      fee,
      total: estimatedTotal,
      timestamp: Date.now(),
    };
    const holdings = [...account.holdings];
    const index = holdings.findIndex((holding) => assetKey(holding.asset) === keyFor(selected));
    if (buy) {
      if (index >= 0) {
        const previous = holdings[index];
        const newQuantity = precision(previous.quantity + quantityNumber);
        holdings[index] = {
          ...previous,
          quantity: newQuantity,
          averageCost: precision((previous.averageCost * previous.quantity + estimatedTotal) / newQuantity),
        };
      } else {
        holdings.push({ asset: selected, quantity: quantityNumber, averageCost: precision(estimatedTotal / quantityNumber) });
      }
    } else if (index >= 0) {
      const remainder = precision(holdings[index].quantity - quantityNumber);
      if (remainder <= 0.00000001) holdings.splice(index, 1);
      else holdings[index] = { ...holdings[index], quantity: remainder };
    }
    persistAccount({
      ...account,
      cash: cents(account.cash + (buy ? -estimatedTotal : estimatedTotal)),
      holdings,
      trades: [trade, ...account.trades],
      watchlist: buy && !account.watchlist.some((item) => keyFor(item) === keyFor(selected))
        ? [...account.watchlist, selected]
        : account.watchlist,
    });
    setTradeMessage(`${buy ? 'Bought' : 'Sold'} ${quantityFormat(quantityNumber)} ${selected.symbol}`);
    setQuantity('');
    setReviewingOrder(false);
    notify(`${buy ? 'Buy' : 'Sell'} order completed`);
  };

  const toggleWatchlist = (asset: Asset) => {
    const exists = account.watchlist.some((item) => keyFor(item) === keyFor(asset));
    persistAccount({
      ...account,
      watchlist: exists ? account.watchlist.filter((item) => keyFor(item) !== keyFor(asset)) : [...account.watchlist, asset],
    });
    notify(exists ? 'Removed from watchlist' : 'Added to watchlist');
  };

  const finishOnboarding = () => {
    const balance = Number(onboardingBalance);
    if (!Number.isFinite(balance) || balance < 100 || balance > 1_000_000_000) {
      notify('Choose a starting balance between $100 and $1 billion.');
      return;
    }
    persistAccount({ ...defaultAccount(cents(balance)), onboarded: true });
  };

  const portfolioValue = cents(account.cash + account.holdings.reduce((sum, holding) => {
    const quote = quotes[keyFor(holding.asset)];
    return sum + holding.quantity * (quote?.price ?? holding.averageCost);
  }, 0));
  const totalReturn = cents(portfolioValue - account.startingBalance);
  const totalReturnPercent = account.startingBalance ? totalReturn / account.startingBalance * 100 : 0;
  const holdingsValue = cents(account.holdings.reduce((sum, holding) => sum + holding.quantity * (quotes[keyFor(holding.asset)]?.price ?? holding.averageCost), 0));

  const filteredTrades = account.trades.filter((trade) =>
    (filter === 'all' || trade.side === filter) &&
    (historyAsset === 'all' || assetKey(trade.asset) === historyAsset) &&
    (!historyDate || localDateKey(trade.timestamp) === historyDate),
  );

  const setTheme = (theme: Preferences['theme']) => {
    persistPreferences({ ...preferences, theme });
  };

  useEffect(() => {
    const applyTheme = () => {
      const dark = preferences.theme === 'dark' || (preferences.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    applyTheme();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [preferences.theme]);

  const downloadBackup = () => {
    const blob = new Blob([exportAccount(account, preferences)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tradegame-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const restoreBackup = async (file?: File) => {
    if (!file) return;
    try {
      const restored = importAccount(await file.text());
      persistAccount(restored.account);
      if (restored.preferences) persistPreferences({ ...preferences, ...restored.preferences });
      notify('Your TradeGame backup has been restored.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not import this backup.');
    }
  };

  const resetAccount = () => {
    if (!window.confirm('Reset your account? This permanently removes your balance, holdings, and trade history from this browser.')) return;
    persistAccount(defaultAccount(preferences.defaultBalance));
    setSelected(null);
    setPage('home');
    notify('Account reset. Choose a starting balance to begin again.');
  };

  const renderPage = () => {
    if (selected) {
      return <AssetDetail
        asset={selected}
        quote={currentQuote}
        history={history}
        range={range}
        setRange={setRange}
        loading={chartLoading}
        error={quoteError}
        isWatched={account.watchlist.some((item) => keyFor(item) === keyFor(selected))}
        onBack={() => { setSelected(null); setPage('market'); }}
        onToggleWatch={() => toggleWatchlist(selected)}
        onTradeSide={(side) => { setTradeSide(side); setReviewingOrder(false); }}
        onQuantity={(value) => { setQuantity(value); setReviewingOrder(false); }}
        onSubmit={executeTrade}
        reviewingOrder={reviewingOrder}
        onReviewOrder={() => setReviewingOrder(true)}
        onCancelReview={() => setReviewingOrder(false)}
        tradeSide={tradeSide}
        quantity={quantity}
        owned={owned}
        cash={account.cash}
        maxBuyQuantity={executionPrice > 0 ? account.cash / (executionPrice * (1 + account.commission)) : 0}
        estimatedTotal={estimatedTotal}
        fee={fee}
        executionPrice={executionPrice}
        tradeProblem={orderProblem}
        tradeMessage={tradeMessage}
        commission={account.commission}
        onSettings={() => goTo('settings')}
      />;
    }

    switch (page) {
      case 'market':
        return <MarketPage query={query} setQuery={setQuery} results={results} searching={searching} refreshing={refreshing} error={searchError} quoteError={quoteError} quotes={quotes} onOpen={openAsset} onAdd={toggleWatchlist} onRefresh={() => void refreshVisiblePrices(results.slice(0, 8))} watchlist={account.watchlist} />;
      case 'portfolio':
        return <PortfolioPage holdings={account.holdings} quotes={quotes} cash={account.cash} totalValue={portfolioValue} refreshInterval={preferences.refreshInterval} refreshing={refreshing} onRefresh={() => void refreshVisiblePrices()} onOpen={openAsset} />;
      case 'activity':
        return <ActivityPage trades={filteredTrades} allTrades={account.trades} filter={filter} setFilter={setFilter} historyAsset={historyAsset} setHistoryAsset={setHistoryAsset} historyDate={historyDate} setHistoryDate={setHistoryDate} />;
      case 'settings':
        return <SettingsPage
          preferences={preferences}
          account={account}
          showKeys={showKeys}
          setShowKeys={setShowKeys}
          onPreferences={persistPreferences}
          onAccount={persistAccount}
          onExport={downloadBackup}
          onImport={restoreBackup}
          onReset={resetAccount}
          onTheme={setTheme}
          notify={notify}
        />;
      case 'home':
        return         <Dashboard
          account={account}
          quotes={quotes}
          portfolioValue={portfolioValue}
          holdingsValue={holdingsValue}
          totalReturn={totalReturn}
          totalReturnPercent={totalReturnPercent}
          loading={Object.keys(quotes).length === 0 && !quoteError}
          quoteError={quoteError}
          onOpen={openAsset}
          onNavigate={goTo}
          onAdd={toggleWatchlist}
        />;
    }
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand"><div className="brand-mark"><LineChart size={20} strokeWidth={2.7} /></div><span>trade<span className="brand-accent">game</span></span></div>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav className="side-nav">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${page === id && !selected ? 'active' : ''}`} onClick={() => goTo(id)}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{id === 'activity' && account.trades.length > 0 && <span className="nav-count">{account.trades.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-icon"><Sparkles size={16} /></div>
            <strong>Learn by doing</strong>
            <p>Practice with real market data. Your money stays virtual.</p>
            <button onClick={() => goTo('market')}>Explore markets <ArrowRight size={14} /></button>
          </div>
          <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => goTo('settings')}><Settings size={18} /><span>Settings</span></button>
          <div className="sidebar-footer"><ShieldCheck size={14} /> Simulation only</div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
            <div className="breadcrumb"><span>{selected ? 'Markets' : navItems.find((item) => item.id === page)?.label ?? 'Settings'}</span>{selected && <><span className="crumb-slash">/</span><strong>{selected.symbol}</strong></>}</div>
          </div>
          <div className="topbar-actions">
            <div className="market-status"><span className="status-dot" /> Markets live</div>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><span className="notification-dot" /></button>
            <button className="user-avatar" onClick={() => goTo('settings')}>TG</button>
          </div>
        </header>
        {!account.onboarded && <Onboarding balance={onboardingBalance} setBalance={setOnboardingBalance} onSubmit={finishOnboarding} />}
        <div className="page-content">{renderPage()}</div>
        <footer className="legal-footer">TradeGame is a simulation. No real money is invested. Not financial advice.</footer>
      </main>
      {!storageAvailable && <div className="storage-warning"><ShieldCheck size={16} /> Browser storage is unavailable. Changes may not persist.</div>}
      {toast && <div className="toast"><Check size={17} />{toast}</div>}
      <nav className="mobile-nav">
        {navItems.slice(0, 4).map(({ id, label, icon: Icon }) => (
          <button key={id} className={page === id && !selected ? 'active' : ''} onClick={() => goTo(id)}><Icon size={19} /><span>{label}</span></button>
        ))}
        <button className={page === 'settings' ? 'active' : ''} onClick={() => goTo('settings')}><Settings size={19} /><span>Settings</span></button>
      </nav>
    </div>
  );
}

function Onboarding({ balance, setBalance, onSubmit }: { balance: string; setBalance: (value: string) => void; onSubmit: () => void }) {
  return (
    <div className="onboarding-shade">
      <section className="onboarding-card">
        <div className="onboarding-icon"><LineChart size={25} /></div>
        <span className="eyebrow">WELCOME TO TRADEGAME</span>
        <h1>Your investing journey<br />starts right here.</h1>
        <p>Explore real markets, make your first trade, and learn the ropes — all with virtual money.</p>
        <label className="field-label" htmlFor="starting-balance">Your starting balance</label>
        <div className="input-with-prefix large-input"><span>$</span><input id="starting-balance" type="number" min="100" max="1000000000" step="100" value={balance} onChange={(event) => setBalance(event.target.value)} /></div>
        <button className="button button-primary full-button" onClick={onSubmit}>Start investing <ArrowRight size={17} /></button>
        <div className="onboarding-safety"><ShieldCheck size={15} /> Virtual money. Real market data. Zero risk.</div>
        <small>Simulation only, not financial advice.</small>
      </section>
    </div>
  );
}

function Dashboard({ account, quotes, portfolioValue, holdingsValue, totalReturn, totalReturnPercent, loading, quoteError, onOpen, onNavigate, onAdd }: {
  account: Account; quotes: Record<string, Quote>; portfolioValue: number; holdingsValue: number; totalReturn: number; totalReturnPercent: number;
  loading: boolean; quoteError: string; onOpen: (asset: Asset) => void; onNavigate: (page: Page) => void; onAdd: (asset: Asset) => void;
}) {
  const valueSeries = account.trades.slice(0, 10).reverse();
  return (
    <>
      <div className="welcome-row">
        <div><span className="eyebrow">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</span><h1>Good afternoon<span className="wave"> ✨</span></h1><p>Here's what's happening with your portfolio today.</p></div>
        <button className="button button-primary" onClick={() => onNavigate('market')}><Plus size={17} /> New trade</button>
      </div>
      <section className="summary-grid">
        <div className="summary-card balance-card">
          <div className="summary-heading"><span>Total account value</span><span className="summary-icon"><Wallet size={17} /></span></div>
          {loading ? <div className="skeleton skeleton-number" /> : <div className="summary-value">{currency(portfolioValue)}</div>}
          <div className={`summary-change ${totalReturn >= 0 ? 'positive' : 'negative'}`}>{totalReturn >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}<strong>{signedCurrency(totalReturn)} ({percent(totalReturnPercent)})</strong><span>all time</span></div>
          <div className="mini-chart" aria-hidden="true"><svg viewBox="0 0 310 52" preserveAspectRatio="none"><path d={valueSeries.length > 1 ? valueSeries.map((trade, index) => `${index ? 'L' : 'M'}${index * (310 / (valueSeries.length - 1))},${42 - Math.min(35, Math.max(0, (trade.total / Math.max(account.startingBalance, 1)) * 30))}`).join(' ') : 'M0 39 C40 38 55 31 88 34 S142 20 179 28 S220 12 253 21 S282 9 310 12'} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /><path d="M0 51 L0 39 C40 38 55 31 88 34 S142 20 179 28 S220 12 253 21 S282 9 310 12 L310 51Z" fill="currentColor" opacity=".06" /></svg></div>
        </div>
        <div className="summary-card">
          <div className="summary-heading"><span>Buying power</span><span className="summary-icon"><Coins size={17} /></span></div>
          {loading ? <div className="skeleton skeleton-number" /> : <div className="summary-value">{currency(account.cash)}</div>}
          <div className="summary-subtext">Available to invest</div>
          <button className="text-button summary-action" onClick={() => onNavigate('market')}>Find your next move <ArrowRight size={15} /></button>
        </div>
        <div className="summary-card">
          <div className="summary-heading"><span>Invested</span><span className="summary-icon"><BarChart3 size={17} /></span></div>
          {loading ? <div className="skeleton skeleton-number" /> : <div className="summary-value">{currency(holdingsValue)}</div>}
          <div className="summary-subtext">{account.holdings.length} {account.holdings.length === 1 ? 'position' : 'positions'} in your portfolio</div>
          <button className="text-button summary-action" onClick={() => onNavigate('portfolio')}>View portfolio <ArrowRight size={15} /></button>
        </div>
      </section>
      {quoteError && <div className="inline-notice"><CircleHelp size={16} />{quoteError}<span className="delayed-badge">Delayed</span></div>}
      <div className="content-grid dashboard-grid">
        <section className="panel watchlist-panel">
          <div className="panel-header"><div><h2>Your watchlist</h2><p>Keep an eye on the assets you love.</p></div><button className="text-button" onClick={() => onNavigate('market')}>Explore <ArrowRight size={15} /></button></div>
          {account.watchlist.length === 0 ? (
            <div className="empty-watchlist"><div className="empty-icon"><Eye size={21} /></div><strong>Your watchlist is waiting</strong><span>Save assets to keep track of their prices.</span><button className="button button-secondary" onClick={() => onNavigate('market')}><Plus size={16} /> Browse markets</button></div>
          ) : <div className="asset-list">{account.watchlist.map((asset) => <AssetRow key={assetKey(asset)} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched />)}</div>}
        </section>
        <section className="panel movers-panel">
          <div className="panel-header"><div><h2>Popular assets</h2><p>Start exploring the market.</p></div><button className="icon-button tiny-icon" aria-label="Browse markets" onClick={() => onNavigate('market')}><ArrowRight size={17} /></button></div>
          <div className="asset-list">{featured.map((asset) => <AssetRow key={asset.id} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched={account.watchlist.some((item) => assetKey(item) === assetKey(asset))} />)}</div>
        </section>
      </div>
      <div className="disclaimer-banner"><div className="disclaimer-icon"><ShieldCheck size={19} /></div><div><strong>Practice with confidence</strong><p>All trades use virtual money. Prices are sourced from public market data providers.</p></div><span>SIMULATION ONLY</span></div>
    </>
  );
}

function AssetAvatar({ asset, size = 'normal' }: { asset: Asset; size?: 'normal' | 'large' }) {
  const colors: Record<string, string> = { BTC: 'orange', ETH: 'purple', SOL: 'indigo', SPY: 'blue', QQQ: 'blue' };
  const color = colors[asset.symbol] ?? (asset.type === 'crypto' ? 'green' : 'blue');
  return <div className={`asset-avatar ${size === 'large' ? 'avatar-large' : ''} avatar-${color}`}>{asset.symbol === 'BTC' ? <Bitcoin size={size === 'large' ? 24 : 19} /> : asset.symbol.slice(0, 1)}</div>;
}

function AssetRow({ asset, quote, onOpen, onAdd, isWatched }: { asset: Asset; quote?: Quote; onOpen: () => void; onAdd: () => void; isWatched: boolean }) {
  return (
    <div className="asset-row">
      <button className="asset-main" onClick={onOpen}><AssetAvatar asset={asset} /><span className="asset-names"><strong>{asset.name}</strong><small>{asset.symbol}<i />{asset.type === 'crypto' ? 'Crypto' : asset.exchange ?? 'Stock'}</small></span></button>
      <div className="asset-quote">{quote ? <><strong>{currency(quote.price)}</strong><span className={quote.changePercent >= 0 ? 'positive' : 'negative'}>{percent(quote.changePercent)} <small className="change-period">{quote.changePeriod === '1h' ? '1h' : '24h'}</small>{quote.delayed && <i className="delayed-badge">Delayed</i>}</span></> : <><div className="skeleton skeleton-price" /><div className="skeleton skeleton-percent" /></>}</div>
      <button className={`row-action ${isWatched ? 'watched' : ''}`} aria-label={isWatched ? 'Remove from watchlist' : 'Add to watchlist'} onClick={(event) => { event.stopPropagation(); onAdd(); }}>{isWatched ? <Check size={16} /> : <Plus size={17} />}</button>
    </div>
  );
}

function MarketPage({ query, setQuery, results, searching, refreshing, error, quoteError, quotes, onOpen, onAdd, onRefresh, watchlist }: {
  query: string; setQuery: (value: string) => void; results: Asset[]; searching: boolean; refreshing: boolean; error: string; quoteError: string; quotes: Record<string, Quote>;
  onOpen: (asset: Asset) => void; onAdd: (asset: Asset) => void; onRefresh: () => void; watchlist: Asset[];
}) {
  const [marketFilter, setMarketFilter] = useState<'all' | 'crypto' | 'stocks'>('all');
  const matchingFeatured = featured.filter((asset) => marketFilter === 'all' || asset.type === marketFilter || (marketFilter === 'stocks' && asset.type === 'stock'));
  const displayedResults = results.filter((asset) => marketFilter === 'all' || asset.type === (marketFilter === 'stocks' ? 'stock' : marketFilter)).slice(0, 8);
  return (
    <>
      <div className="page-heading market-heading"><div><span className="eyebrow">DISCOVER</span><h1>Find your next move.</h1><p>Search real assets and practice trading with virtual money.</p></div><div className="market-heading-actions"><div className="live-tag"><span className="status-dot" /> Live market data</div><button className="button button-secondary refresh-button" disabled={refreshing} onClick={onRefresh}>{refreshing ? <span className="spinner" /> : <LineChart size={15} />}{refreshing ? 'Refreshing' : 'Refresh prices'}</button></div></div>
      <div className="market-search"><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search stocks, ETFs, or crypto..." aria-label="Search assets" />{query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={17} /></button>}<span className="search-shortcut">⌘ K</span></div>
      <div className="filter-tabs market-tabs">
        {(['all', 'crypto', 'stocks'] as const).map((item) => <button key={item} className={marketFilter === item ? 'selected' : ''} onClick={() => setMarketFilter(item)}>{item === 'all' ? 'All assets' : item === 'crypto' ? 'Crypto' : 'Stocks & ETFs'}</button>)}
      </div>
      {searching && <div className="inline-notice"><span className="spinner" /> Searching market data...</div>}
      {error && !searching && <div className="inline-notice error-notice"><CircleHelp size={16} />{error}<a href="#settings" onClick={(event) => { event.preventDefault(); window.dispatchEvent(new CustomEvent('tradegame-settings')); }}>Settings</a></div>}
      {quoteError && !error && !searching && <div className="inline-notice"><CircleHelp size={16} />{quoteError}<span className="delayed-badge">Some data may be delayed</span></div>}
      {displayedResults.length > 0 ? (
        <section className="panel market-results"><div className="panel-header"><div><h2>Search results</h2><p>{displayedResults.length} assets found</p></div></div><div className="asset-list">{displayedResults.map((asset) => <AssetRow key={assetKey(asset)} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched={watchlist.some((item) => assetKey(item) === assetKey(asset))} />)}</div></section>
      ) : !query ? (
        <div className="market-columns">
          <section className="panel market-featured"><div className="panel-header"><div><h2>Popular to get started</h2><p>Assets traders are keeping an eye on.</p></div><span className="panel-count">{matchingFeatured.length} ASSETS</span></div><div className="asset-list">{matchingFeatured.map((asset) => <AssetRow key={assetKey(asset)} asset={asset} quote={quotes[assetKey(asset)]} onOpen={() => onOpen(asset)} onAdd={() => onAdd(asset)} isWatched={watchlist.some((item) => assetKey(item) === assetKey(asset))} />)}</div></section>
          <aside className="market-side-card"><div className="market-card-icon"><Search size={19} /></div><span className="eyebrow">A WHOLE MARKET TO EXPLORE</span><h3>Stocks, ETFs,<br />and crypto.</h3><p>Search by company name or ticker. Add your free stock-data API key to unlock equities.</p><div className="market-card-tags"><span>BTC</span><span>ETH</span><span>SPY</span><span>NVDA</span></div></aside>
        </div>
      ) : !searching && !error && <div className="empty-state"><div className="empty-icon"><Search size={22} /></div><h3>No matching assets</h3><p>Try a different name or ticker symbol.</p></div>}
      <div className="api-footnote"><ShieldCheck size={15} /> Prices provided by CoinGecko, Finnhub, or Twelve Data. <span>Simulation only, not financial advice.</span></div>
    </>
  );
}

function PriceChart({ data, range, onRange, loading, positive }: { data: Candle[]; range: Range; onRange: (range: Range) => void; loading: boolean; positive: boolean }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const width = 720;
  const height = 220;
  const values = data.map((item) => item.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || max * 0.01 || 1;
  const points = data.map((item, index) => ({
    x: data.length === 1 ? width / 2 : index / (data.length - 1) * width,
    y: height - ((item.value - min) / spread) * (height - 24) - 12,
  }));
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
  const hovered = hoverIndex !== null ? data[hoverIndex] : data[data.length - 1];
  return (
    <div className="chart-wrap">
      <div className="chart-toolbar"><div className="chart-value-date">{hovered ? <><strong>{currency(hovered.value)}</strong><span>{new Date(hovered.time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: range === '1H' || range === '1D' ? 'numeric' : undefined, minute: range === '1H' || range === '1D' ? '2-digit' : undefined })}</span></> : <span>Price history</span>}</div><div className="range-picker">{(['1H', '1D', '1W', '1M', '1Y'] as const).map((item) => <button key={item} className={range === item ? 'active' : ''} onClick={() => onRange(item)}>{item}</button>)}</div></div>
      {loading && !data.length ? <div className="chart-skeleton"><div className="skeleton chart-shimmer" /><div className="chart-loading-label"><span className="spinner" /> Loading price history</div></div> : data.length ? (
        <div className={`chart-canvas ${positive ? 'chart-up' : 'chart-down'}`} onMouseLeave={() => setHoverIndex(null)}>
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${range} price chart`}>
            <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".14" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
            {[.25, .5, .75].map((line) => <line key={line} x1="0" x2={width} y1={height * line} y2={height * line} className="chart-gridline" />)}
            <path d={`${path} L${width},${height} L0,${height} Z`} fill="url(#chartFill)" stroke="none" />
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            {hoverIndex !== null && points[hoverIndex] && <><line x1={points[hoverIndex].x} x2={points[hoverIndex].x} y1="0" y2={height} className="chart-crosshair" /><circle cx={points[hoverIndex].x} cy={points[hoverIndex].y} r="4" className="chart-point" /></>}
            {points.map((point, index) => <rect key={index} x={point.x - width / Math.max(points.length, 1) / 2} y="0" width={width / Math.max(points.length, 1)} height={height} fill="transparent" onMouseEnter={() => setHoverIndex(index)} />)}
          </svg>
          <div className="chart-axis"><span>{data[0] && formatChartTime(data[0].time, range)}</span><span>{data[Math.floor(data.length / 2)] && formatChartTime(data[Math.floor(data.length / 2)].time, range)}</span><span>{data[data.length - 1] && formatChartTime(data[data.length - 1].time, range)}</span></div>
        </div>
      ) : <div className="chart-empty"><LineChart size={25} /><span>Chart data is temporarily unavailable.</span></div>}
    </div>
  );
}

function AssetDetail({ asset, quote, history, range, setRange, loading, error, isWatched, onBack, onToggleWatch, onTradeSide, onQuantity, onSubmit, reviewingOrder, onReviewOrder, onCancelReview, tradeSide, quantity, owned, cash, maxBuyQuantity, estimatedTotal, fee, executionPrice, tradeProblem, tradeMessage, commission, onSettings }: {
  asset: Asset; quote: Quote | null; history: Candle[]; range: Range; setRange: (range: Range) => void; loading: boolean; error: string; isWatched: boolean; onBack: () => void;
  onToggleWatch: () => void; onTradeSide: (side: 'buy' | 'sell') => void; onQuantity: (quantity: string) => void; onSubmit: () => void; reviewingOrder: boolean;
  onReviewOrder: () => void; onCancelReview: () => void; tradeSide: 'buy' | 'sell';
  quantity: string; owned: number; cash: number; maxBuyQuantity: number; estimatedTotal: number; fee: number; executionPrice: number; tradeProblem: string; tradeMessage: string; commission: number; onSettings: () => void;
}) {
  const positive = (quote?.changePercent ?? 0) >= 0;
  const gross = cents((Number(quantity) || 0) * executionPrice);
  return (
    <>
      <button className="back-button" onClick={onBack}><ArrowLeft size={16} /> Back to markets</button>
      <div className="detail-layout">
        <div className="detail-main">
          <section className="asset-overview">
            <div className="asset-overview-title"><AssetAvatar asset={asset} size="large" /><div><div className="asset-title-line"><h1>{asset.name}</h1><span className={`asset-type-pill ${asset.type}`}>{asset.type === 'crypto' ? 'Crypto' : 'Stock'}</span></div><span className="asset-ticker">{asset.symbol}{asset.exchange && ` · ${asset.exchange}`}</span></div><button className={`watch-button ${isWatched ? 'in-watchlist' : ''}`} onClick={onToggleWatch}>{isWatched ? <Check size={16} /> : <Plus size={16} />}{isWatched ? 'Watching' : 'Watch'}</button></div>
            {quote ? <div className="asset-current-price"><strong>{currency(quote.price)}</strong><span className={positive ? 'positive' : 'negative'}>{positive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}{signedCurrency(quote.change)} ({percent(quote.changePercent)}) <small>{quote.changePeriod === '1h' ? 'last hour' : '24 hours'}</small></span>{quote.delayed && <span className="delayed-badge">Delayed</span>}</div> : <><div className="skeleton detail-price-skeleton" /><div className="skeleton detail-change-skeleton" /></>}
            {error && <div className="inline-notice error-notice"><CircleHelp size={15} />{error}{asset.type === 'stock' && <button className="text-button" onClick={onSettings}>Add API key</button>}</div>}
          </section>
          <section className="panel detail-chart-panel"><PriceChart data={history} range={range} onRange={setRange} loading={loading} positive={positive} /><div className="chart-provider-note"><span className="status-dot" /> Price chart · {asset.type === 'crypto' ? 'CoinGecko' : 'Stock market data'}{quote?.delayed && <span className="delayed-badge">Delayed data</span>}</div></section>
          <section className="panel about-panel"><div className="panel-header"><div><h2>About {asset.name}</h2><p>Market snapshot</p></div></div><div className="about-grid"><div><span>Symbol</span><strong>{asset.symbol}</strong></div><div><span>Asset type</span><strong>{asset.type === 'crypto' ? 'Cryptocurrency' : 'Stock / ETF'}</strong></div><div><span>Market status</span><strong className={asset.type === 'crypto' ? 'market-open' : 'market-closed'}><i />{asset.type === 'crypto' ? 'Open 24/7' : 'Market hours'}</strong></div></div></section>
        </div>
        <aside className="panel trade-panel">
          <div className="trade-panel-head"><div><span className="eyebrow">PLACE AN ORDER</span><h2>Trade {asset.symbol}</h2></div><MoreHorizontal size={19} /></div>
          <div className="trade-switch"><button className={tradeSide === 'buy' ? 'buy-active' : ''} onClick={() => onTradeSide('buy')}>Buy</button><button className={tradeSide === 'sell' ? 'sell-active' : ''} onClick={() => onTradeSide('sell')}>Sell</button></div>
          <div className="trade-field-label"><label htmlFor="order-quantity">Quantity</label><span>Fractional shares supported</span></div>
          <div className="quantity-input"><input id="order-quantity" type="number" min="0" step="any" placeholder="0.00" value={quantity} onChange={(event) => onQuantity(event.target.value)} /><span>{asset.symbol}</span></div>
          <div className="quick-amounts"><button onClick={() => onQuantity('0.1')}>0.1</button><button onClick={() => onQuantity('0.5')}>0.5</button><button onClick={() => onQuantity('1')}>1</button><button onClick={() => onQuantity(String(Math.floor((tradeSide === 'buy' ? maxBuyQuantity : owned) * 100_000_000) / 100_000_000))}>{tradeSide === 'buy' ? 'Max $' : 'Max'}</button></div>
          <div className="trade-separator" />
          <div className="order-info-row"><span>Market price</span><strong>{quote ? currency(quote.price) : '—'}</strong></div>
          {quantity && Number(quantity) > 0 && <><div className="order-info-row"><span>Est. {tradeSide === 'buy' ? 'cost' : 'proceeds'}</span><strong>{currency(gross)}</strong></div><div className="order-info-row"><span>Trading fee</span><strong>{currency(fee)}</strong></div></>}
          <div className="order-total"><span>{tradeSide === 'buy' ? 'Estimated total' : 'Estimated proceeds'}</span><strong>{quantity && Number(quantity) > 0 ? currency(estimatedTotal) : '—'}</strong></div>
          {tradeSide === 'buy' && <div className="buying-power-line"><span>Buying power</span><strong>{currency(cash)}</strong></div>}
          {reviewingOrder && <div className="order-review"><strong>Review your {tradeSide} order</strong><span>{quantityFormat(Number(quantity))} {asset.symbol} at an estimated {currency(executionPrice)} per unit</span><span>Estimated total including fees: <b>{currency(estimatedTotal)}</b></span></div>}
          {tradeProblem && quantity && <div className="order-problem"><CircleHelp size={14} />{tradeProblem}</div>}
          {tradeMessage && <div className="trade-success"><Check size={15} />{tradeMessage}</div>}
          {reviewingOrder && <button className="text-button cancel-review" onClick={onCancelReview}>Edit order</button>}
          <button className={`button trade-submit ${tradeSide === 'sell' ? 'sell-submit' : 'button-primary'}`} disabled={!quantity || !!tradeProblem || !quote?.price} onClick={reviewingOrder ? onSubmit : onReviewOrder}>{reviewingOrder ? `Confirm ${tradeSide} · ${currency(estimatedTotal)}` : `Review ${tradeSide} order`} <ArrowRight size={16} /></button>
          <p className="trade-disclaimer">Virtual order · Includes {(commission * 100).toFixed(2)}% commission and estimated slippage.</p>
          {asset.type === 'stock' && <div className="market-hours-note"><Clock3 size={14} />Stock orders are simulations; market hours may affect prices.</div>}
        </aside>
      </div>
    </>
  );
}

function PortfolioPage({ holdings, quotes, cash, totalValue, refreshInterval, refreshing, onRefresh, onOpen }: { holdings: Account['holdings']; quotes: Record<string, Quote>; cash: number; totalValue: number; refreshInterval: Preferences['refreshInterval']; refreshing: boolean; onRefresh: () => void; onOpen: (asset: Asset) => void }) {
  const totalCost = cents(holdings.reduce((sum, holding) => sum + holding.quantity * holding.averageCost, 0));
  const updatedAt = holdings.reduce((latest, holding) => Math.max(latest, quotes[assetKey(holding.asset)]?.timestamp ?? 0), 0);
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">YOUR MONEY, YOUR MOVES</span><h1>Portfolio</h1><p>See how your practice investments are doing.</p></div><div className="portfolio-heading-actions"><div className="portfolio-total"><span>Total value</span><strong>{currency(totalValue)}</strong></div><button className="button button-secondary refresh-button" disabled={refreshing || holdings.length === 0} onClick={onRefresh}>{refreshing ? <span className="spinner" /> : <LineChart size={15} />}{refreshing ? 'Refreshing' : 'Refresh prices'}</button></div></div>
      {holdings.length > 0 && <div className="portfolio-price-status">{updatedAt ? <>Prices updated {new Date(updatedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</> : 'Waiting for current market prices'} · Updates {refreshInterval === 'live' ? 'every 60 seconds' : 'hourly'}</div>}
      <div className="portfolio-stats"><div><span>Cash balance</span><strong>{currency(cash)}</strong><small>Ready to invest</small></div><div><span>Invested</span><strong>{currency(totalCost)}</strong><small>Cost basis</small></div><div><span>Positions</span><strong>{holdings.length}</strong><small>Different assets</small></div></div>
      <section className="panel positions-panel"><div className="panel-header"><div><h2>Your positions</h2><p>Performance based on your average purchase price.</p></div><span className="panel-count">{holdings.length} {holdings.length === 1 ? 'POSITION' : 'POSITIONS'}</span></div>
        {holdings.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Asset</th><th>Quantity</th><th>Avg. cost</th><th>Current price</th><th>Market value</th><th>Unrealized P&L</th></tr></thead><tbody>{holdings.map((holding) => {
          const quote = quotes[assetKey(holding.asset)];
          const current = quote?.price ?? holding.averageCost;
          const value = cents(current * holding.quantity);
          const pnl = cents(value - holding.averageCost * holding.quantity);
          const pnlPercent = holding.averageCost ? current / holding.averageCost * 100 - 100 : 0;
          return <tr key={assetKey(holding.asset)} onClick={() => onOpen(holding.asset)}><td><span className="table-asset"><AssetAvatar asset={holding.asset} /><span><strong>{holding.asset.name}</strong><small>{holding.asset.symbol}</small></span></span></td><td>{quantityFormat(holding.quantity)}</td><td>{currency(holding.averageCost)}</td><td>{quote ? <>{currency(current)}{quote.delayed && <i className="delayed-badge">Delayed</i>}</> : <span className="price-unavailable">Unavailable</span>}</td><td>{currency(value)}</td><td><span className={`pnl-cell ${pnl >= 0 ? 'positive' : 'negative'}`}>{signedCurrency(pnl)} <small>({percent(pnlPercent)})</small></span></td></tr>;
        })}</tbody></table></div> : <div className="empty-state"><div className="empty-icon"><BriefcaseBusiness size={22} /></div><h3>Your portfolio is a blank canvas</h3><p>Make your first practice trade to see your positions here.</p><button className="button button-primary" onClick={() => window.dispatchEvent(new CustomEvent('tradegame-market'))}><Compass size={16} /> Explore markets</button></div>}
      </section>
      <div className="portfolio-note"><ShieldCheck size={15} /> This is a simulated portfolio. No real trades are placed.</div>
    </>
  );
}

function ActivityPage({ trades, allTrades, filter, setFilter, historyAsset, setHistoryAsset, historyDate, setHistoryDate }: {
  trades: Trade[]; allTrades: Trade[]; filter: 'all' | 'buy' | 'sell'; setFilter: (filter: 'all' | 'buy' | 'sell') => void;
  historyAsset: string; setHistoryAsset: (asset: string) => void; historyDate: string; setHistoryDate: (date: string) => void;
}) {
  const tradeAssets = [...new Map(allTrades.map((trade) => [assetKey(trade.asset), trade.asset])).values()];
  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">YOUR TRADING JOURNAL</span><h1>Activity</h1><p>A clear record of every move you've made.</p></div><div className="activity-count"><strong>{allTrades.length}</strong><span>total trades</span></div></div>
      <section className="panel activity-panel">
        <div className="activity-toolbar"><div className="filter-tabs">{(['all', 'buy', 'sell'] as const).map((item) => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item === 'all' ? 'All activity' : item === 'buy' ? 'Buys' : 'Sells'}</button>)}</div><div className="activity-filters"><select aria-label="Filter by asset" value={historyAsset} onChange={(event) => setHistoryAsset(event.target.value)}><option value="all">All assets</option>{tradeAssets.map((asset) => <option key={assetKey(asset)} value={assetKey(asset)}>{asset.symbol} · {asset.name}</option>)}</select><input aria-label="Filter by date" type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} /></div></div>
        {trades.length ? <div className="trade-list">{trades.map((trade) => <TradeRow key={trade.id} trade={trade} />)}</div> : <div className="empty-state"><div className="empty-icon"><Clock3 size={22} /></div><h3>{allTrades.length ? 'No trades match those filters' : 'Your story starts with a trade'}</h3><p>{allTrades.length ? 'Try adjusting your filters to see more activity.' : 'Your orders will show up here once you get started.'}</p></div>}
      </section>
    </>
  );
}

function TradeRow({ trade }: { trade: Trade }) {
  const buy = trade.side === 'buy';
  return <div className="trade-row"><div className={`trade-icon ${buy ? 'trade-buy' : 'trade-sell'}`}>{buy ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</div><div className="trade-description"><strong>{buy ? 'Bought' : 'Sold'} {trade.asset.name}</strong><span>{quantityFormat(trade.quantity)} {trade.asset.symbol} at {currency(trade.price)} · {new Date(trade.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div><div className="trade-value"><strong className={buy ? '' : 'positive'}>{buy ? '−' : '+'}{currency(trade.total)}</strong><small>{buy ? 'Purchase' : 'Proceeds'}</small></div></div>;
}

function SettingsPage({ preferences, account, showKeys, setShowKeys, onPreferences, onAccount, onExport, onImport, onReset, onTheme, notify }: {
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
      <div className="page-heading"><div><span className="eyebrow">MAKE IT YOURS</span><h1>Settings</h1><p>Manage your account, data sources, and preferences.</p></div></div>
      <div className="settings-layout">
        <section className="panel settings-section"><div className="settings-title"><div className="settings-icon"><Landmark size={18} /></div><div><h2>Market data</h2><p>Connect free APIs for real-time prices.</p></div></div>
          <div className="settings-field"><label htmlFor="provider-select">Primary stock data provider</label><select id="provider-select" value={preferences.stockProvider} onChange={(event) => updateStockProvider(event.target.value as Preferences['stockProvider'])}><option value="finnhub">Finnhub</option><option value="twelveData">Twelve Data</option></select><small>Your second provider is used automatically if the primary is unavailable and has a key saved.</small></div>
          <div className="settings-field"><label htmlFor="refresh-frequency">Price update frequency</label><select id="refresh-frequency" value={preferences.refreshInterval} onChange={(event) => updateRefreshInterval(event.target.value as Preferences['refreshInterval'])}><option value="live">Live polling · every 60 seconds</option><option value="hourly">Hourly · every 60 minutes</option></select><small>Live uses periodic API polling, not a streaming feed. Providers may delay data or limit free-tier requests.</small></div>
          <div className="settings-field"><label htmlFor="finnhub-key">Finnhub API key</label><div className="secret-input"><input id="finnhub-key" type={showKeys ? 'text' : 'password'} autoComplete="off" placeholder="Paste your free API key" value={finnhubKey} onChange={(event) => setFinnhubKey(event.target.value)} /><button className="icon-button" aria-label={showKeys ? 'Hide API keys' : 'Show API keys'} onClick={() => setShowKeys(!showKeys)}>{showKeys ? <EyeOff size={17} /> : <Eye size={17} />}</button></div><small>Get a free key at <a href="https://finnhub.io/register" target="_blank" rel="noreferrer">finnhub.io</a></small></div>
          <div className="settings-field"><label htmlFor="twelve-key">Twelve Data API key</label><div className="secret-input"><input id="twelve-key" type={showKeys ? 'text' : 'password'} autoComplete="off" placeholder="Paste your free API key" value={twelveDataKey} onChange={(event) => setTwelveDataKey(event.target.value)} /><button className="icon-button" aria-label={showKeys ? 'Hide API keys' : 'Show API keys'} onClick={() => setShowKeys(!showKeys)}>{showKeys ? <EyeOff size={17} /> : <Eye size={17} />}</button></div><small>Get a free key at <a href="https://twelvedata.com" target="_blank" rel="noreferrer">twelvedata.com</a></small></div>
          <button className="button button-primary settings-save" onClick={saveApiKeys}>Save API keys & refresh stocks</button>
          <div className="key-security"><ShieldCheck size={16} /><span>API keys are stored only in this browser's local storage and are visible to anyone using this device. They are never uploaded to TradeGame.</span></div>
        </section>
        <section className="panel settings-section"><div className="settings-title"><div className="settings-icon"><Wallet size={18} /></div><div><h2>Trading</h2><p>Adjust your practice account defaults.</p></div></div>
          <div className="settings-field"><label htmlFor="default-balance">Default starting balance</label><div className="input-with-prefix settings-money-input"><span>$</span><input id="default-balance" type="number" min="100" step="100" value={balance} onChange={(event) => setBalance(event.target.value)} /></div><small>Used when creating or resetting your simulated account.</small></div>
          <div className="settings-two-fields"><div className="settings-field"><label htmlFor="commission">Commission</label><div className="input-with-suffix"><input id="commission" type="number" min="0" max="10" step=".01" value={commission} onChange={(event) => setCommission(event.target.value)} /><span>%</span></div></div><div className="settings-field"><label htmlFor="slippage">Slippage</label><div className="input-with-suffix"><input id="slippage" type="number" min="0" max="10" step=".01" value={slippage} onChange={(event) => setSlippage(event.target.value)} /><span>%</span></div></div></div>
          <button className="button button-primary settings-save" onClick={saveTrading}>Save trading settings</button>
        </section>
        <section className="panel settings-section"><div className="settings-title"><div className="settings-icon"><Sparkles size={18} /></div><div><h2>Appearance</h2><p>Choose how TradeGame looks on this device.</p></div></div><div className="theme-options">{(['system', 'light', 'dark'] as const).map((theme) => <button key={theme} className={preferences.theme === theme ? 'theme-selected' : ''} onClick={() => onTheme(theme)}><span className={`theme-preview theme-${theme}`}><i /><i /><i /></span><span>{theme === 'system' ? 'System' : theme === 'light' ? 'Light' : 'Dark'}</span>{preferences.theme === theme && <Check size={15} />}</button>)}</div></section>
        <section className="panel settings-section"><div className="settings-title"><div className="settings-icon"><Download size={18} /></div><div><h2>Data & privacy</h2><p>Your portfolio lives in your browser. Take it with you.</p></div></div><div className="backup-actions"><button className="button button-secondary" onClick={onExport}><Download size={16} /> Export backup</button><label className="button button-secondary upload-button"><FileUp size={16} /> Import backup<input type="file" accept="application/json,.json" onChange={(event) => { void onImport(event.target.files?.[0]); event.currentTarget.value = ''; }} /></label></div><div className="reset-row"><div><strong>Reset your account</strong><span>Delete your virtual balance, holdings, and activity.</span></div><button className="button button-danger" onClick={onReset}>Reset account</button></div></section>
      </div>
      <div className="api-footnote"><HelpCircle size={15} /> Changing the default balance won't affect your current account.</div>
    </>
  );
}

export default App;
