import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import {
  getLeaveRequestsApi,
  applyLeaveApi,
  processLeaveApi,
  getEmployeesApi,
  updateLeaveBalanceApi,
  getLeaveTemplatesApi,
  createLeaveTemplateApi,
  updateLeaveTemplateApi,
  deleteLeaveTemplateApi,
  runYearEndCarryForwardApi,
  getLeaveBalanceApi,
  getEmployeeProfileApi,
  calculateDailyHoursApi,
  getDailyHoursApi,
  getMonthlyHoursSummaryApi,
  updateMonthlyHoursTargetApi,
  getEmployeeBalanceDetailApi,
  resetLeaveBalanceApi
} from '../services/api';
import toast from 'react-hot-toast';

const LEAVE_TYPE_LABELS = {
  casual: 'Casual Leave',
  sick: 'Sick Leave',
  earned: 'Earned Leave',
  maternity: 'Maternity Leave'
};

const LEAVE_TYPE_COLORS = {
  casual: '#1d4ed8',
  sick: '#b45309',
  earned: '#15803d',
  maternity: '#be185d'
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// Simple Donut Chart Component
function DonutChart({ percentage, color, size = 60, strokeWidth = 6 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percentage / 100) * circumference;
  const center = size / 2;
  
  return (
    <div className="mini-donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={center} cy={center} r={radius}
          fill="none"
          stroke="var(--bg-secondary, #f1f5f9)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center} cy={center} r={radius}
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
      <div className="mini-donut-center">
        <span className="mini-donut-value" style={{ color }}>{Math.round(percentage)}%</span>
      </div>
    </div>
  );
}
// Leave Type Row Component for Balance Modal
function LeaveTypeRow({ label, icon, color, currentTotal, used, carried, newTotal, onChange, disabled, disabledLabel }) {
  const isOverUsed = used > newTotal;
  const remaining = (newTotal || 0) + (carried || 0) - (used || 0);
  const remainingColor = remaining >= 0 ? '#059669' : '#ef4444';
  const remainingLabel = remaining >= 0 ? `${remaining} remaining` : `Over by ${Math.abs(remaining)}`;

  return (
    <div style={{ 
      padding: '14px 16px', 
      background: isOverUsed ? '#fef2f2' : '#fff',
      border: `1px solid ${isOverUsed ? '#fecaca' : '#e5e7eb'}`,
      borderRadius: 10,
      marginBottom: 10,
      opacity: disabled ? 0.5 : 1
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 18 }}>{icon}</span>
          <div>
            <span style={{ fontWeight: 600, fontSize: 14, color: '#111827' }}>{label}</span>
            <span style={{ fontSize: 11, color: '#6b7280', marginLeft: 8 }}>was {currentTotal}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span style={{ fontSize: 12, color: '#6b7280' }}>Used: </span>
          <span style={{ fontWeight: 700, color: '#ef4444', fontSize: 14 }}>{used || 0}</span>
          {carried > 0 && (
            <span style={{ fontSize: 11, color: '#6366f1', marginLeft: 8 }}>+{carried} carried</span>
          )}
        </div>
      </div>
      
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#6b7280', whiteSpace: 'nowrap' }}>New total:</span>
            <input 
              className={`form-input ${isOverUsed ? 'error' : ''}`}
              type="number" 
              min={0} 
              max={365}
              disabled={disabled}
              value={newTotal}
              onChange={e => onChange(parseInt(e.target.value) || 0)}
              style={{ width: 80, textAlign: 'center' }}
            />
          </div>
        </div>
        
        <div style={{ 
          textAlign: 'right',
          minWidth: 100
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: remainingColor }}>
            {remainingLabel}
          </div>
        </div>
      </div>
      
      {isOverUsed && (
        <div style={{ 
          background: '#fef2f2', borderRadius: 6, padding: '6px 10px', 
          marginTop: 8, fontSize: 11, color: '#991b1b' 
        }}>
          ⚠️ New total ({newTotal}) is less than already used ({used}). Must increase or Reset.
        </div>
      )}
      
      {disabled && disabledLabel && (
        <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>{disabledLabel}</div>
      )}
    </div>
  );
}

export default function LeavesPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  
  const isSuperAdmin = user?.role === 'super_admin';
  const isSubAdmin = user?.role === 'sub_admin';
  const isEmployee = user?.role === 'employee';
  const isAdmin = isSuperAdmin || isSubAdmin;

  const canApply = isSuperAdmin || isEmployee || (isSubAdmin && can('perm_leaves_apply'));
  const canApprove = isSuperAdmin || (isSubAdmin && can('perm_leaves_approve'));
  const canEditBalance = isSuperAdmin || (isSubAdmin && can('perm_leaves_balance_edit'));
  const canManageTemplates = isSuperAdmin || (isSubAdmin && can('perm_leaves_templates'));
  const canCarryForward = isSuperAdmin || (isSubAdmin && can('perm_leaves_carry_forward'));
  const canViewLeaves = isSuperAdmin || isEmployee || (isSubAdmin && can('perm_leaves_view'));

  // Tab state
  const [activeTab, setActiveTab] = useState('requests');

  const [requests,      setRequests]    = useState([]);
  const [employees,     setEmployees]   = useState([]);
  const [templates,     setTemplates]   = useState([]);
  const [loading,       setLoading]     = useState(true);
  const [modal,         setModal]       = useState(null);
  const [selected,      setSelected]    = useState(null);
  const [saving,        setSaving]      = useState(false);
  const [viewReasonModal, setViewReasonModal] = useState(null);
  const [statusFilter,  setStatusFilter]     = useState('');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [rejectReason,  setRejectReason] = useState('');
  const [rejectionReasonModal, setRejectionReasonModal] = useState(null); // holds the request object
// Working Hours state
const [hoursSummary, setHoursSummary] = useState([]);
const [hoursLoading, setHoursLoading] = useState(false);
const [selectedEmployeeHours, setSelectedEmployeeHours] = useState(null);
const [dailyHours, setDailyHours] = useState([]);
const [dailyHoursLoading, setDailyHoursLoading] = useState(false);
const [hoursMonth, setHoursMonth] = useState(new Date().getMonth() + 1);
const [hoursYear, setHoursYear] = useState(new Date().getFullYear());
const [editingHoursTarget, setEditingHoursTarget] = useState(null);
const [hoursTargetForm, setHoursTargetForm] = useState({ employee_id: '', monthly_hours_target: 160 });
  const [employeeProfile, setEmployeeProfile] = useState(null);
  const [selectedLeaveBalance, setSelectedLeaveBalance] = useState(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
const [balanceEditForm, setBalanceEditForm] = useState({
  employee_id: '',
  casual_total: 0,
  casual_used: 0,
  sick_total: 0,
  sick_used: 0,
  earned_total: 0,
  earned_used: 0,
  earned_carried: 0,
  maternity_total: 0,
  maternity_used: 0,
});
const [balanceError, setBalanceError] = useState('');
  // Employee balances state
  const [employeeBalances, setEmployeeBalances] = useState([]);
  const [balancesLoading, setBalancesLoading] = useState(false);

  const [applyForm, setApplyForm] = useState({
    employee_id: '', start_date: '', end_date: '', reason: '', leave_type: 'casual',
    is_half_day: false, leave_time: ''
  });
  const [balanceForm, setBalanceForm] = useState({ employee_id: '', total_leaves: '' });

  const [templateForm, setTemplateForm] = useState({
    name: '',
    casual_leaves: '',
    sick_leaves: '',
    earned_leaves: '',
    earned_leave_max_carry: '',
    maternity_leaves: ''
  });
  const [templateModal,   setTemplateModal]   = useState(null);
  const [templateEditId,  setTemplateEditId]  = useState(null);

  const [showCarryForward, setShowCarryForward] = useState(false);
  const [carryForwardData, setCarryForwardData] = useState([]);
  const [cfLoading, setCfLoading] = useState(false);
  const [cfYear, setCfYear] = useState(new Date().getFullYear());

  const load = () => {
    setLoading(true);
    const params = {};
    if (statusFilter)    params.status     = statusFilter;
    if (leaveTypeFilter) params.leave_type = leaveTypeFilter;

    const promises = [
      getLeaveRequestsApi(params).catch(() => ({ data: { data: [] } })),
      isAdmin ? getEmployeesApi().catch(() => ({ data: { data: [] } })) : Promise.resolve({ data: { data: [] } }),
      (isAdmin && canManageTemplates) ? getLeaveTemplatesApi().catch(() => ({ data: { data: [] } })) : Promise.resolve({ data: { data: [] } }),
      !isAdmin ? getEmployeeProfileApi().catch(() => ({ data: { data: null } })) : Promise.resolve({ data: { data: null } })
    ];

    Promise.all(promises).then(([reqRes, empRes, tplRes, profileRes]) => {
      setRequests(reqRes.data.data || []);
      setEmployees(empRes.data.data || []);
      setTemplates(tplRes.data.data || []);
      if (profileRes?.data?.data) {
        setEmployeeProfile(profileRes.data.data);
      }
    }).finally(() => setLoading(false));
  };

  // Load employee balances
  const loadEmployeeBalances = async () => {
    if (!isAdmin) return;
    setBalancesLoading(true);
    try {
      const activeEmployees = employees.filter(e => e.status === 'active');
      const balances = [];

      for (const emp of activeEmployees) {
        try {
          const res = await getLeaveBalanceApi({ employee_id: emp.id });
          const balanceData = res.data.data?.[0];
          if (balanceData) {
            balances.push({
              ...balanceData,
              employee_id: emp.id,
              full_name: emp.full_name,
              employee_type: emp.employee_type,
              gender: emp.gender,
              department: emp.department
            });
          }
        } catch {
          // Skip employees with no balance
        }
      }
      setEmployeeBalances(balances);
    } catch (err) {
      toast.error('Error loading employee balances');
    } finally {
      setBalancesLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { load(); }, [statusFilter, leaveTypeFilter]);

  // Load balances when tab changes to balances
  useEffect(() => {
    if (activeTab === 'balances' && employees.length > 0) {
      loadEmployeeBalances();
    }
  }, [activeTab, employees]);

  useEffect(() => {
    if (applyForm.leave_type === 'earned' && selectedLeaveBalance && !selectedLeaveBalance.earned_leave_eligible) {
      setApplyForm(p => ({ ...p, leave_type: 'casual' }));
      toast('Earned leave is not available yet. Switched to Casual Leave.', { duration: 4000 });
    }
  }, [selectedLeaveBalance, applyForm.leave_type]);

  const fetchLeaveBalance = async (empId) => {
    if (!empId) { setSelectedLeaveBalance(null); return; }
    setBalanceLoading(true);
    try {
      const res = await getLeaveBalanceApi({ employee_id: empId });
      const data = res.data.data;
      setSelectedLeaveBalance(Array.isArray(data) && data.length > 0 ? data[0] : null);
    } catch {
      setSelectedLeaveBalance(null);
    } finally {
      setBalanceLoading(false);
    }
  };

  const openApply = () => {
    const defaultEmpId = isAdmin ? '' : (employeeProfile?.id?.toString() || '');
    setApplyForm({
      employee_id: defaultEmpId,
      start_date: '',
      end_date: '',
      reason: '',
      leave_type: 'casual',
      is_half_day: false,
      leave_time: ''
    });
    setSelectedLeaveBalance(null);
    setModal('apply');

    if (!isAdmin && employeeProfile?.id) {
      fetchLeaveBalance(employeeProfile.id);
    }
  };

  const handleApplyEmployeeChange = (empId) => {
    setApplyForm(p => ({ ...p, employee_id: empId }));
    fetchLeaveBalance(empId);
  };

  const getAvailableForType = (type) => {
    if (!selectedLeaveBalance) return null;
    const b = selectedLeaveBalance;
    switch (type) {
      case 'casual':    return (b.casual_total    || 0) - (b.casual_used    || 0);
      case 'sick':      return (b.sick_total      || 0) - (b.sick_used      || 0);
      case 'earned':
        if (!b.earned_leave_eligible) return 0;
        return (b.earned_total    || 0) + (b.earned_carried || 0) - (b.earned_used || 0);
      case 'maternity': return (b.maternity_total || 0) - (b.maternity_used || 0);
      default:          return null;
    }
  };

  // Load monthly hours summary
const loadMonthlyHoursSummary = async () => {
  setHoursLoading(true);
  try {
    const res = await getMonthlyHoursSummaryApi({ month: hoursMonth, year: hoursYear });
    setHoursSummary(res.data.data || []);
  } catch (err) {
    toast.error('Error loading hours summary');
  } finally {
    setHoursLoading(false);
  }
};

// Load daily hours for an employee
const loadDailyHours = async (employeeId, employeeName) => {
  setSelectedEmployeeHours({ id: employeeId, name: employeeName });
  setDailyHoursLoading(true);
  try {
    const res = await getDailyHoursApi({ 
      employee_id: employeeId, 
      month: hoursMonth, 
      year: hoursYear 
    });
    setDailyHours(res.data.data || []);
  } catch (err) {
    toast.error('Error loading daily hours');
  } finally {
    setDailyHoursLoading(false);
  }
};

const handleResetBalance = async (employeeId) => {
  setSaving(true);
  try {
    await resetLeaveBalanceApi({ employee_id: employeeId });
    toast.success('Leave balance reset to template defaults');
    loadBalanceDetail(employeeId); // Reload the balance details
    if (activeTab === 'balances') loadEmployeeBalances();
  } catch (err) {
    toast.error(err.response?.data?.message || 'Error resetting balance');
  } finally {
    setSaving(false);
  }
};

const loadBalanceForEdit = async (empId) => {
  if (!empId) {
    setBalanceEditForm({ employee_id: '', casual_total: 0, casual_used: 0, sick_total: 0, sick_used: 0, earned_total: 0, earned_used: 0, earned_carried: 0, maternity_total: 0, maternity_used: 0 });
    return;
  }
  try {
    const res = await getLeaveBalanceApi({ employee_id: empId });
    const b = res.data.data?.[0] || {};
    setBalanceEditForm({
      employee_id: empId,
      casual_total: b.casual_total || 0,
      casual_used: b.casual_used || 0,
      sick_total: b.sick_total || 0,
      sick_used: b.sick_used || 0,
      earned_total: b.earned_total || 0,
      earned_used: b.earned_used || 0,
      earned_carried: b.earned_carried || 0,
      maternity_total: b.maternity_total || 0,
      maternity_used: b.maternity_used || 0,
    });
    setBalanceError('');
  } catch {
    toast.error('Error loading balance');
  }
};

const loadBalanceDetail = async (empId) => {
  try {
    const res = await getEmployeeBalanceDetailApi({ employee_id: empId });
    const data = res.data.data;
    // Ensure balance exists with defaults
    const balance = data.balance || {
      casual_total: 0, casual_used: 0,
      sick_total: 0, sick_used: 0,
      earned_total: 0, earned_used: 0, earned_carried: 0,
      maternity_total: 0, maternity_used: 0,
      total_leaves: 0, used_leaves: 0
    };
    setBalanceDetail({ ...data, balance });
    setBalanceEditForm({
      employee_id: empId,
      casual_total: balance.casual_total || 0,
      sick_total: balance.sick_total || 0,
      earned_total: balance.earned_total || 0,
      maternity_total: balance.maternity_total || 0,
      total_leaves: balance.total_leaves || 0
    });
  } catch (err) {
    toast.error('Error loading balance details');
  }
};

// Update hours target
const handleUpdateHoursTarget = async () => {
  if (!hoursTargetForm.employee_id || !hoursTargetForm.monthly_hours_target) {
    toast.error('Select employee and enter hours target');
    return;
  }
  setSaving(true);
  try {
    await updateMonthlyHoursTargetApi(hoursTargetForm);
    toast.success('Monthly hours target updated');
    setEditingHoursTarget(null);
    loadMonthlyHoursSummary();
  } catch (err) {
    toast.error(err.response?.data?.message || 'Error updating hours target');
  } finally {
    setSaving(false);
  }
};

// Load hours when tab changes
useEffect(() => {
  if (activeTab === 'hours' && isAdmin) {
    loadMonthlyHoursSummary();
  }
}, [activeTab, hoursMonth, hoursYear]);

// Hours pie chart component
const HoursPieChart = ({ worked, target, size = 80 }) => {
  const percentage = target > 0 ? Math.min((worked / target) * 100, 100) : 0;
  const radius = (size - 8) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percentage / 100) * circumference;
  const center = size / 2;
  
  const color = percentage >= 90 ? '#22c55e' : percentage >= 50 ? '#f59e0b' : '#ef4444';
  
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={center} cy={center} r={radius} fill="none" stroke="#f1f5f9" strokeWidth="8" />
        <circle cx={center} cy={center} r={radius} fill="none" stroke={color} strokeWidth="8"
          strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset}
          transform={`rotate(-90 ${center} ${center})`}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color }}>{Math.round(percentage)}%</span>
        <span style={{ fontSize: 9, color: '#6b7280' }}>{worked}h / {target}h</span>
      </div>
    </div>
  );
};

  const getRequestedDays = () => {
    if (applyForm.is_half_day) return 0.5;
    if (!applyForm.start_date || !applyForm.end_date) return 0;
    const start = new Date(applyForm.start_date);
    const end   = new Date(applyForm.end_date);
    if (end < start) return 0;
    return Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
  };

  const handleApply = async () => {
    if (isAdmin && !applyForm.employee_id) {
      toast.error('Select an employee');
      return;
    }

    if (!applyForm.start_date || !applyForm.reason || !applyForm.leave_type) {
      toast.error('Start date, reason, and leave type are required');
      return;
    }

    if (!applyForm.is_half_day && !applyForm.end_date) {
      toast.error('End date is required for full day leave');
      return;
    }

    if (applyForm.is_half_day && !applyForm.leave_time) {
      toast.error('Leave time is required for half day leave');
      return;
    }

    const available = getAvailableForType(applyForm.leave_type);
    const requested = getRequestedDays();
    const isOverLimit = available !== null && requested > available;

    if (isOverLimit) {
      const leaveTypeLabel = LEAVE_TYPE_LABELS[applyForm.leave_type] || applyForm.leave_type;
      const firstConfirm = window.confirm(
        `⚠️ WARNING: Salary Deduction\n\n` +
        `Your ${leaveTypeLabel} balance is exhausted (Available: ${available || 0} day(s), Requested: ${requested} day(s)).\n\n` +
        `If you proceed, a SALARY DEDUCTION will be applied for the unpaid days.\n\n` +
        `Click OK to continue or Cancel to go back.`
      );
      
      if (!firstConfirm) return;

      const secondConfirm = window.confirm(
        `⚠️ FINAL CONFIRMATION\n\n` +
        `Are you absolutely sure you want to proceed with the salary deduction?\n\n` +
        `This cannot be undone once approved.\n\n` +
        `Click OK to submit or Cancel to abort.`
      );
      
      if (!secondConfirm) return;
    }

    const payload = { ...applyForm };

    if (!isAdmin) {
      if (!employeeProfile?.id) {
        toast.error('Employee profile not loaded. Please refresh the page.');
        return;
      }
      payload.employee_id = employeeProfile.id;
    }

    if (payload.is_half_day) {
      payload.end_date = payload.start_date;
    }

    setSaving(true);
    try {
      const r = await applyLeaveApi(payload);
      if (r.data.data.is_salary_cut) {
        toast.success(`Request submitted with salary deduction (${r.data.data.days_count} days)`, { duration: 5000 });
      } else {
        toast.success(r.data.message || `${LEAVE_TYPE_LABELS[applyForm.leave_type]} request submitted (${r.data.data.days_count} days)`);
      }
      setModal(null);
      load();
      // Reload balances if on balances tab
      if (activeTab === 'balances') {
        loadEmployeeBalances();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error submitting leave');
    } finally {
      setSaving(false);
    }
  };

  const openApproveConfirm = (request) => {
    setSelected(request);
    setModal('approveConfirm');
  };

  const openReject = (request) => {
    setSelected(request);
    setRejectReason('');
    setModal('reject');
  };

  const handleApprove = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await processLeaveApi(selected.id, { status: 'approved' });
      toast.success('Leave approved' + (selected.is_salary_cut ? ' (Salary deduction applied)' : ''));
      setModal(null);
      setSelected(null);
      load();
      
      // Reload the selected employee's balance if modal is open
      if (applyForm.employee_id) {
        try {
          const res = await getLeaveBalanceApi({ employee_id: applyForm.employee_id });
          const balanceData = Array.isArray(res.data.data) && res.data.data.length > 0 ? res.data.data[0] : null;
          setSelectedLeaveBalance(balanceData);
        } catch (err) {
          console.error('Error refreshing balance:', err);
        }
      }
      
      // Reload balances if on balances tab
      if (activeTab === 'balances') {
        loadEmployeeBalances();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error approving leave');
    } finally {
      setSaving(false);
    }
  };

const handleReject = async () => {
    if (!selected) return;
    
    // Check if rejection reason is provided
    if (!rejectReason.trim()) {
      toast.error('Please provide a rejection reason');
      return;
    }
    
    setSaving(true);
    try {
      await processLeaveApi(selected.id, {
        status: 'rejected',
        rejection_reason: rejectReason.trim()
      });
      toast.success('Leave rejected');
      setModal(null);
      setSelected(null);
      setRejectReason('');
      load();
      
      // Reload the selected employee's balance if needed
      if (applyForm.employee_id) {
        try {
          const res = await getLeaveBalanceApi({ employee_id: applyForm.employee_id });
          const balanceData = Array.isArray(res.data.data) && res.data.data.length > 0 ? res.data.data[0] : null;
          setSelectedLeaveBalance(balanceData);
        } catch (err) {
          console.error('Error refreshing balance:', err);
        }
      }
      
      // Reload balances if on balances tab
      if (activeTab === 'balances') {
        loadEmployeeBalances();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error rejecting leave');
    } finally {
      setSaving(false);
    }
};
  const handleUpdateBalance = async () => {
    if (!balanceForm.employee_id || !balanceForm.total_leaves) {
      toast.error('All fields required');
      return;
    }
    setSaving(true);
    try {
      await updateLeaveBalanceApi(balanceForm);
      toast.success('Leave balance updated');
      setModal(null);
    } catch {
      toast.error('Error updating balance');
    } finally {
      setSaving(false);
    }
  };

  const openTemplates = () => {
    setTemplateModal('list');
  };
  
  const openAddTemplate  = () => {
    setTemplateForm({ name: '', casual_leaves: '', sick_leaves: '', earned_leaves: '', earned_leave_max_carry: '', maternity_leaves: '' });
    setTemplateEditId(null);
    setTemplateModal('form');
  };

  const openEditTemplate = (tpl) => {
    setTemplateForm({
      name: tpl.name,
      casual_leaves: tpl.casual_leaves,
      sick_leaves: tpl.sick_leaves,
      earned_leaves: tpl.earned_leaves,
      earned_leave_max_carry: tpl.earned_leave_max_carry,
      maternity_leaves: tpl.maternity_leaves
    });
    setTemplateEditId(tpl.id);
    setTemplateModal('form');
  };

  const handleSaveTemplate = async () => {
    if (!templateForm.name?.trim()) { toast.error('Template name is required'); return; }
    setSaving(true);
    try {
      const payload = {
        ...templateForm,
        casual_leaves:          parseInt(templateForm.casual_leaves)          || 0,
        sick_leaves:            parseInt(templateForm.sick_leaves)            || 0,
        earned_leaves:          parseInt(templateForm.earned_leaves)          || 0,
        earned_leave_max_carry: parseInt(templateForm.earned_leave_max_carry) || 0,
        maternity_leaves:       parseInt(templateForm.maternity_leaves)       || 0,
      };
      if (templateEditId) {
        await updateLeaveTemplateApi(templateEditId, payload);
        toast.success('Template updated');
      } else {
        await createLeaveTemplateApi(payload);
        toast.success('Template created');
      }
      const tplRes = await getLeaveTemplatesApi();
      setTemplates(tplRes.data.data || []);
      setTemplateModal('list');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error saving template');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTemplate = async (id) => {
    if (!confirm('Delete this template? Employees using it will be moved to the default template.')) return;
    setSaving(true);
    try {
      await deleteLeaveTemplateApi(id);
      toast.success('Template deleted');
      const tplRes = await getLeaveTemplatesApi();
      setTemplates(tplRes.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error deleting template');
    } finally {
      setSaving(false);
    }
  };

  const loadCarryForwardData = async () => {
    setCfLoading(true);
    try {
      const nonFullTimeEmployees = employees.filter(e => 
        e.status === 'active' && e.employee_type !== 'full_time'
      );

      const cfData = [];
      for (const emp of nonFullTimeEmployees) {
        try {
          const res = await getLeaveBalanceApi({ employee_id: emp.id });
          const balance = res.data.data?.[0];
          if (balance) {
            const earnedRemaining = (balance.earned_total || 0) + (balance.earned_carried || 0) - (balance.earned_used || 0);
            cfData.push({
              id: emp.id,
              full_name: emp.full_name,
              employee_type: emp.employee_type,
              earned_remaining: earnedRemaining > 0 ? earnedRemaining : 0,
              carry_forward: 0
            });
          }
        } catch {
          // Skip employees with no leave balance
        }
      }
      setCarryForwardData(cfData);
    } catch (err) {
      toast.error('Error loading carry-forward data');
    } finally {
      setCfLoading(false);
    }
  };

  const handleYearEndCarryForward = () => {
    loadCarryForwardData();
    setShowCarryForward(true);
  };

  const confirmYearEndCarryForward = async () => {
    if (!confirm('Run year-end carry-forward? This will create leave balances for the next year.')) return;
    
    setSaving(true);
    try {
      const customCarryForward = {};
      carryForwardData.forEach(emp => {
        if (emp.carry_forward > 0) {
          customCarryForward[emp.id] = emp.carry_forward;
        }
      });

      const res = await runYearEndCarryForwardApi({ 
        year: cfYear,
        custom_carry_forward: Object.keys(customCarryForward).length > 0 ? customCarryForward : undefined
      });
      
      toast.success(res.data.message);
      setShowCarryForward(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error running carry-forward');
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = s => {
    const map = { pending: 'yellow', approved: 'green', rejected: 'red' };
    return <span className={`badge badge-${map[s] || 'blue'}`}>{s}</span>;
  };

  const getEmployeeById = (id) => employees.find(e => String(e.id) === String(id));

  const availableForSelectedType = getAvailableForType(applyForm.leave_type);
  const requestedDays             = getRequestedDays();
  const isOverLimit               = availableForSelectedType !== null && requestedDays > availableForSelectedType;

  const applyModalGender = isAdmin
    ? (getEmployeeById(applyForm.employee_id)?.gender || '')
    : (employeeProfile?.gender || '');

  if (!canViewLeaves && !isEmployee) {
    return (
      <div className="page">
        <div className="empty" style={{ padding: 60 }}>
          <div className="empty-icon" />
          <p>You do not have permission to view leaves.</p>
        </div>
      </div>
    );
  }

  // Calculate leave percentage for donut charts
  const getLeavePercentage = (used, total) => {
    if (!total || total === 0) return 0;
    return Math.min((used / total) * 100, 100);
  };

  return (
    <div className="page leaves-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Leave Management</h1>
          <p className="page-subtitle">
            {activeTab === 'requests' 
              ? `${requests.length || 0} request${(requests.length || 0) !== 1 ? 's' : ''}`
              : activeTab === 'balances'
              ? `${employeeBalances.length || 0} employee${(employeeBalances.length || 0) !== 1 ? 's' : ''}`
              : `${hoursSummary.length || 0} employee${(hoursSummary.length || 0) !== 1 ? 's' : ''}`
            }
          </p>
        </div>
        <div className="header-actions" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {canManageTemplates && (
            <button className="btn btn-ghost" onClick={openTemplates}>Manage Templates</button>
          )}
          {canEditBalance && (
            <button className="btn btn-ghost" onClick={() => setModal('balance')}>Update Balance</button>
          )}
          {canCarryForward && (
            <button className="btn btn-ghost" onClick={handleYearEndCarryForward} disabled={saving}>
              Year-End Carry Forward
            </button>
          )}
          {canApply && (
            <button className="btn btn-primary" onClick={openApply}>Apply Leave</button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="leaves-tabs">
        <button 
          className={`leaves-tab ${activeTab === 'requests' ? 'active' : ''}`}
          onClick={() => setActiveTab('requests')}
        >
          Leave Requests
          {requests.length > 0 && (
            <span className="tab-count">{requests.length}</span>
          )}
        </button>
        {isAdmin && (
          <button 
            className={`leaves-tab ${activeTab === 'balances' ? 'active' : ''}`}
            onClick={() => setActiveTab('balances')}
          >
            Employee Balances
            {employeeBalances.length > 0 && (
              <span className="tab-count">{employeeBalances.length}</span>
            )}
          </button>
        )}
        {isAdmin && (
          <button className={`leaves-tab ${activeTab === 'hours' ? 'active' : ''}`}
            onClick={() => setActiveTab('hours')}>
            Working Hours
          </button>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'requests' && (
        <>
          <div className="filters leaves-filters">
            <select className="form-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
            <select className="form-select" value={leaveTypeFilter} onChange={e => setLeaveTypeFilter(e.target.value)}>
              <option value="">All Types</option>
              <option value="casual">Casual</option>
              <option value="sick">Sick</option>
              <option value="earned">Earned</option>
              <option value="maternity">Maternity</option>
            </select>
          </div>

          {loading ? (
            <div className="loading-container" style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
              <div className="spinner" />
            </div>
          ) : requests.length === 0 ? (
            <div className="empty">
              <div className="empty-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
              </div>
              <p>No leave requests found</p>
            </div>
          ) : (
            <div className="table-wrap leaves-table-wrap" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table className="leaves-table" style={{ minWidth: 600 }}>
                <thead>
                  <tr>
                    {isAdmin && <th>Employee</th>}
                    <th>Start Date</th>
                    <th>End Date</th>
                    <th>Days</th>
                    <th>Type</th>
                    <th>Reason</th>
                    <th>Status</th>
                    {isAdmin && canApprove && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {requests.map(r => (
                    <tr key={r.id}>
                      {isAdmin && (
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.full_name || 'Unknown'}</div>
                          <div className="employee-meta" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                            {(r.employee_type || 'N/A').replace('_', ' ')} · {r.gender || 'N/A'}
                          </div>
                        </td>
                      )}
                      <td>{r.start_date ? new Date(r.start_date).toLocaleDateString() : '—'}</td>
                      <td>{r.end_date ? new Date(r.end_date).toLocaleDateString() : '—'}</td>
                      <td>
                        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {(r.days_count != null && r.days_count !== 0) ? r.days_count : '—'}
                        </span>
                        {r.days_count != null && r.days_count !== 0 && (
                          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                            {' '}day{r.days_count !== 1 ? 's' : ''}
                          </span>
                        )}
                        {r.is_half_day === 1 && (
                          <span className="badge badge-blue" style={{ marginLeft: 6, fontSize: 10 }}>HALF</span>
                        )}
                        {r.is_salary_cut === 1 && (
                          <span className="badge badge-yellow" style={{ marginLeft: 6, fontSize: 10 }}>SALARY CUT</span>
                        )}
                      </td>
                      <td>
                        <span style={{
                          display: 'inline-block', padding: '3px 10px', borderRadius: 999,
                          fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em',
                          background: (LEAVE_TYPE_COLORS[r.leave_type] || '#1d4ed8') + '15',
                          color: LEAVE_TYPE_COLORS[r.leave_type] || '#1d4ed8'
                        }}>
                          {LEAVE_TYPE_LABELS[r.leave_type] || r.leave_type || 'N/A'}
                        </span>
                      </td>
                   <td style={{ maxWidth: 220 }}>
  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
    {r.reason && r.reason.length > 40 ? (
      <>
        <span style={{ 
          overflow: 'hidden', 
          textOverflow: 'ellipsis', 
          display: '-webkit-box',
          WebkitLineClamp: 1,
          WebkitBoxOrient: 'vertical'
        }}>
          {r.reason.substring(0, 40)}...
        </span>
        <button
          onClick={() => setViewReasonModal(r)}
          style={{
            fontSize: 11,
            color: '#3b82f6',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            padding: '2px 8px',
            borderRadius: 4,
            cursor: 'pointer',
            fontWeight: 500,
            display: 'inline-block',
            marginTop: 4
          }}
        >
          View Full Reason
        </button>
      </>
    ) : (
      <span>{r.reason || 'No reason provided'}</span>
    )}
  </div>
  {r.is_half_day === 1 && r.leave_time && r.leave_time !== '0' && r.leave_time !== '00:00' && r.leave_time !== '00:00:00' && (
    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
      Leaving at {formatTime12h(String(r.leave_time).substring(0, 5))}
    </div>
  )}
</td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {statusBadge(r.status)}
                          {r.status === 'rejected' && r.rejection_reason && (
                            <button
                              onClick={() => setRejectionReasonModal(r)}
                              style={{
                                fontSize: 11, color: '#dc2626', background: '#fef2f2',
                                border: '1px solid #fecaca', padding: '3px 8px', borderRadius: 6,
                                cursor: 'pointer', fontWeight: 600, textAlign: 'left', width: 'fit-content'
                              }}
                            >
                              View Reason
                            </button>
                          )}
                        </div>
                      </td>
                      {isAdmin && canApprove && (
                        <td>
                          {r.status === 'pending' ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button className="btn btn-success btn-sm" disabled={saving}
                                onClick={() => openApproveConfirm(r)}>Approve</button>
                              <button className="btn btn-danger btn-sm"
                                onClick={() => openReject(r)}>Reject</button>
                            </div>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {r.approval_date ? new Date(r.approval_date).toLocaleDateString() : '—'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {activeTab === 'balances' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>Employee Leave Balances</h3>
            <button className="btn btn-secondary" onClick={loadEmployeeBalances} disabled={balancesLoading}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: balancesLoading ? 'spin 1s linear infinite' : 'none' }}>
                <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 0 1 14.85-3.36L22 10M23 20v-6h-6"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L2 9"/>
              </svg>
              {balancesLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {balancesLoading ? (
            <div className="loading-container" style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="spinner" /></div>
          ) : employeeBalances.length === 0 ? (
            <div className="empty"><div className="empty-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div><p>No employee balances found</p></div>
          ) : (
            <div className="balance-cards-grid">
              {employeeBalances.map((balance) => {
                const casualPct = getLeavePercentage(balance.casual_used || 0, balance.casual_total || 0);
                const sickPct = getLeavePercentage(balance.sick_used || 0, balance.sick_total || 0);
                const earnedPct = getLeavePercentage(balance.earned_used || 0, (balance.earned_total || 0) + (balance.earned_carried || 0));
                const maternityPct = getLeavePercentage(balance.maternity_used || 0, balance.maternity_total || 0);
                const totalPct = getLeavePercentage(balance.used_leaves || 0, balance.total_leaves || 0);
                return (
                  <div key={balance.employee_id} className="balance-card">
                    <div className="balance-card-header">
                      <div className="balance-employee-info">
                        <div className="balance-employee-avatar">{balance.full_name?.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || '?'}</div>
                        <div><h3 className="balance-employee-name">{balance.full_name || 'Unknown'}</h3><span className="balance-employee-meta">{balance.department || 'N/A'} · {(balance.employee_type || '').replace('_', ' ')}</span></div>
                      </div>
                      <div className="balance-overall"><DonutChart percentage={totalPct} color="#6366f1" size={60} strokeWidth={6} /></div>
                    </div>
                    <div className="balance-card-body">
                      <div className="balance-detail-row"><div className="balance-detail-left"><span className="balance-detail-label">Casual</span><span className="balance-detail-numbers"><strong>{(balance.casual_total || 0) - (balance.casual_used || 0)}</strong><span className="text-muted"> / {balance.casual_total || 0}</span></span></div><DonutChart percentage={casualPct} color={LEAVE_TYPE_COLORS.casual} size={40} strokeWidth={4} /></div>
                      <div className="balance-detail-row"><div className="balance-detail-left"><span className="balance-detail-label">Sick</span><span className="balance-detail-numbers"><strong>{(balance.sick_total || 0) - (balance.sick_used || 0)}</strong><span className="text-muted"> / {balance.sick_total || 0}</span></span></div><DonutChart percentage={sickPct} color={LEAVE_TYPE_COLORS.sick} size={40} strokeWidth={4} /></div>
                      {((balance.earned_total || 0) + (balance.earned_carried || 0) > 0) && (
                      <div className="balance-detail-row"><div className="balance-detail-left"><span className="balance-detail-label">Earned</span><span className="balance-detail-numbers"><strong>{(balance.earned_total || 0) + (balance.earned_carried || 0) - (balance.earned_used || 0)}</strong><span className="text-muted"> / {(balance.earned_total || 0) + (balance.earned_carried || 0)}</span></span></div><DonutChart percentage={earnedPct} color={LEAVE_TYPE_COLORS.earned} size={40} strokeWidth={4} /></div>
                      )}
                      {balance.maternity_total > 0 && (
                        <div className="balance-detail-row"><div className="balance-detail-left"><span className="balance-detail-label">Maternity</span><span className="balance-detail-numbers"><strong>{(balance.maternity_total || 0) - (balance.maternity_used || 0)}</strong><span className="text-muted"> / {balance.maternity_total || 0}</span></span></div><DonutChart percentage={maternityPct} color={LEAVE_TYPE_COLORS.maternity} size={40} strokeWidth={4} /></div>
                      )}
                    </div>
                    <div className="balance-card-footer"><span className="balance-remaining">{balance.remaining_leaves || 0} remaining</span><span className="balance-used">{balance.used_leaves || 0} used of {balance.total_leaves || 0}</span></div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeTab === 'hours' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
            <select className="form-select" value={hoursMonth} onChange={e => setHoursMonth(parseInt(e.target.value))} style={{ maxWidth: 150 }}>
              {MONTHS.map((m, i) => (<option key={i} value={i + 1}>{m}</option>))}
            </select>
            <select className="form-select" value={hoursYear} onChange={e => setHoursYear(parseInt(e.target.value))} style={{ maxWidth: 120 }}>
              <option value={2024}>2024</option><option value={2025}>2025</option><option value={2026}>2026</option>
            </select>
            <button className="btn btn-secondary" onClick={loadMonthlyHoursSummary} disabled={hoursLoading}>
              {hoursLoading ? 'Loading...' : 'Refresh'}
            </button>
          </div>

          {hoursLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="spinner" /></div>
          ) : hoursSummary.length === 0 ? (
            <div className="empty"><div className="empty-icon">🕐</div><p>No hours data found for this month</p></div>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              {hoursSummary.map(emp => {
                const hoursWorked = parseFloat(emp.total_hours_worked || 0);
                const hoursTarget = parseInt(emp.monthly_hours_target || 160);
                const remaining = hoursTarget - hoursWorked;
                return (
                  <div key={emp.id} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                      onClick={() => { if (selectedEmployeeHours?.id === emp.id) { setSelectedEmployeeHours(null); setDailyHours([]); } else { loadDailyHours(emp.id, emp.full_name); } }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <HoursPieChart worked={hoursWorked} target={hoursTarget} size={70} />
                        <div>
                          <h4 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{emp.full_name}</h4>
                          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#6b7280', textTransform: 'capitalize' }}>{(emp.employee_type || '').replace('_', ' ')} · {emp.days_present || 0} days present</p>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 24, textAlign: 'right' }}>
                        <div><div style={{ fontSize: 20, fontWeight: 700, color: hoursWorked >= hoursTarget ? '#22c55e' : '#ef4444' }}>{hoursWorked.toFixed(1)}<span style={{ fontSize: 13, fontWeight: 400 }}>h</span></div><div style={{ fontSize: 11, color: '#6b7280' }}>of {hoursTarget}h</div></div>
                        <div><div style={{ fontSize: 14, fontWeight: 600, color: remaining <= 0 ? '#22c55e' : '#f59e0b' }}>{remaining <= 0 ? '✓ Complete' : `${remaining.toFixed(1)}h left`}</div></div>
                        <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setHoursTargetForm({ employee_id: emp.id, monthly_hours_target: hoursTarget }); setEditingHoursTarget(emp.id); }}>Edit Target</button>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: selectedEmployeeHours?.id === emp.id ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }}><polyline points="6 9 12 15 18 9" /></svg>
                      </div>
                    </div>
                    {selectedEmployeeHours?.id === emp.id && (
                      <div style={{ padding: '16px 20px', background: '#fafafa' }}>
                        {dailyHoursLoading ? (
                          <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}><div className="spinner" /></div>
                        ) : dailyHours.length === 0 ? (
                          <p style={{ textAlign: 'center', color: '#6b7280', fontSize: 13 }}>No daily records for this month</p>
                        ) : (
                          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                            <table style={{ width: '100%', fontSize: 13 }}>
                              <thead><tr><th style={{ textAlign: 'left', padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontWeight: 600, fontSize: 11, textTransform: 'uppercase' }}>Date</th><th style={{ textAlign: 'center', padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontWeight: 600, fontSize: 11, textTransform: 'uppercase' }}>Check In</th><th style={{ textAlign: 'center', padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontWeight: 600, fontSize: 11, textTransform: 'uppercase' }}>Check Out</th><th style={{ textAlign: 'center', padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontWeight: 600, fontSize: 11, textTransform: 'uppercase' }}>Hours</th></tr></thead>
                              <tbody>
                                {dailyHours.map(d => (
                                  <tr key={d.id}>
                                    <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 500 }}>{new Date(d.work_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                                    <td style={{ textAlign: 'center', padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>{d.check_in_time ? d.check_in_time.substring(0, 5) : '—'}</td>
                                    <td style={{ textAlign: 'center', padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>{d.check_out_time ? d.check_out_time.substring(0, 5) : '—'}</td>
                                    <td style={{ textAlign: 'center', padding: '8px 12px', borderBottom: '1px solid #f1f5f9', fontWeight: 600, color: '#22c55e' }}>{d.hours_worked ? `${d.hours_worked}h` : '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {editingHoursTarget && (
            <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setEditingHoursTarget(null)}>
              <div className="modal" style={{ maxWidth: 400 }}>
                <div className="modal-header"><h3>Edit Monthly Hours Target</h3><button className="btn btn-ghost btn-icon" onClick={() => setEditingHoursTarget(null)}>×</button></div>
                <div className="modal-body">
                  <div className="form-group">
                    <label className="form-label">Monthly Hours Target</label>
                    <input className="form-input" type="number" min={0} max={744} value={hoursTargetForm.monthly_hours_target}
                      onChange={e => setHoursTargetForm(p => ({ ...p, monthly_hours_target: parseInt(e.target.value) || 0 }))} />
                    <small style={{ color: '#6b7280', fontSize: 11 }}>Standard: 160 hours/month (40 hours/week)</small>
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-ghost" onClick={() => setEditingHoursTarget(null)}>Cancel</button>
                  <button className="btn btn-primary" onClick={handleUpdateHoursTarget} disabled={saving}>{saving ? 'Saving…' : 'Update Target'}</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Apply Modal */}
      {modal === 'apply' && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal apply-leave-modal">
            <div className="modal-header">
              <h3>Apply for Leave</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="modal-body">
              {isAdmin && (
                <div className="form-group">
                  <label className="form-label">Employee *</label>
                  <select className="form-select" value={applyForm.employee_id}
                    onChange={e => handleApplyEmployeeChange(e.target.value)}>
                    <option value="">Select employee</option>
                    {employees.map(e => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} ({e.gender || 'N/A'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedLeaveBalance && (
                <div className="balance-summary">
                  <div className="balance-grid" style={{
                    display: 'flex', gap: 8, flexWrap: 'wrap',
                    padding: '12px 14px', background: 'var(--bg-secondary)',
                    border: '1px solid var(--border)', borderRadius: 10,
                    marginBottom: 14, fontSize: 12, alignItems: 'center'
                  }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: 11 }}>
                      Balance
                    </span>
                    {[
                      { key: 'casual', label: 'Casual', color: LEAVE_TYPE_COLORS.casual, avail: (selectedLeaveBalance.casual_total || 0) - (selectedLeaveBalance.casual_used || 0) },
                      { key: 'sick', label: 'Sick', color: LEAVE_TYPE_COLORS.sick, avail: (selectedLeaveBalance.sick_total || 0) - (selectedLeaveBalance.sick_used || 0) },
                      {
                        key: 'earned', label: 'Earned', color: LEAVE_TYPE_COLORS.earned,
                        avail: selectedLeaveBalance.earned_leave_eligible
                          ? (selectedLeaveBalance.earned_total || 0) + (selectedLeaveBalance.earned_carried || 0) - (selectedLeaveBalance.earned_used || 0) : 0,
                        eligible: selectedLeaveBalance.earned_leave_eligible,
                      },
                      ...(applyModalGender === 'female'
                        ? [{ key: 'maternity', label: 'Maternity', color: LEAVE_TYPE_COLORS.maternity, avail: (selectedLeaveBalance.maternity_total || 0) - (selectedLeaveBalance.maternity_used || 0) }]
                        : [])
                    ].map(b => (
                      <span key={b.key} className="balance-item" style={{
                        padding: '4px 12px', borderRadius: 999, background: '#fff',
                        border: '1px solid var(--border)', color: (b.avail || 0) <= 0 ? 'var(--text-muted)' : b.color,
                        fontWeight: 600
                      }}>
                        {b.label}: <span style={{ color: 'var(--text-primary)' }}>{b.avail || 0}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {balanceLoading && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>Loading balance…</div>}

              <div className="form-group">
                <label className="half-day-toggle" style={{
                  display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                  padding: '10px 14px', background: applyForm.is_half_day ? '#eff6ff' : '#f9fafb',
                  border: `1px solid ${applyForm.is_half_day ? '#bfdbfe' : 'var(--border)'}`,
                  borderRadius: 8, transition: 'all 0.15s ease'
                }}>
                  <input type="checkbox" checked={applyForm.is_half_day || false}
                    onChange={e => setApplyForm(p => ({ 
                      ...p, is_half_day: e.target.checked,
                      end_date: e.target.checked ? p.start_date : p.end_date,
                      leave_time: e.target.checked ? p.leave_time || '' : '',
                      leave_type: e.target.checked ? 'casual' : p.leave_type
                    }))}
                    style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--primary)' }} />
                  <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)' }}>Half Day Leave</span>
                </label>
              </div>

              <div className="form-group">
                <label className="form-label">Leave Type *</label>
                <select className="form-select" value={applyForm.leave_type}
                  onChange={e => setApplyForm(p => ({ ...p, leave_type: e.target.value }))}
                  disabled={applyForm.is_half_day}>
                  {applyForm.is_half_day ? (
                    <option value="casual">Casual Leave (Half Day)</option>
                  ) : (
                    <>
                      <option value="casual">Casual Leave</option>
                      <option value="sick">Sick Leave</option>
                      <option value="earned" disabled={selectedLeaveBalance && !selectedLeaveBalance.earned_leave_eligible}>
                        Earned Leave {selectedLeaveBalance && !selectedLeaveBalance.earned_leave_eligible && '(Not Eligible)'}
                      </option>
                      {applyModalGender === 'female' && <option value="maternity">Maternity Leave</option>}
                    </>
                  )}
                </select>
              </div>

              {applyForm.is_half_day ? (
                <>
                  <div className="form-group">
                    <label className="form-label">Date *</label>
                    <input className="form-input" type="date" value={applyForm.start_date}
                      onChange={e => setApplyForm(p => ({ ...p, start_date: e.target.value, end_date: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Leaving Time *</label>
                    <input className="form-input" type="time" value={applyForm.leave_time || ''}
                      onChange={e => setApplyForm(p => ({ ...p, leave_time: e.target.value }))} />
                  </div>
                </>
              ) : (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label className="form-label">Start Date *</label>
                    <input className="form-input" type="date" value={applyForm.start_date}
                      onChange={e => setApplyForm(p => ({ ...p, start_date: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Date *</label>
                    <input className="form-input" type="date" value={applyForm.end_date}
                      onChange={e => setApplyForm(p => ({ ...p, end_date: e.target.value }))} />
                  </div>
                </div>
              )}

              {requestedDays > 0 && (
                <div className="days-summary" style={{
                  padding: '10px 14px', borderRadius: 8, marginBottom: 12, fontSize: 13,
                  background: isOverLimit ? '#fff7ed' : 'var(--green-dim)',
                  border: `1px solid ${isOverLimit ? '#fed7aa' : '#d1fae5'}`,
                  color: isOverLimit ? '#9a3412' : 'var(--green)', fontWeight: 500
                }}>
                  {isOverLimit
                    ? `⚠️ Insufficient balance — ${requestedDays} day(s) requested, only ${availableForSelectedType || 0} available. Salary deduction will apply.`
                    : `${requestedDays} day(s) requested${availableForSelectedType !== null ? ` · ${(availableForSelectedType - requestedDays).toFixed(1)} will remain` : ''}`
                  }
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Reason *</label>
                <textarea className="form-textarea" value={applyForm.reason} rows={3}
                  placeholder="Reason for leave…"
                  onChange={e => setApplyForm(p => ({ ...p, reason: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleApply} disabled={saving}>
                {saving ? 'Submitting…' : applyForm.is_half_day ? 'Apply Half Day' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      )}

  {/* Approve Confirmation Modal */}
{modal === 'approveConfirm' && selected && (
  <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
    <div className="modal" style={{ maxWidth: 520 }}>
      <div className="modal-header">
        <h3>Approve Leave Request</h3>
        <button className="btn btn-ghost btn-icon" onClick={() => setModal(null)}>×</button>
      </div>
      <div className="modal-body">
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 10, padding: 16, marginBottom: 16 }}>
          <div className="approve-details-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', fontSize: 13 }}>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600 }}>Employee</span>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>{selected.full_name || 'Unknown'}</div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600 }}>Leave Type</span>
              <div style={{ fontWeight: 600, color: LEAVE_TYPE_COLORS[selected.leave_type] || '#1d4ed8', marginTop: 2 }}>
                {LEAVE_TYPE_LABELS[selected.leave_type] || selected.leave_type || 'N/A'}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600 }}>Start Date</span>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: 2 }}>
                {selected.start_date ? new Date(selected.start_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'N/A'}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600 }}>End Date</span>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: 2 }}>
                {selected.end_date ? new Date(selected.end_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'N/A'}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600 }}>Duration</span>
              <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>
                {(selected.days_count != null && selected.days_count !== 0) ? selected.days_count : '—'}
                {selected.days_count != null && selected.days_count !== 0 && ` day${selected.days_count !== 1 ? 's' : ''}`}
                {selected.is_half_day === 1 && (
                  <span style={{ marginLeft: 6, padding: '2px 6px', borderRadius: 999, fontSize: 10, fontWeight: 600, background: '#dbeafe', color: '#1d4ed8' }}>HALF DAY</span>
                )}
                {selected.is_salary_cut === 1 && (
                  <span style={{ marginLeft: 6, padding: '2px 6px', borderRadius: 999, fontSize: 10, fontWeight: 600, background: '#fff7ed', color: '#9a3412' }}>SALARY CUT</span>
                )}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600 }}>Employee Type</span>
              <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: 2, textTransform: 'capitalize' }}>
                {(selected.employee_type || '').replace('_', ' ')}
              </div>
            </div>
          </div>
          
          {/* Half Day Leave Time */}
          {selected.is_half_day === 1 && selected.leave_time && (
            <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
              Leaving Time: <strong style={{ color: 'var(--text-primary)' }}>{formatTime12h(String(selected.leave_time).substring(0, 5))}</strong>
            </div>
          )}
        </div>

        {/* Reason Section */}
        <div style={{ background: '#fefce8', border: '1px solid #fde68a', borderRadius: 8, padding: '12px 14px', marginBottom: 16 }}>
          <span style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', fontWeight: 600, display: 'block', marginBottom: 6 }}>Reason for Leave</span>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {selected.reason || 'No reason provided'}
          </p>
        </div>

        {/* Salary Cut Warning */}
        {selected.is_salary_cut === 1 && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '12px 14px', marginBottom: 16, fontSize: 13, color: '#991b1b', fontWeight: 500 }}>
            ⚠️ <strong>Salary Deduction:</strong> This leave exceeds available balance and will result in a salary deduction.
          </div>
        )}

        <div style={{ background: 'var(--green-dim)', border: '1px solid #d1fae5', borderRadius: 8, padding: '12px 14px', fontSize: 13, color: 'var(--green)', fontWeight: 500 }}>
          Are you sure you want to approve this leave request?
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
        <button className="btn btn-success" onClick={handleApprove} disabled={saving}>
          {saving ? 'Approving…' : 'Confirm Approval'}
        </button>
      </div>
    </div>
  </div>
)}

      {/* Reject Modal */}
      {modal === 'reject' && selected && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3>Reject Leave Request</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6 }}>
                Rejecting <strong style={{ color: 'var(--text-primary)' }}>{LEAVE_TYPE_LABELS[selected.leave_type] || 'Leave'}</strong> for{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{selected.full_name || 'Unknown'}</strong> ({(selected.days_count != null && selected.days_count !== 0) ? selected.days_count : '0'} days).
              </p>
            <label className="form-label">Rejection Reason *</label>
<textarea className="form-textarea" rows={3} value={rejectReason}
  onChange={e => setRejectReason(e.target.value)} placeholder="Provide a reason for rejection…" required />
<small style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4, display: 'block' }}>
  The employee will be able to see this reason
</small>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
             <button className="btn btn-danger" onClick={handleReject} disabled={saving || !rejectReason.trim()}>
  {saving ? 'Rejecting…' : 'Reject Leave'}
</button>
            </div>
          </div>
        </div>
      )}

{/* Balance Modal - Self-Explanatory with Live Math */}
{/* Update Balance Modal - Clean & Simple */}
{modal === 'balance' && (
  <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
    <div className="modal" style={{ maxWidth: 500 }}>
      <div className="modal-header">
        <h3>Update Leave Balance</h3>
        <button className="btn btn-ghost btn-icon" onClick={() => setModal(null)}>×</button>
      </div>
      <div className="modal-body">
        
        {/* Employee Selector */}
        <div className="form-group">
          <label className="form-label">Select Employee</label>
          <select 
            className="form-select" 
            value={balanceEditForm.employee_id}
            onChange={e => loadBalanceForEdit(e.target.value)}
          >
            <option value="">-- Choose employee --</option>
            {employees.map(e => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </select>
        </div>

        {balanceEditForm.employee_id && (
          <>
            {/* Casual Leave */}
            <div className="form-group" style={{ 
              padding: 12, borderRadius: 8, marginBottom: 8,
              background: balanceEditForm.casual_used > balanceEditForm.casual_total ? '#fef2f2' : '#fff',
              border: `1px solid ${balanceEditForm.casual_used > balanceEditForm.casual_total ? '#fecaca' : '#e5e7eb'}`
            }}>
              <label className="form-label">Casual Leaves Total</label>
              <small style={{ display: 'block', color: '#ef4444', marginBottom: 6 }}>
                Used: {balanceEditForm.casual_used}
              </small>
              <input className="form-input" type="number" min={0}
                value={balanceEditForm.casual_total}
                onChange={e => setBalanceEditForm(p => ({ ...p, casual_total: parseInt(e.target.value) || 0 }))} />
              {balanceEditForm.casual_used > balanceEditForm.casual_total && (
                <small style={{ color: '#dc2626' }}>⚠ New total is less than used leaves</small>
              )}
            </div>

            {/* Sick Leave */}
            <div className="form-group" style={{ 
              padding: 12, borderRadius: 8, marginBottom: 8,
              background: balanceEditForm.sick_used > balanceEditForm.sick_total ? '#fef2f2' : '#fff',
              border: `1px solid ${balanceEditForm.sick_used > balanceEditForm.sick_total ? '#fecaca' : '#e5e7eb'}`
            }}>
              <label className="form-label">Sick Leaves Total</label>
              <small style={{ display: 'block', color: '#ef4444', marginBottom: 6 }}>
                Used: {balanceEditForm.sick_used}
              </small>
              <input className="form-input" type="number" min={0}
                value={balanceEditForm.sick_total}
                onChange={e => setBalanceEditForm(p => ({ ...p, sick_total: parseInt(e.target.value) || 0 }))} />
              {balanceEditForm.sick_used > balanceEditForm.sick_total && (
                <small style={{ color: '#dc2626' }}>⚠ New total is less than used leaves</small>
              )}
            </div>

            {/* Earned Leave */}
            <div className="form-group" style={{ 
              padding: 12, borderRadius: 8, marginBottom: 8,
              background: balanceEditForm.earned_used > balanceEditForm.earned_total ? '#fef2f2' : '#fff',
              border: `1px solid ${balanceEditForm.earned_used > balanceEditForm.earned_total ? '#fecaca' : '#e5e7eb'}`
            }}>
              <label className="form-label">Earned Leaves Total</label>
              <small style={{ display: 'block', color: '#ef4444', marginBottom: 6 }}>
                Used: {balanceEditForm.earned_used} {balanceEditForm.earned_carried > 0 ? `· Carried: ${balanceEditForm.earned_carried}` : ''}
              </small>
              <input className="form-input" type="number" min={0}
                value={balanceEditForm.earned_total}
                onChange={e => setBalanceEditForm(p => ({ ...p, earned_total: parseInt(e.target.value) || 0 }))} />
              {balanceEditForm.earned_used > balanceEditForm.earned_total && (
                <small style={{ color: '#dc2626' }}>⚠ New total is less than used leaves</small>
              )}
            </div>

            {/* Maternity Leave */}
            <div className="form-group" style={{ 
              padding: 12, borderRadius: 8, marginBottom: 8,
              background: balanceEditForm.maternity_used > balanceEditForm.maternity_total ? '#fef2f2' : '#fff',
              border: `1px solid ${balanceEditForm.maternity_used > balanceEditForm.maternity_total ? '#fecaca' : '#e5e7eb'}`
            }}>
              <label className="form-label">Maternity Leaves Total</label>
              <small style={{ display: 'block', color: '#ef4444', marginBottom: 6 }}>
                Used: {balanceEditForm.maternity_used}
              </small>
              <input className="form-input" type="number" min={0}
                value={balanceEditForm.maternity_total}
                onChange={e => setBalanceEditForm(p => ({ ...p, maternity_total: parseInt(e.target.value) || 0 }))} />
              {balanceEditForm.maternity_used > balanceEditForm.maternity_total && (
                <small style={{ color: '#dc2626' }}>⚠ New total is less than used leaves</small>
              )}
            </div>

            {/* Error Message */}
            {balanceError && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 10, marginBottom: 12, color: '#991b1b', fontSize: 13 }}>
                {balanceError}
              </div>
            )}

            {/* Buttons */}
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button className="btn btn-danger" onClick={async () => {
                if (!confirm('Reset ALL leave balances to template defaults? This will zero all used leaves.')) return;
                setSaving(true);
                try {
                  await resetLeaveBalanceApi({ employee_id: balanceEditForm.employee_id });
                  toast.success('Balance reset to template defaults');
                  loadBalanceForEdit(balanceEditForm.employee_id);
                  if (activeTab === 'balances') loadEmployeeBalances();
                } catch (err) {
                  toast.error(err.response?.data?.message || 'Error resetting');
                } finally { setSaving(false); }
              }} disabled={saving}>
                🔄 Reset All
              </button>
              <div style={{ flex: 1 }} />
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={async () => {
                const f = balanceEditForm;
                if (f.casual_used > f.casual_total) { setBalanceError('Casual total less than used. Increase it or Reset first.'); return; }
                if (f.sick_used > f.sick_total) { setBalanceError('Sick total less than used. Increase it or Reset first.'); return; }
                if (f.earned_used > f.earned_total) { setBalanceError('Earned total less than used. Increase it or Reset first.'); return; }
                if (f.maternity_used > f.maternity_total) { setBalanceError('Maternity total less than used. Increase it or Reset first.'); return; }
                
                setSaving(true);
                try {
                  await updateLeaveBalanceApi({
                    employee_id: f.employee_id,
                    casual_total: f.casual_total,
                    sick_total: f.sick_total,
                    earned_total: f.earned_total,
                    maternity_total: f.maternity_total,
                    total_leaves: f.casual_total + f.sick_total + f.earned_total + f.maternity_total
                  });
                  toast.success('Balance updated');
                  setModal(null);
                  if (activeTab === 'balances') loadEmployeeBalances();
                } catch (err) {
                  toast.error(err.response?.data?.message || 'Error updating');
                } finally { setSaving(false); }
              }} disabled={saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  </div>
)}
      {/* Templates List Modal */}
      {templateModal === 'list' && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setTemplateModal(null)}>
          <div className="modal" style={{ maxWidth: 760 }}>
            <div className="modal-header">
              <h3>Leave Templates</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setTemplateModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" onClick={openAddTemplate}>New Template</button>
              </div>
              <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Name</th><th>Casual</th><th>Sick</th><th>Earned</th><th>Max Carry</th><th>Maternity</th><th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {templates.map(t => (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {t.name}
                            {t.is_default && <span className="badge badge-gray" style={{ marginLeft: 8 }}>Default</span>}
                          </div>
                        </td>
                        <td>{t.casual_leaves || 0}</td>
                        <td>{t.sick_leaves || 0}</td>
                        <td>{t.earned_leaves || 0}</td>
                        <td>{t.earned_leave_max_carry || 0}</td>
                        <td>{t.maternity_leaves || 0}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-ghost btn-sm" onClick={() => openEditTemplate(t)}>Edit</button>
                            {!t.is_default && (
                              <button className="btn btn-danger btn-sm" onClick={() => handleDeleteTemplate(t.id)}>Delete</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setTemplateModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Template Form Modal */}
      {templateModal === 'form' && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setTemplateModal('list')}>
          <div className="modal" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3>{templateEditId ? 'Edit Template' : 'Create Template'}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setTemplateModal('list')}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Template Name *</label>
                <input className="form-input" value={templateForm.name}
                  onChange={e => setTemplateForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Pakistan Labour Law " />
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Casual Leaves</label>
                  <input className="form-input" type="number" min={0} max={365}
                    value={templateForm.casual_leaves}
                    onChange={e => setTemplateForm(p => ({ ...p, casual_leaves: e.target.value }))}
                    placeholder="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Sick Leaves</label>
                  <input className="form-input" type="number" min={0} max={365}
                    value={templateForm.sick_leaves}
                    onChange={e => setTemplateForm(p => ({ ...p, sick_leaves: e.target.value }))}
                    placeholder="0" />
                </div>
              </div>
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Earned Leaves</label>
                  <input className="form-input" type="number" min={0} max={365}
                    value={templateForm.earned_leaves}
                    onChange={e => setTemplateForm(p => ({ ...p, earned_leaves: e.target.value }))}
                    placeholder="0" />
                </div>
                <div className="form-group">
                  <label className="form-label">Max Carry Forward</label>
                  <input className="form-input" type="number" min={0} max={365}
                    value={templateForm.earned_leave_max_carry}
                    onChange={e => setTemplateForm(p => ({ ...p, earned_leave_max_carry: e.target.value }))}
                    placeholder="0" />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Maternity Leaves</label>
                <input className="form-input" type="number" min={0} max={365}
                  value={templateForm.maternity_leaves}
                  onChange={e => setTemplateForm(p => ({ ...p, maternity_leaves: e.target.value }))}
                  placeholder="0" />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setTemplateModal('list')}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSaveTemplate} disabled={saving}>
                {saving ? 'Saving…' : templateEditId ? 'Update Template' : 'Create Template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Year-End Carry Forward Modal */}
      {showCarryForward && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowCarryForward(false)}>
          <div className="modal" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <h3>Year-End Carry Forward</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowCarryForward(false)}>×</button>
            </div>
            <div className="modal-body">
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '12px 14px', marginBottom: 16, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                <strong>Full-time employees:</strong> Unused earned leaves will be automatically carried forward.
                <br />
                <strong>Part-time / Interns / Working Students:</strong> Set carry forward amount below.
              </div>
              <div className="form-group">
                <label className="form-label">Year</label>
                <select className="form-select" value={cfYear} onChange={e => setCfYear(parseInt(e.target.value))} style={{ maxWidth: 150 }}>
                  <option value={new Date().getFullYear()}>{new Date().getFullYear()}</option>
                  <option value={new Date().getFullYear() - 1}>{new Date().getFullYear() - 1}</option>
                </select>
              </div>
              {cfLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>
              ) : carryForwardData.length === 0 ? (
                <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
                  No non-full-time employees found with earned leave balances.
                </div>
              ) : (
                <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Employee</th><th>Type</th><th style={{ textAlign: 'center' }}>Available Earned</th><th style={{ textAlign: 'center' }}>Carry Forward</th>
                      </tr>
                    </thead>
                    <tbody>
                      {carryForwardData.map(emp => (
                        <tr key={emp.id}>
                          <td style={{ fontWeight: 600 }}>{emp.full_name}</td>
                          <td><span className="badge badge-purple" style={{ fontSize: 11 }}>{(emp.employee_type || '').replace('_', ' ')}</span></td>
                          <td style={{ textAlign: 'center', fontWeight: 600, color: emp.earned_remaining > 0 ? 'var(--green)' : 'var(--text-muted)' }}>{emp.earned_remaining || 0}</td>
                          <td style={{ textAlign: 'center' }}>
                            {emp.earned_remaining > 0 ? (
                              <input className="form-input" type="number" min={0} max={emp.earned_remaining} value={emp.carry_forward}
                                onChange={e => {
                                  const value = Math.min(Math.max(0, parseInt(e.target.value) || 0), emp.earned_remaining);
                                  setCarryForwardData(prev => prev.map(p => p.id === emp.id ? { ...p, carry_forward: value } : p));
                                }}
                                style={{ width: 80, textAlign: 'center', margin: '0 auto' }} />
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>0 available</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowCarryForward(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={confirmYearEndCarryForward} disabled={saving}>
                {saving ? 'Processing…' : 'Run Carry Forward'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      {rejectionReasonModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setRejectionReasonModal(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header" style={{ borderBottom: '1px solid #fecaca', background: '#fef2f2' }}>
              <h3 style={{ color: '#dc2626', display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
                </svg>
                Leave Rejected
              </h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setRejectionReasonModal(null)}>×</button>
            </div>
            <div className="modal-body">
              {/* Leave summary */}
              <div style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Employee</span>
                  <span style={{ fontWeight: 600 }}>{rejectionReasonModal.full_name || 'N/A'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Leave Type</span>
                  <span style={{
                    padding: '2px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600,
                    background: (LEAVE_TYPE_COLORS[rejectionReasonModal.leave_type] || '#1d4ed8') + '15',
                    color: LEAVE_TYPE_COLORS[rejectionReasonModal.leave_type] || '#1d4ed8'
                  }}>
                    {LEAVE_TYPE_LABELS[rejectionReasonModal.leave_type] || rejectionReasonModal.leave_type}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Period</span>
                  <span style={{ fontWeight: 600 }}>
                    {rejectionReasonModal.start_date ? new Date(rejectionReasonModal.start_date).toLocaleDateString() : '—'}
                    {' → '}
                    {rejectionReasonModal.end_date ? new Date(rejectionReasonModal.end_date).toLocaleDateString() : '—'}
                  </span>
                </div>
              </div>
              {/* Rejection reason */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#dc2626', display: 'block', marginBottom: 8 }}>
                  Reason for Rejection
                </label>
                <div style={{
                  background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10,
                  padding: '14px 16px', fontSize: 14, color: '#7f1d1d', lineHeight: 1.6,
                  wordBreak: 'break-word'
                }}>
                  {rejectionReasonModal.rejection_reason}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setRejectionReasonModal(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
{/* View Leave Reason Modal */}
{viewReasonModal && (
  <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setViewReasonModal(null)}>
    <div className="modal" style={{ maxWidth: 450 }}>
      <div className="modal-header">
        <h3>Leave Reason</h3>
        <button className="btn btn-ghost btn-icon" onClick={() => setViewReasonModal(null)}>×</button>
      </div>
      <div className="modal-body">
        <div style={{
          background: 'var(--bg-secondary)', border: '1px solid var(--border)',
          borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 13
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Employee</span>
            <span style={{ fontWeight: 600 }}>{viewReasonModal.full_name || 'N/A'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Leave Type</span>
            <span style={{
              padding: '2px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600,
              background: (LEAVE_TYPE_COLORS[viewReasonModal.leave_type] || '#1d4ed8') + '15',
              color: LEAVE_TYPE_COLORS[viewReasonModal.leave_type] || '#1d4ed8'
            }}>
              {LEAVE_TYPE_LABELS[viewReasonModal.leave_type] || viewReasonModal.leave_type}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Period</span>
            <span style={{ fontWeight: 600 }}>
              {viewReasonModal.start_date ? new Date(viewReasonModal.start_date).toLocaleDateString() : '—'}
              {' → '}
              {viewReasonModal.end_date ? new Date(viewReasonModal.end_date).toLocaleDateString() : '—'}
            </span>
          </div>
        </div>
        
        <div>
          <label style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#374151', display: 'block', marginBottom: 8 }}>
            Reason
          </label>
          <div style={{
            background: '#fefce8', border: '1px solid #fde68a', borderRadius: 10,
            padding: '14px 16px', fontSize: 14, color: '#374151', lineHeight: 1.6,
            wordBreak: 'break-word', whiteSpace: 'pre-wrap'
          }}>
            {viewReasonModal.reason || 'No reason provided'}
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={() => setViewReasonModal(null)}>Close</button>
      </div>
    </div>
  </div>
)}
      <style>{`
        /* Tabs */
        .leaves-tabs {
          display: flex;
          gap: 4px;
          margin-bottom: 20px;
          background: var(--bg-secondary, #f1f5f9);
          padding: 4px;
          border-radius: 12px;
          width: fit-content;
        }

        .leaves-tab {
          padding: 8px 20px;
          border: none;
          background: transparent;
          color: var(--text-muted);
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          border-radius: 10px;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          gap: 8px;
          white-space: nowrap;
        }

        .leaves-tab:hover {
          color: var(--text-primary);
        }

        .leaves-tab.active {
          background: var(--bg-primary, #fff);
          color: var(--text-primary);
          font-weight: 600;
          box-shadow: 0 1px 3px rgba(0,0,0,0.08);
        }

        .tab-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 20px;
          height: 20px;
          padding: 0 6px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          background: var(--primary-dim);
          color: var(--primary);
        }

        .leaves-tab.active .tab-count {
          background: var(--primary);
          color: #fff;
        }

        /* Balance Cards Grid */
        .balance-cards-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 16px;
        }

        .balance-card {
          background: var(--bg-primary, #fff);
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 14px;
          overflow: hidden;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
          transition: box-shadow 0.15s ease;
        }

        .balance-card:hover {
          box-shadow: 0 4px 12px rgba(0,0,0,0.08);
        }

        .balance-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 20px;
          border-bottom: 1px solid var(--border-light, #f1f5f9);
        }

        .balance-employee-info {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .balance-employee-avatar {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: linear-gradient(135deg, var(--primary, #4f46e5) 0%, #7c3aed 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          font-weight: 700;
          color: #fff;
          flex-shrink: 0;
        }

        .balance-employee-name {
          font-size: 15px;
          font-weight: 600;
          color: var(--text-primary);
          margin: 0;
          line-height: 1.3;
        }

        .balance-employee-meta {
          font-size: 11px;
          color: var(--text-muted);
          text-transform: capitalize;
        }

        .balance-overall {
          flex-shrink: 0;
        }

        .balance-card-body {
          padding: 12px 20px;
        }

        .balance-detail-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 0;
          border-bottom: 1px solid var(--border-light, #f8fafc);
        }

        .balance-detail-row:last-child {
          border-bottom: none;
        }

        .balance-detail-left {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .balance-detail-label {
          font-size: 12px;
          font-weight: 600;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.3px;
        }

        .balance-detail-numbers {
          font-size: 13px;
          color: var(--text-primary);
        }

        .balance-detail-numbers strong {
          font-weight: 700;
        }

        .balance-detail-numbers .text-muted {
          color: var(--text-muted);
          font-weight: 400;
        }

        .balance-card-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 12px 20px;
          border-top: 1px solid var(--border-light, #f1f5f9);
          background: var(--bg-secondary, #fafafa);
        }

        .balance-remaining {
          font-size: 13px;
          font-weight: 600;
          color: #059669;
        }

        .balance-used {
          font-size: 13px;
          font-weight: 500;
          color: var(--text-muted);
        }

        /* Mini Donut */
        .mini-donut {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .mini-donut-center {
          position: absolute;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .mini-donut-value {
          font-size: 10px;
          font-weight: 700;
        }

        /* Responsive */
        @media (max-width: 1024px) {
          /* table scrolls horizontally — no columns hidden */
        }
        
        @media (max-width: 768px) {
          .leaves-page .page-header {
            flex-direction: column !important;
            gap: 12px !important;
          }
          
          .header-actions {
            width: 100%;
          }
          
          .header-actions button {
            flex: 1;
            min-width: 120px;
          }
          
          .leaves-filters {
            flex-direction: column;
          }
          
          .leaves-filters select {
            width: 100%;
          }
          
          .leaves-table th,
          .leaves-table td {
            padding: 10px 8px !important;
            font-size: 12px !important;
          }
          
          .approve-details-grid {
            grid-template-columns: 1fr !important;
            gap: 12px !important;
          }
          
          .apply-leave-modal {
            max-width: 95% !important;
          }
          
          .balance-grid {
            gap: 6px !important;
            padding: 8px 10px !important;
          }
          
          .balance-item {
            font-size: 11px !important;
            padding: 3px 8px !important;
          }

          .balance-cards-grid {
            grid-template-columns: 1fr;
          }

          .leaves-tabs {
            width: 100%;
          }

          .leaves-tab {
            flex: 1;
            justify-content: center;
            font-size: 13px;
            padding: 8px 16px;
          }
        }
        
        @media (max-width: 480px) {
          .header-actions {
            flex-direction: column;
          }
          
          .header-actions button {
            width: 100%;
          }
          
          .employee-meta {
            font-size: 10px !important;
          }
          
          .modal-body {
            max-height: 60vh;
          }
          
          .half-day-toggle {
            flex-direction: column;
            align-items: flex-start !important;
            gap: 8px !important;
          }
          
          .days-summary {
            font-size: 12px !important;
            padding: 8px 10px !important;
          }

          .balance-card-header {
            flex-direction: column;
            gap: 12px;
            align-items: flex-start;
          }

          .balance-overall {
            align-self: flex-end;
          }

          .balance-detail-row {
            flex-wrap: wrap;
            gap: 8px;
          }

          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        }
      `}</style>
    </div>
  );
}

function formatTime12h(raw) {
  if (!raw || raw === '0' || raw === '00:00' || raw === '00:00:00') return '\u2014';
  const parts = raw.split(':');
  if (parts.length < 2) return '\u2014';
  let h = parseInt(parts[0], 10);
  const m = parts[1].padStart(2, '0');
  if (isNaN(h) || (h === 0 && m === '00')) return '\u2014';
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${period}`;
}