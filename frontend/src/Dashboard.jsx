import React, { useEffect, useRef } from 'react';

export default function Dashboard({ status, onStart, onPause, onStop, actionPending }) {
  const campaign = status?.campaign;
  const terminalRef = useRef(null);

  const progressPercent = campaign?.total > 0
    ? Math.round(((campaign.sent + campaign.failed + campaign.invalid) / campaign.total) * 100)
    : 0;

  const successRate = (campaign?.sent + campaign?.failed) > 0
    ? Math.round((campaign.sent / (campaign.sent + campaign.failed)) * 100)
    : 0;

  // Auto-scroll terminal to bottom
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [status?.live_logs]);

  const engineColor = status?.engine_status === 'running' ? '#10b981'
    : status?.engine_status === 'paused' ? '#fbbf24' : '#94a3b8';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>

      {/* ── Status Banner ── */}
      <div className="glass-panel status-banner">
        <div>
          <h2 style={{ fontSize: 'clamp(16px,2.5vw,20px)', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '10px' }}>
            {status?.engine_status === 'running' ? (
              <span className="pulse-emerald" style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: '#10b981', flexShrink: 0 }} />
            ) : (
              <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: engineColor, flexShrink: 0 }} />
            )}
            Engine State:{' '}
            <span style={{ color: engineColor, textTransform: 'capitalize' }}>
              {status?.engine_status || 'Idle'}
            </span>
          </h2>
          <p style={{ color: 'hsl(var(--text-medium))', fontSize: '13px', marginTop: '4px' }}>
            Active Sender:{' '}
            {status?.active_sender
              ? <span style={{ color: '#10b981', fontWeight: '600' }}>+{status.active_sender}</span>
              : <span style={{ color: 'hsl(var(--text-low))' }}>None (Idle)</span>}
          </p>
        </div>

        {/* Controls */}
        <div className="campaign-controls">
          {status?.engine_status !== 'running' ? (
            <button className="btn btn-primary" onClick={onStart}
              disabled={actionPending || status?.connected_senders === 0 || !campaign}>
              {actionPending ? (
                <><svg className="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" stroke="rgba(0,0,0,0.2)"/><path d="M12 2a10 10 0 0 1 10 10" stroke="#030a07"/></svg> Starting...</>
              ) : (
                <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg> Start Outreach</>
              )}
            </button>
          ) : (
            <button className="btn btn-secondary" onClick={onPause} disabled={actionPending}>
              {actionPending ? (
                <><svg className="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,0.2)"/><path d="M12 2a10 10 0 0 1 10 10" stroke="#fff"/></svg> Pausing...</>
              ) : (
                <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> Pause</>
              )}
            </button>
          )}
          <button className="btn btn-danger" onClick={onStop}
            disabled={actionPending || status?.engine_status === 'idle'}>
            {actionPending ? (
              <><svg className="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" stroke="rgba(225,29,72,0.2)"/><path d="M12 2a10 10 0 0 1 10 10" stroke="#fda4af"/></svg> Stopping...</>
            ) : (
              <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="16" height="16"/></svg> Stop</>
            )}
          </button>
        </div>
      </div>

      {/* ── Stats Cards ── */}
      <div className="dashboard-grid">
        <div className="glass-panel stat-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ color: 'hsl(var(--text-low))', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.05em' }}>Total Campaign Leads</span>
          <span className="metric-number">{campaign?.total || 0}</span>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'hsl(var(--text-low))' }}>
            <span>Pending: {campaign?.pending || 0}</span>
            <span>Done: {(campaign?.sent || 0) + (campaign?.failed || 0) + (campaign?.invalid || 0)}</span>
          </div>
        </div>

        <div className="glass-panel stat-card" style={{ borderLeft: '3px solid #10b981', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ color: 'hsl(var(--text-low))', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.05em' }}>Messages Delivered</span>
          <span className="metric-number" style={{ color: '#34d399' }}>{campaign?.sent || 0}</span>
          <span style={{ fontSize: '11px', color: 'hsl(var(--text-low))' }}>Successfully delivered to recipient</span>
        </div>

        <div className="glass-panel stat-card" style={{ borderLeft: '3px solid #8b5cf6', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ color: 'hsl(var(--text-low))', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.05em' }}>Delivery Success Rate</span>
          <span className="metric-number" style={{ color: '#a78bfa' }}>{successRate}%</span>
          <span style={{ fontSize: '11px', color: 'hsl(var(--text-low))' }}>Failed: {campaign?.failed || 0} | Invalid: {campaign?.invalid || 0}</span>
        </div>

        <div className="glass-panel stat-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ color: 'hsl(var(--text-low))', fontSize: '11px', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.05em' }}>Active WhatsApp Accounts</span>
          <span className="metric-number" style={{ color: '#60a5fa' }}>{status?.connected_senders || 0}</span>
          <span style={{ fontSize: '11px', color: 'hsl(var(--text-low))' }}>Used automatically in round-robin</span>
        </div>
      </div>

      {/* ── Progress + Terminal ── */}
      <div className="dashboard-grid">

        {/* Progress Ring */}
        <div className="glass-panel progress-card" style={{ padding: 'var(--card-pad)', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '280px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Campaign Progress</h3>
          {campaign ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', margin: '10px 0' }}>
              <div style={{ position: 'relative', width: '120px', height: '120px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <svg width="100%" height="100%" viewBox="0 0 36 36" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="16" fill="none" stroke="hsl(var(--primary))" strokeWidth="3"
                    strokeDasharray="100"
                    strokeDashoffset={100 - progressPercent}
                    strokeLinecap="round"
                    style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                  />
                </svg>
                <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ fontSize: '22px', fontWeight: '800' }}>{progressPercent}%</span>
                  <span style={{ fontSize: '9px', color: 'hsl(var(--text-low))', textTransform: 'uppercase' }}>Done</span>
                </div>
              </div>
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ color: 'hsl(var(--text-medium))' }}>Campaign Name:</span>
                  <span style={{ fontWeight: '600', maxWidth: '55%', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{campaign.name}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span style={{ color: 'hsl(var(--text-medium))' }}>Outreach State:</span>
                  <span style={{ fontWeight: '600', color: campaign.status === 'running' ? '#10b981' : campaign.status === 'paused' ? '#fbbf24' : '#f43f5e' }}>
                    {campaign.status.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: '1', gap: '12px', color: 'hsl(var(--text-low))', textAlign: 'center', padding: '24px' }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                <line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="11" y2="17"/>
              </svg>
              <p style={{ fontSize: '13px' }}>No campaign loaded. Go to "Setup Campaign" tab first.</p>
            </div>
          )}
        </div>

        {/* Live Terminal */}
        <div className="glass-panel terminal-card" style={{ padding: 'var(--card-pad)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
              </svg>
              Live Campaign Terminal
            </h3>
            <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.05)', padding: '3px 8px', borderRadius: '4px', color: 'hsl(var(--text-low))', whiteSpace: 'nowrap' }}>
              Auto-scrolling
            </span>
          </div>

          <div className="terminal-logs" ref={terminalRef}>
            {status?.live_logs && status.live_logs.length > 0 ? (
              status.live_logs.map((log, index) => {
                let color = '#10b981';
                if (log.includes('Failed') || log.includes('Error') || log.includes('Critical')) color = '#fda4af';
                if (log.includes('Warning') || log.includes('Resting') || log.includes('Cooldown') || log.includes('pause')) color = '#fbbf24';
                if (log.includes('Success') || log.includes('authenticated') || log.includes('sent')) color = '#34d399';
                if (log.includes('Management') || log.includes('Browser') || log.includes('Rotation')) color = '#60a5fa';
                return (
                  <div key={index} style={{ color, marginBottom: '4px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{log}</div>
                );
              })
            ) : (
              <div style={{ color: 'hsl(var(--text-low))', fontStyle: 'italic', display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                Terminal inactive. Press "Start Outreach" to begin...
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
