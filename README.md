# Murlidhar Fashion - Factory Management App

A full-featured factory management system for embroidery production tracking.

## Features
- Production tracking (machines, designs, orders)
- Attendance management via Telegram bot
- Billing & invoicing with PDF generation
- Party/client management
- Expense tracking
- PWA support (offline-capable)

## Tech Stack
- **Backend**: Node.js (Express), SQLite via better-sqlite3
- **Frontend**: Vanilla JS + HTML/CSS, mobile-first PWA
- **Auth**: JWT + bcrypt
- **PDF**: pdfkit
- **Telegram**: node-telegram-bot-api

## Setup

```bash
# Install dependencies
npm install

# Copy env file and edit
cp .env.example .env

# Start development server
npm run dev

# Seed database (first run)
npm run seed
```

## Roles
- **owner**: Full access + owner bot commands
- **admin**: All access except finance reports
- **supervisor**: Production, attendance, issues, designs
- **operator**: Production entry + own history only

## Default Login
- Username: `owner`, Password: `factory123`
- Operators: `op1`–`op4`, Password: `factory123`
- Supervisor: `sup1`, Password: `factory123`

## Business Rules
- Stitches = end_counter − start_counter
- Invoice = (total_stitches / 1000) × rate + thread_charge
- GST = 5% on stitch_amount + thread_charge (HSN 9988)
- Payment due = invoice_date + payment_terms_days (default 65 days)
- Challan format: CH-YYYY-NNNN
- Invoice format: INV-YYYY-NNNN
