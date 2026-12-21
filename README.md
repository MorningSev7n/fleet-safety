# Fleet Safety – Driver Fatigue & Distraction Detection

A camera watches the driver. If they close their eyes, yawn, look away or pick up a phone, it sounds an alarm and speaks a warning on the spot. The fleet owner sees every event, with a photo, on a live dashboard and gets a Telegram message when it's serious.

**Live dashboard:** https://fleet-safety-flame.vercel.app

## Use case

An owner of a small fleet (5 to 50 vans, trucks or delivery vehicles) can't ride along with every driver. Today they find out a driver was tired or on the phone only after a complaint, a near miss or a crash. This prototype gives them two things:

- **For the driver:** an alarm in the cab the moment their attention slips, before it becomes a crash.
- **For the owner:** a dashboard showing who is tired or distracted, when it happens and how serious it is, so they know which drivers to coach and which shifts are too long.

## Problem

### It costs lives

- About **1.19 million people die on the world's roads every year** (WHO, *Global status report on road safety 2023*), and many more are injured.
- **Fatigue and distraction are among the main human causes.** A driver who nods off for two seconds at 80 km/h travels more than 40 metres blind. WHO reports that drivers using a phone are about **4 times more likely to crash**.
- **Commercial drivers are the most exposed.** Long shifts, night driving, tight delivery windows and pay per trip all push drivers to keep going when they should stop. When a heavy vehicle crashes, the people around it (pedestrians, riders, other cars) pay the highest price.

### It costs the business

For a small fleet, one serious crash can wipe out a year's profit:

- **Direct costs:** vehicle repair or replacement, damaged cargo, towing, medical bills.
- **Downtime:** the vehicle is off the road, deliveries are late or lost, and customers leave.
- **Insurance:** claims raise premiums for the whole fleet, and some insurers drop high-risk fleets.
- **Liability:** if a tired or distracted driver injures someone, the owner can face lawsuits, fines and damage to their name.
- **People:** injured drivers, sick leave, staff turnover and the cost of hiring and training replacements.

### Small fleets can't see it coming

- **They find out too late.** GPS trackers show where a vehicle is, not whether the driver is awake. Dashcams record, but nobody watches hours of footage; they are only checked after a crash.
- **Existing driver-monitoring systems are built for big fleets.** They come with expensive hardware, long contracts and enterprise pricing that a 10-vehicle business can't justify.

### How this lessens it

| Risk | What the system does |
|---|---|
| Driver nods off | Alarm and spoken warning within 1.5 to 2 seconds of closed eyes, before the vehicle leaves the lane |
| Driver keeps going while tired | The fatigue meter (PERCLOS) spots the build-up over a minute and tells them to take a break, before the first microsleep |
| Phone use | Flagged on the spot with "Put the phone down", and the owner sees how often it happens |
| Owner doesn't know | A Telegram message for every serious event, so they can call the driver right away |
| Same habits repeat | Scores per shift and coaching notes show which drivers to talk to, so behaviour changes over weeks, not after a crash |
| Shifts are too long | Fatigue events by time of day show when drivers wear out, so the owner can plan shorter shifts or more breaks |
| Insurance and liability | A record of events and coaching shows that the fleet manages driver safety, which supports lower premiums and defends against claims |

**Fewer crashes means drivers and the public get home safe, and the business saves on repairs, downtime and insurance.** Phase 2 includes a pilot to measure exactly how much.

## Solution

A low-cost driver-monitoring system built on free and open-source tools:

1. **Detects in real time, on the device.** Computer vision checks the driver's eyes, mouth, head direction and hands many times a second. No video is streamed to the cloud.
2. **Warns the driver at once.** A chime, then a siren and a spoken warning ("Wake up. Eyes on the road.").
3. **Tells the owner.** Each event is logged with a photo and a severity (LOW, MEDIUM, HIGH), shown on a live dashboard within seconds, and HIGH events trigger a Telegram message.
4. **Turns events into coaching.** Each driver gets a safety score per 8-hour shift, and an AI-written coaching note (Gemini) says what to work on.

## What's real today and what's simulated

| Part | Status |
|---|---|
| Eyes closed, yawning, looking away, phone use, fatigue (PERCLOS) | **Real.** Detected live from the webcam |
| Alarm, spoken warning, Telegram alert | **Real** |
| Live web dashboard, photos, exports | **Real** |
| Gemini coaching notes | **Real** (with a rule-based fallback offline) |
| Harsh braking, harsh cornering, speeding | **Simulated.** Synthetic events, because a laptop has no motion sensor or GPS |
| Hours driven per driver | **Simulated.** A real fleet would take them from trip logs or GPS |
| Drivers 001 to 005 | **Synthetic demo data.** DRIVER_006 is the live demo driver at the webcam |

## Architecture

```mermaid
flowchart LR
    CAM[Webcam] --> DET

    subgraph LAPTOP[In the cab: laptop today, edge box in Phase 2]
        DET[detector.py<br/>MediaPipe Face Mesh: eyes, yawn, head<br/>YOLO: phone]
        DET --> ALARM[Chime, siren,<br/>spoken warning]
        DET --> SEV[Severity<br/>LOW / MEDIUM / HIGH]
    end

    SEV --> DB[(Database<br/>Supabase Postgres online<br/>SQLite offline)]
    SEV -->|HIGH or fatigue| TG[Telegram<br/>owner alert]
    SEED[Seed scripts<br/>synthetic driving events] --> DB

    DB --> WEB[Next.js dashboard<br/>on Vercel]
    WEB --> GEM[Gemini<br/>coaching notes]
```

**How detection works**

- **Eyes closed:** eye aspect ratio from MediaPipe face landmarks. Each driver is calibrated in the first 5 seconds, and the limit is set to 75% of their normal eye openness, so glasses and narrow eyes work.
- **Fatigue:** PERCLOS, the share of the last 60 seconds with eyes closed. Above 15%, it shows "TAKE A BREAK" and logs a FATIGUE event.
- **Yawning and looking away:** mouth opening and head direction from the same landmarks.
- **Phone use:** a small YOLO model finds a phone near the face.
- **Severity:** set by how long the event lasts (for example, eyes closed 2 s, phone 3 s or looking away 4 s is HIGH).

**Data model:** two tables.

- `events`: camera events (time, driver, vehicle, type, duration, severity, photo).
- `driving_events`: driving behaviour (time, driver, vehicle, type, measured value, limit, severity).

**Scoring:** each driver starts at 100 per 8-hour shift and loses points per event: LOW 2, MEDIUM 5, HIGH 10. Drowsiness events count 1.5 times as much. A yawn, or a phone seen for under a second, costs nothing. 90 and above is Excellent, 75 Good, 60 Needs Improvement, below that Poor. The same rules live in `src/scoring.py` and `web/lib/scoring.ts`, and tests keep them in step.

**Privacy by design:** video never leaves the device. Only the event, its severity and one photo are uploaded. The database is read only on the server, so its password never reaches the browser.

## Phase 2: making it production and business ready

The prototype proves the detection and the dashboard work. To put it in real vehicles for paying customers, this is what's needed.

### 1. Hardware in the vehicle

We recommend a small, custom in-cab box rather than a phone app: a phone on the dashboard would clash with phone-use detection, and drivers take their phones with them.

- [ ] **Edge computer** (Raspberry Pi 5 with an AI accelerator, or NVIDIA Jetson Orin Nano) to replace the laptop and run the same detector
- [ ] **Infrared camera with IR lights**, so detection works at night and through sunglasses
- [ ] **Motion sensor (accelerometer and gyroscope)** to measure harsh braking, harsh cornering and sudden swerves for real, replacing the simulated events
- [ ] **GPS** for real speed (speeding events), where each event happened, and real hours driven
- [ ] **OBD-II or CAN connection** (optional) for speed straight from the vehicle and to know when the ignition is on
- [ ] **4G modem**, with events stored on the box when there's no signal and sent once it reconnects
- [ ] **Speaker** for the alarm, and power from the vehicle's 12 V supply with safe shutdown
- [ ] **Rugged enclosure and mount** that survives heat, vibration and dust, and doesn't block the driver's view

### 2. Software on the device

- [ ] Starts on its own when the ignition turns on, with no keyboard or screen
- [ ] Driver sign-in at the start of a shift (QR code, NFC card or face match), so events go to the right driver
- [ ] Automatic recalibration when a new driver sits down
- [ ] Health checks: camera blocked or covered, no face for too long, device offline, disk full
- [ ] Remote software and model updates, rolled out to a few vehicles first

### 3. Cloud backend

- [ ] An ingestion API that devices send events to, instead of writing straight to the database
- [ ] Each device has its own identity and key, which can be revoked if a box is lost
- [ ] Photos in object storage instead of the database
- [ ] Many fleets on one system, each seeing only its own data (row-level security)
- [ ] Owner and manager logins with roles, and audit logs of who viewed what
- [ ] Device management: register, assign to a vehicle, see its status
- [ ] Backups, monitoring and alerts when the service is down

### 4. Detection accuracy

- [ ] Collect real (consented) cabin footage across day, night, glasses, sunglasses, masks, hats and different faces
- [ ] Measure missed events and false alarms, and set targets for both
- [ ] Tune the limits for real cabins (camera angle, vibration, sunlight)
- [ ] Add seat-belt and smoking detection if customers want them

### 5. Legal, privacy and safety

- [ ] Written driver consent, and a clear policy on what's recorded and why
- [ ] Follow the local data protection law where the fleet operates
- [ ] Decide how long data and photos are kept, and delete them after that
- [ ] Drivers can see their own events and challenge them
- [ ] Use a paid AI plan, or remove names before sending, so driver data isn't used to train models
- [ ] Check vehicle rules for in-cab devices and that the alarm doesn't startle the driver into danger

### 6. Business

- [ ] Pricing: a one-time hardware cost plus a monthly fee per vehicle
- [ ] A pilot with 1 to 3 small fleets to prove fewer incidents and measure false alarms
- [ ] Installation guide and support process (who fits the box, who fixes it)
- [ ] Owner reports: weekly summary per driver, trends, before-and-after the pilot
- [ ] Success measures: fewer high-severity events per shift, fewer incidents, drivers still on board
- [ ] Possible partners: insurers (lower premiums for safer fleets) and telematics resellers

### 7. Dashboard features

- [ ] Map of where events happen (from GPS)
- [ ] Trip and shift views, and alerts for shifts that are too long
- [ ] Coaching tracking: note given, did the score improve
- [ ] Driver mobile view of their own score

---

# For developers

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

You don't need a `.env` file to run the detector on its own. You need one to send events to the dashboard (next section).

## Database

The detector and the dashboard share one free **Supabase** Postgres database:

1. Copy `.env.example` to `.env` and set `DATABASE_URL=` to your Supabase **Session pooler** connection string (with your real password).
2. Fill it with demo data once: `python scripts/seed.py` and `python scripts/seed_behavior.py`.

**Offline:** leave `DATABASE_URL=` empty in `.env`. The detector still works and saves events to `data/events.db`, but the dashboard only reads Supabase, so they won't show there until you go back online.

## Dashboard (`web/`)

A Next.js app with four pages: **Overview** (who needs you now), **Drivers** (per-driver scores and coaching), **Live** (latest events with photos, refreshes every 5 seconds) and **History** (all records, filters and exports). Needs Node.js 20 or newer.

Run it on your laptop:

```bash
cd web
cp .env.example .env.local     # then set DATABASE_URL= to the same value as in .env
npm install
npm run dev                    # open http://localhost:3000
```

`npm test` checks the driver-score rules (they match `src/scoring.py`). The database is read only on the server, so `DATABASE_URL` never reaches the browser.

**Deploy on Vercel:** import this repo, set **Root Directory** to `web`, add the environment variable `DATABASE_URL` (the Supabase Session pooler string), and deploy.

## Gemini coaching notes (optional)

The **Drivers** page writes a short coaching plan for each driver. Without a key it shows standard rule-based advice instead.

1. Get a free key at https://aistudio.google.com/apikey (sign in, **Create API key**).
2. Put it in `web/.env.local` as `GEMINI_API_KEY=`, and in the Vercel environment variables (never commit it).

Only the driver id, score and event counts are sent. On the free tier Google may use them to improve its products, which is fine for this synthetic data but check before using real drivers.

## Telegram owner alert (optional)

When an alert reaches HIGH severity (eyes closed 2 s, phone 3 s, looking away 4 s), or a fatigue warning appears, the owner gets one text message (driver id, event, time; max one per minute). It never slows the camera or siren, and does nothing if the values are empty.

1. In Telegram, message **@BotFather**, send `/newbot`, follow the steps, and copy the token.
2. Send your new bot any message, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and copy the number at `"chat":{"id":...}`.
3. Put them in `.env` as `TELEGRAM_BOT_TOKEN=` and `TELEGRAM_CHAT_ID=` (never commit `.env`).
4. Run the detector and close your eyes for about 3 seconds.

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

**3. Open the dashboard:** the live one at https://fleet-safety-flame.vercel.app, or your local one (terminal 2: `cd web && npm run dev`).

## Try it (demo flow)

1. Close your eyes for about 1.5 seconds. You hear a chime, then a siren and "Wake up. Eyes on the road."
2. Hold a phone up near your face. It's flagged as PHONE with the warning "Put the phone down."
3. Yawn, or turn your head away. These are flagged too.
4. On the **Live** page, the event shows within a few seconds, with its photo.
5. **Overview:** who needs you most and the latest camera alerts.
6. **Drivers:** each driver's score (100 minus points per 8-hour shift; hours are simulated), behaviours and coaching plan.
7. **History:** filter by driver, event type, severity or date, and download the records as CSV, TSV or XML.

## Features

- **Fatigue and distraction detection:** eyes closed (eye aspect ratio), yawning, head turned away, phone use (YOLO)
- **Per-driver calibration:** sets the eye limit to 75% of your normal eye openness, so glasses and narrow eyes work
- **PERCLOS fatigue meter:** the share of the last 60 seconds with eyes closed. Above 15%, it shows "TAKE A BREAK" and logs a FATIGUE event
- **Real-time alert:** a chime for the first 2 seconds, then a siren and a spoken warning
- **Camera HUD:** shows the status (ATTENTIVE / DROWSY / ALERT / NO FACE), countdown rings, gauges, and a confirmation each time an event is logged
- **Owner alerts:** a Telegram message for HIGH events and fatigue
- **Web dashboard:** live events with photos, driver scores, AI coaching notes, filters and exports, on desktop or phone

## Troubleshooting

| Problem | Fix |
|---|---|
| Black window or "could not open camera" | Mac: System Settings → Privacy & Security → Camera → turn on Terminal (or your editor). Windows: Settings → Privacy & security → Camera → allow desktop apps. Then restart the terminal |
| Alerts fire too easily or not at all | Press **C** to recalibrate. Sit facing the camera in good light |
| No sound | Check the volume and that it isn't muted |
| `Could not load YOLO model` | Run the model download command from Setup again |
| Dashboard is empty | Check `DATABASE_URL` in `.env` and `web/.env.local`, then run the two `seed` scripts |
| Events don't reach the dashboard | `DATABASE_URL` is empty in `.env`, so the detector is saving offline |

## Tests

```bash
python tests/test_calibration.py
python tests/test_perclos.py
python tests/test_db_snapshot.py
python tests/test_alarm_commands.py
python tests/test_notify.py
python tests/test_scoring.py
cd web && npm test
```

## Folders

```
src/              the detector: camera checks, database, severity, scoring, Telegram
src/detection/    face checks, phone check, alarm, HUD
web/              the Next.js dashboard (deployed on Vercel)
scripts/          demo data + eye-calibration check (run by hand)
tests/            plain-assert checks, run with python
data/             events.db + snapshots (created on first run, not in git)
models/           yolo26n.pt (downloaded in Setup, not in git)
```

## Free stack

Detector: Python, OpenCV, MediaPipe Face Mesh, Ultralytics YOLO, pandas and SQLite, all run locally. Online: Supabase (free Postgres), Next.js on Vercel, Gemini and Telegram.
