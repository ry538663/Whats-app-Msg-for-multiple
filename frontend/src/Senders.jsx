import React, { useState, useEffect, useRef } from 'react';

export default function Senders({ senders, onRefresh, API_URL }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');

  const [connStatus, setConnStatus] = useState('disconnected');
  const [qrCode, setQrCode] = useState(null);
  const [activePollNumber, setActivePollNumber] = useState(null);

  const [editingSender, setEditingSender] = useState(null);
  const [dailyLimit, setDailyLimit] = useState(50);
  const [batchLimit, setBatchLimit] = useState(10);
  const [cooldownMinutes, setCooldownMinutes] = useState(5);

  useEffect(() => {
    let id;
    if (activePollNumber) {
      id = setInterval(async () => {
        try {
          const res = await fetch(`${API_URL}/connect-number/status/${activePollNumber}`);
          const data = await res.json();
          setConnStatus(data.status);
          setQrCode(data.qr);
          if (data.status === 'connected' || data.status === 'error') {
            setActivePollNumber(null);
            onRefresh();
          }
        } catch (err) { console.error(err); }
      }, 2000);
    }
    return () => clearInterval(id);
  }, [activePollNumber]);

  const handleConnect = async (e) => {
    e.preventDefault();
    if (!phone) return;
    setConnStatus('initializing'); setQrCode(null);
    const cleanPhone = phone.replace('+', '').replace(/\s+/g, '');
    try {
      const res = await fetch(`${API_URL}/connect-number`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, name })
      });
      const data = await res.json();
      if (data.error) { alert(data.error); setConnStatus('error'); return; }
      setActivePollNumber(cleanPhone);
    } catch { setConnStatus('error'); }
  };

  const handleCancelConnect = async () => {
    if (!activePollNumber) return;
    try { await fetch(`${API_URL}/connect-number/cancel/${activePollNumber}`, { method: 'POST' }); } catch {}
    setActivePollNumber(null); setConnStatus('disconnected'); setQrCode(null); onRefresh();
  };

  const handleDelete = async (p) => {
    if (!confirm(`Delete account +${p}? This will erase its browser session.`)) return;
    try {
      const res = await fetch(`${API_URL}/senders/delete`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: p })
      });
      if ((await res.json()).success) onRefresh();
    } catch (err) { console.error(err); }
  };

  const startEditing = (s) => {
    setEditingSender(s.phone);
    setDailyLimit(s.daily_limit);
    setBatchLimit(s.batch_limit);
    setCooldownMinutes(s.cooldown_minutes);
  };

  const saveSettings = async (senderPhone) => {
    try {
      const res = await fetch(`${API_URL}/senders/update`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: senderPhone, daily_limit: dailyLimit, batch_limit: batchLimit, cooldown_minutes: cooldownMinutes })
      });
      if ((await res.json()).success) { setEditingSender(null); onRefresh(); }
    } catch (err) { console.error(err); }
  };

  const openModal = () => {
    setIsModalOpen(true); setPhone(''); setName('');
    setConnStatus('disconnected'); setQrCode(null); setActivePollNumber(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>

      {/* ── Header ── */}
      <div className="senders-header">
        <div>
          <h2 style={{ fontSize: 'clamp(16px,2.5vw,20px)', fontWeight: '800' }}>WhatsApp Senders</h2>
          <p style={{ color: 'hsl(var(--text-medium))', fontSize: '13px', marginTop: '4px' }}>
            Manage connection profiles and anti-spam limits per phone line.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openModal}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add Sender Number
        </button>
      </div>

      {/* ── Senders Grid ── */}
      <div className="senders-grid">
        {senders.length > 0 ? senders.map(sender => (
          <div key={sender.phone} className="glass-panel" style={{ padding: 'var(--card-pad)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ fontSize: '16px', fontWeight: '700', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sender.name || 'WhatsApp Account'}
                </h3>
                <p style={{ color: 'hsl(var(--text-medium))', fontSize: '13px', marginTop: '2px' }}>+{sender.phone}</p>
              </div>
              <span className={`status-badge status-${sender.status}`} style={{ flexShrink: 0 }}>{sender.status}</span>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.15)', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
              {editingSender === sender.phone ? (
                <>
                  {[['Daily Limit', dailyLimit, setDailyLimit], ['Batch Size', batchLimit, setBatchLimit], ['Cooldown (min)', cooldownMinutes, setCooldownMinutes]].map(([label, val, setter]) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span style={{ color: 'hsl(var(--text-low))', flexShrink: 0 }}>{label}:</span>
                      <input type="number" className="text-input" style={{ width: '80px', padding: '5px 8px', fontSize: '12px', textAlign: 'center' }}
                        value={val} onChange={e => setter(e.target.value)} />
                    </div>
                  ))}
                </>
              ) : (
                <>
                  {[['Daily Quota Limit', `${sender.daily_limit} msgs`], ['Rotation Batch Size', `${sender.batch_limit} sends`], ['Rest Cooldown Timer', `${sender.cooldown_minutes} mins`]].map(([label, val]) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'hsl(var(--text-low))' }}>{label}:</span>
                      <span style={{ fontWeight: '600' }}>{val}</span>
                    </div>
                  ))}
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '12px' }}>
              {editingSender === sender.phone ? (
                <>
                  <button className="btn btn-primary" style={{ flex: '1', padding: '8px', fontSize: '12px' }} onClick={() => saveSettings(sender.phone)}>Save</button>
                  <button className="btn btn-secondary" style={{ padding: '8px 12px', fontSize: '12px' }} onClick={() => setEditingSender(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <button className="btn btn-primary"
                    style={{ flex: '1', padding: '8px', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                    onClick={async () => {
                      setIsModalOpen(true); setPhone(sender.phone); setName(sender.name || '');
                      setConnStatus('initializing'); setQrCode(null); setActivePollNumber(sender.phone);
                      try {
                        await fetch(`${API_URL}/connect-number`, {
                          method: 'POST', headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ phone: sender.phone, name: sender.name || '' })
                        });
                      } catch {}
                    }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/>
                      <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>
                    </svg>
                    {sender.status === 'connected' ? 'Reconnect' : 'Connect'}
                  </button>
                  <button className="btn btn-secondary" style={{ flex: '1', padding: '8px', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                    onClick={() => startEditing(sender)}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4Z"/>
                    </svg>
                    Limits
                  </button>
                  <button className="btn btn-danger" style={{ padding: '8px 10px' }} onClick={() => handleDelete(sender.phone)}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                    </svg>
                  </button>
                </>
              )}
            </div>
          </div>
        )) : (
          <div className="glass-panel" style={{ gridColumn: '1/-1', padding: '40px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', color: 'hsl(var(--text-low))', textAlign: 'center' }}>
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            <div>
              <p style={{ fontWeight: '600', color: 'hsl(var(--text-high))' }}>No Senders Connected</p>
              <p style={{ fontSize: '13px', marginTop: '4px' }}>Connect at least one WhatsApp number to begin dispatching campaigns.</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Modal ── */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="glass-panel modal-box">

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: 'clamp(16px,2.5vw,18px)', fontWeight: '800' }}>Add WhatsApp Account</h3>
              {connStatus !== 'initializing' && connStatus !== 'scanning' && (
                <button style={{ background: 'none', border: 'none', color: 'hsl(var(--text-low))', cursor: 'pointer', padding: '4px', lineHeight: 0 }}
                  onClick={() => setIsModalOpen(false)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              )}
            </div>

            {connStatus === 'disconnected' && (
              <form onSubmit={handleConnect} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '13px', color: 'hsl(var(--text-medium))' }}>Account Nickname</label>
                  <input type="text" className="text-input" placeholder="e.g. Sales Profile A" value={name} onChange={e => setName(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '13px', color: 'hsl(var(--text-medium))' }}>Phone Number (with Country Code)</label>
                  <input type="text" className="text-input" placeholder="e.g. 919999999999" value={phone} onChange={e => setPhone(e.target.value)} required />
                </div>
                <button type="submit" className="btn btn-primary" style={{ marginTop: '6px', width: '100%' }}>Generate Login QR</button>
              </form>
            )}

            {connStatus === 'initializing' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '24px 0', textAlign: 'center' }}>
                <div className="pulse-emerald" style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#10b981', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  <svg className="spinner" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.2)"/><path d="M12 2a10 10 0 0 1 10 10" stroke="#000"/>
                  </svg>
                </div>
                <div>
                  <p style={{ fontWeight: '600' }}>Launching Browser Instance...</p>
                  <p style={{ fontSize: '13px', color: 'hsl(var(--text-low))', marginTop: '4px' }}>Initializing Playwright Chromium context on your Mac.</p>
                </div>
              </div>
            )}

            {connStatus === 'scanning' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', textAlign: 'center' }}>
                <p style={{ fontWeight: '600' }}>Scan QR Code with WhatsApp</p>
                <div style={{ background: '#fff', padding: '14px', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)', width: 'min(220px, 70vw)', height: 'min(220px, 70vw)', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  {qrCode
                    ? <img src={`data:image/png;base64,${qrCode}`} alt="WhatsApp QR Code" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    : <span style={{ color: '#000', fontSize: '12px' }}>Loading QR...</span>}
                </div>
                <p style={{ fontSize: '12px', color: 'hsl(var(--text-low))' }}>
                  Open WhatsApp → Settings → Linked Devices → Link a Device
                </p>
                <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleCancelConnect}>
                  Cancel Connection
                </button>
              </div>
            )}

            {connStatus === 'connected' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '24px 0', textAlign: 'center' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(16,185,129,0.1)', border: '2px solid #10b981', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#10b981' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
                <div>
                  <p style={{ fontWeight: '700', fontSize: '18px', color: '#34d399' }}>Connection Successful!</p>
                  <p style={{ fontSize: '13px', color: 'hsl(var(--text-low))', marginTop: '4px' }}>Session cookies are cached. You can close this modal.</p>
                </div>
                <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setIsModalOpen(false)}>Done</button>
              </div>
            )}

            {connStatus === 'error' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '24px 0', textAlign: 'center' }}>
                <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239,68,68,0.1)', border: '2px solid #ef4444', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#ef4444' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </div>
                <div>
                  <p style={{ fontWeight: '700', fontSize: '18px', color: '#f87171' }}>Connection Failed</p>
                  <p style={{ fontSize: '13px', color: 'hsl(var(--text-low))', marginTop: '4px' }}>The browser session closed or timed out.</p>
                </div>
                <button className="btn btn-secondary" style={{ width: '100%' }} onClick={() => setConnStatus('disconnected')}>Try Again</button>
              </div>
            )}

          </div>
        </div>
      )}

      <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
