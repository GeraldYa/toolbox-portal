# Toolbox Web Portal

A unified personal dashboard that aggregates self-hosted services, AI tools, media applications, and external links into a single, polished launcher interface. Designed for both LAN and WAN access with automatic network detection and Cloudflare tunnel support.

![Node.js](https://img.shields.io/badge/Node.js-22.x-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

## Features

### App Launcher
- **Categorized grid layout** -- services, media, AI tools, and external links organized in clean sections
- **Drag-and-drop reordering** -- iOS-style edit mode with wiggle animation; layout persists in localStorage
- **LAN/WAN toggle** -- automatic network detection routes to internal IPs or public domains accordingly
- **Bilingual UI** -- full Chinese/English toggle with i18n across all interface elements
- **PIN-protected access** -- external visitors see a PIN gate; local network bypasses automatically
- **Password-gated tools** -- individual tools can require separate authentication
- **Context menu** -- right-click to hide tools (LAN only)
- **Dynamic wallpapers** -- rotating background images with crossfade transitions

### Document Viewer (`/docs/`)
- **Markdown rendering** -- GFM support with syntax highlighting (highlight.js)
- **File tree sidebar** -- recursive directory browsing with search, sort by name or date
- **SSR for sharing** -- server-side rendered content injection for link previews and bot access
- **Short links** -- MD5-based 6-character short URLs (`/d/:id`) for easy document sharing
- **File management** -- delete documents directly from the viewer

### Usage Monitor (`/usage/`)
- **Real-time gauges** -- SVG ring gauges showing 5-hour, 7-day, and Sonnet utilization
- **Trend charts** -- Canvas-rendered historical graphs with 24h / 7d / 30d range selection
- **Automated collection** -- polls upstream API every 5 minutes, retains 30 days of history
- **Reset countdowns** -- shows time until each rate limit window resets

### Weather Widget
- **Open-Meteo integration** -- current temperature, conditions, and weather icons
- **WMO code mapping** -- human-readable descriptions with Chinese translations
- **30-minute cache** -- server-side caching to minimize API calls

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 22 |
| Server | Express 4 |
| Frontend | Vanilla JS, CSS (no build step) |
| Auth | SHA-256 hashed PINs/passwords, HMAC session tokens, timing-safe comparison |
| Weather | Open-Meteo API (free, no key required) |
| Docs | marked.js + highlight.js (CDN) |
| Fonts | Inter, Noto Sans SC, JetBrains Mono (Google Fonts) |
| Networking | Cloudflare Tunnel compatible, automatic LAN/WAN detection |

## Project Structure

```
toolbox/
├── server.js              # Express server: APIs, auth, SSR, weather, usage collector
├── package.json
├── .env.example           # Environment variable template
├── gen-icons.js           # One-off script: AI-generated app icons via Gemini
└── public/
    ├── index.html          # Main launcher page
    ├── app.js              # Launcher client: grid, drag-drop, i18n, weather, wallpapers
    ├── style.css           # Launcher styles (dark theme, glassmorphism)
    ├── robots.txt
    ├── icons/              # SVG and AI-generated PNG app icons
    ├── docs/               # Document viewer sub-app
    │   ├── index.html
    │   ├── docs.js
    │   └── docs.css
    └── usage/              # Usage monitor sub-app
        ├── index.html
        ├── usage.js
        └── usage.css
```

## Getting Started

### Prerequisites

- Node.js >= 18

### Installation

```bash
git clone https://github.com/GeraldYa/claude-toolbox.git
cd claude-toolbox
npm install
```

### Configuration

```bash
cp .env.example .env
# Edit .env with your values
```

Key settings:
- **`WEATHER_LAT` / `WEATHER_LON`** -- coordinates for the weather widget
- **`DOCS_DIR`** -- absolute path to your documents directory
- **`PROTECTED_HASH`** -- SHA-256 hash of the password for protected tools
- **`TOOLBOX_PIN_HASH`** -- SHA-256 hash of the 4-digit PIN for external access

Generate a hash:
```bash
echo -n "your-password" | sha256sum | cut -d' ' -f1
```

### Run

```bash
npm start
# Server starts at http://localhost:3080
```

### Tool Configuration

Tools are defined in the `TOOLS` array in `server.js`. Each tool has:

```javascript
{
  id: 'my-tool',
  category: 'services',           // services | media | ai | external
  name: { zh: '中文名', en: 'English Name' },
  description: { zh: '中文描述', en: 'English description' },
  external: 'https://...',        // URL for WAN access
  internal: 'http://192.168...',  // URL for LAN access (optional)
  protected: true,                // Require password (optional)
}
```

## Security

- All passwords and PINs are stored as SHA-256 hashes, never in plaintext
- Authentication uses `crypto.timingSafeEqual` to prevent timing attacks
- Document viewer enforces path traversal protection with `path.resolve` checks
- HMAC-based session tokens with server-restart rotation
- Local network detection via IP comparison and Cloudflare header inspection
- `noindex, nofollow` meta tags on all pages

## License

MIT
