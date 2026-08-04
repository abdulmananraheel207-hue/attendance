import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getMeApi, getEmployeeProfileApi, changePasswordApi } from '../services/api';
import toast from 'react-hot-toast';

// ── Icons ──────────────────────────────────────────────────────────────────
const EyeOpen = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);

const EyeOff = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/>
    <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/>
    <line x1="1" y1="1" x2="23" y2="23"/>
  </svg>
);

const LockIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
    <path d="M7 11V7a5 5 0 0110 0v4"/>
  </svg>
);

const UserIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
    <circle cx="12" cy="7" r="4"/>
  </svg>
);

const CalendarIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <rect x="3" y="4" width="18" height="18" rx="2"/>
    <line x1="16" y1="2" x2="16" y2="6"/>
    <line x1="8" y1="2" x2="8" y2="6"/>
    <line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

// ── Password Field ─────────────────────────────────────────────────────────
function PasswordField({ label, name, value, onChange, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <div style={{ position: 'relative' }}>
        <input
          type={visible ? 'text' : 'password'}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="form-input"
          style={{ paddingRight: '44px' }}
        />
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          className="btn btn-ghost btn-icon"
          style={{
            position: 'absolute',
            right: '4px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)'
          }}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff /> : <EyeOpen />}
        </button>
      </div>
    </div>
  );
}

// ── Change Password Modal ──────────────────────────────────────────────────
function ChangePasswordModal({ onClose }) {
  const [passwordData, setPasswordData] = useState({
    currentPassword: '', newPassword: '', confirmPassword: ''
  });
  const [changing, setChanging] = useState(false);

  const handleChange = e => {
    const { name, value } = e.target;
    setPasswordData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!passwordData.currentPassword || !passwordData.newPassword) {
      toast.error('Please fill in all password fields'); return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('New passwords do not match'); return;
    }
    if (passwordData.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters'); return;
    }
    try {
      setChanging(true);
      await changePasswordApi({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword
      });
      toast.success('Password changed successfully');
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to change password');
    } finally {
      setChanging(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: '460px' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: 'var(--primary-dim)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--primary)'
            }}>
              <LockIcon />
            </div>
            <div>
              <h3>Change Password</h3>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 0' }}>
                Update your account security
              </p>
            </div>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>×</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <PasswordField
              label="Current Password"
              name="currentPassword"
              value={passwordData.currentPassword}
              onChange={handleChange}
              placeholder="Enter your current password"
            />
            <PasswordField
              label="New Password"
              name="newPassword"
              value={passwordData.newPassword}
              onChange={handleChange}
              placeholder="Enter a new password (min 6 chars)"
            />
            <PasswordField
              label="Confirm New Password"
              name="confirmPassword"
              value={passwordData.confirmPassword}
              onChange={handleChange}
              placeholder="Re-enter your new password"
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={changing}>
              {changing ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Info Row ───────────────────────────────────────────────────────────────
function InfoRow({ label, value, highlight }) {
  if (!value && value !== 0) return null;
  return (
    <div className="info-row">
      <span className="info-label">{label}</span>
      <span className={`info-value${highlight ? ' info-value-highlight' : ''}`}>
        {value}
      </span>
    </div>
  );
}

// ── Leave Progress Bar ─────────────────────────────────────────────────────
function LeaveBar({ label, used, total }) {
  if (total === undefined) return null;
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const remaining = total - used;
  return (
    <div className="leave-bar">
      <div className="leave-bar-header">
        <span className="info-label">{label}</span>
        <span className="leave-bar-count">
          <span className="leave-bar-remaining">{remaining}</span>
          <span className="leave-bar-total"> / {total}</span>
        </span>
      </div>
      <div className="leave-bar-track">
        <div
          className={`leave-bar-fill${pct > 80 ? ' leave-bar-danger' : pct > 50 ? ' leave-bar-warning' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { loadProfile(); }, []);

  const loadProfile = async () => {
    try {
      setLoading(true);
      let profileData;
      if (user?.role === 'employee') {
        const res = await getEmployeeProfileApi();
        profileData = res.data.data;
      } else {
        const res = await getMeApi();
        profileData = res.data.data;
      }
      setProfile(profileData);
    } catch (error) {
      console.error('Error loading profile:', error);
      toast.error('Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      let profileData;
      if (user?.role === 'employee') {
        const res = await getEmployeeProfileApi();
        profileData = res.data.data;
      } else {
        const res = await getMeApi();
        profileData = res.data.data;
      }
      setProfile(profileData);
      toast.success('Profile refreshed');
    } catch (error) {
      console.error('Error refreshing profile:', error);
      toast.error('Failed to refresh profile');
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="loading-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
          <div className="spinner" />
          <p style={{ color: 'var(--text-muted)', marginTop: '16px', fontSize: '14px' }}>Loading your profile…</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="page">
        <div className="page-header">
          <h1 className="page-title">Profile</h1>
        </div>
        <div className="empty">
          <div className="empty-icon" />
          <p>Failed to load profile</p>
        </div>
      </div>
    );
  }

  const isEmployee = user?.role === 'employee';
  const initials = (profile.full_name || 'U').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
  const roleLabel = (profile.role || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  return (
    <div className="page profile-page">
      {/* ── Page Header ── */}
      <div className="page-header">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">Your account details and leave information</p>
        </div>
        <div className="header-actions">
          {isEmployee && (
            <button 
              className="btn btn-secondary" 
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh leave balance"
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }}>
                <polyline points="1 4 1 10 7 10"/>
                <path d="M3.51 15a9 9 0 0 1 14.85-3.36L22 10M23 20v-6h-6"/>
                <path d="M20.49 9A9 9 0 0 0 5.64 5.64L2 9"/>
              </svg>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          )}
          <button className="btn btn-primary" onClick={() => setShowPasswordModal(true)}>
            <LockIcon />
            Change Password
          </button>
        </div>
      </div>

      {/* ── Hero Card ── */}
{/* ── Hero Card ── */}
<div className="profile-hero-card">
  <div className="profile-hero-content">
    <div className="profile-avatar">
      {initials}
    </div>
    <div className="profile-hero-info">
      <h2 className="profile-hero-name">{profile.full_name || 'N/A'}</h2>
      <div className="profile-hero-meta">
        <span className="profile-hero-email">{profile.email || ''}</span>
        <span className="profile-hero-separator">·</span>
        <span className="profile-role-badge">{roleLabel || 'User'}</span>
      </div>
    </div>
  </div>
</div>

      {/* ── Grid ── */}
      <div className="profile-grid">
        {/* Account Information */}
        <div className="profile-card">
          <div className="profile-card-header">
            <div className="profile-card-icon">
              <UserIcon />
            </div>
            <h3 className="profile-card-title">Account Information</h3>
          </div>
          <div className="profile-card-body">
            <InfoRow label="Full Name" value={profile.full_name} />
            <InfoRow label="Email Address" value={profile.email} />
            <InfoRow label="Role" value={roleLabel} />
            {isEmployee && <>
              <InfoRow label="CNIC" value={profile.cnic} />
              <InfoRow label="Phone" value={profile.phone} />
              <InfoRow label="Employee Type" value={profile.employee_type?.replace(/_/g, ' ').toUpperCase()} />
              <InfoRow label="Department" value={profile.department} />
              <InfoRow label="Joining Date" value={profile.joining_date ? new Date(profile.joining_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : null} />
              <InfoRow label="Leave Template" value={profile.leave_template_name} />
            </>}
          </div>
        </div>

        {/* Leave Balance (Employee) */}
        {isEmployee && profile.total_leaves !== undefined && (
          <div className="profile-card">
            <div className="profile-card-header">
              <div className="profile-card-icon">
                <CalendarIcon />
              </div>
              <h3 className="profile-card-title">Leave Balance</h3>
            </div>
            <div className="profile-card-body">
              {/* Summary pills */}
              <div className="profile-leave-summary">
                <div className="profile-summary-pill" style={{ '--pill-color': '#6366f1' }}>
                  <span className="profile-summary-num" style={{ color: '#6366f1' }}>{profile.total_leaves ?? '—'}</span>
                  <span className="profile-summary-label">Total</span>
                </div>
                <div className="profile-summary-pill" style={{ '--pill-color': '#f59e0b' }}>
                  <span className="profile-summary-num" style={{ color: '#f59e0b' }}>{profile.used_leaves ?? '—'}</span>
                  <span className="profile-summary-label">Used</span>
                </div>
                <div className="profile-summary-pill" style={{ '--pill-color': '#22c55e' }}>
                  <span className="profile-summary-num" style={{ color: '#22c55e' }}>{profile.remaining_leaves ?? '—'}</span>
                  <span className="profile-summary-label">Remaining</span>
                </div>
              </div>

              <div className="profile-leave-details">
                <LeaveBar label="Casual Leaves" used={profile.casual_used} total={profile.casual_total} />
                <LeaveBar label="Sick Leaves" used={profile.sick_used} total={profile.sick_total} />
                <LeaveBar label="Earned Leaves" used={profile.earned_used} total={profile.earned_total} />
                {profile.maternity_total > 0 && (
                  <LeaveBar label="Maternity Leaves" used={profile.maternity_used} total={profile.maternity_total} />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Password Modal ── */}
      {showPasswordModal && <ChangePasswordModal onClose={() => setShowPasswordModal(false)} />}

      {/* ── Styles ── */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
       /* Profile Page Specific Styles */
.profile-page {
  max-width: 1100px;
  margin: 0 auto;
}

/* Hero Card */
.profile-hero-card {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 24px;
  background: var(--bg-primary, #fff);
  border: 1px solid var(--border, #e2e8f0);
  box-shadow: 0 1px 3px rgba(0,0,0,0.04);
}

.profile-hero-content {
  padding: 28px 32px;
  display: flex;
  align-items: center;
  gap: 20px;
  background: linear-gradient(135deg, 
    var(--bg-primary, #fff) 0%, 
    var(--bg-secondary, #f8fafc) 100%
  );
}

.profile-avatar {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  background: linear-gradient(135deg, var(--primary, #4f46e5) 0%, #7c3aed 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
  box-shadow: 0 4px 12px rgba(79, 70, 229, 0.2);
}

.profile-hero-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.profile-hero-name {
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  line-height: 1.3;
  letter-spacing: -0.3px;
}

.profile-hero-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-hero-email {
  font-size: 14px;
  color: var(--text-muted);
  font-weight: 400;
}

.profile-hero-separator {
  color: var(--border, #e2e8f0);
  font-size: 16px;
  font-weight: 300;
}

.profile-role-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 12px;
  border-radius: 999px;
  background: var(--primary-dim, rgba(79, 70, 229, 0.08));
  color: var(--primary, #4f46e5);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.3px;
  border: 1px solid var(--primary-dim, rgba(79, 70, 229, 0.15));
}

/* Grid */
.profile-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

/* Cards */
.profile-card {
  background: var(--bg-primary, #fff);
  border: 1px solid var(--border, #e2e8f0);
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0,0,0,0.04);
}

.profile-card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--border-light, #f1f5f9);
}

.profile-card-icon {
  width: 32px;
  height: 32px;
  background: var(--primary-dim);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--primary);
  flex-shrink: 0;
}

.profile-card-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.profile-card-body {
  padding: 18px 22px 22px;
}

/* Info Rows */
.info-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-light, #f8fafc);
  gap: 16px;
}

.info-row:last-child {
  border-bottom: none;
}

.info-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.6px;
  flex-shrink: 0;
}

.info-value {
  font-size: 14px;
  color: var(--text-primary);
  font-weight: 500;
  text-align: right;
}

.info-value-highlight {
  color: #059669;
  font-weight: 700;
}

/* Leave Summary */
.profile-leave-summary {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 10px;
}

.profile-summary-pill {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px 8px;
  border-radius: 10px;
  border: 1.5px solid var(--pill-color, #e2e8f0);
  background: var(--bg-secondary, #fafafa);
}

.profile-summary-num {
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
}

.profile-summary-label {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-top: 4px;
}

/* Leave Bars */
.profile-leave-details {
  margin-top: 20px;
  border-top: 1px solid var(--border-light, #f1f5f9);
  padding-top: 20px;
}

.leave-bar {
  margin-bottom: 16px;
}

.leave-bar:last-child {
  margin-bottom: 0;
}

.leave-bar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.leave-bar-count {
  font-size: 13px;
  font-weight: 600;
}

.leave-bar-remaining {
  color: #059669;
  font-weight: 700;
}

.leave-bar-total {
  color: var(--text-muted);
}

.leave-bar-track {
  height: 6px;
  background: var(--bg-secondary, #f1f5f9);
  border-radius: 999px;
  overflow: hidden;
}

.leave-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: #22c55e;
  transition: width 0.6s cubic-bezier(.22,1,.36,1);
}

.leave-bar-fill.leave-bar-warning {
  background: #f59e0b;
}

.leave-bar-fill.leave-bar-danger {
  background: #ef4444;
}

/* Responsive */
@media (max-width: 768px) {
  .profile-grid {
    grid-template-columns: 1fr;
  }

  .profile-hero-content {
    flex-direction: column;
    text-align: center;
    align-items: center;
    padding: 24px 20px;
  }

  .profile-hero-info {
    align-items: center;
  }

  .profile-hero-meta {
    justify-content: center;
    flex-direction: column;
    gap: 6px;
  }

  .profile-hero-separator {
    display: none;
  }

  .profile-avatar {
    width: 56px;
    height: 56px;
    border-radius: 14px;
    font-size: 18px;
  }

  .profile-hero-name {
    font-size: 20px;
  }

  .profile-page .page-header {
    flex-direction: column;
    gap: 12px;
  }

  .profile-page .header-actions {
    width: 100%;
  }

  .profile-page .header-actions button {
    width: 100%;
    justify-content: center;
  }
}

@media (max-width: 480px) {
  .profile-leave-summary {
    gap: 6px;
  }

  .profile-summary-pill {
    padding: 10px 6px;
  }

  .profile-summary-num {
    font-size: 18px;
  }

  .profile-summary-label {
    font-size: 10px;
  }

  .info-row {
    flex-direction: column;
    gap: 4px;
  }

  .info-value {
    text-align: left;
  }
}
      `}</style>
    </div>
  );
}