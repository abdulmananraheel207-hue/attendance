import React, { useEffect, useState,useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  getEmployeeProfileApi,
  getAttendanceLogsApi,
  getLeaveRequestsApi,
  markAttendanceApi,
  getTodayAttendanceStatusApi,
  markCheckoutApi,
  checkWorkingDayApi,
  getLeaveBalanceApi,
getMyMonthlyHoursApi, 
getCompanySettingsApi} from '../services/api';
import imageCompression from 'browser-image-compression';
import toast from 'react-hot-toast';

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [leaveBalance, setLeaveBalance] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [markingAttendance, setMarkingAttendance] = useState(false);
  const [markingCheckout, setMarkingCheckout] = useState(false);
  const [todayAttendance, setTodayAttendance] = useState(null);
  const [error, setError] = useState('');
  const [lateProofImage, setLateProofImage] = useState(null); 
  const [officeEndTime, setOfficeEndTime] = useState('');
const fileInputRef = useRef(null);
  const [success, setSuccess] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isWorkingDay, setIsWorkingDay] = useState(true);
  const [workingDays, setWorkingDays] = useState([]);
  const [todayLeave, setTodayLeave] = useState(null);
  const [lateModal, setLateModal] = useState(false);
const [lateReason, setLateReason] = useState('');
const [lateThreshold, setLateThreshold] = useState('');
const [hoursData, setHoursData] = useState(null);
const [hoursLoading, setHoursLoading] = useState(false);
const [hoursMonth, setHoursMonth] = useState(new Date().getMonth() + 1);
const [hoursYear, setHoursYear] = useState(new Date().getFullYear());
  const today = new Date().toISOString().split('T')[0];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  useEffect(() => {
    loadDashboardData();
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

 const loadDashboardData = async () => {
    try {
      setLoading(true);

      const profileRes = await getEmployeeProfileApi();
      const profileData = profileRes.data.data;
      setProfile(profileData);

      // Get office end time from company settings
      try {
        const settingsRes = await getCompanySettingsApi();
        if (settingsRes?.data?.data?.office_end_time) {
          const endTime = settingsRes.data.data.office_end_time.substring(0, 5);
          setOfficeEndTime(endTime);
        }
      } catch (err) {
        // Settings might not be accessible for employees
        console.log('Could not load company settings, using default');
      }

      if (profileData?.effective_working_days) {
        setWorkingDays(profileData.effective_working_days);
      }

      if (profileData?.id) {
        const [todayStatusRes, workingDayRes, leaveBalRes] = await Promise.allSettled([
          getTodayAttendanceStatusApi(profileData.id),
          checkWorkingDayApi(profileData.id),
          getLeaveBalanceApi({ employee_id: profileData.id })
        ]);

        if (todayStatusRes.status === 'fulfilled') {
          const statusData = todayStatusRes.value.data.data;
          if (statusData.marked) {
            setTodayAttendance({
              ...statusData,
              marked: true,
              check_in_time: statusData.check_in_time || null,
              check_out_time: statusData.check_out_time || null,
            });
          }
        }

        if (workingDayRes.status === 'fulfilled') {
          const wdData = workingDayRes.value.data.data;
          setIsWorkingDay(wdData.is_working_day);
          setWorkingDays(wdData.working_days || []);
        }

        if (leaveBalRes.status === 'fulfilled') {
          const balData = leaveBalRes.value.data.data;
          if (Array.isArray(balData) && balData.length > 0) {
            setLeaveBalance(balData[0]);
          }
        }
      }

      const [attendanceRes, leavesRes] = await Promise.all([
        getAttendanceLogsApi({ limit: 10 }),
        getLeaveRequestsApi({})
      ]);

      setAttendance(attendanceRes.data.data || []);
      setLeaves(leavesRes.data.data || []);
      
      // Check if on leave today
      const todayStr = new Date().toISOString().split('T')[0];
      const onLeaveToday = (leavesRes.data.data || []).find(l => 
        l.status === 'approved' && todayStr >= l.start_date && todayStr <= l.end_date
      );
      setTodayLeave(onLeaveToday || null);

    } catch (err) {
      console.error('Error loading dashboard:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
};

  
const loadMyHours = async () => {
  setHoursLoading(true);
  try {
    const res = await getMyMonthlyHoursApi({ month: hoursMonth, year: hoursYear });
    setHoursData(res.data.data);
  } catch (err) {
    console.error('Error loading hours:', err);
  } finally {
    setHoursLoading(false);
  }
};

useEffect(() => {
  loadMyHours();
}, [hoursMonth, hoursYear]);

const handleMarkAttendance = async (reasonText) => {
    setMarkingAttendance(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        employee_id: profile.id,
        date: today,
        status: 'present'
      };
      
      // If called with reason (retry after late modal)
      if (reasonText) {
        payload.late_reason = reasonText;
        payload.status = 'late';
      }

      const response = await markAttendanceApi(payload);

      setSuccess(response.data.message || 'Attendance marked successfully');
      setTodayAttendance({
        ...response.data.data,
        marked: true,
      });

      const attendanceRes = await getAttendanceLogsApi({ limit: 10 });
      setAttendance(attendanceRes.data.data || []);
      setMarkingAttendance(false);

    } catch (err) {
      setMarkingAttendance(false);
        if (err.response?.data?.office_ended) {
        setError(err.response.data.message);
        return;
      }
      
      // Check if on leave
      if (err.response?.data?.on_leave) {
        setError(err.response.data.message);
        return;
      }
      
      // Check if late reason is required - SHOW MODAL
      if (err.response?.data?.require_late_reason) {
        setLateThreshold(err.response.data.threshold || '10:15 AM');
        setLateModal(true);
        return;
      }
      
      if (err.response?.data?.already_marked) {
        setTodayAttendance({
          ...err.response.data.data,
          marked: true,
        });
        setError(err.response?.data?.message || 'Attendance already marked for today');
      } else {
        setError(err.response?.data?.message || 'Failed to mark attendance. Please try again.');
      }
    }
};

 const handleMarkCheckout = async () => {
    setMarkingCheckout(true);
    setError('');
    setSuccess('');

    try {
      const response = await markCheckoutApi({
        employee_id: profile.id,
        date: today
      });

      setSuccess(response.data.message || 'Checkout marked successfully');

      setTodayAttendance({
        ...todayAttendance,
        check_out_time: response.data.data.check_out_time,
      });

      const attendanceRes = await getAttendanceLogsApi({ limit: 10 });
      setAttendance(attendanceRes.data.data || []);

    } catch (err) {
      // Check if on leave
      if (err.response?.data?.on_leave) {
        setError(err.response.data.message);
        setMarkingCheckout(false);
        return;
      }
      
      setError(err.response?.data?.message || 'Failed to mark checkout. Please try again.');
    } finally {
      setMarkingCheckout(false);
    }
};

  if (loading) return (
    <div className="loading-screen"><div className="spinner" /></div>
  );

  const present = attendance.filter(a => a.status === 'present').length;
  const absent  = attendance.filter(a => a.status === 'absent').length;
  const late    = attendance.filter(a => a.status === 'late').length;

  const isAttendanceMarkedToday = todayAttendance?.marked === true;
const isCheckedOut = todayAttendance?.check_out_time !== null && 
                     todayAttendance?.check_out_time !== undefined &&
                     todayAttendance?.check_out_time !== '';  // Raw 24h strings used for duration calculation
  const checkInRaw  = todayAttendance?.check_in_time?.substring(0, 5) || '';
  const checkOutRaw = todayAttendance?.check_out_time?.substring(0, 5) || '';
  // 12-hour display strings
  const checkInTime  = formatTime12h(checkInRaw);
  const checkOutTime = formatTime12h(checkOutRaw);

  const src = leaveBalance || profile || {};
  const casualRemaining    = (src.casual_total    || 0) - (src.casual_used    || 0);
  const sickRemaining      = (src.sick_total      || 0) - (src.sick_used      || 0);
  const earnedRemaining    = (src.earned_total    || 0) + (src.earned_carried || 0) - (src.earned_used || 0);
  const maternityRemaining = (src.maternity_total || 0) - (src.maternity_used || 0);
  const earnedEnabled = !!(leaveBalance?.earned_leave_eligible || profile?.earned_leave_enabled);

  const workingDaysDisplay = (workingDays || [])
    .map(d => d.charAt(0).toUpperCase() + d.slice(1))
    .join(', ');

  const statusKind = !isWorkingDay
    ? 'rest'
    : isCheckedOut
      ? 'done'
      : isAttendanceMarkedToday
        ? 'checkedIn'
        : 'idle';

  const statusMeta = {
    rest:      { dot: '#b45309', title: 'Not a Working Day' },
    done:      { dot: '#a1a1aa', title: 'Day Completed' },
    checkedIn: { dot: '#059669', title: 'Checked In for Today' },
    idle:      { dot: '#dd1313', title: 'Mark Your Attendance' },
  }[statusKind];
const currentTimeStr = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
const isOfficeEnded = !!officeEndTime && currentTimeStr > officeEndTime;



  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Welcome, {profile?.full_name?.split(' ')[0] || 'Employee'}
          </h1>
          <p className="page-subtitle">
            {currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            {' \u00b7 '}
            {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>

      {/* Attendance & Checkout Card */}
      <div className="card" style={{ padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={{
              width: 10, height: 10, borderRadius: '50%',
              background: statusMeta.dot, flexShrink: 0
            }} />
            <div>
              <h3 style={{ fontSize: 20, fontWeight: 500, fontFamily: "'Lora', Georgia, serif", marginBottom: 4 }}>
                {statusMeta.title}
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, margin: 0 }}>
                {!isWorkingDay
                  ? `Today is not in your schedule. Your working days: ${workingDaysDisplay || 'not set'}`
                  : isCheckedOut
                    ? `You worked from ${checkInTime} to ${checkOutTime}.`
                    : isAttendanceMarkedToday
                      ? `You checked in at ${checkInTime}. Ready to check out?`
                      : 'Tap the button to mark your presence for today.'}
              </p>
            </div>
          </div>

                   {todayLeave && (
            <div style={{
              padding: '12px 20px',
              background: '#818cf8',
              color: '#fff',
              borderRadius: '10px',
              fontSize: 14,
              fontWeight: 600,
              textTransform: 'capitalize'
            }}>
              📅 On {todayLeave.leave_type} leave today
            </div>
          )}

          {isWorkingDay && !todayLeave   && (
            <div style={{ display: 'flex', gap: 10 }}>
              {!isAttendanceMarkedToday ? (
                isOfficeEnded ? (
                  <div style={{
                    padding: '12px 20px',
                    background: '#fef2f2',
                    color: '#dc2626',
                    borderRadius: '10px',
                    fontSize: 14,
                    fontWeight: 600
                  }}>
                    ⏰ Office hours have ended. You cannot mark attendance now.
                  </div>
                ) : (
                  <button
                    className="btn btn-primary"
                    onClick={() => handleMarkAttendance()}
                    disabled={markingAttendance}
                    style={{ padding: '12px 28px', fontSize: 15 }}
                  >
                    {markingAttendance ? 'Marking...' : 'Check In'}
                  </button>
                )
              ) : !isCheckedOut ? (
                <button
                  className="btn btn-ghost"
                  onClick={handleMarkCheckout}
                  disabled={markingCheckout }
                  style={{ padding: '12px 28px', fontSize: 15, borderColor: 'var(--border-strong)' }}
                >
                  {markingCheckout ? 'Checking out...' : 'Check Out'}
                </button>
              ) : (
                <div style={{
                  padding: '12px 20px',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-secondary)',
                  borderRadius: '10px',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12
                }}>
                  <span>Day Complete</span>
                  <span style={{ paddingLeft: 12, borderLeft: '1px solid var(--border-strong)' }}>
                    {checkInTime} &ndash; {checkOutTime}
                  </span>
                </div>
              )}
            </div>
          )}

        </div>

        {isWorkingDay && isAttendanceMarkedToday && isCheckedOut && (
          <div style={{
            marginTop: 20,
            padding: 16,
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 36
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>Check In</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, fontFamily: "'Lora', Georgia, serif" }}>{checkInTime}</div>
            </div>
            <div style={{ width: 32, height: 1, background: 'var(--border-strong)' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>Check Out</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, fontFamily: "'Lora', Georgia, serif" }}>{checkOutTime}</div>
            </div>
            <div style={{
              padding: '6px 14px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--text-primary)'
            }}>
              Total {calculateDuration(checkInRaw, checkOutRaw)}
            </div>
          </div>
        )}

        {error && (
          <div style={{
            marginTop: 16,
            padding: '10px 14px',
            background: 'var(--red-dim)',
            border: '1px solid #fde2e2',
            color: 'var(--red)',
            borderRadius: '9px',
            fontSize: 13
          }}>{error}</div>
        )}

        {success && (
          <div style={{
            marginTop: 16,
            padding: '10px 14px',
            background: 'var(--green-dim)',
            border: '1px solid #d1fae5',
            color: 'var(--green)',
            borderRadius: '9px',
            fontSize: 13
          }}>{success}</div>
        )}
      </div>

            {/* Late Reason Modal */}
      {lateModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setLateModal(false)}>
          <div className="modal" style={{ maxWidth: 450 }}>
            <div className="modal-header" style={{ background: '#fff7ed', borderBottom: '1px solid #fed7aa' }}>
              <h3 style={{ color: '#f97316', display: 'flex', alignItems: 'center', gap: 8 }}>
                ⚠️ Late Check-in
              </h3>
            </div>
            <div className="modal-body">
              <div style={{ 
                background: '#fff7ed', border: '1px solid #fed7aa', 
                borderRadius: 8, padding: '12px 14px', marginBottom: 16, fontSize: 13 
              }}>
                You are checking in after <strong>{lateThreshold}</strong>. 
                Please provide a valid reason for being late.
              </div>
            <div className="form-group">
  <label className="form-label">Reason for being late *</label>
  <textarea 
    className="form-textarea" 
    rows={3} 
    value={lateReason}
    onChange={e => setLateReason(e.target.value)}
    placeholder="e.g., Traffic jam, Medical appointment, Family emergency..."
  />
</div>

<div className="form-group">
  <label className="form-label">Proof Image (Optional)</label>
  <div style={{
    border: '2px dashed #d1d5db',
    borderRadius: 8,
    padding: lateProofImage ? 12 : 20,
    textAlign: 'center',
    cursor: 'pointer',
    background: lateProofImage ? '#f9fafb' : '#fff'
  }}
  onClick={() => fileInputRef.current?.click()}>
    {lateProofImage ? (
      <div style={{ position: 'relative' }}>
        <img src={URL.createObjectURL(lateProofImage)} alt="Preview" 
          style={{ maxWidth: '100%', maxHeight: 150, borderRadius: 6 }} />
        <button onClick={(e) => { e.stopPropagation(); setLateProofImage(null); }}
          style={{
            position: 'absolute', top: -8, right: -8,
            background: '#ef4444', color: '#fff', border: 'none',
            borderRadius: '50%', width: 24, height: 24, cursor: 'pointer',
            fontSize: 14, lineHeight: 1
          }}>×</button>
      </div>
    ) : (
      <>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
        <p style={{ marginTop: 8, fontSize: 12, color: '#6b7280' }}>Tap to upload proof (optional)</p>
      </>
    )}
    <input ref={fileInputRef} type="file" accept="image/*" 
      onChange={e => setLateProofImage(e.target.files[0])}
      style={{ display: 'none' }} />
  </div>
  <small style={{ color: '#6b7280', fontSize: 11, marginTop: 4, display: 'block' }}>
    Max 10MB.
  </small>
</div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => {
                setLateModal(false);
                setLateReason('');
                setError('Please provide a reason for being late to mark attendance.');
              }}>
                Cancel
              </button>
<button className="btn btn-primary" 
  onClick={async () => {
    if (!lateReason.trim()) {
      toast.error('Please provide a reason');
      return;
    }
    setLateModal(false);
    setMarkingAttendance(true);
    
    try {
      const formData = new FormData();
      formData.append('employee_id', profile.id);
      formData.append('date', today);
      formData.append('status', 'late');
      formData.append('late_reason', lateReason.trim());
      
      // Compress image before upload
      if (lateProofImage) {
        const compressionToast = toast.loading('Compressing image...');
        
        try {
          const options = {
            maxSizeMB: 0.3,           // Max 300KB
            maxWidthOrHeight: 800,    // Max 800px
            useWebWorker: true,
            initialQuality: 0.5,      // 50% quality
          };
          
          const compressedFile = await imageCompression(lateProofImage, options);
          
          console.log(
            'Original:', (lateProofImage.size / 1024).toFixed(1), 'KB',
            '→ Compressed:', (compressedFile.size / 1024).toFixed(1), 'KB'
          );
          
          formData.append('late_proof_image', compressedFile);
          toast.dismiss(compressionToast);
        } catch (compressErr) {
          console.log('Compression failed, sending original:', compressErr);
          formData.append('late_proof_image', lateProofImage);
          toast.dismiss(compressionToast);
        }
      }
      
      const res = await markAttendanceApi(formData);
      setSuccess('Late check-in recorded with proof');
      setTodayAttendance({ ...res.data.data, marked: true });
      loadMyHours();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark attendance');
    } finally {
      setMarkingAttendance(false);
      setLateReason('');
      setLateProofImage(null);
    }
  }}
  disabled={!lateReason.trim()}>
  Submit with Reason
</button>
            </div>
          </div>
        </div>
      )}

      {/* Profile card */}
      {profile && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap', padding: 24 }}>
          <div style={{
            width: 64, height: 64, borderRadius: '16px',
            background: 'linear-gradient(135deg, #dd1313 0%, #c01010 100%)', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, fontWeight: 700, flexShrink: 0
          }}>
            {profile.full_name[0]}
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontFamily: "'Lora', Georgia, serif", fontSize: 18, fontWeight: 500 }}>{profile.full_name}</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 2 }}>{profile.email}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <span className="badge badge-purple">{profile.employee_type?.replace('_', ' ')}</span>
              <span className="badge badge-blue">{profile.gender}</span>
              <span className={`badge badge-${profile.status === 'active' ? 'green' : 'red'}`}>{profile.status}</span>
            </div>
            {workingDays.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                Schedule: {workingDaysDisplay}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[
              { label: 'Casual',    val: casualRemaining,    total: src.casual_total || 0 },
              { label: 'Sick',      val: sickRemaining,      total: src.sick_total || 0 },
              ...(earnedEnabled
                ? [{ label: 'Earned', val: earnedRemaining, total: (src.earned_total || 0) + (src.earned_carried || 0) }]
                : []),
              ...(profile.gender === 'female'
                ? [{ label: 'Maternity', val: maternityRemaining, total: src.maternity_total || 0 }]
                : []),
              {
                label: 'Total Left',
                val: casualRemaining + sickRemaining + (earnedEnabled ? earnedRemaining : 0) + (profile.gender === 'female' ? maternityRemaining : 0),
                total: null,
                accent: true
              }
            ].map(b => (
              <div key={b.label} style={{
                textAlign: 'center',
                minWidth: 76,
                padding: '12px 14px',
                background: b.accent ? 'var(--text-primary)' : 'var(--bg-surface)',
                color: b.accent ? '#fff' : 'var(--text-primary)',
                border: b.accent ? '1px solid var(--text-primary)' : '1px solid var(--border)',
                borderRadius: '10px'
              }}>
                <div style={{ fontFamily: "'Lora', Georgia, serif", fontSize: 22, fontWeight: 600 }}>{b.val}</div>
                <div style={{ fontSize: 10, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600, opacity: 0.75 }}>
                  {b.label}
                </div>
                {b.total !== null && (
                  <div style={{ fontSize: 10, opacity: 0.55, marginTop: 2 }}>/ {b.total}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="stat-grid">
        {[
          { label: 'Days Present',    value: present,       color: '#059669', bg: 'rgba(16,185,129,0.1)' },
          { label: 'Days Absent',     value: absent,        color: 'var(--text-primary)', bg: '#f4f4f5' },
          { label: 'Leave Requests',  value: leaves.length, color: '#dd1313', bg: 'rgba(221,19,19,0.1)' },
        ].map(s => (
          <div key={s.label} className="stat-card">
            <div className="stat-icon" style={{ background: s.bg, color: s.color }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color, display: 'inline-block' }} />
            </div>
            <div>
              <div className="stat-label">{s.label}</div>
              <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
            </div>
          </div>
        ))}
      </div>

       <div className="card" style={{ marginTop: 20 }}>
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>My Working Hours</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <select value={hoursMonth} onChange={e => setHoursMonth(parseInt(e.target.value))}>
            {MONTHS.map((m, i) => <option key={i} value={i+1}>{m}</option>)}
          </select>
          <select value={hoursYear} onChange={e => setHoursYear(parseInt(e.target.value))}>
            <option value={2024}>2024</option>
            <option value={2025}>2025</option>
            <option value={2026}>2026</option>
          </select>
        </div>
      </div>
      <div className="card-body">
        {hoursLoading ? (
          <div className="spinner" />
        ) : hoursData?.summary ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 16 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 32, fontWeight: 700, color: '#22c55e' }}>
                  {parseFloat(hoursData.summary.total_hours_worked || 0).toFixed(1)}h
                </div>
                <div style={{ fontSize: 13, color: '#6b7280' }}>
                  of {hoursData.summary.monthly_hours_target || 160}h target
                </div>
              </div>
              <div style={{ flex: 1, background: '#f1f5f9', borderRadius: 8, height: 12, overflow: 'hidden' }}>
                <div style={{
                  width: `${Math.min((parseFloat(hoursData.summary.total_hours_worked || 0) / (hoursData.summary.monthly_hours_target || 160)) * 100, 100)}%`,
                  height: '100%',
                  background: '#22c55e',
                  borderRadius: 8,
                  transition: 'width 0.5s ease'
                }} />
              </div>
            </div>
            
            <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>
              {hoursData.summary.days_present || 0} days present this month
            </div>
            
            {/* Daily Breakdown */}
            {hoursData.daily?.length > 0 && (
              <table style={{ width: '100%', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: 8 }}>Date</th>
                    <th style={{ textAlign: 'center', padding: 8 }}>Check In</th>
                    <th style={{ textAlign: 'center', padding: 8 }}>Check Out</th>
                    <th style={{ textAlign: 'center', padding: 8 }}>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {hoursData.daily.map(d => (
                    <tr key={d.id}>
                      <td style={{ padding: 8 }}>{new Date(d.work_date).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                      <td style={{ textAlign: 'center', padding: 8 }}>{d.check_in_time?.substring(0, 5) || '—'}</td>
                      <td style={{ textAlign: 'center', padding: 8 }}>{d.check_out_time?.substring(0, 5) || '—'}</td>
                      <td style={{ textAlign: 'center', padding: 8, fontWeight: 600 }}>{d.hours_worked ? `${d.hours_worked}h` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : (
          <p style={{ color: '#6b7280' }}>No hours data for this month</p>
        )}
      </div>
    </div>

      {/* Recent attendance */}
      <div className="card">
        <h3 style={{ marginBottom: 16, fontSize: 16, fontWeight: 500, fontFamily: "'Lora', Georgia, serif" }}>Recent Attendance</h3>
        {attendance.length === 0 ? (
          <div className="empty" style={{ padding: '40px 20px' }}>
            <div className="empty-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
            </div>
            <p>No attendance records yet</p>
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Check In</th>
                  <th>Check Out</th>
                </tr>
              </thead>
              <tbody>
                {attendance.slice(0, 10).map(a => (
                  <tr key={a.id}>
                    <td>{new Date(a.date).toLocaleDateString()}</td>
                    <td>
                      <span className={`badge badge-${
  a.status === 'present' ? 'green' :
  a.status === 'absent' ? 'red' : 
  a.status === 'late' ? 'orange' : 'yellow'
}`}>
                        {a.status}
                      </span>
                    </td>
                    <td>{formatTime12h(a.check_in_time?.substring(0, 5))}</td>
                    <td>{formatTime12h(a.check_out_time?.substring(0, 5))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
        )}
      </div>

      <style>{`
        @media (max-width: 600px) {
          .stat-grid {
            grid-template-columns: 1fr 1fr !important;
          }
          .stat-card {
            padding: 14px !important;
          }
        }
        @media (max-width: 480px) {
          .stat-grid {
            grid-template-columns: 1fr 1fr !important;
          }
        }
          .badge-orange {
  background: rgba(249, 115, 22, 0.1);
  color: #f97316;
  border: 1px solid rgba(249, 115, 22, 0.2);
}
      `}</style>
    </div>
  );
}


function formatTime12h(raw) {
  if (!raw) return '\u2014';
  const parts = raw.split(':');
  if (parts.length < 2) return '\u2014';
  let h = parseInt(parts[0], 10);
  const m = parts[1].padStart(2, '0');
  if (isNaN(h)) return '\u2014';
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${period}`;
}

/**
 * Calculate duration between two raw 24-hour time strings.
 * Works on "HH:MM" or "HH:MM:SS" inputs.
 */
function calculateDuration(checkIn, checkOut) {
  if (!checkIn || !checkOut) return '\u2014';

  const [inHours, inMinutes]   = checkIn.split(':').map(Number);
  const [outHours, outMinutes] = checkOut.split(':').map(Number);

  let hours   = outHours - inHours;
  let minutes = outMinutes - inMinutes;

  if (minutes < 0) { hours -= 1; minutes += 60; }
  if (hours < 0)   { hours += 24; }

  return `${hours}h ${minutes}m`;
}