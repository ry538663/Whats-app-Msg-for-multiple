import React, { useState, useRef } from 'react';

export default function CampaignSetup({ onCampaignCreated, API_URL }) {
  const [name, setName] = useState('');
  const [template, setTemplate] = useState('Hello {{shop_name}}, thank you for partnering with us! Just wanted to share our latest product updates.');
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [detectedHeaders, setDetectedHeaders] = useState([]);
  const [sampleRow, setSampleRow] = useState(null);
  const [totalLeads, setTotalLeads] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (f) {
      setFile(f);
      if (!name) setName(`${f.name.replace(/\.[^/.]+$/, '')} Campaign`);
    }
  };

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e) => {
    e.preventDefault(); setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) {
      if (f.name.toLowerCase().endsWith('.csv')) {
        setFile(f);
        if (!name) setName(`${f.name.replace(/\.[^/.]+$/, '')} Campaign`);
      } else alert('Only CSV files are supported.');
    }
  };

  const handleUploadCSV = async (e) => {
    e.preventDefault();
    if (!file || !name || !template) return;
    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    formData.append('template', template);
    try {
      const res = await fetch(`${API_URL}/upload-csv`, { method: 'POST', body: formData });
      const data = await res.json();
      setIsUploading(false);
      if (data.error) { alert(data.error); return; }
      setDetectedHeaders(data.detected_headers);
      setTotalLeads(data.valid_leads_saved);
      const sample = {};
      data.detected_headers.forEach(h => {
        if (h === 'phone') sample[h] = '919999999999';
        else if (h === 'shop_name') sample[h] = 'Sharma Electronics';
        else sample[h] = `[${h}]`;
      });
      setSampleRow(sample);
      onCampaignCreated(data.campaign_id);
    } catch (err) {
      console.error(err);
      setIsUploading(false);
      alert('Failed to upload CSV. Make sure the backend is active.');
    }
  };

  const handleTagClick = (header) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const tag = `{{${header}}}`;
    const newText = template.substring(0, ta.selectionStart) + tag + template.substring(ta.selectionEnd);
    setTemplate(newText);
    setTimeout(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = ta.selectionStart + tag.length;
    }, 50);
  };

  const renderPreview = () => {
    let rendered = template;
    const data = sampleRow || { shop_name: 'Sharma Electronics', phone: '919999999999' };
    Object.entries(data).forEach(([k, v]) => {
      rendered = rendered.replace(new RegExp(`{{${k}}}`, 'g'), v);
      rendered = rendered.replace(new RegExp(`{${k}}`, 'g'), v);
    });
    return rendered;
  };

  return (
    <div className="dashboard-grid">

      {/* ── Left: Config Panel ── */}
      <div className="glass-panel setup-left" style={{ padding: 'var(--card-pad)', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div>
          <h2 style={{ fontSize: 'clamp(16px, 2.5vw, 18px)', fontWeight: '800' }}>Setup Campaign</h2>
          <p style={{ color: 'hsl(var(--text-medium))', fontSize: '13px', marginTop: '4px' }}>
            Build your personalized template and import CSV business leads.
          </p>
        </div>

        <form onSubmit={handleUploadCSV} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Campaign Name */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', color: 'hsl(var(--text-medium))', fontWeight: '600' }}>Campaign Name</label>
            <input type="text" className="text-input" placeholder="e.g. May Launch Promotion"
              value={name} onChange={e => setName(e.target.value)} required />
          </div>

          {/* Drop Zone */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', color: 'hsl(var(--text-medium))', fontWeight: '600' }}>Leads CSV File</label>
            <div
              className={`drop-zone${isDragging ? ' dragging' : ''}${file ? ' has-file' : ''}`}
              onClick={() => fileInputRef.current.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none"
                stroke={file ? '#10b981' : 'hsl(var(--text-low))'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                <polyline points="10 9 9 9 8 9"/>
              </svg>
              {file ? (
                <>
                  <p style={{ fontWeight: '600', color: '#34d399' }}>{file.name}</p>
                  <p style={{ fontSize: '12px', color: 'hsl(var(--text-low))' }}>{(file.size / 1024).toFixed(1)} KB · Click to swap</p>
                </>
              ) : (
                <>
                  <p style={{ fontWeight: '600' }}>Drag & drop or browse CSV</p>
                  <p style={{ fontSize: '12px', color: 'hsl(var(--text-low))' }}>Must contain a "phone" column header</p>
                </>
              )}
            </div>
            <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".csv" onChange={handleFileChange} />
          </div>

          {/* Template */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <label style={{ fontSize: '13px', color: 'hsl(var(--text-medium))', fontWeight: '600' }}>Message Template</label>
              <span style={{ fontSize: '11px', color: 'hsl(var(--text-low))' }}>Use: {"{{column_name}}"}</span>
            </div>
            <textarea
              ref={textareaRef}
              className="text-input"
              style={{ minHeight: '110px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.5' }}
              placeholder="Type your WhatsApp message. Use {{shop_name}}, {{name}} etc."
              value={template}
              onChange={e => setTemplate(e.target.value)}
              required
            />
            {detectedHeaders.length > 0 && (
              <div style={{ marginTop: '6px' }}>
                <p style={{ fontSize: '12px', color: 'hsl(var(--text-low))', marginBottom: '6px' }}>Inject CSV placeholders:</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {detectedHeaders.map(h => (
                    <button key={h} type="button" onClick={() => handleTagClick(h)}
                      style={{ background: 'rgba(16,185,129,0.1)', color: '#34d399', border: '1px solid rgba(16,185,129,0.2)', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontWeight: '500' }}>
                      +{h}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? (
              <><svg className="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" stroke="rgba(0,0,0,0.2)"/><path d="M12 2a10 10 0 0 1 10 10" stroke="#030a07"/></svg> Uploading & Parsing...</>
            ) : (
              <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> Load and Save Campaign</>
            )}
          </button>

          {totalLeads && (
            <div style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.15)', borderRadius: '8px', padding: '12px', textAlign: 'center', fontSize: '13px', color: '#34d399' }}>
              ✅ Campaign loaded! <strong>{totalLeads} valid leads</strong> imported. Redirecting to dashboard...
            </div>
          )}
        </form>
      </div>

      {/* ── Right: Preview Panel ── */}
      <div className="glass-panel setup-right" style={{ padding: 'var(--card-pad)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Live Messaging Preview</h3>
          <p style={{ color: 'hsl(var(--text-low))', fontSize: '12px', marginTop: '4px' }}>
            Real-time preview using sample data from your CSV.
          </p>
        </div>

        <div style={{ flex: '1', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '8px' }}>
          <div className="preview-phone-frame">
            {/* Notch */}
            <div style={{ height: '16px', background: '#0e1525', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <div style={{ width: '50px', height: '7px', borderRadius: '4px', background: '#000' }} />
            </div>
            {/* WA Header */}
            <div style={{ background: '#0e1525', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
              <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'rgba(16,185,129,0.2)', display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '11px', color: '#10b981', fontWeight: '700', flexShrink: 0 }}>C</div>
              <div>
                <p style={{ fontSize: '11px', fontWeight: '700', color: 'hsl(var(--text-high))' }}>{sampleRow?.shop_name || 'Sharma Electronics'}</p>
                <p style={{ fontSize: '9px', color: '#10b981' }}>online</p>
              </div>
            </div>
            {/* Chat Body */}
            <div style={{ flex: '1', backgroundImage: 'radial-gradient(hsla(161, 90%, 43%, 0.03) 1px, transparent 0)', backgroundSize: '16px 16px', padding: '10px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', overflowY: 'auto' }}>
              <div style={{ alignSelf: 'flex-end', background: '#0b5b42', color: '#e2f5ee', padding: '9px 11px', borderRadius: '12px 12px 0 12px', fontSize: '10px', maxWidth: '88%', lineHeight: '1.45', boxShadow: '0 2px 5px rgba(0,0,0,0.3)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {renderPreview()}
                <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '2px', fontSize: '7px', color: '#a2dfcc', marginTop: '4px' }}>
                  <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
              </div>
            </div>
            {/* Footer */}
            <div style={{ background: '#0e1525', padding: '6px 10px', display: 'flex', gap: '6px', alignItems: 'center' }}>
              <div style={{ flex: '1', background: 'rgba(255,255,255,0.03)', borderRadius: '16px', height: '22px', display: 'flex', alignItems: 'center', padding: '0 8px', fontSize: '9px', color: 'hsl(var(--text-low))' }}>Message...</div>
              <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#10b981', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#000', flexShrink: 0 }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/></svg>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
