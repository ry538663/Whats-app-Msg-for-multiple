# Astra Smart WhatsApp Outreach System

Astra is a full-stack, memory-efficient WhatsApp outreach and campaign management system. It features multiple WhatsApp number logins with persistent browser context caching, dynamic and personalized message templates generated from CSV lists, and a smart, anti-spam round-robin rotation engine with active cooldowns and human-like typing simulation.

---

## Key Features

1. **Multi-Number Routing & Isolation**: Register and isolate persistent user data directories (`sessions/phone1`, `sessions/phone2`) for independent Chromium automation sessions, eliminating repetitive scanning.
2. **RAM Saver Protocol**: Restricts active Playwright Chromium browser contexts to **at most one at any given time**, closing idle contexts on rotation. This preserves Mac system RAM (keeping usage <300MB) even with dozens of linked numbers.
3. **Natural Human Emulation**: Emulates actual human keyboard strokes (40ms - 100ms key intervals) and inserts randomized inter-message delays (8s - 25s) with a long 4-minute pause every 15 sent messages.
4. **Smart Rotation & Cooldowns**: Rotates active sender numbers automatically after a custom batch limit is reached, placing that line on database-enforced cooldown while switching seamlessly to the next connected number.
5. **Dynamic Placeholder Injection**: Upload CSV lists and design templates with variables like `{{shop_name}}` which dynamically compile for every recipient lead using Pandas.
6. **Futuristic Obsidian Dashboard**: Sleek glassmorphism React panel featuring real-time gauge metrics, clickable template chip injections, live messaging mockup previews, and automated polling terminal console logs.

---

## Tech Stack

* **Frontend**: React (Vite) + Glassmorphic Obsidian CSS
* **Backend**: Flask REST API + SQLite Database
* **Automation**: Playwright (Python Synchronous Driver)
* **Data Processing**: Pandas (CSV Parsing & Validation)

---

## Folder Structure

```
Whatsapp msg wala/
├── backend/
│   ├── app.py                # Main Flask API Server
│   ├── database.py           # Database Manager & Core SQLite schemas
│   ├── whatsapp.py           # Playwright automation driver
│   ├── engine.py             # Active Rotation and Sending loop
│   ├── requirements.txt      # Python package requirements
│   ├── .env                  # Configuration variables
│   ├── uploads/              # Uploaded CSV directory
│   └── sessions/             # Cached WhatsApp Web Chromium sessions
├── frontend/
│   ├── src/
│   │   ├── main.jsx          # React mount entrypoint
│   │   ├── App.jsx           # Main orchestrator shell and tab layout
│   │   ├── Dashboard.jsx     # Controls, progress meters, and terminal log
│   │   ├── Senders.jsx       # Multi-number management & visual QR scanning
│   │   ├── CampaignSetup.jsx # Drag-and-drop CSV uploads & tag templates
│   │   ├── Logs.jsx          # Auditable outreach ledger table
│   │   ├── index.css         # Deep Obsidian glassmorphic global styles
│   │   └── App.css           # Style overrides
│   ├── index.html            # Entry HTML page
│   ├── package.json          # Node modules and scripts
│   └── vite.config.js        # Vite compilation configurations
└── README.md                 # System overview and manual
```

---

## Setup & Running Guide

Ensure Python 3.9+ and Node.js 18+ are installed on your Mac.

### Step 1: Install & Launch Backend

1. Navigate to the `backend` folder:
   ```bash
   cd backend
   ```

2. Create a virtual environment and activate it:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```

3. Install required Python packages:
   ```bash
   pip install -r requirements.txt
   ```

4. Install the required Playwright Chromium browser binary:
   ```bash
   playwright install chromium
   ```

5. Run the Flask application:
   ```bash
   python app.py
   ```
   The Flask backend will spin up and run on `http://127.0.0.1:5001`.

---

### Step 2: Install & Launch Frontend

1. Open a new terminal tab and navigate to the `frontend` folder:
   ```bash
   cd frontend
   ```

2. Install Node dependencies:
   ```bash
   npm install
   ```

3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
   The development server will launch on `http://localhost:5173`. Open this URL in your web browser.

---

## Usage Instructions

### 1. Registering WhatsApp Numbers
* Open the **WhatsApp Accounts** tab in Astra.
* Click **Add Sender Number** in the upper right.
* Input a nickname and phone number (digits only, e.g. `919999999999` with country code).
* Click **Generate Login QR**. 
* Astra will spin up a background headless browser, navigate to WhatsApp Web, capture the login QR code, and render it in real-time in the modal.
* Open WhatsApp on your phone, navigate to Linked Devices, scan the QR code.
* Once logged in, the UI will transition into a glowing green checkmark. Your session is now securely saved!

### 2. Setting Up a Campaign
* Open the **Setup Campaign** tab.
* Provide a campaign name (e.g., "Launch Promos").
* Prepare a CSV file containing at least a `phone` header column and other descriptive properties (like `shop_name`, `owner`, `discount_rate`). Example:
  ```csv
  shop_name,phone,owner
  Sharma Electronics,919999999999,Amit
  Yadav Caterers,918888888888,Rohit
  ```
* Upload the CSV. Astra will parse columns and display clickable tag buttons.
* Draft your message. Click any of the dynamic tag buttons (e.g., `+shop_name`) to inject placeholder brackets into your message cursor.
* Preview how the message will compile under the **Live Messaging Preview** on the mock mobile device in real-time.
* Click **Load and Save Campaign**. The campaign will be saved in SQLite and you will be routed to the Dashboard.

### 3. Launching Outreach
* In the **Dashboard** tab, click **Start Outreach**.
* Astra will launch a browser instance for the first available sender, load the chat, type character-by-character to emulate human speed, dispatch, wait a random delay, and move to the next lead.
* The **Live Campaign Terminal Activity** console will stream real-time logs detailing the engine rotation state, browser memory cleanups, and dispatch successes.
* Click **Pause** or **Stop** at any point to immediately interrupt and suspend outreach threads.
* Review completed dispatches and diagnostic issues under the **Outreach Logs** audit tab.
