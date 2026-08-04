import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { getEmployeesApi, getTodayAttendanceApi, getLeaveRequestsApi } from '../services/api';

// Simple Donut Chart Component
function DonutChart({ percentage, color, size = 100, strokeWidth = 10 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percentage / 100) * circumference;
  const center = size / 2;
  
  return (
    <div className="donut-chart" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background circle */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--bg-secondary, #f1f5f9)"
          strokeWidth={strokeWidth}
        />
        {/* Progress circle */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${center} ${center})`}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <div className="donut-center">
        <span className="donut-value" style={{ color }}>{Math.round(percentage)}%</span>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const [employees, setEmployees] = useState([]);
  const [today, setToday] = useState({ marked: [], pending: [] });
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
const [lateDetailModal, setLateDetailModal] = useState(null);
  const isSuperAdmin = user?.role === 'super_admin';
  const canViewAttendance = isSuperAdmin || can('perm_attendance_view');
  const canViewEmployees = isSuperAdmin || can('perm_employees_view');
  const canViewLeaves = isSuperAdmin || can('perm_leaves_view');

  useEffect(() => {
    const promises = [];

    if (canViewEmployees) {
      promises.push(getEmployeesApi().catch(() => ({ data: { data: [] } })));
    } else {
      promises.push(Promise.resolve({ data: { data: [] } }));
    }

    if (canViewAttendance) {
      promises.push(getTodayAttendanceApi().catch(() => ({ data: { data: { marked: [], pending: [] } } })));
    } else {
      promises.push(Promise.resolve({ data: { data: { marked: [], pending: [] } } }));
    }

    if (canViewLeaves) {
      promises.push(getLeaveRequestsApi({ status: 'pending' }).catch(() => ({ data: { data: [] } })));
    } else {
      promises.push(Promise.resolve({ data: { data: [] } }));
    }

    Promise.all(promises)
      .then(([empRes, attRes, leaveRes]) => {
        setEmployees(empRes.data.data || []);
        setToday(attRes.data.data || { marked: [], pending: [] });
        setLeaves(leaveRes.data.data || []);
      })
      .finally(() => setLoading(false));
  }, [canViewAttendance, canViewEmployees, canViewLeaves]);

  if (loading) return (
    <div className="page">
      <div className="loading-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div className="spinner" />
      </div>
    </div>
  );

const present = today.marked.filter(a => a.status === 'present' || a.status === 'late').length;
  const absent = today.marked.filter(a => a.status === 'absent').length;
  const late = today.marked.filter(a => a.status === 'late').length;
  const pending = today.pending.length;
  const totalMarked = today.marked.length;
  const totalEmployees = employees.length;
  const totalLeaves = leaves.length;

  // Calculate percentages
  const presentPercent = totalEmployees > 0 ? Math.round((present / totalEmployees) * 100) : 0;
  const absentPercent = totalEmployees > 0 ? Math.round((absent / totalEmployees) * 100) : 0;
  const latePercent = totalEmployees > 0 ? Math.round((late / totalEmployees) * 100) : 0;
  const pendingPercent = totalEmployees > 0 ? Math.round((pending / totalEmployees) * 100) : 0;
  const leavePercent = totalEmployees > 0 ? Math.round((totalLeaves / totalEmployees) * 100) : 0;

  // Format time helper
  const formatTime = (time) => {
    if (!time || time === '00:00' || time === '00:00:00') return '—';
    const parts = String(time).split(':');
    if (parts.length < 2) return '—';
    let h = parseInt(parts[0], 10);
    const m = parts[1].padStart(2, '0');
    if (isNaN(h)) return '—';
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${period}`;
  };

  // Status badge
const statusBadge = (status) => {
    const colors = {
      present: 'green',
      absent: 'red',
      late: 'orange'  // Changed from 'yellow' to 'orange'
    };
    return (
      <span className={`badge badge-${colors[status] || 'yellow'}`}>
        {status}
      </span>
    );
};

  return (
    <div className="page dashboard-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>
        {canViewEmployees && (
          <div className="header-actions">
            <span className="badge badge-gray" style={{ fontSize: 13, padding: '8px 16px' }}>
              {totalEmployees} Total Employees
            </span>
          </div>
        )}
      </div>

      {/* Charts Row */}
      {canViewAttendance && (
        <div className="charts-grid">
          {/* Present */}
          <div className="chart-card">
            <div className="chart-header">
              <h3 className="chart-title">Present Today</h3>
              <span className="chart-count">{present}</span>
            </div>
            <DonutChart percentage={presentPercent} color="#16a34a" size={120} strokeWidth={12} />
            <div className="chart-subtitle">
              {present} of {totalEmployees} employees
            </div>
          </div>

          {/* Absent */}
          <div className="chart-card">
            <div className="chart-header">
              <h3 className="chart-title">Absent Today</h3>
              <span className="chart-count" style={{ color: '#dc2626' }}>{absent}</span>
            </div>
            <DonutChart percentage={absentPercent} color="#dc2626" size={120} strokeWidth={12} />
            <div className="chart-subtitle">
              {absent} of {totalEmployees} employees
            </div>
          </div>

          {/* Not Marked */}
          <div className="chart-card">
            <div className="chart-header">
              <h3 className="chart-title">Not Marked</h3>
              <span className="chart-count" style={{ color: '#d97706' }}>{pending}</span>
            </div>
            <DonutChart percentage={pendingPercent} color="#d97706" size={120} strokeWidth={12} />
            <div className="chart-subtitle">
              {pending} of {totalEmployees} employees
            </div>
          </div>

          {/* On Leave */}
          {canViewLeaves && (
            <div className="chart-card">
              <div className="chart-header">
                <h3 className="chart-title">Leave Requests Today</h3>
                <span className="chart-count" style={{ color: '#7c3aed' }}>{totalLeaves}</span>
              </div>
              <DonutChart percentage={leavePercent} color="#7c3aed" size={120} strokeWidth={12} />
              <div className="chart-subtitle">
                {totalLeaves} pending requests
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tables Row */}
      <div className="tables-grid">
      {/* Today's Attendance */}
{canViewAttendance && (
  <div className="card dashboard-card">
    <div className="card-header">
      <div>
        <h3 className="card-title">Today's Attendance</h3>
<span className="card-subtitle">{totalMarked} marked · {present} present (incl. {late} late) · {absent} absent</span>      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <span className="mini-stat" style={{ background: '#f0fdf4', color: '#16a34a' }}>
          {present} Present
        </span>
        <span className="mini-stat" style={{ background: '#fff7ed', color: '#f97316' }}>
          {late} Late
        </span>
        <span className="mini-stat" style={{ background: '#fef2f2', color: '#dc2626' }}>
          {absent} Absent
        </span>
      </div>
    </div>
    <div className="card-body" style={{ padding: 0 }}>
      {today.marked.length === 0 ? (
        <div className="empty" style={{ padding: '40px 20px' }}>
          <div className="empty-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
          </div>
          <p>No attendance marked yet</p>
        </div>
      ) : (
        <div className="attendance-list">
          {today.marked.slice(0, 10).map(a => (
            <div key={a.id} className="attendance-row">
              <div className="attendance-employee">
                <div className="attendance-avatar" style={{
                  background: a.status === 'present' ? '#dcfce7' : 
                              a.status === 'late' ? '#fff7ed' : '#fef2f2'
                }}>
                  {a.full_name?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <div>
                  <div className="attendance-name">{a.full_name}</div>
                  <div className="attendance-type">{(a.employee_type || '').replace('_', ' ')}</div>
                </div>
              </div>
              
              <div className="attendance-times">
                <div className="time-block">
                  <span className="time-label">In</span>
                  <span className="time-value">{formatTime(a.check_in_time)}</span>
                </div>
                <div className="time-divider">→</div>
                <div className="time-block">
                  <span className="time-label">Out</span>
                  <span className="time-value">{formatTime(a.check_out_time)}</span>
                </div>
              </div>
              
              <div className="attendance-status">
                <span className={`status-dot ${a.status}`} />
                <span className={`status-text ${a.status}`}>{a.status}</span>
              </div>
              
          {a.status === 'late' && a.late_reason && (
  <button 
    className="late-reason-btn"
    onClick={(e) => {
      e.stopPropagation();
      setLateDetailModal(a);
    }}
  >
    View Details
  </button>
)}
            </div>
          ))}
          {today.marked.length > 10 && (
            <div className="attendance-more">
              +{today.marked.length - 10} more employees
            </div>
          )}
        </div>
      )}
    </div>
  </div>
)}
        {/* Pending Leaves */}
        {canViewLeaves && (
          <div className="card dashboard-card">
            <div className="card-header">
              <h3 className="card-title">Pending Leave Requests</h3>
              <span className="card-subtitle">{totalLeaves} pending</span>
            </div>
            <div className="card-body">
              {leaves.length === 0 ? (
                <div className="empty" style={{ padding: '40px 20px' }}>
                  <div className="empty-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <p>No pending requests</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="dashboard-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Days</th>
                        <th>Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaves.slice(0, 10).map(l => (
                        <tr key={l.id}>
                          <td>
                            <span className="employee-name">{l.full_name}</span>
                          </td>
                          <td>
                            <span className="days-badge">
                              {l.days_count} day{l.days_count > 1 ? 's' : ''}
                            </span>
                          </td>
                          <td>
                            <span className="badge badge-yellow">pending</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Late Detail Modal */}
{lateDetailModal && (
  <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setLateDetailModal(null)}>
    <div className="modal" style={{ maxWidth: 450, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
      <div className="modal-header" style={{ background: '#fff7ed', borderBottom: '1px solid #fed7aa', flexShrink: 0 }}>
        <h3 style={{ color: '#f97316', display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
          ⚠️ Late Check-in Details
        </h3>
        <button className="btn btn-ghost btn-icon" onClick={() => setLateDetailModal(null)}>×</button>
      </div>
      
      <div className="modal-body" style={{ overflowY: 'auto', flex: 1, padding: 20 }}>
        <div style={{
          background: 'var(--bg-secondary)', border: '1px solid var(--border)',
          borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Employee</span>
            <span style={{ fontWeight: 600 }}>{lateDetailModal.full_name}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Date</span>
            <span style={{ fontWeight: 600 }}>{new Date(lateDetailModal.date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          </div>
        </div>
        
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
            Reason for being late
          </div>
          <div style={{
            background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8,
            padding: '14px 16px', fontSize: 14, color: '#7c2d12', lineHeight: 1.6,
            wordBreak: 'break-word', whiteSpace: 'pre-wrap'
          }}>
            {lateDetailModal.late_reason}
          </div>
        </div>
        
        {lateDetailModal.late_proof_image && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
              Proof Image
            </div>
            <a href={lateDetailModal.late_proof_image} target="_blank" rel="noopener noreferrer"
              style={{ display: 'block', borderRadius: 8, overflow: 'hidden', border: '1px solid #e5e7eb' }}>
              <img src={lateDetailModal.late_proof_image} alt="Late proof" 
                style={{ width: '100%', maxHeight: 250, objectFit: 'contain', display: 'block', background: '#f9fafb' }}
                onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }} />
              <span style={{ display: 'none', padding: 20, textAlign: 'center', color: '#9ca3af' }}>📷 Image no longer available</span>
            </a>
          </div>
        )}
      </div>
      
      <div className="modal-footer" style={{ flexShrink: 0 }}>
        <button className="btn btn-ghost" onClick={() => setLateDetailModal(null)}>Close</button>
      </div>
    </div>
  </div>
)}
      </div>

      {/* Not Marked Section */}
      {canViewAttendance && today.pending.length > 0 && (
        <div className="card dashboard-card">
          <div className="card-header">
            <h3 className="card-title">Attendance Not Marked</h3>
            <span className="card-subtitle">{today.pending.length} employees</span>
          </div>
          <div className="card-body">
            <div className="employee-chips">
              {today.pending.map(e => (
                <span key={e.id} className="employee-chip">
                  {e.full_name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Styles */}
      <style>{`
        .dashboard-page {
          max-width: 1200px;
          margin: 0 auto;
        }

        /* Charts Grid */
        .charts-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 16px;
          margin-bottom: 24px;
        }

        .chart-card {
          background: var(--bg-primary, #fff);
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 14px;
          padding: 24px 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
        }

        .chart-header {
          text-align: center;
          width: 100%;
        }

        .chart-title {
          font-size: 13px;
          font-weight: 600;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin: 0 0 4px 0;
        }
.badge-orange {
  background: rgba(249, 115, 22, 0.1);
  color: #f97316;
  border: 1px solid rgba(249, 115, 22, 0.2);
}
        .chart-count {
          font-size: 28px;
          font-weight: 700;
          color: var(--text-primary);
          line-height: 1;
        }

        .chart-subtitle {
          font-size: 12px;
          color: var(--text-muted);
          text-align: center;
        }

        /* Donut Chart */
        .donut-chart {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .donut-center {
          position: absolute;
          display: flex;
          align-items: center;
          justify-content: center;
        }
/* ── Today's Attendance List ── */
.attendance-list {
  display: flex;
  flex-direction: column;
}

.attendance-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-light, #f8fafc);
  transition: background 0.12s;
  flex-wrap: wrap;
}

.attendance-row:last-child {
  border-bottom: none;
}

.attendance-row:hover {
  background: var(--bg-secondary, #fafafa);
}

.attendance-employee {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 180px;
  flex: 1;
}

.attendance-avatar {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  color: #374151;
  flex-shrink: 0;
}

.attendance-name {
  font-weight: 600;
  font-size: 14px;
  color: var(--text-primary);
  line-height: 1.2;
}

.attendance-type {
  font-size: 11px;
  color: var(--text-muted);
  text-transform: capitalize;
}

.attendance-times {
  display: flex;
  align-items: center;
  gap: 10px;
}

.time-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: var(--bg-secondary, #f8fafc);
  padding: 6px 12px;
  border-radius: 8px;
  min-width: 60px;
}

.time-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.time-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

.time-divider {
  color: var(--text-muted);
  font-size: 12px;
}

.attendance-status {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 70px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-dot.present { background: #16a34a; }
.status-dot.late { background: #f97316; }
.status-dot.absent { background: #dc2626; }

.status-text {
  font-size: 12px;
  font-weight: 600;
  text-transform: capitalize;
}

.status-text.present { color: #16a34a; }
.status-text.late { color: #f97316; }
.status-text.absent { color: #dc2626; }

.late-info {
  position: relative;
}

.late-reason-btn {
  font-size: 11px;
  font-weight: 500;
  color: #f97316;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  padding: 3px 10px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.late-reason-btn:hover {
  background: #fed7aa;
}

.late-reason-detail {
  position: absolute;
  top: 100%;
  left: 0;
  margin-top: 6px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 12px 14px;
  box-shadow: 0 4px 16px rgba(0,0,0,0.1);
  z-index: 100;
  min-width: 220px;
  max-width: 300px;
  word-break: break-word;
}

.late-reason-detail p {
  font-size: 13px;
  color: #374151;
  margin: 0 0 8px;
  line-height: 1.5;
}

.proof-link {
  font-size: 12px;
  color: #3b82f6;
  text-decoration: none;
  font-weight: 500;
}

.proof-link:hover {
  text-decoration: underline;
}

.attendance-more {
  text-align: center;
  padding: 12px;
  font-size: 12px;
  color: var(--text-muted);
  background: var(--bg-secondary, #fafafa);
}

/* Mini stats in header */
.mini-stat {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 6px;
  white-space: nowrap;
}

/* Responsive */
@media (max-width: 768px) {
  .attendance-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  
  .attendance-employee {
    min-width: unset;
  }
  
  .attendance-times {
    width: 100%;
    justify-content: flex-start;
  }
  
  .card-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
}
        .donut-value {
          font-size: 20px;
          font-weight: 700;
        }

        /* Tables Grid */
        .tables-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
          gap: 20px;
          margin-bottom: 20px;
        }

        .dashboard-card {
          background: var(--bg-primary, #fff);
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 14px;
          overflow: hidden;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
        }

        .card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 20px 24px 16px;
          border-bottom: 1px solid var(--border-light, #f1f5f9);
        }

        .card-title {
          font-size: 16px;
          font-weight: 600;
          color: var(--text-primary);
          margin: 0;
        }

        .card-subtitle {
          font-size: 12px;
          color: var(--text-muted);
        }

        .card-body {
          padding: 0;
        }

        .table-wrap {
          overflow-x: auto;
        }

        .dashboard-table {
          width: 100%;
          border-collapse: collapse;
        }

        .dashboard-table th {
          padding: 12px 24px;
          text-align: left;
          font-size: 11px;
          font-weight: 600;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          border-bottom: 1px solid var(--border-light, #f1f5f9);
          background: var(--bg-secondary, #fafafa);
        }

        .dashboard-table td {
          padding: 14px 24px;
          font-size: 14px;
          border-bottom: 1px solid var(--border-light, #f8fafc);
        }

        .dashboard-table tr:last-child td {
          border-bottom: none;
        }

        .employee-name {
          font-weight: 600;
          color: var(--text-primary);
        }

        /* Late reason tooltip on hover */
.dashboard-table td:hover .late-reason-tooltip {
  display: block !important;
}

.late-reason-tooltip::after {
  content: '';
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  border: 4px solid transparent;
  border-top-color: #1f2937;
}

        .time-cell {
          font-size: 13px;
          color: var(--text-secondary);
          font-family: 'SF Mono', 'Fira Code', monospace;
          background: var(--bg-secondary, #f8fafc);
          padding: 4px 10px;
          border-radius: 6px;
          font-weight: 500;
        }

        .days-badge {
          font-size: 13px;
          color: var(--text-secondary);
          font-weight: 500;
        }

        /* Employee Chips */
        .employee-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          padding: 20px 24px;
        }

        .employee-chip {
          display: inline-flex;
          align-items: center;
          padding: 6px 14px;
          background: var(--bg-secondary, #f8fafc);
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 999px;
          font-size: 13px;
          font-weight: 500;
          color: var(--text-primary);
          transition: all 0.15s ease;
        }

        .employee-chip:hover {
          background: var(--bg-tertiary, #f1f5f9);
          border-color: var(--primary, #4f46e5);
        }

        /* Badge overrides for dashboard */
        .badge-green {
          background: rgba(22, 163, 74, 0.1);
          color: #16a34a;
          border: 1px solid rgba(22, 163, 74, 0.2);
        }

        .badge-red {
          background: rgba(220, 38, 38, 0.1);
          color: #dc2626;
          border: 1px solid rgba(220, 38, 38, 0.2);
        }

        .badge-yellow {
          background: rgba(217, 119, 6, 0.1);
          color: #d97706;
          border: 1px solid rgba(217, 119, 6, 0.2);
        }

        .badge-gray {
          background: var(--bg-secondary, #f4f4f5);
          color: var(--text-secondary);
          border: 1px solid var(--border);
        }

        /* Responsive */
        @media (max-width: 768px) {
          .charts-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }

          .chart-card {
            padding: 18px 14px;
          }

          .chart-count {
            font-size: 24px;
          }

          .tables-grid {
            grid-template-columns: 1fr;
          }

          .dashboard-table th,
          .dashboard-table td {
            padding: 10px 16px;
          }

          .card-header {
            padding: 16px 20px 12px;
          }

          .employee-chips {
            padding: 16px 20px;
          }
        }

        @media (max-width: 480px) {
          .charts-grid {
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }

          .chart-card {
            padding: 14px 10px;
          }

          .chart-title {
            font-size: 11px;
          }

          .chart-count {
            font-size: 20px;
          }

          .donut-value {
            font-size: 16px;
          }

          .dashboard-table th:nth-child(2),
          .dashboard-table td:nth-child(2),
          .dashboard-table th:nth-child(3),
          .dashboard-table td:nth-child(3) {
            display: none;
          }

          .employee-chip {
            font-size: 12px;
            padding: 5px 10px;
          }
        }
      `}</style>
    </div>
  );
}