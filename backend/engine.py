import time
import json
import random
import threading
from datetime import datetime, timedelta
from collections import deque
from whatsapp import WhatsAppSession

class CampaignEngine:
    def __init__(self, db_manager, sessions_folder="sessions"):
        self.db = db_manager
        self.sessions_folder = sessions_folder
        
        # Engine Control States
        self.status = "idle" # idle, running, paused, stopped
        self.active_campaign_id = None
        self.thread = None
        self.lock = threading.Lock()
        
        # Live Activity Feed (thread-safe deque)
        self.live_logs = deque(maxlen=150)
        
        # In-Memory Sending State Tracker
        self.active_session = None
        self.active_sender_phone = None
        self.sender_batch_sends = {} # {phone: current_batch_sends_count}
        self.overall_sends_counter = 0 # Tracks sends overall for triggering long rests

    def log(self, message):
        """Appends a timestamped log to the in-memory deque and prints to server console."""
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        log_line = f"[{timestamp}] {message}"
        self.live_logs.append(log_line)
        print(log_line)

    def get_logs(self):
        """Returns list of logs for the frontend to consume."""
        return list(self.live_logs)

    def start_campaign(self, campaign_id):
        """Triggers the background execution thread for a campaign."""
        with self.lock:
            if self.status == "running":
                self.log(f"Warning: Campaign is already running.")
                return False

            self.active_campaign_id = campaign_id
            self.status = "running"
            self.db.update_campaign_status(campaign_id, "running")
            self.log(f"Campaign #{campaign_id} started.")
            
            # Spawn worker thread
            self.thread = threading.Thread(target=self._run_loop, daemon=True)
            self.thread.start()
            return True

    def pause_campaign(self):
        """Signals the background loop to pause."""
        with self.lock:
            if self.status != "running":
                return False
            self.status = "paused"
            if self.active_campaign_id:
                self.db.update_campaign_status(self.active_campaign_id, "paused")
            self.log("Campaign execution requested to pause.")
            self._close_active_session()
            return True

    def stop_campaign(self):
        """Signals the background loop to stop completely."""
        with self.lock:
            if self.status in ["idle", "stopped"]:
                return False
            self.status = "stopped"
            if self.active_campaign_id:
                self.db.update_campaign_status(self.active_campaign_id, "stopped")
            self.log("Campaign execution requested to stop.")
            self._close_active_session()
            self.active_campaign_id = None
            self.overall_sends_counter = 0
            self.sender_batch_sends = {}
            return True

    def _close_active_session(self):
        """Closes the current active browser window and frees RAM."""
        if self.active_session:
            self.log(f"RAM Management: Closing active browser context for [{self.active_sender_phone}].")
            self.active_session.close()
            self.active_session = None
        self.active_sender_phone = None

    def _select_eligible_sender(self):
        """Selects the best available sender. Checks for cooldowns and limits."""
        senders = self.db.get_senders()
        connected_senders = [s for s in senders if s["status"] == "connected"]
        
        if not connected_senders:
            self.log("Critical Error: No connected WhatsApp accounts available!")
            return None

        # Filter out senders in cooldown or daily limit reached
        eligible_senders = []
        for sender in connected_senders:
            phone = sender["phone"]
            eligible, reason = self.db.check_sender_eligibility(phone)
            if eligible:
                eligible_senders.append(sender)
            else:
                # If the currently active sender just failed eligibility, close it
                if phone == self.active_sender_phone:
                    self._close_active_session()
                # self.log(f"Account [{phone}] is unavailable: {reason}")
                pass

        if not eligible_senders:
            return None

        # To implement smooth rotation, we prioritize the sender that was used least recently
        # Sort eligible senders by last_used_at (treat None as epoch)
        def get_last_used(s):
            return s["last_used_at"] if s["last_used_at"] else "1970-01-01T00:00:00"

        eligible_senders.sort(key=get_last_used)
        return eligible_senders[0]

    def _interruptible_sleep(self, seconds, reason="Resting"):
        """Sleeps in small chunks so that a Pause/Stop request takes effect instantly."""
        elapsed = 0.0
        while elapsed < seconds:
            if self.status != "running":
                return False
            time.sleep(0.5)
            elapsed += 0.5
        return True

    def _run_loop(self):
        """Main execution thread loop."""
        self.log(f"Worker thread started for Campaign #{self.active_campaign_id}.")
        
        while self.status == "running":
            # 1. Fetch active campaign details
            campaign = self.db.get_campaign_status(self.active_campaign_id)
            if not campaign or campaign["status"] not in ["running"]:
                self.log("Campaign no longer active. Exiting loop.")
                break

            # 2. Get next pending lead
            lead = self.db.get_next_lead(self.active_campaign_id)
            if not lead:
                self.log(f"Success: Campaign #{self.active_campaign_id} has completed all outreach!")
                self.db.update_campaign_status(self.active_campaign_id, "completed")
                self.status = "idle"
                self._close_active_session()
                break

            # 3. Handle Long Pause simulation
            # Trigger a 4-minute pause every 15 sent messages to mimic normal human activity
            if self.overall_sends_counter > 0 and self.overall_sends_counter % 15 == 0:
                self.log("Human Simulation: Initiating a long pause (4 minutes) to rest the accounts...")
                self._close_active_session() # Close browser to conserve resources during long rest
                
                # Check status periodically while resting
                if not self._interruptible_sleep(240, "Long Rest"):
                    break
                    
                self.log("Human Simulation: Long pause complete. Resuming campaign.")
                continue

            # 4. Select sender based on limits and cooldowns
            sender = self._select_eligible_sender()
            
            if not sender:
                self.log("Engine Rest: All connected WhatsApp numbers are in Cooldown or Daily Limit. Sleeping for 45s...")
                self._close_active_session() # Save memory during rest
                if not self._interruptible_sleep(45, "Cooldown Wait"):
                    break
                continue

            sender_phone = sender["phone"]
            batch_limit = sender["batch_limit"]
            cooldown_minutes = sender["cooldown_minutes"]

            # Initialize batch sends tracker if not present
            if sender_phone not in self.sender_batch_sends:
                self.sender_batch_sends[sender_phone] = 0

            # 5. Check if we need to rotate senders (reached batch limit)
            if self.sender_batch_sends[sender_phone] >= batch_limit:
                self.log(f"Rotation Engine: Account [{sender_phone}] reached batch send limit ({batch_limit}/{batch_limit}). Cooldown started ({cooldown_minutes}m).")
                # Put account in database cooldown
                self.db.update_sender_usage(sender_phone, last_used=True, increment_cooldown=True, cooldown_minutes=cooldown_minutes)
                self.sender_batch_sends[sender_phone] = 0
                self._close_active_session()
                continue

            # 6. Ensure browser session is active for the chosen sender
            if self.active_sender_phone != sender_phone:
                # We are swapping to a different active sender
                self._close_active_session()
                self.log(f"RAM Management: Opening browser session for account [{sender_phone}]...")
                session_dir = f"{self.sessions_folder}/{sender_phone}"
                
                try:
                    self.active_session = WhatsAppSession(sender_phone, session_dir, self.db)
                    self.active_session.start_browser(headless=True)
                    self.active_sender_phone = sender_phone
                    
                    # Double check connection is still authenticated
                    status, _ = self.active_session.check_login_status()
                    if status != "connected":
                        self.log(f"Error: Account [{sender_phone}] requires QR rescanning.")
                        self.db.update_sender_status(sender_phone, "disconnected")
                        self._close_active_session()
                        continue
                except Exception as e:
                    self.log(f"Error starting browser context for [{sender_phone}]: {str(e)}")
                    self._close_active_session()
                    continue

            # 7. Render dynamic template placeholder values
            try:
                lead_data = json.loads(lead["data"])
            except Exception:
                lead_data = {}

            rendered_message = campaign["template"]
            # Replace placeholder variables like {{shop_name}} dynamically from CSV columns
            for placeholder, val in lead_data.items():
                rendered_message = rendered_message.replace(f"{{{{{placeholder}}}}}", str(val))
                rendered_message = rendered_message.replace(f"{{{placeholder}}}", str(val)) # Allow single bracket fallback

            # 8. Send WhatsApp Message
            self.log(f"Sender [{sender_phone}] -> Dispatching outreach to [{lead['phone']}]...")
            
            try:
                success, err_msg = self.active_session.send_whatsapp_message(lead["phone"], rendered_message)
                
                if success:
                    self.log(f"Sender [{sender_phone}] -> Successfully sent to [{lead['phone']}].")
                    self.db.update_lead_status(lead["id"], "sent", sender_used=sender_phone)
                    self.db.update_sender_usage(sender_phone, last_used=True, increment_cooldown=False)
                    
                    # Increment send counters
                    self.sender_batch_sends[sender_phone] += 1
                    self.overall_sends_counter += 1
                else:
                    if "Invalid number" in err_msg:
                        self.log(f"Outreach Failed: Number [{lead['phone']}] is not registered on WhatsApp. Skipping.")
                        self.db.update_lead_status(lead["id"], "invalid", error_message=err_msg, sender_used=sender_phone)
                    else:
                        self.log(f"Outreach Failed for [{lead['phone']}]: {err_msg}")
                        self.db.update_lead_status(lead["id"], "failed", error_message=err_msg, sender_used=sender_phone)
                        
            except Exception as e:
                self.log(f"Fatal exception during send sequence to [{lead['phone']}]: {str(e)}")
                self.db.update_lead_status(lead["id"], "failed", error_message=str(e), sender_used=sender_phone)

            # 9. Perform Human Simulation Delay between messages (8 - 25 seconds)
            # Sleep in tiny segments to capture immediate pause/stop clicks
            delay = random.uniform(8.0, 25.0)
            # self.log(f"Human Simulation: Sleeping {delay:.1f} seconds before continuing...")
            if not self._interruptible_sleep(delay, "Outreach Inter-delay"):
                break
                
        self.log(f"Worker thread exited. System state: {self.status}.")
