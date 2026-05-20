import React, { useState, useEffect } from 'react';
import Dashboard from './Dashboard';
import Senders from './Senders';
import CampaignSetup from './CampaignSetup';
import Logs from './Logs';

const API_URL = 'http://localhost:5001';

// Nav Tab Icons
const Icons = {
  dashboard: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/>
      <rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>
    </svg>
  ),
  senders: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  ),
  setup: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/>
      <line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
    </svg>
  ),
  logs: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/>
      <line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/>
      <line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
    </svg>
  )
};

const NAV_TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'senders',   label: 'WA Accounts' },
  { id: 'setup',     label: 'Setup Campaign' },
  { id: 'logs',      label: 'Outreach Logs' }
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [status, setStatus] = useState(null);
  const [senders, setSenders] = useState([]);
  const [logs, setLogs] = useState([]);
  const [actionPending, setActionPending] = useState(false);

  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/status`);
      if (res.ok) setStatus(await res.json());
    } catch {
      console.warn('Backend not responding on port 5001.');
    }
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 2000);
    return () => clearInterval(interval);
  }, []);

  const fetchSenders = async () => {
    try {
      const res = await fetch(`${API_URL}/senders`);
      if (res.ok) setSenders(await res.json());
    } catch (err) { console.error(err); }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch(`${API_URL}/logs`);
      if (res.ok) setLogs(await res.json());
    } catch (err) { console.error(err); }
  };

  useEffect(() => { fetchSenders(); fetchLogs(); }, []);
  useEffect(() => {
    if (activeTab === 'senders') fetchSenders();
    if (activeTab === 'logs') fetchLogs();
  }, [activeTab]);

  const handleStartCampaign = async () => {
    if (actionPending) return;
    setActionPending(true);
    try {
      const res = await fetch(`${API_URL}/start-campaign`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({})
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      await fetchStatus();
    } catch (err) { console.error(err); }
    finally { setActionPending(false); }
  };

  const handlePauseCampaign = async () => {
    if (actionPending) return;
    setActionPending(true);
    try { await fetch(`${API_URL}/pause-campaign`, { method: 'POST' }); await fetchStatus(); }
    catch (err) { console.error(err); }
    finally { setActionPending(false); }
  };

  const handleStopCampaign = async () => {
    if (actionPending) return;
    setActionPending(true);
    try { await fetch(`${API_URL}/stop-campaign`, { method: 'POST' }); await fetchStatus(); }
    catch (err) { console.error(err); }
    finally { setActionPending(false); }
  };

  return (
    <div className="app-shell">

      {/* ── Sticky Header Navbar ── */}
      <header className="app-header glass-panel">

        {/* Brand */}
        <div className="brand-logo">
          <div className="brand-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
            </svg>
          </div>
          <div>
            <h1 className="brand-title">ASTRA OUTREACH</h1>
            <span className="brand-subtitle">Smart WhatsApp Rotation</span>
          </div>
        </div>

        {/* Nav Tabs */}
        <nav className="app-nav">
          {NAV_TABS.map(tab => (
            <button
              key={tab.id}
              className={`nav-btn${activeTab === tab.id ? ' active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {Icons[tab.id]}
              <span className="nav-label">{tab.label}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* ── Page Content ── */}
      <main className="app-main">
        {activeTab === 'dashboard' && (
          <Dashboard
            status={status}
            onStart={handleStartCampaign}
            onPause={handlePauseCampaign}
            onStop={handleStopCampaign}
            actionPending={actionPending}
          />
        )}
        {activeTab === 'senders' && (
          <Senders senders={senders} onRefresh={fetchSenders} API_URL={API_URL} />
        )}
        {activeTab === 'setup' && (
          <CampaignSetup
            onCampaignCreated={async () => { await fetchStatus(); setActiveTab('dashboard'); }}
            API_URL={API_URL}
          />
        )}
        {activeTab === 'logs' && <Logs logs={logs} />}
      </main>

    </div>
  );
}
