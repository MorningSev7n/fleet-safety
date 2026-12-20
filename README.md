# Fleet Safety – Driver Fatigue & Distraction Detection

A laptop webcam watches the driver. If they close their eyes, yawn, look away or pick up a phone, the app sounds an alarm and speaks a warning. Each event is saved with a photo and appears on a live dashboard, which you can also open on a phone.

**Who it's for:** an SME fleet owner who can't ride along with every driver. The dashboard shows who is tired or distracted, when it happens and how serious it is, so the owner knows which drivers need coaching.

All data is synthetic, and every tool used is free and open source.

**Live dashboards** (same data):
- Web: https://fleet-safety-flame.vercel.app
- Streamlit: https://fleet-safety-lxq8ohkanuem5juopscqut.streamlit.app (if asleep, click wake up and wait ~30s)

---

## What you need

- A **Mac or Windows** laptop with a webcam. It's tested on Mac. Windows support is new and hasn't been tested yet, so please report whether the alarm sounds.
- **Python 3.11**. Mac: check with `python3.11 --version`, and if it's missing, run `brew install python@3.11`. Windows: install it from python.org, then check with `py -3.11 --version`.
- Internet access the first time, to install packages and download the phone-detection model (5 MB).

## Setup (one time, about 5 minutes)

```bash
git clone https://github.com/MorningSev7n/fleet-safety.git
cd fleet-safety
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

On **Windows**, replace the two venv lines with:

```bat
py -3.11 -m venv .venv
.venv\Scripts\activate
```

Download the YOLO phone-detection model into `models/`:

```bash
python -c "from ultralytics import YOLO; YOLO('models/yolo26n.pt')"
```

You don't need a `.env` file to run everything on your laptop. You only need one for the online dashboard (next section).

## Online dashboard (optional)

The detector always runs on the laptop. To show its events and photos on the online dashboard, both share one free **Supabase** Postgres database:

1. Copy `.env.example` to `.env` and set `DATABASE_URL=` to your Supabase **Session pooler** connection string (with your real password).
2. Fill it with demo data once: `python scripts/seed.py` and `python scripts/seed_behavior.py`.
3. On share.streamlit.io, deploy this repo with main file `src/dashboard.py`, and add the same line in **Secrets**: `DATABASE_URL = "postgresql://..."`.

**Back to offline:** leave `DATABASE_URL=` empty in `.env`. The detector and the local dashboard then use `data/events.db` again.

## Telegram owner alert (optional)

When an alert reaches HIGH severity (eyes closed 2 s, phone 3 s, looking away 4 s), or a fatigue warning appears, the owner gets one text message (driver id, event, time; max one per minute). It never slows the camera or siren, and does nothing if the values are empty.

1. In Telegram, message **@BotFather**, send `/newbot`, follow the steps, and copy the token.
2. Send your new bot any message, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and copy the number at `"chat":{"id":...}`.
3. Put them in `.env` as `TELEGRAM_BOT_TOKEN=` and `TELEGRAM_CHAT_ID=` (never commit `.env`).
4. Run the detector and close your eyes for about 3 seconds.

## Gemini driver summary (optional)

On the Streamlit dashboard, the **Driver summary** tab writes a short coaching note about one driver. Without a key or internet it shows a basic rule-based summary instead.

1. Get a free key at https://aistudio.google.com/apikey (sign in, **Create API key**).
2. Put it in `.env` as `GEMINI_API_KEY=` (never commit `.env`).
3. Restart `streamlit run src/dashboard.py`, open **Driver summary**, pick a driver and click **Write summary**.

Only the driver id, score and event counts are sent. On the free tier Google may use them to improve its products, which is fine for this synthetic data but check before using real drivers.

## Next.js dashboard (`web/`)

A cleaner dashboard that reads the same Supabase database as the Streamlit one. Needs Node.js 20 or newer.

Run it on your laptop:

```bash
cd web
cp .env.example .env.local     # then set DATABASE_URL= to the same value as in .env
npm install
npm run dev                    # open http://localhost:3000
```

Four pages: **Overview** (who needs you now), **Drivers** (per-driver analytics with Gemini suggestions), **Live** and **History** (all records and exports). For the suggestions, add `GEMINI_API_KEY=` to `web/.env.local`, and to the Vercel environment variables.

`npm test` checks the driver-score rules (they match `src/scoring.py`). The database is read only on the server, so `DATABASE_URL` never reaches the browser.

Deploy on Vercel: import this repo, set **Root Directory** to `web`, add the environment variable `DATABASE_URL` (the Supabase Session pooler string), and deploy.

## Run

Every new terminal starts the same way:

```bash
cd fleet-safety
source .venv/bin/activate      # Windows: .venv\Scripts\activate
```

**1. Load demo data** (run once only: `seed.py` adds 40 more events every time it runs):

```bash
python scripts/seed.py
python scripts/seed_behavior.py
```

This adds 40 fake webcam events and 40 fake driving events (braking, cornering, speeding).

**2. Start the webcam monitor** (terminal 1):

```bash
python src/detector.py
```

The first time, your computer asks for camera access. Allow it, then run the command again if needed.
For the first 5 seconds, look at the camera normally while it calibrates to your eyes.

| Key | Action |
|---|---|
| **C** | Recalibrate (a new driver sits down) |
| **Q** | Quit |

**3. Start the dashboard** (terminal 2):

```bash
streamlit run src/dashboard.py
```

The first time, Streamlit asks for an email in the terminal. Just press **Enter** to skip.
It opens in your browser. To view it on a phone, open the **Network URL** that Streamlit prints. The phone must be on the same Wi-Fi.

## Try it (demo flow)

1. Close your eyes for about 1.5 seconds. You hear a chime, then a siren and "Wake up. Eyes on the road."
2. Hold a phone up near your face. It's flagged as PHONE with the warning "Put the phone down."
3. Yawn, or turn your head away. These are flagged too.
4. On the dashboard, the event shows under **Live now** within about 3 seconds, with its photo.
5. **Driver monitoring** tab: webcam events by day and by type, KPIs, records and export.
6. **Driving behaviour** tab: driver scores (100 minus points per 8 hours driven; hours are simulated), events by type and by day.
7. Filter by driver, event type or date. Every chart updates. Download the records as CSV, TSV, Excel or XML.

## Features

- **Fatigue and distraction detection:** eyes closed (eye aspect ratio), yawning, head turned away, phone use (YOLO)
- **Per-driver calibration:** sets the eye limit to 75% of your normal eye openness, so glasses and narrow eyes work
- **PERCLOS fatigue meter:** the share of the last 60 seconds with eyes closed. Above 15%, it shows "TAKE A BREAK" and logs a FATIGUE event
- **Real-time alert:** a chime for the first 2 seconds, then a siren and a spoken warning
- **Camera HUD:** shows the status (ATTENTIVE / DROWSY / ALERT / NO FACE), countdown rings, gauges, and a confirmation each time an event is logged
- **Live dashboard:** 4 charts, 3 filters, driver scores, event photos, and export to 4 formats

## Troubleshooting

| Problem | Fix |
|---|---|
| Black window or "could not open camera" | Mac: System Settings → Privacy & Security → Camera → turn on Terminal (or your editor). Windows: Settings → Privacy & security → Camera → allow desktop apps. Then restart the terminal |
| Alerts fire too easily or not at all | Press **C** to recalibrate. Sit facing the camera in good light |
| No sound | Check the volume and that it isn't muted |
| Phone can't open the dashboard | Use the **Network URL**, not the Local one, with both devices on the same Wi-Fi |
| `Could not load YOLO model` | Run the model download command from Setup again |
| Dashboard is empty | Run the two `seed` scripts |

## Tests

```bash
python tests/test_calibration.py
python tests/test_perclos.py
python tests/test_db_snapshot.py
python tests/test_alarm_commands.py
python tests/test_notify.py
python tests/test_summary.py
python tests/test_scoring.py
```

## Folders

```
src/              the app: detector, dashboard, database, severity, scoring
src/detection/    face checks, phone check, alarm, HUD
scripts/          demo data + eye-calibration check (run by hand)
tests/            plain-assert checks, run with python
.streamlit/       dashboard dark theme
data/             events.db + snapshots (created on first run, not in git)
models/           yolo26n.pt (downloaded in Setup, not in git)
```

## Free stack

Python, OpenCV, MediaPipe Face Mesh, Ultralytics YOLO, SQLite, Streamlit, Plotly, and pandas, all run locally. Optional online dashboard: Supabase (free Postgres) and Streamlit Community Cloud.
