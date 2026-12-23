import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, Check, Menu, Moon, Search, Settings, ShieldCheck, Sun } from 'lucide-react';
import type { Account, Asset, Candle, Preferences, Quote, Trade } from './types';
import { cents, precision, quantityFormat } from './lib/money';
import { getAssetLogos, getBatchQuotes, getHistory, getQuote, searchAssets } from './lib/dataProviders';
import { defaultAccount, exportAccount, importAccount, loadAccount, loadPreferences, saveAccount, savePreferences } from './lib/storage';
import { assetKey, featured, localDateKey, navItems } from './lib/appConfig';
import type { Page, Range } from './lib/appConfig';
import {
  ActivityPage, AssetDetail, Dashboard, MarketPage, Onboarding, PortfolioPage, SettingsPage,
  StockLogosContext,
} from './components/AppViews';

function App() {
  const [account, setAccount] = useState<Account>(loadAccount);
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  const [page, setPage] = useState<Page>('home');
  const [selected, setSelected] = useState<Asset | null>(null);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [stockLogos, setStockLogos] = useState<Record<string, string>>({});
  const requestedLogoKeys = useRef(new Set<string>());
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
  const [isDark, setIsDark] = useState(false);

  const visibleAssets = useMemo(() => {
    const all = [...featured, ...account.watchlist, ...account.holdings.map((holding) => holding.asset)];
    return [...new Map(all.map((asset) => [assetKey(asset), asset])).values()];
  }, [account.holdings, account.watchlist]);
  const updateAssets = useMemo(() => {
    const all = [...visibleAssets, ...results, ...(selected ? [selected] : [])];
    return [...new Map(all.map((asset) => [assetKey(asset), asset])).values()];
  }, [results, selected, visibleAssets]);

  useEffect(() => {
    const requests = updateAssets
      .flatMap((asset) => {
        const requestKey = `${preferences.stockProvider}:${preferences.finnhubKey}:${preferences.twelveDataKey}:${assetKey(asset)}`;
        if (requestedLogoKeys.current.has(requestKey)) return [];
        requestedLogoKeys.current.add(requestKey);
        return [{ asset, requestKey }];
      });

    void getAssetLogos(
      requests.map(({ asset }) => asset),
      preferences.finnhubKey,
      preferences.twelveDataKey,
      preferences.stockProvider,
    ).then((logos) => {
      setStockLogos((current) => ({
        ...current,
        ...Object.fromEntries(logos),
      }));
    });
  }, [preferences.finnhubKey, preferences.stockProvider, preferences.twelveDataKey, updateAssets]);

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
    const assets = [...new Map([...updateAssets, ...additionalAssets].map((asset) => [assetKey(asset), asset])).values()];
    setRefreshing(true);
    try {
      await refreshQuotes(assets, true);
    } finally {
      setRefreshing(false);
    }
  }, [refreshQuotes, updateAssets]);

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
      setQuotes((current) => ({ ...current, [assetKey(selected)]: quote }));
      setHistory(candles);
    }).catch((error: unknown) => {
      if (!active) return;
      setQuoteError(error instanceof Error ? error.message : 'Market data is currently unavailable.');
      setHistory([]);
    }).finally(() => {
      if (active) setChartLoading(false);
    });
    return () => { active = false; };
  }, [selected, range, preferences.finnhubKey, preferences.twelveDataKey, preferences.stockProvider]);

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

  const currentQuote = selected ? quotes[assetKey(selected)] ?? null : null;
  const quantityNumber = Math.round((Number(quantity) || 0) * 100_000_000) / 100_000_000;
  const slippage = tradeSide === 'buy' ? 1 + account.slippage : 1 - account.slippage;
  const executionPrice = currentQuote ? currentQuote.price * slippage : 0;
  const gross = cents(quantityNumber * executionPrice);
  const fee = cents(gross * account.commission);
  const estimatedTotal = tradeSide === 'buy' ? cents(gross + fee) : cents(gross - fee);
  const owned = selected ? account.holdings.find((holding) => assetKey(holding.asset) === assetKey(selected))?.quantity ?? 0 : 0;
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
    const index = holdings.findIndex((holding) => assetKey(holding.asset) === assetKey(selected));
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
      watchlist: buy && !account.watchlist.some((item) => assetKey(item) === assetKey(selected))
        ? [...account.watchlist, selected]
        : account.watchlist,
    });
    setTradeMessage(`${buy ? 'Bought' : 'Sold'} ${quantityFormat(quantityNumber)} ${selected.symbol}`);
    setQuantity('');
    setReviewingOrder(false);
    notify(`${buy ? 'Buy' : 'Sell'} order completed`);
  };

  const toggleWatchlist = (asset: Asset) => {
    const exists = account.watchlist.some((item) => assetKey(item) === assetKey(asset));
    persistAccount({
      ...account,
      watchlist: exists ? account.watchlist.filter((item) => assetKey(item) !== assetKey(asset)) : [...account.watchlist, asset],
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
    const quote = quotes[assetKey(holding.asset)];
    return sum + holding.quantity * (quote?.price ?? holding.averageCost);
  }, 0));
  const totalReturn = cents(portfolioValue - account.startingBalance);
  const totalReturnPercent = account.startingBalance ? totalReturn / account.startingBalance * 100 : 0;
  const holdingsValue = cents(account.holdings.reduce((sum, holding) => sum + holding.quantity * (quotes[assetKey(holding.asset)]?.price ?? holding.averageCost), 0));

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
      setIsDark(dark);
    };
    applyTheme();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [preferences.theme]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSelected(null);
        setPage('market');
        setMenuOpen(false);
        window.setTimeout(() => {
          document.getElementById('market-search-input')?.focus();
        }, 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleQuickTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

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
        isWatched={account.watchlist.some((item) => assetKey(item) === assetKey(selected))}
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
        return <Dashboard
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

  const currentNavLabel = selected
    ? 'Markets'
    : navItems.find((item) => item.id === page)?.label ?? 'Settings';

  return (
    <StockLogosContext.Provider value={stockLogos}>
    <div className="app-shell">
      <div className="ambient-bg" aria-hidden="true" />
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <button className="brand" onClick={() => goTo('home')} aria-label="Go to Overview">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <path d="M5 17L10.2 11.4L13.8 14.5L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M14.5 7H19V11.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="brand-wordmark">Trade<span className="brand-accent">Game</span></span>
          <span className="brand-pill">SIM</span>
        </button>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${page === id && !selected ? 'active' : ''}`} onClick={() => goTo(id)}>
              <span className="nav-icon-wrap"><Icon size={18} strokeWidth={2} /></span>
              <span>{label}</span>
              {id === 'activity' && account.trades.length > 0 && <span className="nav-count">{account.trades.length}</span>}
              {id === 'portfolio' && account.holdings.length > 0 && <span className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="sidebar-metal-card" onClick={() => goTo('market')}>
            <div className="metal-card-glow" aria-hidden="true" />
            <div className="metal-card-top">
              <span className="metal-chip" aria-hidden="true" />
              <span className="metal-badge">ULTRA SIM</span>
            </div>
            <strong>Zero-risk trading</strong>
            <p>Live market prices with virtual funds. Build conviction first.</p>
            <span className="metal-cta">Explore markets <ArrowRight size={13} /></span>
          </button>

          <button className={`nav-item ${page === 'settings' && !selected ? 'active' : ''}`} onClick={() => goTo('settings')}>
            <span className="nav-icon-wrap"><Settings size={18} strokeWidth={2} /></span>
            <span>Settings</span>
          </button>
          <div className="sidebar-footer"><ShieldCheck size={13} /> Virtual funds only · Real data</div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
            <div className="breadcrumb">
              <span>{currentNavLabel}</span>
              {selected && <><span className="crumb-slash">/</span><strong>{selected.symbol}</strong></>}
            </div>
          </div>

          <button
            className="topbar-search"
            onClick={() => {
              setSelected(null);
              setPage('market');
              window.setTimeout(() => document.getElementById('market-search-input')?.focus(), 40);
            }}
            aria-label="Search markets"
          >
            <Search size={15} />
            <span>Search stocks, ETFs, crypto...</span>
            <kbd>⌘K</kbd>
          </button>

          <div className="topbar-actions">
            <div className="market-status"><span className="status-dot" /> Live feed</div>
            <button
              className="icon-button theme-toggle-btn"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleQuickTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => notify('All market feeds are running normally.')}>
              <Bell size={17} />
              <span className="notification-dot" />
            </button>
            <button className="user-avatar" onClick={() => goTo('settings')} aria-label="Account settings">
              <span>TG</span>
            </button>
          </div>
        </header>
        {!account.onboarded && <Onboarding balance={onboardingBalance} setBalance={setOnboardingBalance} onSubmit={finishOnboarding} />}
        <div className="page-content">{renderPage()}</div>
        <footer className="legal-footer">TradeGame is a paper-trading simulation. No real money is invested. Not financial advice.</footer>
      </main>
      {!storageAvailable && <div className="storage-warning"><ShieldCheck size={16} /> Browser storage is unavailable. Changes may not persist.</div>}
      {toast && <div className="toast"><Check size={16} /><span>{toast}</span></div>}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 4).map(({ id, label, icon: Icon }) => (
          <button key={id} className={page === id && !selected ? 'active' : ''} onClick={() => goTo(id)}>
            <span className="mobile-nav-icon"><Icon size={19} strokeWidth={page === id && !selected ? 2.4 : 1.9} /></span>
            <span>{label}</span>
          </button>
        ))}
        <button className={page === 'settings' && !selected ? 'active' : ''} onClick={() => goTo('settings')}>
          <span className="mobile-nav-icon"><Settings size={19} strokeWidth={page === 'settings' && !selected ? 2.4 : 1.9} /></span>
          <span>Settings</span>
        </button>
      </nav>
    </div>
    </StockLogosContext.Provider>
  );
}

export default App;
