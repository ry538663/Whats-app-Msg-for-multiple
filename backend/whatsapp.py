import os
import time
import base64
import random
from playwright.sync_api import sync_playwright

class WhatsAppSession:
    def __init__(self, phone, session_dir, db_manager):
        self.phone = phone
        self.session_dir = session_dir
        self.db = db_manager
        self.playwright = None
        self.browser_context = None
        self.page = None
        self.stop_requested = False

    def start_browser(self, headless=True):
        """Starts Playwright with a persistent browser profile for this number."""
        if not os.path.exists(self.session_dir):
            os.makedirs(self.session_dir, exist_ok=True)

        self.playwright = sync_playwright().start()
        
        # User agent is absolutely crucial to prevent WhatsApp Web from rejecting browser
        user_agent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        
        self.browser_context = self.playwright.chromium.launch_persistent_context(
            user_data_dir=self.session_dir,
            headless=headless,
            user_agent=user_agent,
            viewport={"width": 1280, "height": 800},
            args=["--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage"]
        )
        
        # Adjust default navigation timeout to 60 seconds
        self.browser_context.set_default_timeout(60000)
        self.browser_context.set_default_navigation_timeout(60000)
        
        self.page = self.browser_context.new_page()
        # Add special anti-detection parameters
        self.page.add_init_script("delete navigator.__proto__.webdriver;")

    def close(self):
        """Cleanly terminates the browser context and releases Playwright resources."""
        try:
            if self.browser_context:
                self.browser_context.close()
        except Exception:
            pass
        try:
            if self.playwright:
                self.playwright.stop()
        except Exception:
            pass
        self.browser_context = None
        self.playwright = None
        self.page = None

    def check_login_status(self):
        """Navigates to WhatsApp Web and checks if the session is logged in, needs scan, or timed out.
        Returns: (status: str, qr_base64: str or None)
        """
        if not self.page:
            self.start_browser(headless=True)

        # Navigate to WhatsApp Web if not already there
        if "web.whatsapp.com" not in self.page.url:
            self.page.goto("https://web.whatsapp.com", wait_until="domcontentloaded", timeout=30000)

        # Selectors to identify state
        qr_selector = 'canvas, [data-testid="qrcode"], div[data-ref]'
        chat_list_selector = '[data-testid="chat-list"], div#pane-side, [contenteditable="true"]'
        combined_selector = f"{qr_selector}, {chat_list_selector}"
        
        try:
            # Wait for either the QR code canvas or the active chat pane to load
            element = self.page.wait_for_selector(combined_selector, timeout=25000)
            if not element:
                return "disconnected", None
                
            # If the chat pane is visible, we are logged in!
            if self.page.locator(chat_list_selector).count() > 0:
                self.db.update_sender_status(self.phone, "connected")
                return "connected", None
                
            # If the QR code canvas is visible, capture a base64 screenshot
            if self.page.locator(qr_selector).count() > 0:
                self.db.update_sender_status(self.phone, "scanning")
                # Wait a tiny moment for QR code image to render completely
                time.sleep(1)
                
                # Take screenshot of the QR code parent container
                qr_container = self.page.locator('div[data-ref], [data-testid="qrcode"], canvas').first
                qr_bytes = qr_container.screenshot()
                qr_base64 = base64.b64encode(qr_bytes).decode("utf-8")
                return "scanning", qr_base64
                
        except Exception as e:
            # If wait_for_selector times out, it could be still loading or errored
            if "Timeout" in str(e):
                # Sometimes a "Reload" page button is displayed
                reload_btn = self.page.locator('button:has-text("Reload"), button:has-text("Update")')
                if reload_btn.count() > 0:
                    reload_btn.click()
                    time.sleep(3)
            return "disconnected", None

        return "disconnected", None

    def send_whatsapp_message(self, target_phone, message):
        """Sends a WhatsApp message with robust multi-state handling for all UI scenarios.
        Returns: (success: bool, error_message: str or None)
        """
        if not self.page:
            self.start_browser(headless=True)
            self.page.goto("https://web.whatsapp.com")

        # --- Auth check: Ensure we are still logged in ---
        auth_selector = '[data-testid="chat-list"], div#pane-side'
        try:
            self.page.wait_for_selector(auth_selector, timeout=20000)
        except Exception:
            return False, "Not authenticated. Please reconnect/scan the account."

        # --- Navigate to the target phone's chat URL ---
        clean_target = str(target_phone).strip().replace("+", "").replace(" ", "").replace("-", "")
        send_url = f"https://web.whatsapp.com/send?phone={clean_target}&text&type=phone_number&app_absent=0"

        try:
            self.page.goto(send_url, wait_until="domcontentloaded")

            # --- Step 1: Watch for invalid number popup FIRST (appears quickly for invalid numbers) ---
            invalid_popup_selector = '[data-testid="popup-contents"], div[data-animate-modal-popup="true"]'
            # Give it 5 seconds — if invalid popup appears, catch it early
            try:
                self.page.wait_for_selector(invalid_popup_selector, timeout=5000)
                popup = self.page.locator(invalid_popup_selector)
                if popup.count() > 0:
                    popup_text = popup.first.inner_text()
                    if any(kw in popup_text.lower() for kw in ["isn't on whatsapp", "not registered", "invalid", "phone number shared via url is invalid"]):
                        # Dismiss the popup
                        ok_btn = self.page.locator('[data-testid="popup-controls-ok"], button:has-text("OK"), div[role="button"]:has-text("OK")').first
                        if ok_btn.count() > 0:
                            ok_btn.click()
                        time.sleep(0.5)
                        return False, f"Invalid number: {popup_text.strip()}"
                    else:
                        # Some other generic popup — dismiss and continue
                        ok_btn = self.page.locator('[data-testid="popup-controls-ok"], button:has-text("OK"), button:has-text("Got it")').first
                        if ok_btn.count() > 0:
                            ok_btn.click()
                        time.sleep(1)
            except Exception:
                pass  # No popup appeared — good, proceed

            # --- Step 2: Handle "Continue to chat" screen for new/unknown contacts ---
            # WhatsApp Web shows this for numbers NOT already in your contact list
            continue_chat_selectors = [
                'a[data-testid="chat-list-item-container"]',
                'span[data-testid="open-chat"]',
                'div[role="button"]:has-text("Continue to Chat")',
                'div[role="button"]:has-text("Continue to chat")',
                'button:has-text("Continue to chat")',
                'button:has-text("Continue to Chat")',
            ]
            for sel in continue_chat_selectors:
                btn = self.page.locator(sel)
                if btn.count() > 0:
                    btn.first.click()
                    time.sleep(2)
                    break

            # --- Step 3: Wait for the actual message input box (up to 30s) ---
            # WhatsApp Web uses data-tab="10" for the message input in modern builds
            input_selectors = [
                'div[contenteditable="true"][data-tab="10"]',   # Modern WhatsApp Web
                'div[contenteditable="true"][data-tab="1"]',    # Some older builds
                'div[contenteditable="true"][data-testid="conversation-text-input"]',
                'div[contenteditable="true"][title="Type a message"]',
            ]

            input_field = None
            for sel in input_selectors:
                try:
                    self.page.wait_for_selector(sel, timeout=8000)
                    if self.page.locator(sel).count() > 0:
                        input_field = self.page.locator(sel).first
                        break
                except Exception:
                    continue

            # Broad fallback: any contenteditable inside the main chat panel
            if not input_field:
                broad_sel = '#main div[contenteditable="true"], footer div[contenteditable="true"]'
                try:
                    self.page.wait_for_selector(broad_sel, timeout=10000)
                    if self.page.locator(broad_sel).count() > 0:
                        input_field = self.page.locator(broad_sel).first
                except Exception:
                    pass

            if not input_field:
                return False, "Could not locate the message input box. WhatsApp Web may have changed its layout."

            # --- Step 4: Click input, type message, and send ---
            input_field.click()
            time.sleep(0.3)
            input_field.focus()

            # Human-like character-by-character typing
            for char in message:
                if char == '\n':
                    self.page.keyboard.press("Shift+Enter")
                else:
                    self.page.keyboard.type(char, delay=random.randint(20, 60))

            # Brief pause before sending (human feel)
            time.sleep(random.uniform(0.4, 1.0))
            self.page.keyboard.press("Enter")

            # Wait for network transit
            time.sleep(random.uniform(2.0, 3.5))
            return True, None

        except Exception as e:
            return False, f"Exception during send: {str(e)}"
