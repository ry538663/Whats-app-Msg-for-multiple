import sqlite3
import os
import json
from datetime import datetime, timedelta

class DatabaseManager:
    def __init__(self, db_path="database.sqlite"):
        self.db_path = db_path
        self.init_db()

    def get_connection(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row  # Access columns by name
        return conn

    def init_db(self):
        """Creates table schemas if they do not already exist."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Senders table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS senders (
                    phone TEXT PRIMARY KEY,
                    name TEXT,
                    status TEXT DEFAULT 'disconnected',
                    daily_limit INTEGER DEFAULT 50,
                    batch_limit INTEGER DEFAULT 10,
                    cooldown_minutes INTEGER DEFAULT 5,
                    last_used_at TEXT,
                    cooldown_until TEXT
                )
            """)
            
            # Campaigns table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS campaigns (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT,
                    status TEXT DEFAULT 'pending',
                    template TEXT,
                    created_at TEXT
                )
            """)
            
            # Leads table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS leads (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    campaign_id INTEGER,
                    phone TEXT,
                    data TEXT, -- JSON string representing full CSV row
                    status TEXT DEFAULT 'pending',
                    error_message TEXT,
                    sent_at TEXT,
                    sender_used TEXT,
                    FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE
                )
            """)
            conn.commit()

    # --- SENDER MANAGEMENT ---
    
    def add_sender(self, phone, name, daily_limit=50, batch_limit=10, cooldown_minutes=5):
        """Registers or updates a sender in the database."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO senders (phone, name, status, daily_limit, batch_limit, cooldown_minutes)
                VALUES (?, ?, 'disconnected', ?, ?, ?)
                ON CONFLICT(phone) DO UPDATE SET
                    name = excluded.name,
                    daily_limit = excluded.daily_limit,
                    batch_limit = excluded.batch_limit,
                    cooldown_minutes = excluded.cooldown_minutes
            """, (phone, name, daily_limit, batch_limit, cooldown_minutes))
            conn.commit()

    def update_sender_status(self, phone, status):
        """Updates the status of a specific sender."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                UPDATE senders 
                SET status = ? 
                WHERE phone = ?
            """, (status, phone))
            conn.commit()

    def update_sender_limits(self, phone, daily_limit, batch_limit, cooldown_minutes):
        """Modifies thresholds and limitations for a sender."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                UPDATE senders 
                SET daily_limit = ?, batch_limit = ?, cooldown_minutes = ? 
                WHERE phone = ?
            """, (daily_limit, batch_limit, cooldown_minutes, phone))
            conn.commit()

    def get_senders(self):
        """Retrieves all senders registered in the system."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM senders")
            rows = cursor.fetchall()
            return [dict(row) for row in rows]

    def delete_sender(self, phone):
        """Removes a sender from the database."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM senders WHERE phone = ?", (phone,))
            conn.commit()

    # --- CAMPAIGN & LEADS MANAGEMENT ---
    
    def create_campaign(self, name, template):
        """Creates a new campaign entry and returns its ID."""
        now = datetime.now().isoformat()
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO campaigns (name, template, status, created_at)
                VALUES (?, ?, 'pending', ?)
            """, (name, template, now))
            campaign_id = cursor.lastrowid
            conn.commit()
            return campaign_id

    def add_leads(self, campaign_id, leads_list):
        """Inserts parsed leads into the leads table in bulk. Prevents duplicates within the campaign."""
        # leads_list should be a list of dicts: [{'phone': '...', 'data': {...}}]
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # To prevent duplicates within the same campaign, we first find existing phones for this campaign
            cursor.execute("SELECT phone FROM leads WHERE campaign_id = ?", (campaign_id,))
            existing_phones = {row['phone'] for row in cursor.fetchall()}
            
            inserted = 0
            for lead in leads_list:
                phone = str(lead['phone']).strip().replace("+", "").replace(" ", "").replace("-", "")
                if phone in existing_phones:
                    continue  # Anti-spam rule #2: Prevent duplicate sends
                
                # Check for malformed phone numbers (must be digits and long enough)
                if not phone.isdigit() or len(phone) < 8:
                    continue  # Anti-spam rule #3: Skip invalid or malformed numbers
                
                lead_data_json = json.dumps(lead['data'])
                cursor.execute("""
                    INSERT INTO leads (campaign_id, phone, data, status)
                    VALUES (?, ?, ?, 'pending')
                """, (campaign_id, phone, lead_data_json))
                existing_phones.add(phone)
                inserted += 1
                
            conn.commit()
            return inserted

    def update_campaign_status(self, campaign_id, status):
        """Updates campaign status."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("UPDATE campaigns SET status = ? WHERE id = ?", (status, campaign_id))
            conn.commit()

    def get_campaign_status(self, campaign_id):
        """Fetches counts of sent, failed, pending, and total leads for a campaign."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,))
            campaign = cursor.fetchone()
            if not campaign:
                return None
                
            cursor.execute("""
                SELECT 
                    COUNT(*) as total,
                    SUM(case when status = 'sent' then 1 else 0 end) as sent,
                    SUM(case when status = 'failed' then 1 else 0 end) as failed,
                    SUM(case when status = 'invalid' then 1 else 0 end) as invalid,
                    SUM(case when status = 'pending' then 1 else 0 end) as pending
                FROM leads 
                WHERE campaign_id = ?
            """, (campaign_id,))
            counts = cursor.fetchone()
            
            return {
                **dict(campaign),
                "total": counts["total"] or 0,
                "sent": counts["sent"] or 0,
                "failed": counts["failed"] or 0,
                "invalid": counts["invalid"] or 0,
                "pending": counts["pending"] or 0
            }

    def get_active_campaign(self):
        """Gets the currently running, paused, or pending campaign, if any."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM campaigns WHERE status IN ('running', 'paused', 'pending') ORDER BY id DESC LIMIT 1")
            row = cursor.fetchone()
            return dict(row) if row else None

    def get_next_lead(self, campaign_id):
        """Gets the next pending lead for a campaign."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT * FROM leads 
                WHERE campaign_id = ? AND status = 'pending' 
                ORDER BY id ASC LIMIT 1
            """, (campaign_id,))
            row = cursor.fetchone()
            return dict(row) if row else None

    def update_lead_status(self, lead_id, status, error_message=None, sender_used=None):
        """Sets the outcome of an attempted lead outreach."""
        now = datetime.now().isoformat()
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                UPDATE leads 
                SET status = ?, error_message = ?, sent_at = ?, sender_used = ?
                WHERE id = ?
            """, (status, error_message, now, sender_used, lead_id))
            conn.commit()

    def update_sender_usage(self, phone, last_used=True, increment_cooldown=False, cooldown_minutes=5):
        """Updates sender utilization logs, and marks cooldowns if needed."""
        now_str = datetime.now().isoformat()
        with self.get_connection() as conn:
            cursor = conn.cursor()
            if increment_cooldown:
                cooldown_until = (datetime.now() + timedelta(minutes=cooldown_minutes)).isoformat()
                cursor.execute("""
                    UPDATE senders 
                    SET last_used_at = ?, cooldown_until = ?
                    WHERE phone = ?
                """, (now_str, cooldown_until, phone))
            else:
                cursor.execute("""
                    UPDATE senders 
                    SET last_used_at = ?
                    WHERE phone = ?
                """, (now_str, phone))
            conn.commit()

    def check_sender_eligibility(self, phone):
        """Checks if a sender is allowed to send now.
        Returns: (eligible: bool, reason: str)
        """
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM senders WHERE phone = ?", (phone,))
            sender = cursor.fetchone()
            if not sender:
                return False, "Sender does not exist"
                
            sender = dict(sender)
            if sender["status"] != "connected":
                return False, f"Sender is not connected (Current status: {sender['status']})"
                
            # Check cooldown
            if sender["cooldown_until"]:
                cooldown_until = datetime.fromisoformat(sender["cooldown_until"])
                if datetime.now() < cooldown_until:
                    return False, f"Sender is cooling down until {cooldown_until.strftime('%H:%M:%S')}"
            
            # Check daily limits (count sent items in past 24 hours in leads table)
            twenty_four_hours_ago = (datetime.now() - timedelta(hours=24)).isoformat()
            cursor.execute("""
                SELECT COUNT(*) as count 
                FROM leads 
                WHERE sender_used = ? AND status = 'sent' AND sent_at >= ?
            """, (phone, twenty_four_hours_ago))
            sends_today = cursor.fetchone()["count"]
            
            if sends_today >= sender["daily_limit"]:
                return False, f"Daily limit exceeded ({sends_today}/{sender['daily_limit']} sent)"
                
            return True, "Eligible"

    def get_all_logs(self):
        """Fetches all leads that are not pending, serving as the historical dispatch log."""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT l.*, c.name as campaign_name 
                FROM leads l
                JOIN campaigns c ON l.campaign_id = c.id
                WHERE l.status != 'pending'
                ORDER BY l.sent_at DESC
            """)
            rows = cursor.fetchall()
            return [dict(row) for row in rows]
