import React, { useEffect, useState } from 'react';
import { getCompanySettingsApi, updateCompanySettingsApi } from '../services/api';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const [settings, setSettings] = useState({
    late_threshold: '10:15',
    auto_checkout_time: '20:00',
    office_start_time: '09:00',
    office_end_time: '18:00'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    try {
      const res = await getCompanySettingsApi();
      if (res.data.success) {
        const s = res.data.data;
        setSettings({
          late_threshold: s.late_threshold?.substring(0, 5) || '10:15',
          auto_checkout_time: s.auto_checkout_time?.substring(0, 5) || '20:00',
          office_start_time: s.office_start_time?.substring(0, 5) || '09:00',
          office_end_time: s.office_end_time?.substring(0, 5) || '18:00'
        });
      }
    } catch (err) {
      toast.error('Error loading settings');
    } finally { setLoading(false); }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateCompanySettingsApi({
        late_threshold: settings.late_threshold + ':00',
        auto_checkout_time: settings.auto_checkout_time + ':00',
        office_start_time: settings.office_start_time + ':00',
        office_end_time: settings.office_end_time + ':00'
      });
      toast.success('Company settings updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error saving settings');
    } finally { setSaving(false); }
  };

  const f = e => setSettings(p => ({ ...p, [e.target.name]: e.target.value }));

  if (loading) return <div className="loading-screen"><div className="spinner" /></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Company Settings</h1>
          <p className="page-subtitle">Configure office timings and attendance rules</p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 600 }}>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          <div>
            <h4 style={{ marginBottom: 12, fontSize: 15, fontWeight: 600 }}>🏢 Office Hours</h4>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Office Start Time</label>
                <input className="form-input" type="time" name="office_start_time" value={settings.office_start_time} onChange={f} />
              </div>
              <div className="form-group">
                <label className="form-label">Office End Time</label>
                <input className="form-input" type="time" name="office_end_time" value={settings.office_end_time} onChange={f} />
              </div>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid #e5e7eb' }} />

          <div>
            <h4 style={{ marginBottom: 12, fontSize: 15, fontWeight: 600 }}>⏰ Late Threshold</h4>
            <div className="form-group">
              <label className="form-label">Late Check-in After</label>
              <input className="form-input" type="time" name="late_threshold" value={settings.late_threshold} onChange={f} />
              <small style={{ color: '#6b7280', fontSize: 11 }}>Employees checking in after this time marked as "Late" and must provide reason</small>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid #e5e7eb' }} />

          <div>
            <h4 style={{ marginBottom: 12, fontSize: 15, fontWeight: 600 }}>🔚 Auto Checkout</h4>
            <div className="form-group">
              <label className="form-label">Auto Checkout Time</label>
              <input className="form-input" type="time" name="auto_checkout_time" value={settings.auto_checkout_time} onChange={f} />
              <small style={{ color: '#6b7280', fontSize: 11 }}>Employees not checked out will be auto-checked-out at this time</small>
            </div>
          </div>

        </div>
        <div className="card-footer" style={{ padding: '16px 20px', borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}