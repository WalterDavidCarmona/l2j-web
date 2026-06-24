# L2J High Five — Web Application

Web platform for a private Lineage 2 High Five server.

## Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js + Express
- **Database:** MySQL (L2JMobius schema)
- **Auth:** JWT

## Features

- Player registration & login
- Live rankings (PvP, PK, Honor)
- Faction system with real-time stats
- Donation shop (PayPal / MercadoPago)
- News system with admin panel
- Daily rewards
- Bet system
- PvP Zone with dynamic rewards

## Setup

### Backend

```bash
cd backend
cp .env.example .env   # fill in your values
npm install
node server.js
```

### Environment variables

See `backend/.env.example` for the required variables.

### Frontend

Static files — serve from any web server (nginx, Apache) or open `frontend/index.html` directly.

## Project structure

```
├── frontend/          # Static HTML/CSS/JS
│   ├── index.html
│   └── assets/
│       ├── css/
│       └── js/
├── backend/           # Express API
│   ├── server.js
│   ├── routes/
│   ├── config/
│   ├── middleware/
│   └── workers/
└── deploy/            # Server setup scripts
```
