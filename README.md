# 🎮 TradeGame

**A modern, risk-free paper-trading experience powered by live market data.**

Practice stock and crypto trading with virtual money, explore real markets, and track every position from one polished dashboard.

<div align="center">

[![Live Demo](https://img.shields.io/badge/Live_Demo-Open_App-0075eb?style=for-the-badge&logo=vercel&logoColor=white)](https://robinhood-vert-three.vercel.app)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescript.org/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)

</div>

---

## 📸 Screenshot

<!-- Add your app screenshot at docs/screenshot.png -->
<p align="center">
  <img src="./docs/screenshot.png" alt="TradeGame dashboard screenshot" width="900" />
</p>

> 💡 **Add a screenshot:** Save an app screenshot as `docs/screenshot.png`, then replace the placeholder above.

---

## ✨ Features

- 📊 **Live market overview** - Track featured stocks, ETFs, and cryptocurrencies
- 🔎 **Asset search** - Find stocks and crypto across integrated market providers
- 💹 **Interactive charts** - Explore price history across multiple time ranges
- 💰 **Virtual trading** - Buy and sell with configurable starting cash
- 💼 **Portfolio tracking** - Monitor holdings, cash, returns, and account value
- 📝 **Trade history** - Review and filter every simulated transaction
- ⭐ **Watchlist** - Save assets you want to follow
- 🌗 **Light and dark themes** - Switch to the look that works for you
- 💾 **Backup and restore** - Export and import your account locally
- 🔒 **Local-first** - Account data is stored in browser storage
- ⚙️ **Customizable settings** - Set balance, refresh mode, commission, and slippage

## 🚀 Getting Started

### Prerequisites

- Node.js 18 or newer
- npm

### Installation

```bash
git clone https://github.com/euro-tree/robinhood.git
cd robinhood
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

### Production Build

```bash
npm run build
npm run preview
```

## 🔑 Market Data

Crypto quotes and history are available through free public market providers.

For stock and ETF data, open **Settings** and configure a supported provider:

| Provider | API key |
| --- | --- |
| [Finnhub](https://finnhub.io/) | Required for stock search, quotes, and charts |
| [Twelve Data](https://twelvedata.com/) | Required when selected as the stock provider |

API keys are saved only in browser preferences and are excluded from exported account backups.

## 🛠️ Tech Stack

- [React](https://react.dev/)
- [TypeScript](https://www.typescript.org/)
- [Vite](https://vite.dev/)
- [Lucide React](https://lucide.dev/)
- Browser `localStorage` and IndexedDB caching

## 🧭 App Pages

| Page | Purpose |
| --- | --- |
| Overview | Account summary and featured markets |
| Markets | Search, browse, watch, and trade assets |
| Portfolio | Holdings and performance |
| Activity | Filterable buy and sell history |
| Settings | Preferences, backup, and account reset |

## ⚠️ Disclaimer

**TradeGame is a paper-trading simulation.** It does not execute real trades or invest real money. Market data may be delayed or unavailable, and nothing in this app is financial advice.

---

<div align="center">

Built for learning, practice, and market curiosity. 📈

</div>
