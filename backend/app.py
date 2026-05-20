import os
import threading
import time
from datetime import datetime
import pandas as pd
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from dotenv import load_dotenv

from database import DatabaseManager
from whatsapp import WhatsAppSession
from engine import CampaignEngine


# Load environment configuration
load_dotenv()

app = Flask(__name__)
# Enable CORS for all routes (important for React Vite running on a separate port)
CORS(app, resources={r"/*": {"origins": "*"}})

PORT = int(os.getenv("PORT", 5001))
HOST = os.getenv("HOST", "127.0.0.1")
UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER", "uploads")
SESSIONS_FOLDER = os.getenv("SESSIONS_FOLDER", "sessions")
DATABASE_PATH = os.getenv("DATABASE_PATH", "database.sqlite")

# Ensure required workspaces exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(SESSIONS_FOLDER, exist_ok=True)

# Initialize core modules
db = DatabaseManager(DATABASE_PATH)
engine = CampaignEngine(db, SESSIONS_FOLDER)

# In-Memory Active Connect Sessions for QR Polling
# Format: { phone: { "status": "scanning"/"connected"/"error", "qr": "base64", "thread": Thread, "session": WhatsAppSession } }
connect_sessions = {}
connect_sessions_lock = threading.Lock()

def connection_worker(phone, name, headed=False):
    """Background worker thread to handle scanning and connecting a new number."""
    print(f"Connection Worker: Starting for [{phone}] (Headed={headed})...")
    
    # Register / Update sender settings in DB first
    db.add_sender(phone, name)
    
    session_dir = os.path.join(SESSIONS_FOLDER, phone)
    session = WhatsAppSession(phone, session_dir, db)
    
    # Store reference in memory so it can be canceled or polled
    with connect_sessions_lock:
        connect_sessions[phone] = {
            "status": "initializing",
            "qr": None,
            "session": session
        }
        
    try:
        # Launch Chromium persistent browser
        # If headed is True, it will open a physical browser window on the Mac screen
        session.start_browser(headless=not headed)
        session.page.goto("https://web.whatsapp.com", wait_until="domcontentloaded")
        
        timeout = 180  # 3-minute timeout for scanning
        start_time = time.time()
        
        while time.time() - start_time < timeout:
            # Check if cancellation was requested
            with connect_sessions_lock:
                if phone not in connect_sessions:
                    print(f"Connection Worker: Cancelled for [{phone}].")
                    session.close()
                    return
            
            # Retrieve status from the page
            status, qr_base64 = session.check_login_status()
            
            with connect_sessions_lock:
                if phone in connect_sessions:
                    connect_sessions[phone]["status"] = status
                    connect_sessions[phone]["qr"] = qr_base64
                    
            if status == "connected":
                print(f"Connection Worker: Account [{phone}] successfully authenticated!")
                db.update_sender_status(phone, "connected")
                break
                
            time.sleep(2)
            
        else:
            print(f"Connection Worker: Timeout scanning QR for [{phone}].")
            with connect_sessions_lock:
                if phone in connect_sessions:
                    connect_sessions[phone]["status"] = "error"
                    
    except Exception as e:
        print(f"Connection Worker: Error connecting account [{phone}]: {str(e)}")
        with connect_sessions_lock:
            if phone in connect_sessions:
                connect_sessions[phone]["status"] = "error"
    finally:
        # Close the browser context to free up memory
        session.close()
        print(f"Connection Worker: Finished and cleaned up browser context for [{phone}].")

# --- API ROUTES ---

@app.route("/senders", methods=["GET"])
def get_senders():
    """Returns all senders registered in the system."""
    senders = db.get_senders()
    
    # Annotate live connection polling state if scanning
    with connect_sessions_lock:
        for sender in senders:
            phone = sender["phone"]
            if phone in connect_sessions:
                sender["live_connect_status"] = connect_sessions[phone]["status"]
                
    return jsonify(senders)

@app.route("/senders/update", methods=["POST"])
def update_sender():
    """Modifies daily, batch, and cooldown thresholds for a sender."""
    data = request.json
    phone = data.get("phone")
    daily_limit = int(data.get("daily_limit", 50))
    batch_limit = int(data.get("batch_limit", 10))
    cooldown_minutes = int(data.get("cooldown_minutes", 5))
    
    if not phone:
        return jsonify({"error": "Missing phone number"}), 400
        
    db.update_sender_limits(phone, daily_limit, batch_limit, cooldown_minutes)
    return jsonify({"success": True, "message": "Sender settings updated successfully"})

@app.route("/senders/delete", methods=["POST"])
def delete_sender():
    """Removes a sender configuration and details."""
    data = request.json
    phone = data.get("phone")
    
    if not phone:
        return jsonify({"error": "Missing phone number"}), 400
        
    # Cancel any active scan thread first
    with connect_sessions_lock:
        if phone in connect_sessions:
            connect_sessions.pop(phone)
            
    db.delete_sender(phone)
    return jsonify({"success": True, "message": f"Sender [{phone}] deleted successfully"})

@app.route("/connect-number", methods=["POST"])
def connect_number():
    """Spawns background workflow to connect a WhatsApp number."""
    data = request.json
    phone = str(data.get("phone", "")).strip().replace("+", "").replace(" ", "").replace("-", "")
    name = data.get("name", "WhatsApp Account")
    headed = data.get("headed", False) # Optional toggle for physical browser scan
    
    if not phone or not phone.isdigit() or len(phone) < 8:
        return jsonify({"error": "Invalid phone format. Please enter numbers only including country code."}), 400
        
    # Check if this sender is currently in our active scanning session cache
    with connect_sessions_lock:
        if phone in connect_sessions:
            if connect_sessions[phone]["status"] in ["scanning", "initializing"]:
                return jsonify({"status": "already_scanning", "message": "Authentication scan is already in progress."})
                
    # Spawn background thread
    t = threading.Thread(target=connection_worker, args=(phone, name, headed), daemon=True)
    t.start()
    
    return jsonify({"success": True, "status": "initializing", "message": "Browser profile created. Initializing scan session..."})

@app.route("/connect-number/status/<phone>", methods=["GET"])
def get_connect_status(phone):
    """Retrieves current scan progress or base64 QR code image."""
    phone = str(phone).strip().replace("+", "").replace(" ", "").replace("-", "")
    
    with connect_sessions_lock:
        if phone not in connect_sessions:
            # Fallback check against DB
            senders = db.get_senders()
            sender = next((s for s in senders if s["phone"] == phone), None)
            if sender:
                return jsonify({"status": sender["status"], "qr": None})
            return jsonify({"status": "disconnected", "qr": None})
            
        session_data = connect_sessions[phone]
        return jsonify({
            "status": session_data["status"],
            "qr": session_data["qr"]
        })

@app.route("/connect-number/cancel/<phone>", methods=["POST"])
def cancel_connect(phone):
    """Terminates active connection scanning sequence."""
    phone = str(phone).strip().replace("+", "").replace(" ", "").replace("-", "")
    
    with connect_sessions_lock:
        if phone in connect_sessions:
            connect_sessions.pop(phone)
            # Update sender status in DB to disconnected
            db.update_sender_status(phone, "disconnected")
            return jsonify({"success": True, "message": "Connection scan sequence aborted."})
            
    return jsonify({"error": "No scan sequence active for this number."}), 404

@app.route("/upload-csv", methods=["POST"])
def upload_csv():
    """Expects file upload and template. Parses column structures via Pandas."""
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400
        
    file = request.files["file"]
    campaign_name = request.form.get("name", f"CSV Campaign - {datetime.now().strftime('%b %d')}")
    template = request.form.get("template", "Hello {{shop_name}}, thank you for reaching out!")
    
    if file.filename == "":
        return jsonify({"error": "Empty filename"}), 400
        
    if not file.filename.endswith(".csv"):
        return jsonify({"error": "Only CSV files are supported."}), 400

    try:
        # Save CSV to uploads folder
        file_path = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(file_path)
        
        # Parse CSV via Pandas
        df = pd.read_csv(file_path)
        
        # Verify CSV has required structural data
        columns = [str(col).strip() for col in df.columns]
        df.columns = columns
        
        if "phone" not in columns:
            return jsonify({"error": "CSV must contain a 'phone' column (representing recipient number)"}), 400

        # Build campaign database record
        campaign_id = db.create_campaign(campaign_name, template)
        
        # Format CSV rows into structured leads list
        leads_list = []
        for _, row in df.iterrows():
            phone_val = str(row["phone"]).strip()
            # Convert row to dictionary
            row_dict = row.to_dict()
            leads_list.append({
                "phone": phone_val,
                "data": row_dict
            })
            
        # Add leads, automatically skipping malformed/duplicates
        inserted_count = db.add_leads(campaign_id, leads_list)
        
        return jsonify({
            "success": True,
            "campaign_id": campaign_id,
            "campaign_name": campaign_name,
            "total_leads_parsed": len(df),
            "valid_leads_saved": inserted_count,
            "detected_headers": columns
        })
        
    except Exception as e:
        return jsonify({"error": f"Failed parsing CSV: {str(e)}"}), 500

@app.route("/start-campaign", methods=["POST"])
def start_campaign():
    """Starts or resumes a campaign outreach session."""
    data = request.get_json(silent=True) or {}
    campaign_id = data.get("campaign_id")
    
    if not campaign_id:
        # Try to automatically fetch active or pending campaigns
        active = db.get_active_campaign()
        if active:
            campaign_id = active["id"]
        else:
            return jsonify({"error": "No active campaign id provided"}), 400
            
    # Check if there are connected senders first
    senders = db.get_senders()
    connected = [s for s in senders if s["status"] == "connected"]
    if not connected:
        return jsonify({"error": "Cannot start campaign. No WhatsApp accounts are connected. Please connect a number first."}), 400

    # Start engine loop
    success = engine.start_campaign(campaign_id)
    if success:
        return jsonify({"success": True, "message": "Campaign engine kicked off successfully."})
    return jsonify({"error": "Campaign engine could not be started or is already running."}), 500

@app.route("/pause-campaign", methods=["POST"])
def pause_campaign():
    """Pauses active campaign outreach."""
    success = engine.pause_campaign()
    if success:
        return jsonify({"success": True, "message": "Campaign paused."})
    return jsonify({"error": "No active running campaign to pause."}), 400

@app.route("/stop-campaign", methods=["POST"])
def stop_campaign():
    """Terminates active campaign session entirely."""
    success = engine.stop_campaign()
    if success:
        return jsonify({"success": True, "message": "Campaign stopped and resources released."})
    return jsonify({"error": "No active running campaign to stop."}), 400

@app.route("/status", methods=["GET"])
def get_status():
    """Returns running campaign metrics, active sender, and latest activity log feeds."""
    active = db.get_active_campaign()
    
    campaign_metrics = None
    if active:
        campaign_metrics = db.get_campaign_status(active["id"])
        
    senders = db.get_senders()
    connected_count = sum(1 for s in senders if s["status"] == "connected")
    
    return jsonify({
        "engine_status": engine.status,
        "active_sender": engine.active_sender_phone,
        "connected_senders": connected_count,
        "campaign": campaign_metrics,
        "live_logs": engine.get_logs()
    })

@app.route("/logs", methods=["GET"])
def get_logs():
    """Returns comprehensive historical dispatch audits."""
    logs = db.get_all_logs()
    return jsonify(logs)

if __name__ == "__main__":
    print(f"Starting Smart WhatsApp Outreach System Backend on http://{HOST}:{PORT}...")
    app.run(host=HOST, port=PORT, debug=False, threaded=True)
