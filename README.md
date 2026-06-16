# MedAI Analytics Dashboard

A fully client-side analytics dashboard for your Medical AI content channel.
No server, no database — all data is embedded in `data/data.js` and rendered in the browser.

---

## Project structure

```
medai-dashboard/
├── index.html                ← Entry point
├── vercel.json               ← Vercel deployment config
├── .gitignore
│
├── css/
│   ├── base.css              ← Design tokens, resets
│   ├── upload.css            ← Upload screen
│   ├── dashboard.css         ← Topbar, tabs, filter bar
│   ├── components.css        ← KPI cards, charts, tables, heatmaps
│   └── slidepanel.css        ← Right slide-in detail panel
│
├── js/
│   ├── bundle.js             ← All JS modules concatenated (the file browsers load)
│   ├── store.js              ← Global data store
│   ├── utils.js              ← Formatting, date parsing, DOM helpers
│   ├── upload.js             ← File upload + data loader
│   ├── filters.js            ← Date range state
│   ├── charts.js             ← Chart.js factory
│   ├── slidepanel.js         ← Slide-in detail panel
│   ├── app.js                ← Tab switching, render orchestration
│   └── panels/
│       ├── overview.js
│       ├── twitter.js
│       ├── linkedin.js
│       ├── youtube.js
│       └── combined.js
│
├── data/
│   └── data.js               ← Your actual data (generated from export files)
│
└── scripts/
    └── generate_data.py      ← Re-run each month with new exports
```

---

## How it works

On page load, `data/data.js` is loaded automatically. It contains a `const DATA = {...}` with all four platforms. The dashboard skips the upload screen and goes directly to the full dashboard.

---

## Updating data each month (local workflow)

**Requirements:** Python 3, pandas, openpyxl, LibreOffice (for .xls conversion)

```bash
pip install pandas openpyxl

python3 scripts/generate_data.py \
  --tw   Twitter_Impressions.csv \
  --li   Linkedin_Content_Analytics.xls \
  --lif  Linkedin_Follower_Analytics.xls \
  --yt   Youtube_Content_Chart.xlsx \
  --out  data/data.js
```

Then commit and push — Vercel redeploys automatically.

---

## Deploying to Vercel

### First deployment (one time only)

**Option A — Vercel CLI (recommended)**

```bash
# 1. Install Vercel CLI
npm install -g vercel

# 2. From the project folder
cd medai-dashboard
vercel login          # opens browser, sign in with GitHub/Google/email

# 3. Deploy
vercel

# Answer the prompts:
#   Set up and deploy? → Y
#   Which scope? → your personal account
#   Link to existing project? → N
#   Project name? → medai-analytics (or any name)
#   Directory? → ./ (current directory, just press Enter)
#   Override settings? → N

# 4. Your URL appears:
#   ✅  Production: https://medai-analytics.vercel.app
```

**Option B — Vercel dashboard (no CLI)**

1. Go to https://vercel.com → click **Add New Project**
2. Click **Import Git Repository** → connect GitHub if not already
3. Push this project to a GitHub repo first (see below)
4. Select the repo → Vercel auto-detects static site → click **Deploy**

---

### Push to GitHub (required for Option B or auto-deploy)

```bash
# From inside medai-dashboard/
git init
git add .
git commit -m "initial dashboard"

# Create a repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/medai-analytics.git
git branch -M main
git push -u origin main
```

Once connected to GitHub, every `git push` auto-redeploys on Vercel.

---

### Re-deploying after new data

```bash
# 1. Generate fresh data.js with new export files
python3 scripts/generate_data.py \
  --tw   Twitter_Impressions.csv \
  --li   Linkedin_Content_Analytics.xls \
  --lif  Linkedin_Follower_Analytics.xls \
  --yt   Youtube_Content_Chart.xlsx

# 2. Commit and push
git add data/data.js
git commit -m "data: update to July 2026 exports"
git push

# Vercel detects the push and redeploys in ~30 seconds.
# Your URL stays the same.
```

---

## Using the dashboard

**5 tabs:**

| Tab | What's inside |
|-----|--------------|
| Overview | Cross-platform KPIs, Twitter vs LinkedIn trend, YouTube bar, reach donut |
| Twitter / X | Metric selector, dual-axis trend, engagement donut, DOW heatmap |
| LinkedIn | Impressions + eng. rate, follower chart, heatmap, sortable post table |
| YouTube | Per-video bar chart, Shorts vs Long-form, CTR scatter, video table |
| Combined | Paper matching across platforms, stacked engagement bar, full table |

**Slide-in detail panel:**
- Twitter: click any point on the trend chart → day breakdown + nearby LI/YT content
- LinkedIn: click any bar on the chart OR any table row → full post text + all metrics
- YouTube: click any bar in the per-video chart OR any table row → full video stats vs channel average

**Filters:**
- Preset buttons: 7d / 30d / 90d / All
- Custom date picker: set any range, click Apply

**Upload screen:**
Still accessible via the "Update files" button in the top bar. Use this if you want to upload new files directly in the browser without running the Python script.

---

## Libraries (loaded from CDN)

| Library | Version | Purpose |
|---------|---------|---------|
| Chart.js | 4.4.1 | All charts |
| SheetJS (xlsx) | 0.18.5 | In-browser Excel/CSV parsing |

No npm, no build step, no framework.
