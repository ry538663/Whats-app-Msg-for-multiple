import React, { useState } from 'react';

export default function Logs({ logs }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filteredLogs = logs.filter(log => {
    const matchSearch = log.phone.includes(searchQuery) || (log.sender_used && log.sender_used.includes(searchQuery));
    const matchStatus = statusFilter === 'all' || log.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const formatDate = (iso) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch { return iso; }
  };

  return (
    <div className="glass-panel" style={{ padding: 'var(--card-pad)', display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* ── Header + Filters ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h2 style={{ fontSize: 'clamp(16px,2.5vw,18px)', fontWeight: '800' }}>Outreach Logs</h2>
          <p style={{ color: 'hsl(var(--text-low))', fontSize: '12px', marginTop: '2px' }}>
            Auditable dispatch ledger for campaign performance tracking.
          </p>
        </div>
        <div className="logs-filter-bar">
          <input
            type="text"
            className="text-input"
            style={{ padding: '9px 13px' }}
            placeholder="Search by number..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          <select
            className="text-input"
            style={{ padding: '9px 13px', cursor: 'pointer', flex: '0 0 auto', width: 'auto' }}
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="all">All Outcomes</option>
            <option value="sent">Sent</option>
            <option value="failed">Failed</option>
            <option value="invalid">Invalid No.</option>
          </select>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="logs-table-wrap">
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'clamp(11px,1.5vw,13px)' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              {['Timestamp', 'Recipient', 'Sender Used', 'Campaign', 'Status', 'Details'].map(h => (
                <th key={h} style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)', color: 'hsl(var(--text-low))', fontWeight: '600', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length > 0 ? filteredLogs.map(log => (
              <tr key={log.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.015)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <td style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)', color: 'hsl(var(--text-medium))', whiteSpace: 'nowrap' }}>{formatDate(log.sent_at)}</td>
                <td style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)', fontWeight: '600', whiteSpace: 'nowrap' }}>+{log.phone}</td>
                <td style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)', color: 'hsl(var(--text-medium))', whiteSpace: 'nowrap' }}>
                  {log.sender_used ? `+${log.sender_used}` : '-'}
                </td>
                <td style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)', color: 'hsl(var(--text-medium))', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.campaign_name}</td>
                <td style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)' }}>
                  <span className={`status-badge status-${log.status}`}>
                    {log.status === 'invalid' ? 'Invalid' : log.status}
                  </span>
                </td>
                <td style={{ padding: 'clamp(10px,2vw,14px) clamp(10px,2vw,16px)', color: log.status === 'sent' ? 'hsl(var(--text-low))' : '#fca5a5', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  title={log.error_message}>
                  {log.status === 'sent' ? 'Delivered successfully' : log.error_message || 'Unknown issue'}
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan="6" style={{ padding: '32px', textAlign: 'center', color: 'hsl(var(--text-low))', fontStyle: 'italic' }}>
                  No outreach logs match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

    </div>
  );
}
