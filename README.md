# Murlidhar Fashion — Embroidery Factory Management System (POC)

A mobile-first Progressive Web App (PWA) and Telegram Bot for managing a computerized embroidery job-work factory (4 machines, 2 shifts, job-work billing with 5% GST, attendance, and production tracking).

---

## Tech Stack
- **Backend**: Node.js (Express), SQLite (`better-sqlite3` — easy to migrate to PostgreSQL later)
- **Frontend**: Vanilla HTML/CSS/JS SPA, mobile-friendly large touch buttons, installable PWA
- **Auth**: JWT (`jsonwebtoken`) + `bcryptjs`
- **PDFs**: `pdfkit` (A4 Job-Work Challan & GST Tax Invoice)
- **Telegram Bot**: `node-telegram-bot-api` (polling in local dev, webhook in production) + `node-cron`
- **Import**: `csv-parser` & `xlsx`

---

## Quick Setup (Local / Factory Computer)

### 1. Prerequisites
- **Node.js 18+** and **npm**

### 2. Install & Configure
```bash
npm install
cp .env.example .env
```

Edit `.env`:
```env
PORT=3000
JWT_SECRET=your_long_random_secret_here
TELEGRAM_BOT_TOKEN=your_botfather_token_here
NODE_ENV=development
BASE_URL=http://localhost:3000
```

### 3. Seed Sample Data (First Run)
```bash
npm run seed
```
Seeds:
- **4 Machines**: `M1`, `M2` (18-head), `M3`, `M4` (15-head)
- **1 Party**: `Textile Exports Pvt Ltd` (`24AABCT1234F1Z5`)
- **3 Designs**: `Flower Border`, `Peacock`, `Geometric`
- **Users** (default password: `factory123`):
  - Owner: `owner`
  - Supervisor: `sup1` (`Mahesh`)
  - Operators: `op1` (`Raju`), `op2` (`Suresh`), `op3` (`Prakash`), `op4` (`Deepak`)

### 4. Start the App
```bash
# Development
npm run dev

# Production / Factory PC
NODE_ENV=production npm start
```
Open `http://localhost:3000` in Chrome/Safari.

---

## Telegram Bot Setup (BotFather)

1. Open Telegram and search for **`@BotFather`**.
2. Send `/newbot` and follow the prompts to choose a name (e.g. `Murlidhar Factory Bot`) and username (e.g. `murlidhar_factory_bot`).
3. Copy the **HTTP API Token** BotFather gives you.
4. Paste it into `.env` as `TELEGRAM_BOT_TOKEN=...`.
5. **Local / Dev mode** (`NODE_ENV=development`): the bot uses **polling** automatically (no public URL needed).
6. **Online / Production mode** (`NODE_ENV=production`): set `BASE_URL=https://your-domain.com` in `.env`. On startup the server registers the webhook at `${BASE_URL}/api/bot/webhook`.
7. **Linking Staff**:
   - In the web app, go to **Staff** → click **Link Code** for a staff member.
   - The staff member opens the bot in Telegram, taps `/start`, and sends the code (or `/link MFXXXXXX`).
   - Unlinked Telegram users are ignored.

### Bot Features by Role
- **Attendance (9:00 AM & 9:00 PM IST, configurable in Attendance page)**:
  - Prompts rostered Day/Night staff (excluding Owner) with **Present** / **Absent** inline buttons.
  - Sends 1 reminder after 30 minutes if unanswered; marks `no_response` after 60 minutes.
- **Owner**: `/today`, `/machines`, `/pending`, `/attendance` + Owner Menu buttons, receives all issue/stock-low/order-complete alerts & Leave Approve/Reject buttons, plus shift-end summaries.
- **Supervisor**: Today's Production, Machine Status, Attendance, Machine Problem, Request Leave, and Leave Approve/Reject.
- **Operator**: Shift Start, Shift End, Design Changed (splits stitches), Order Complete, Machine Problem (Machine breakdown / Power cut / Other + photo), Stock Low (Thread / Backing / Bobbin / Oil / Other), Request Leave.

---

## CSV / Excel Import Format

Go to **Import** in the web app (Owner/Admin) to download sample CSV templates or upload `.csv` / `.xlsx` / `.xls` files:

- **Parties**: `name, gstin, address, payment_terms_days`
- **Designs**: `name, stitch_count, default_rate, has_sequin, approval_status, notes`
- **Orders**: `party_name, design_name, quantity_pieces, than_received, rate_per_1000, thread_charge, due_date, status`
- **Payments**: `invoice_number, amount, payment_date, notes`

---

## Deployment Notes (Online & Local Factory PC)

### Deploying Online (Railway / Render / VPS)
1. Push the repository (excluding `.env`, `factory.db`, `node_modules`, `src/uploads/`).
2. Set environment variables on your host:
   - `PORT=3000` (or host-assigned)
   - `NODE_ENV=production`
   - `JWT_SECRET=<strong-random-string>`
   - `TELEGRAM_BOT_TOKEN=<your-token>`
   - `BASE_URL=https://<your-app-domain>`
3. Run `npm install && npm run seed` on first deploy, then `npm start`.
4. Attach a persistent disk/volume for `factory.db` and `src/uploads/` if deploying on a container platform.

### Running on a Local Factory Computer (with PM2)
```bash
npm install -g pm2
pm2 start server.js --name murlidhar-factory
pm2 save
pm2 startup
```
Operators on the factory Wi-Fi can open `http://<factory-pc-ip>:3000` on their phones and tap **Add to Home Screen** to install the PWA.
