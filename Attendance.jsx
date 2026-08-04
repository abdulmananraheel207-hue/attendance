// Attendance.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { getAttendanceLogsApi, markAttendanceApi, getEmployeesApi, getEmployeeWorkingDaysApi, getLeaveRequestsApi, getEmployeeProfileApi } from '../services/api';
import toast from 'react-hot-toast';
import { getLateStatsApi } from '../services/api';

const STATUS_COLORS = {
  present:         { bg: '#22c55e', fg: '#ffffff', label: 'Present' },
  late:            { bg: '#f97316', fg: '#ffffff', label: 'Late' },
  absent:          { bg: '#ef4444', fg: '#ffffff', label: 'Absent' },
  'on-leave':      { bg: '#818cf8', fg: '#ffffff', label: 'On Leave' },
  'non-working':   { bg: '#e5e7eb', fg: '#6b7280', label: 'Non-working day' },
  'not-joined':    { bg: '#f3f4f6', fg: '#9ca3af', label: 'Not joined yet' },
  'future':        { bg: '#ffffff', fg: '#9ca3af', label: 'Upcoming' },
};

const fmtYMD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WEEKDAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DAY_NAMES = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];

export default function AttendancePage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  
  const isSuperAdmin = user?.role === 'super_admin';
  const isSubAdmin = user?.role === 'sub_admin';
  const isEmployee = user?.role === 'employee';
  const isAdmin = isSuperAdmin || isSubAdmin;

  const canViewAttendance = isSuperAdmin || isEmployee || can('perm_attendance_view');
  const canMarkAttendance = isSuperAdmin || can('perm_attendance_mark');

  const [logs,         setLogs]        = useState([]);
  const [employees,    setEmployees]   = useState([]);
  const [lateReasonModal, setLateReasonModal] = useState(null);
  const [loading,      setLoading]     = useState(true);
  const [modal,        setModal]       = useState(false);
  const [saving,       setSaving]      = useState(false);
  const [selectedEmp,  setSelectedEmp] = useState('');
  const [workingDays,  setWorkingDays] = useState(null);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [lateModal, setLateModal] = useState(false);
const [lateReason, setLateReason] = useState('');
const [lateData, setLateData] = useState(null);
  const [selectedEmployeeData, setSelectedEmployeeData] = useState(null);
  const [cursor,       setCursor]      = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [form, setForm] = useState({
    employee_id: '', date: fmtYMD(new Date()),
    status: 'present', check_in_time: '', check_out_time: ''
  });

  const monthStart = cursor;
  const monthEnd   = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);

  // Set selected employee for employee role and fetch their profile
  useEffect(() => {
    if (isEmployee && user?.employee_id) {
      setSelectedEmp(String(user.employee_id));
      // Fetch employee profile to get joining date
      getEmployeeProfileApi()
        .then(r => {
          if (r.data.success) {
            setSelectedEmployeeData(r.data.data);
          }
        })
        .catch(() => setSelectedEmployeeData(null));
    }
  }, [isEmployee, user?.employee_id]);

  // Update selected employee data when employee changes (for admin)
  useEffect(() => {
    if (selectedEmp && employees.length > 0 && isAdmin) {
      const empData = employees.find(e => String(e.id) === String(selectedEmp));
      setSelectedEmployeeData(empData || null);
    } else if (!isAdmin && !isEmployee) {
      setSelectedEmployeeData(null);
    }
  }, [selectedEmp, employees, isAdmin, isEmployee]);

  // Fetch working days when selected employee changes
  useEffect(() => {
    if (selectedEmp) {
      getEmployeeWorkingDaysApi(selectedEmp)
        .then(r => {
          if (r.data.success) {
            setWorkingDays(r.data.data.working_days);
          }
        })
        .catch(() => setWorkingDays(null));
    } else {
      setWorkingDays(null);
    }
  }, [selectedEmp]);

  // Fetch approved leave requests for half day indicators
  useEffect(() => {
    if (selectedEmp) {
      getLeaveRequestsApi({ employee_id: selectedEmp, status: 'approved' })
        .then(r => setLeaveRequests(r.data.data || []))
        .catch(() => setLeaveRequests([]));
    } else {
      setLeaveRequests([]);
    }
  }, [selectedEmp]);

  const loadLogs = () => {
    if (!selectedEmp) return;
    setLoading(true);
    const params = {
      start_date: fmtYMD(monthStart),
      end_date:   fmtYMD(monthEnd),
      employee_id: selectedEmp
    };
    getAttendanceLogsApi(params)
      .then(r => setLogs(r.data.data || []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  };

  // Fetch employees list for admins
  useEffect(() => {
    if (isAdmin && canViewAttendance) {
      getEmployeesApi().then(r => {
        const emps = r.data.data || [];
        setEmployees(emps);
        if (!selectedEmp && emps.length > 0) {
          const firstActive = emps.find(e => e.status === 'active');
          if (firstActive) {
            setSelectedEmp(String(firstActive.id));
          }
        }
      }).catch(() => setEmployees([]));
    }
  }, [isAdmin, canViewAttendance]);

  useEffect(() => {
    if (selectedEmp && canViewAttendance) {
      loadLogs();
    }
  }, [cursor, selectedEmp, canViewAttendance]);


const isBeforeJoiningDate = (dateObj) => {
  if (!selectedEmployeeData?.joining_date) {
    const startDate = selectedEmployeeData?.contract_start_date || selectedEmployeeData?.created_at;
    if (!startDate) return false;
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const checkDate = new Date(dateObj);
    checkDate.setHours(0, 0, 0, 0);
    return checkDate < start;
  }
  
  const joiningDate = new Date(selectedEmployeeData.joining_date);
  joiningDate.setHours(0, 0, 0, 0);
  const checkDate = new Date(dateObj);
  checkDate.setHours(0, 0, 0, 0);
  return checkDate < joiningDate;
};

  // Check if a date is in the future
  const isFutureDate = (dateObj) => {
    const today = new Date();
    today.setHours(23, 59, 59, 999); // End of today
    const checkDate = new Date(dateObj);
    checkDate.setHours(0, 0, 0, 0);
    return checkDate > today;
  };

  // Check if a date is today
  const isTodayDate = (dateObj) => {
    const today = new Date();
    const checkDate = new Date(dateObj);
    return checkDate.getDate() === today.getDate() &&
           checkDate.getMonth() === today.getMonth() &&
           checkDate.getFullYear() === today.getFullYear();
  };

  // Check if date is in the past (before today)
  const isPastDate = (dateObj) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const checkDate = new Date(dateObj);
    checkDate.setHours(0, 0, 0, 0);
    return checkDate < today;
  };

  // Check if a date is a working day for the selected employee
  const isWorkingDay = (dateObj) => {
    if (!workingDays || workingDays.length === 0) {
      const day = dateObj.getDay();
      return day !== 0 && day !== 6;
    }
    const dayName = DAY_NAMES[dateObj.getDay()];
    return workingDays.includes(dayName);
  };

  // Build a map of leave requests by date for half day indicators
  const leaveRequestsByDate = useMemo(() => {
    const map = {};
    leaveRequests.forEach(lr => {
      const start = new Date(lr.start_date);
      const end = new Date(lr.end_date);
      const current = new Date(start);
      while (current <= end) {
        const key = fmtYMD(current);
        if (!map[key]) {
          map[key] = lr;
        }
        current.setDate(current.getDate() + 1);
      }
    });
    return map;
  }, [leaveRequests]);

  const logsByDate = useMemo(() => {
    const map = {};
    logs.forEach(l => {
      const key = fmtYMD(new Date(l.date));
      if (!map[key] || (l.status === 'present' && map[key].status !== 'present')) {
        map[key] = l;
      }
    });
    return map;
  }, [logs]);

  const cells = useMemo(() => {
    const firstWeekday = monthStart.getDay();
    const daysInMonth  = monthEnd.getDate();
    const arr = [];
    for (let i = 0; i < firstWeekday; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push(new Date(cursor.getFullYear(), cursor.getMonth(), d));
    }
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [cursor, monthStart, monthEnd]);

  const today = fmtYMD(new Date());

  const openMarkFor = (dateObj) => {
    // Only allow marking attendance for today
    if (!canMarkAttendance) {
      toast.error('You do not have permission to mark attendance');
      return;
    }
    
    // Check if it's today (employees can only mark today)
    if (isEmployee && !isTodayDate(dateObj)) {
      toast.error('You can only mark attendance for today');
      return;
    }
    
    // Check if date is before joining date
    if (isBeforeJoiningDate(dateObj)) {
      toast.error('Cannot mark attendance before joining date');
      return;
    }
    
    // Check if date is in the future
    if (isFutureDate(dateObj)) {
      toast.error('Cannot mark attendance for future dates');
      return;
    }
    
    setForm(f => ({
      ...f,
      date: fmtYMD(dateObj),
      employee_id: selectedEmp || '',
      status: 'present',
      check_in_time: '',
      check_out_time: '',
    }));
    setModal(true);
  };

const handleMark = async (lateReasonText) => {
    if (!form.employee_id) { toast.error('Select an employee'); return; }
    if (!form.date || !form.status) { toast.error('Date and status are required'); return; }
    
    setSaving(true);
    try {
      const payload = { ...form };
      if (lateReasonText) {
        payload.late_reason = lateReasonText;
        payload.status = 'late';
      }
      
      const res = await markAttendanceApi(payload);
      
      toast.success(res.data?.message || 'Attendance marked');
      setModal(false);
      setLateModal(false);
      setLateReason('');
      setLateData(null);
      loadLogs();
      
    } catch (err) {
      // Check if late reason is required (backend returns 400 with require_late_reason)
      if (err.response?.data?.require_late_reason) {
        setLateData({ 
          ...form, 
          threshold: err.response.data.threshold 
        });
        setLateModal(true);
        setSaving(false);
        return;
      }
      
      toast.error(err.response?.data?.message || 'Error marking attendance');
      setSaving(false);
    }
};
  const mf = e => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const goPrev  = () => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
  const goNext  = () => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
  const goToday = () => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); };

  const presentCount = logs.filter(l => l.status === 'present').length;
  const absentCount  = logs.filter(l => l.status === 'absent').length;

  if (!canViewAttendance) {
    return (
      <div className="page">
        <div className="empty" style={{ padding: 60 }}>
          <div className="empty-icon" />
          <p>You do not have permission to view attendance.</p>
        </div>
      </div>
    );
  }

return (
  <div className="page attendance-page">
    <div className="page-header">
      <div>
        <h1 className="page-title">Attendance</h1>
        <p className="page-subtitle">
          {MONTHS[cursor.getMonth()]} {cursor.getFullYear()} • {presentCount} present, {absentCount} absent
        </p>
      </div>
      {canMarkAttendance && selectedEmp && isTodayDate(new Date()) && (
        <button className="btn btn-primary mark-today-btn" onClick={() => openMarkFor(new Date())}>
          Mark Today's Attendance
        </button>
      )}
    </div>
    {lateModal && (
  <div className="modal-overlay">
    <div className="modal" style={{ maxWidth: 450 }}>
      <div className="modal-header" style={{ background: '#fff7ed', borderBottom: '1px solid #fed7aa' }}>
        <h3 style={{ color: '#f97316' }}>⚠️ Late Check-in</h3>
      </div>
      <div className="modal-body">
        <p style={{ fontSize: 14, color: '#374151', marginBottom: 16 }}>
          You are checking in after <strong>{lateData?.threshold || '10:15 AM'}</strong>. 
          Please provide a reason for being late.
        </p>
        <div className="form-group">
          <label className="form-label">Reason for being late *</label>
          <textarea 
            className="form-textarea" 
            rows={3} 
            value={lateReason}
            onChange={e => setLateReason(e.target.value)}
            
          />
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-primary" 
          onClick={async () => {
            if (!lateReason.trim()) {
              toast.error('Please provide a reason');
              return;
            }
            setModal(false);
            await handleMark(lateReason.trim());
            setLateModal(false);
            setLateReason('');
            setLateData(null);
          }}
          disabled={saving || !lateReason.trim()}>
          {saving ? 'Submitting…' : 'Submit with Reason'}
        </button>
      </div>
    </div>
  </div>
)}
{selectedEmp && (
  <LateStats employeeId={selectedEmp} month={cursor.getMonth() + 1} year={cursor.getFullYear()} />
)}
    <div className="attendance-filters" style={{ 
      display: 'flex', 
      alignItems: 'center', 
      gap: 12, 
      flexWrap: 'wrap', 
      marginBottom: 16,
      padding: '16px',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)'
    }}>
      <div className="month-navigation" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" className="btn btn-ghost" onClick={goPrev}>‹ Prev</button>
        <button type="button" className="btn btn-ghost" onClick={goToday}>Today</button>
        <button type="button" className="btn btn-ghost" onClick={goNext}>Next ›</button>
      </div>

      {/* Employee selector - only for admins */}
      {isAdmin && (
        <select
          className="form-select employee-select"
          value={selectedEmp}
          onChange={e => setSelectedEmp(e.target.value)}
          style={{ minWidth: 220 }}
        >
          <option value="">-- Select Employee --</option>
          {employees.filter(e => e.status === 'active').map(e => (
            <option key={e.id} value={e.id}>{e.full_name}</option>
          ))}
        </select>
      )}

      {/* Employee name display for employee role */}
      {isEmployee && (
        <span className="employee-name-display" style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
          {user?.full_name || 'My Attendance'}
        </span>
      )}

      {/* Joining date info */}
      {selectedEmployeeData?.date_of_joining && (
        <span className="joining-date-info" style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 'auto' }}>
          Joined: {new Date(selectedEmployeeData.date_of_joining).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
        </span>
      )}

      <div className="legend" style={{ 
        display: 'flex', 
        alignItems: 'center', 
        gap: 12, 
        marginLeft: selectedEmployeeData?.date_of_joining ? 0 : 'auto', 
        fontSize: 13,
        flexWrap: 'wrap'
      }}>
        <LegendDot color={STATUS_COLORS.present.bg}       label="Present" />
        <LegendDot color={STATUS_COLORS.absent.bg}        label="Absent"  />
        <LegendDot color={STATUS_COLORS['on-leave'].bg}   label="On Leave" />
        <LegendDot color="#f59e0b"                        label="Half Day" />
        <LegendDot color={STATUS_COLORS['non-working'].bg} label="Non-working" />
        <LegendDot color={STATUS_COLORS['not-joined'].bg} label="Not joined" />
        <LegendDot color={STATUS_COLORS.late.bg} label="Late" />
      </div>
    </div>

    {!selectedEmp ? (
      <div className="empty">
        <div className="empty-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
        </div>
        <p>{isAdmin ? 'Select an employee to view attendance' : 'Loading your attendance...'}</p>
      </div>
    ) : loading ? (
      <div className="loading-container" style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
        <div className="spinner" />
      </div>
    ) : (
      <div className="attendance-calendar-scroll-wrapper" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
      <div className="attendance-calendar" style={{
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: 12,
        overflow: 'hidden',
        boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
        minWidth: 560,
      }}>
        <div className="calendar-header" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          background: '#f9fafb',
          borderBottom: '1px solid #e5e7eb',
        }}>
          {WEEKDAYS.map(w => (
            <div key={w} className="weekday-header" style={{
              padding: '10px 12px',
              fontSize: 12,
              fontWeight: 600,
              color: '#6b7280',
              textTransform: 'uppercase',
              letterSpacing: 0.4,
              textAlign: 'center',
            }}>
              {w}
            </div>
          ))}
        </div>

        <div className="calendar-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
          {cells.map((d, idx) => {
            if (!d) {
              return (
                <div key={idx} className="calendar-cell empty-cell" style={{
                  minHeight: 96,
                  background: '#fafafa',
                  borderRight: (idx % 7 !== 6) ? '1px solid #f1f5f9' : 'none',
                  borderBottom: '1px solid #f1f5f9',
                }} />
              );
            }
            const key = fmtYMD(d);
            const log = logsByDate[key];
            const leaveRequest = leaveRequestsByDate[key];
            const isFuture = isFutureDate(d);
            const isToday  = isTodayDate(d);
            const isWorking = isWorkingDay(d);
            const isHalfDay = leaveRequest?.is_half_day;
            const isFullDayLeave = leaveRequest && !leaveRequest.is_half_day;
            const isBeforeJoin = isBeforeJoiningDate(d);
            const isPast = isPastDate(d);

            let bg = '#ffffff';
            let fg = '#111827';
            let statusLabel = '';
            let clickable = false;

            if (isBeforeJoin) {
              bg = STATUS_COLORS['not-joined'].bg;
              fg = STATUS_COLORS['not-joined'].fg;
              statusLabel = STATUS_COLORS['not-joined'].label;
              clickable = false;
            } else if (log) {
              const c = STATUS_COLORS[log.status] || STATUS_COLORS.absent;
              bg = c.bg;
              fg = c.fg;
              statusLabel = c.label;
              clickable = canMarkAttendance && (isAdmin || isToday);
            } else if (isFuture) {
              bg = STATUS_COLORS['future'].bg;
              fg = STATUS_COLORS['future'].fg;
              statusLabel = isWorking ? STATUS_COLORS['future'].label : '';
              clickable = false;
            } else if (!isWorking) {
              bg = STATUS_COLORS['non-working'].bg;
              fg = STATUS_COLORS['non-working'].fg;
              statusLabel = STATUS_COLORS['non-working'].label;
              clickable = false;
            } else if (isFullDayLeave) {
              bg = STATUS_COLORS['on-leave'].bg;
              fg = STATUS_COLORS['on-leave'].fg;
              statusLabel = STATUS_COLORS['on-leave'].label;
              clickable = false;
            } else if (isHalfDay) {
              bg = '#fef3c7';
              fg = '#92400e';
              statusLabel = 'Half Day';
              clickable = canMarkAttendance && (isAdmin || isToday);
            } else if (isPast && !log) {
              bg = STATUS_COLORS.absent.bg;
              fg = STATUS_COLORS.absent.fg;
              statusLabel = 'Absent';
              clickable = canMarkAttendance && isAdmin;
            } else if (isToday && !log) {
              bg = '#ffffff';
              fg = '#111827';
              statusLabel = '';
              clickable = canMarkAttendance;
            }

            // Format time values properly - return empty string if invalid/zero
            const formatTime12hClean = (raw) => {
              if (!raw || raw === '0' || raw === '00:00' || raw === '00:00:00') return '';
              const parts = raw.split(':');
              if (parts.length < 2) return '';
              let h = parseInt(parts[0], 10);
              const m = parts[1].padStart(2, '0');
              if (isNaN(h) || (h === 0 && m === '00')) return '';
              const period = h >= 12 ? 'PM' : 'AM';
              h = h % 12 || 12;
              return `${h}:${m} ${period}`;
            };

            const checkInTimeFormatted = log?.check_in_time ? formatTime12hClean(log.check_in_time) : '';
            const checkOutTimeFormatted = log?.check_out_time ? formatTime12hClean(log.check_out_time) : '';
            const leaveTimeFormatted = leaveRequest?.leave_time ? formatTime12hClean(leaveRequest.leave_time) : '';

            // Build title tooltip
            const buildTitle = () => {
              if (isBeforeJoin) {
                return `Not joined yet (Joining date: ${selectedEmployeeData?.date_of_joining ? new Date(selectedEmployeeData.date_of_joining).toLocaleDateString() : 'Unknown'})`;
              }
              if (isFuture) return 'Upcoming date';
              
              if (log) {
                let title = statusLabel;
                if (log.full_name) title += ` — ${log.full_name}`;
                if (checkInTimeFormatted) title += ` • In ${checkInTimeFormatted}`;
                if (checkOutTimeFormatted) title += ` • Out ${checkOutTimeFormatted}`;
                if (log.status === 'late' && log.late_reason) title += ` • Reason: ${log.late_reason}`;
                return title;
              }
              
              if (isHalfDay) {
                const leaveType = leaveRequest?.leave_type || 'Leave';
                const leaveTypeCapitalized = leaveType.charAt(0).toUpperCase() + leaveType.slice(1);
                return `Half Day Leave — ${leaveTypeCapitalized}`;
              }

              if (isFullDayLeave) {
                const leaveType = leaveRequest?.leave_type || 'leave';
                const leaveTypeCapitalized = leaveType.charAt(0).toUpperCase() + leaveType.slice(1);
                return `On Leave — ${leaveTypeCapitalized} Leave`;
              }
              
              if (!isWorking) return 'Non-working day';
              if (isPast) return 'Absent - No attendance record';
              if (isToday) return "Click to mark today's attendance";
              return '';
            };

            return (
              <button
                key={idx}
                type="button"
                className={`calendar-cell date-cell ${isToday ? 'today-cell' : ''} ${clickable ? 'clickable-cell' : ''}`}
                onClick={() => {
                  if (!clickable) return;
                  if (isEmployee && !isToday) {
                    toast.error('You can only mark attendance for today');
                    return;
                  }
                  openMarkFor(d);
                }}
                style={{
                  textAlign: 'left',
                  minHeight: 96,
                  padding: 10,
                  background: bg,
                  color: fg,
                  border: 'none',
                  borderRight: (idx % 7 !== 6) ? '1px solid rgba(0,0,0,0.06)' : 'none',
                  borderBottom: '1px solid rgba(0,0,0,0.06)',
                  cursor: clickable ? 'pointer' : 'default',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  outline: isToday ? '2px solid #2563eb' : 'none',
                  outlineOffset: isToday ? -2 : 0,
                  position: 'relative',
                  opacity: isBeforeJoin ? 0.7 : 1,
                }}
                title={buildTitle()}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>{d.getDate()}</span>
                  {isToday && (
                    <span className="today-badge" style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 999,
                      background: 'rgba(37, 99, 235, 0.1)',
                      color: '#2563eb',
                    }}>TODAY</span>
                  )}
                </div>

                {statusLabel && (
                  <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.95 }}>
                    {statusLabel}
                  </span>
                )}

                {isFullDayLeave && (
                  <span style={{ fontSize: 10, opacity: 0.85, textTransform: 'capitalize' }}>
                    {leaveRequest.leave_type} leave
                  </span>
                )}

                {isHalfDay && leaveTimeFormatted && (
                  <span style={{ fontSize: 10, opacity: 0.85 }}>
                    Until {leaveTimeFormatted}
                  </span>
                )}

                {checkInTimeFormatted && (
                  <span style={{ fontSize: 11, opacity: 0.9 }}>
                    In {checkInTimeFormatted}{checkOutTimeFormatted ? ` · Out ${checkOutTimeFormatted}` : ''}
                  </span>
                )}
{/* Late reason on calendar cell */}
{log?.status === 'late' && log?.late_reason && (
  <div style={{ position: 'relative' }}>
    <span 
      className="late-reason-cell"
      style={{ 
        fontSize: 10, 
        opacity: 0.9, 
        color: '#c2410c',
        background: 'rgba(249, 115, 22, 0.15)',
        padding: '2px 6px',
        borderRadius: 4,
        marginTop: 2,
        cursor: 'pointer',
        display: 'inline-block',
        maxWidth: '100%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
      }}
      title={log.late_reason}
      onClick={(e) => {
        e.stopPropagation();
        setLateReasonModal({ reason: log.late_reason, date: key, employee: selectedEmployeeData?.full_name });
      }}
    >
      {log.late_reason.length > 20 
        ? log.late_reason.substring(0, 20) + '...' 
        : log.late_reason}
    </span>
  </div>
)}
                {isHalfDay && (
                  <span className="half-day-indicator" style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: '#f59e0b',
                    border: '1px solid #d97706',
                  }} />
                )}
              </button>
            );
          })}
          {/* Late Reason View Modal */}
{lateReasonModal && (
  <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setLateReasonModal(null)}>
    <div className="modal" style={{ maxWidth: 400 }}>
      <div className="modal-header" style={{ background: '#fff7ed', borderBottom: '1px solid #fed7aa' }}>
        <h3 style={{ color: '#f97316', fontSize: 16 }}>Late Reason</h3>
        <button className="btn btn-ghost btn-icon" onClick={() => setLateReasonModal(null)}>×</button>
      </div>
      <div className="modal-body">
        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>
          <strong>{lateReasonModal.employee}</strong> · {new Date(lateReasonModal.date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        </div>
        <div style={{
          background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8,
          padding: '14px 16px', fontSize: 14, color: '#7c2d12', lineHeight: 1.6,
          wordBreak: 'break-word', whiteSpace: 'pre-wrap'
        }}>
          {lateReasonModal.reason}
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={() => setLateReasonModal(null)}>Close</button>
      </div>
    </div>
  </div>
)}
        </div>
      </div>
      </div>
    )}

    {modal && canMarkAttendance && (
      <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(false)}>
        <div className="modal attendance-modal">
          <div className="modal-header">
            <h3>Mark Attendance</h3>
            <button className="btn btn-ghost btn-icon" onClick={() => setModal(false)}>×</button>
          </div>
          <div className="modal-body">
            {isAdmin && (
              <div className="form-group">
                <label className="form-label">Employee *</label>
                <select className="form-select" name="employee_id" value={form.employee_id} onChange={mf}>
                  <option value="">Select employee</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.full_name}</option>)}
                </select>
              </div>
            )}
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Date *</label>
                <input 
                  className="form-input" 
                  type="date" 
                  name="date" 
                  value={form.date} 
                  onChange={mf}
                  max={isEmployee ? today : undefined}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Status *</label>
                <select className="form-select" name="status" value={form.status} onChange={mf}>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                </select>
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Check In Time</label>
                <input className="form-input" type="time" name="check_in_time" value={form.check_in_time} onChange={mf} />
              </div>
              <div className="form-group">
                <label className="form-label">Check Out Time</label>
                <input className="form-input" type="time" name="check_out_time" value={form.check_out_time} onChange={mf} />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setModal(false)}>Cancel</button>
<button className="btn btn-primary" onClick={() => handleMark()} disabled={saving}>              {saving ? 'Saving…' : 'Mark Attendance'}
            </button>
          </div>
        </div>
      </div>
      
    )}

    <style>{`
      @media (max-width: 1024px) {
        .calendar-cell {
          min-height: 80px !important;
          padding: 8px !important;
        }
        
        .calendar-cell span {
          font-size: 11px !important;
        }
        
        .weekday-header {
          padding: 8px 10px !important;
          font-size: 11px !important;
        }
      }
      
      @media (max-width: 768px) {
        .attendance-filters {
          flex-direction: column !important;
          gap: 10px !important;
          padding: 12px !important;
        }
        
        .month-navigation {
          width: 100%;
          justify-content: space-between;
        }
        
        .month-navigation .btn {
          flex: 1;
          text-align: center;
        }
        
        .employee-select {
          width: 100% !important;
          min-width: unset !important;
        }
        
        .legend {
          width: 100%;
          justify-content: flex-start;
          margin-left: 0 !important;
        }
        
        .calendar-cell {
          min-height: 65px !important;
          padding: 6px !important;
          gap: 2px !important;
        }
        
        .calendar-cell > div:first-child {
          flex-direction: column !important;
          gap: 2px !important;
          align-items: flex-start !important;
        }
        
        .calendar-cell > div:first-child span:first-child {
          font-size: 12px !important;
        }
        
        .today-badge {
          font-size: 9px !important;
          padding: 1px 4px !important;
        }
        
        .weekday-header {
          padding: 8px 6px !important;
          font-size: 10px !important;
        }
        
        .joining-date-info {
          margin-left: 0 !important;
          width: 100%;
        }
      }
      
      @media (max-width: 480px) {
        .calendar-cell {
          min-height: 55px !important;
          padding: 4px !important;
        }
        
        .calendar-cell > div:first-child span:first-child {
          font-size: 11px !important;
        }
        
        .attendance-page .page-header {
          flex-direction: column !important;
          gap: 12px !important;
        }
        
        .mark-today-btn {
          width: 100%;
        }
        
        .legend {
          gap: 8px !important;
          font-size: 11px !important;
        }
        
        .legend span {
          gap: 4px !important;
        }
        
        .attendance-modal {
          max-width: 95% !important;
          margin: 10px;
        }
        
        .employee-name-display {
          width: 100%;
          text-align: center;
          padding: 8px 0;
        }
      }
      
      @media (hover: none) and (pointer: coarse) {
        .calendar-cell.clickable-cell {
          min-height: 70px !important;
        }
        
        .calendar-cell.date-cell {
          cursor: pointer;
        }
      }
    `}</style>
  </div>
);
}

function formatTime12h(raw) {
  if (!raw || raw === '0' || raw === '00:00' || raw === '00:00:00') return '';
  const parts = raw.split(':');
  if (parts.length < 2) return '';
  let h = parseInt(parts[0], 10);
  const m = parts[1].padStart(2, '0');
  if (isNaN(h) || (h === 0 && m === '00')) return '';
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${period}`;
}

function LegendDot({ color, label }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#374151' }}>
      <span
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          background: color,
          display: 'inline-block',
        }}
      />
      {label}
    </span>
  );
}


function LateStats({ employeeId, month, year }) {
  const [stats, setStats] = useState(null);
  
  useEffect(() => {
    getLateStatsApi({ employee_id: employeeId, month, year })
      .then(res => setStats(res.data.data))
      .catch(() => setStats(null));
  }, [employeeId, month, year]);
  
  if (!stats) return null;
  
  return (
    <div style={{ 
      marginBottom: 16, padding: '12px 16px', 
      background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10,
      display: 'flex', gap: 24, alignItems: 'center', fontSize: 13, flexWrap: 'wrap'
    }}>
      <div>
        <span style={{ color: '#6b7280' }}>On Time: </span>
        <strong style={{ color: '#22c55e' }}>{stats.on_time_days || 0}</strong>
      </div>
      <div>
        <span style={{ color: '#6b7280' }}>Late: </span>
        <strong style={{ color: '#f97316' }}>{stats.late_days || 0}</strong>
      </div>
      <div>
        <span style={{ color: '#6b7280' }}>Total Present: </span>
        <strong>{stats.total_present || 0}</strong>
      </div>
    </div>
  );
}