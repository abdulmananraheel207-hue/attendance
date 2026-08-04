// Employees.jsx
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { getEmployeesApi, createEmployeeApi, updateEmployeeApi, deleteEmployeeApi, getLeaveTemplatesApi } from '../services/api';
import toast from 'react-hot-toast';

const EMPTY_FORM = {
  full_name:'', email:'', password:'', cnic:'', phone:'', address:'',
  employee_type:'full_time', joining_date:'', contract_start_date:'',
  contract_end_date:'', status:'active', gender:'male', leave_template_id:'',
  working_days: [],
  earned_leave_enabled: true,
  monthly_hours_target: 160  
};

const TYPE_LABELS = { full_time:'Full Time', part_time:'Part Time', working_student:'Working Student', intern:'Intern' };
const FLEXIBLE_TYPES = ['part_time', 'working_student', 'intern'];
const WEEKDAYS = [
  { value: 'monday', label: 'Mon' },
  { value: 'tuesday', label: 'Tue' },
  { value: 'wednesday', label: 'Wed' },
  { value: 'thursday', label: 'Thu' },
  { value: 'friday', label: 'Fri' },
  { value: 'saturday', label: 'Sat' },
  { value: 'sunday', label: 'Sun' }
];

export default function EmployeesPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const isSuperAdmin = user?.role === 'super_admin';
  
  const canViewEmployees = isSuperAdmin || can('perm_employees_view');
  const canAddEmployee = isSuperAdmin || can('perm_employees_add');
  const canEditEmployee = isSuperAdmin || can('perm_employees_edit');
  const canDeleteEmployee = isSuperAdmin || can('perm_employees_delete');
  
  const [employees, setEmployees] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [modal,     setModal]     = useState(null);
  const [selected,  setSelected]  = useState(null);
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [saving,    setSaving]    = useState(false);
  const [search,    setSearch]    = useState('');
  const [errors,    setErrors]    = useState({});
  const [expandedId, setExpandedId] = useState(null);

  const canManageTemplates = isSuperAdmin || can('perm_leaves_templates');

  const load = () => {
    setLoading(true);
    
    const promises = [
      getEmployeesApi().catch(() => ({ data: { data: [] } })),
      canManageTemplates 
        ? getLeaveTemplatesApi().catch(() => ({ data: { data: [] } }))
        : Promise.resolve({ data: { data: [] } })
    ];
    
    Promise.all(promises)
      .then(([empRes, tplRes]) => {
        setEmployees(empRes.data.data || []);
        setTemplates(tplRes.data.data || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (canViewEmployees) {
      load();
    } else {
      setLoading(false);
    }
  }, [canViewEmployees]);

  const toggleAccordion = (id) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const openAdd  = () => {
    setForm({ ...EMPTY_FORM, working_days: [] });
    setSelected(null);
    setModal('add');
    setErrors({});
  };

  const openEdit = e  => {
    let workingDays = [];
    if (e.working_days) {
      if (Array.isArray(e.working_days)) {
        workingDays = e.working_days;
      } else if (typeof e.working_days === 'string') {
        try {
          const parsed = JSON.parse(e.working_days);
          workingDays = Array.isArray(parsed) ? parsed : [];
        } catch {
          workingDays = e.working_days.split(',').map(d => d.trim().toLowerCase()).filter(d => d);
        }
      }
    }

    setForm({
      full_name: e.full_name || '',
      email: e.email || '',
      password: '',
      cnic: e.cnic || '',
      phone: e.phone || '',
      address: e.address || '',
      employee_type: e.employee_type || 'full_time',
      joining_date: e.joining_date ? e.joining_date.split('T')[0] : '',
      contract_start_date: e.contract_start_date ? e.contract_start_date.split('T')[0] : '',
      contract_end_date: e.contract_end_date ? e.contract_end_date.split('T')[0] : '',
      status: e.status || 'active',
      gender: e.gender || 'male',
      leave_template_id: e.leave_template_id || '',
      working_days: workingDays,
      monthly_hours_target: e.monthly_hours_target || 160,  
      earned_leave_enabled: e.earned_leave_enabled !== undefined ? (e.earned_leave_enabled === 1 || e.earned_leave_enabled === true) : true
    });
    setSelected(e);
    setModal('edit');
    setErrors({});
  };

const openDel = (employee) => {
  setSelected(employee);
  setModal('delete');
};

  const close    = () => { setModal(null); setSelected(null); setErrors({}); };

  const toggleWorkingDay = (day) => {
    setForm(prev => {
      const current = prev.working_days || [];
      const newDays = current.includes(day)
        ? current.filter(d => d !== day)
        : [...current, day];
      return { ...prev, working_days: newDays };
    });
    if (errors.working_days) setErrors(p => ({ ...p, working_days: '' }));
  };

  const validateForm = () => {
    const newErrors = {};

    if (!form.full_name?.trim()) newErrors.full_name = 'Full name is required';
    if (!form.email?.trim()) newErrors.email = 'Email is required';
    if (modal === 'add' && !form.password?.trim()) newErrors.password = 'Password is required';
    if (!form.cnic?.trim()) newErrors.cnic = 'CNIC is required';
    if (!form.gender) newErrors.gender = 'Gender is required';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (form.email && !emailRegex.test(form.email)) {
      newErrors.email = 'Invalid email format';
    }

    if (form.cnic) {
      const cleanCNIC = form.cnic.replace(/[^0-9]/g, '');
      if (cleanCNIC.length > 13) {
        newErrors.cnic = 'CNIC cannot exceed 13 digits';
      } else if (cleanCNIC.length > 0 && cleanCNIC.length !== 13) {
        newErrors.cnic = 'CNIC must be exactly 13 digits';
      }
    }

    if (form.phone) {
      const cleanPhone = form.phone.replace(/[^0-9+]/g, '');
      if (cleanPhone.replace(/\+/g, '').length > 11) {
        newErrors.phone = 'Phone number cannot exceed 11 digits';
      }
    }

    if (modal === 'add' && form.password && form.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    if (FLEXIBLE_TYPES.includes(form.employee_type)) {
      if (!form.working_days || form.working_days.length === 0) {
        newErrors.working_days = 'Please select at least one working day';
      }
    }

    const joining = form.joining_date ? new Date(form.joining_date + 'T00:00:00') : null;
    const start   = form.contract_start_date ? new Date(form.contract_start_date + 'T00:00:00') : null;
    const end     = form.contract_end_date ? new Date(form.contract_end_date + 'T00:00:00') : null;
    const today   = new Date();
    today.setHours(0, 0, 0, 0);

    if (joining && joining > today) {
      newErrors.joining_date = 'Joining date cannot be in the future';
    }

    if (joining && start && start < joining) {
      newErrors.contract_start_date = 'Contract start date cannot be before the joining date';
    }

    if (start && end && end <= start) {
      newErrors.contract_end_date = 'Contract end date must be after the start date';
    }

    if (!start && end) {
      newErrors.contract_end_date = 'Please set a contract start date first';
    }

    if (joining && end && end <= joining) {
      newErrors.contract_end_date = 'Contract end date must be after the joining date';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleCNICChange = (e) => {
    let value = e.target.value.replace(/[^0-9]/g, '');

    if (value.length > 13) {
      value = value.slice(0, 13);
    }

    if (value.length > 5) {
      value = value.slice(0, 5) + '-' + value.slice(5);
    }
    if (value.length > 13) {
      value = value.slice(0, 13) + '-' + value.slice(13);
    }

    setForm(p => ({ ...p, cnic: value }));
    if (errors.cnic) setErrors(p => ({ ...p, cnic: '' }));
  };

  const handlePhoneChange = (e) => {
    let value = e.target.value.replace(/[^0-9+]/g, '');

    const digitsOnly = value.replace(/\+/g, '');
    if (digitsOnly.length > 11) {
      value = value.slice(0, value.length - 1);
    }

    setForm(p => ({ ...p, phone: value }));
    if (errors.phone) setErrors(p => ({ ...p, phone: '' }));
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await deleteEmployeeApi(selected.id);
      toast.success('Employee deleted');
      load(); close();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error deleting employee');
    } finally { setSaving(false); }
  };

  const handleSave = async () => {
    if (!validateForm()) {
      toast.error('Please fix the errors in the form');
      return;
    }

    setSaving(true);
    try {
      const cleanData = {
        ...form,
        cnic: form.cnic.replace(/[^0-9]/g, ''),
        phone: form.phone?.replace(/[^0-9+]/g, '') || '',
        working_days: form.employee_type === 'full_time'
          ? null
          : form.working_days,
        leave_template_id: form.leave_template_id || null,
        earned_leave_enabled: form.earned_leave_enabled
      };

      if (modal === 'add') {
        await createEmployeeApi(cleanData);
        toast.success('Employee created');
      } else {
        const { password, email, ...rest } = cleanData;
        await updateEmployeeApi(selected.id, rest);
        toast.success('Employee updated');
      }
      load(); close();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error saving employee');
    } finally { setSaving(false); }
  };

  const f = e => {
    const { name, value } = e.target;
    setForm(p => ({ ...p, [name]: value }));
    if (errors[name]) setErrors(p => ({ ...p, [name]: '' }));

    if (name === 'employee_type') {
      if (value === 'full_time') {
        setForm(p => ({ ...p, working_days: [] }));
        if (errors.working_days) setErrors(p => ({ ...p, working_days: '' }));
      }
    }

    if (['joining_date', 'contract_start_date', 'contract_end_date'].includes(name)) {
      if (errors.joining_date) setErrors(p => ({ ...p, joining_date: '' }));
      if (errors.contract_start_date) setErrors(p => ({ ...p, contract_start_date: '' }));
      if (errors.contract_end_date) setErrors(p => ({ ...p, contract_end_date: '' }));
    }
  };

  const filtered = employees.filter(e =>
    e.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    e.email?.toLowerCase().includes(search.toLowerCase()) ||
    e.cnic?.includes(search)
  );

  const formatWorkingDays = (employee) => {
    if (employee.employee_type === 'full_time') {
      return 'Monday – Friday';
    }

    let workingDays = [];
    if (employee.working_days) {
      if (Array.isArray(employee.working_days)) {
        workingDays = employee.working_days;
      } else if (typeof employee.working_days === 'string') {
        try {
          const parsed = JSON.parse(employee.working_days);
          workingDays = Array.isArray(parsed) ? parsed : [];
        } catch {
          workingDays = employee.working_days.split(',').map(d => d.trim().toLowerCase()).filter(d => d);
        }
      }
    }

    if (workingDays.length === 0) return 'Not set';

    return workingDays
      .map(day => day.charAt(0).toUpperCase() + day.slice(1))
      .join(', ');
  };

  const getTemplateName = (templateId) => {
    if (!templateId) return 'Default Template';
    const template = templates.find(t => t.id === templateId);
    return template ? template.name : 'Default Template';
  };

  if (!canViewEmployees) {
    return (
      <div className="page">
        <div className="empty" style={{ padding: 60 }}>
          <div className="empty-icon" />
          <p>You do not have permission to view employees.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Employees</h1>
          <p className="page-subtitle">{employees.length} total employees</p>
        </div>
        {canAddEmployee && (
          <button className="btn btn-primary" onClick={openAdd}>Add Employee</button>
        )}
      </div>

      <div className="filters">
        <input className="form-input" placeholder="Search by name, email, or CNIC…"
          value={search} onChange={e => setSearch(e.target.value)} style={{ minWidth: 280, flex: 1 }} />
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="spinner" /></div>
      ) : filtered.length === 0 ? (
        <div className="empty"><div className="empty-icon" /><p>No employees found</p></div>
      ) : (
        <div className="accordion-container">
          {filtered.map(employee => (
            <div key={employee.id} className="accordion-item">
              <div
                className="accordion-header"
                onClick={() => toggleAccordion(employee.id)}
              >
                <div className="accordion-header-left">
                  <div className="accordion-avatar">
                    {employee.full_name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <div className="accordion-header-info">
                    <div className="accordion-employee-name">{employee.full_name}</div>
                    <div className="accordion-employee-meta">
                      <span>{employee.email}</span>
                      <span className="meta-separator">·</span>
                      <span>{employee.cnic}</span>
                    </div>
                  </div>
                </div>
                <div className="accordion-header-right">
                  <span className={`badge badge-${employee.status === 'active' ? 'green' : 'red'}`}>
                    {employee.status}
                  </span>
                  <span className={`badge ${employee.gender === 'female' ? 'badge-pink' : employee.gender === 'other' ? 'badge-gray' : 'badge-blue'}`}>
                    {employee.gender}
                  </span>
                  <span className="accordion-arrow" style={{
                    transform: expandedId === employee.id ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease'
                  }}>
                    ▾
                  </span>
                </div>
              </div>

              {expandedId === employee.id && (
                <div className="accordion-body">
                  <div className="employee-details-grid">
                    <div className="detail-section">
                      <h4 className="detail-section-title">Personal Information</h4>
                      <div className="detail-row">
                        <span className="detail-label">Full Name</span>
                        <span className="detail-value">{employee.full_name}</span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Email</span>
                        <span className="detail-value">{employee.email}</span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">CNIC</span>
                        <span className="detail-value" style={{ fontFamily: 'ui-monospace, monospace' }}>{employee.cnic}</span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Phone</span>
                        <span className="detail-value">{employee.phone || 'Not provided'}</span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Gender</span>
                        <span className="detail-value" style={{ textTransform: 'capitalize' }}>{employee.gender}</span>
                      </div>
                      {employee.address && (
                        <div className="detail-row">
                          <span className="detail-label">Address</span>
                          <span className="detail-value">{employee.address}</span>
                        </div>
                      )}
                    </div>

                    <div className="detail-section">
                      <h4 className="detail-section-title">Employment Information</h4>
                      <div className="detail-row">
                        <span className="detail-label">Employee Type</span>
                        <span className="detail-value">
                          <span className="badge badge-purple">
                            {TYPE_LABELS[employee.employee_type] || employee.employee_type}
                          </span>
                        </span>
                      </div>
                     
                      <div className="detail-row">
                        <span className="detail-label">Status</span>
                        <span className="detail-value">
                          <span className={`badge badge-${employee.status === 'active' ? 'green' : 'red'}`}>
                            {employee.status}
                          </span>
                        </span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Working Days</span>
                        <span className="detail-value">{formatWorkingDays(employee)}</span>
                      </div>
                      <div className="detail-row">
  <span className="detail-label">Monthly Hours Target</span>
  <span className="detail-value">{employee.monthly_hours_target || 160}h</span>
</div>
                      <div className="detail-row">
                        <span className="detail-label">Earned Leave</span>
                        <span className="detail-value">
                          <span className={`badge ${employee.earned_leave_enabled ? 'badge-green' : 'badge-red'}`}>
                            {employee.earned_leave_enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Leave Template</span>
                        <span className="detail-value">{getTemplateName(employee.leave_template_id)}</span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Leave Balance</span>
                        <span className="detail-value">
                          <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{employee.remaining_leaves}</span>
                          <span style={{ color: 'var(--text-muted)' }}> / {employee.total_leaves}</span>
                        </span>
                      </div>
                    </div>

                    <div className="detail-section">
                      <h4 className="detail-section-title">Important Dates</h4>
                      {employee.joining_date && (
                        <div className="detail-row">
                          <span className="detail-label">Joining Date</span>
                          <span className="detail-value">{new Date(employee.joining_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                        </div>
                      )}
                      {employee.contract_start_date && (
                        <div className="detail-row">
                          <span className="detail-label">Contract Start</span>
                          <span className="detail-value">{new Date(employee.contract_start_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                        </div>
                      )}
                      {employee.contract_end_date && (
                        <div className="detail-row">
                          <span className="detail-label">Contract End</span>
                          <span className="detail-value">{new Date(employee.contract_end_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                        </div>
                      )}
                      {!employee.joining_date && !employee.contract_start_date && !employee.contract_end_date && (
                        <div className="detail-row">
                          <span className="detail-value" style={{ color: 'var(--text-muted)' }}>No dates specified</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {(canEditEmployee || canDeleteEmployee) && (
                    <div className="accordion-actions">
                      {canEditEmployee && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(employee);
                          }}
                        >
                          Edit Employee
                        </button>
                      )}
                      {canDeleteEmployee && (
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDel(employee);
                          }}
                        >
                          Delete Employee
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {(modal === 'add' || modal === 'edit') && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && close()}>
          <div className="modal" style={{ maxWidth: 720 }}>
            <div className="modal-header">
              <h3>{modal === 'add' ? 'Add Employee' : 'Edit Employee'}</h3>
              <button className="btn btn-ghost btn-icon" onClick={close}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Full Name *</label>
                  <input
                    className={`form-input ${errors.full_name ? 'error' : ''}`}
                    name="full_name"
                    value={form.full_name}
                    onChange={f}
                    placeholder="John Doe"
                  />
                  {errors.full_name && <span className="error-text">{errors.full_name}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label">CNIC * (13 digits)</label>
                  <input
                    className={`form-input ${errors.cnic ? 'error' : ''}`}
                    name="cnic"
                    value={form.cnic || ''}
                    onChange={handleCNICChange}
                    placeholder="12345-1234567-1"
                    maxLength="15"
                  />
                  {errors.cnic && <span className="error-text">{errors.cnic}</span>}
                  <small style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4, display: 'block' }}>
                    Format: 12345-1234567-1
                  </small>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Email *</label>
                  <input
                    className={`form-input ${errors.email ? 'error' : ''}`}
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={f}
                    placeholder="john@company.com"
                    disabled={modal === 'edit'}
                  />
                  {errors.email && <span className="error-text">{errors.email}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label">Phone (max 11 digits)</label>
                  <input
                    className={`form-input ${errors.phone ? 'error' : ''}`}
                    name="phone"
                    value={form.phone || ''}
                    onChange={handlePhoneChange}
                    placeholder="03001234567"
                    maxLength="12"
                  />
                  {errors.phone && <span className="error-text">{errors.phone}</span>}
                </div>
              </div>

              {modal === 'add' && (
                <div className="form-group">
                  <label className="form-label">Password *</label>
                  <input
                    className={`form-input ${errors.password ? 'error' : ''}`}
                    name="password"
                    type="password"
                    value={form.password}
                    onChange={f}
                    placeholder="Minimum 6 characters"
                  />
                  {errors.password && <span className="error-text">{errors.password}</span>}
                </div>
              )}

              <div className="form-grid-2">
                <div className="form-group">
                  <label className="form-label">Gender *</label>
                  <select
                    className={`form-select ${errors.gender ? 'error' : ''}`}
                    name="gender"
                    value={form.gender}
                    onChange={f}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                  {errors.gender && <span className="error-text">{errors.gender}</span>}
                </div>
             <div className="form-group">
  <label className="form-label">Leave Template</label>
  {canManageTemplates ? (
    <select
      className="form-select"
      name="leave_template_id"
      value={form.leave_template_id || ''}
      onChange={f}
    >
      <option value="">Default Template</option>
      {templates.map(t => (
        <option key={t.id} value={t.id}>
          {t.name} {t.is_default ? '(Default)' : ''} — C:{t.casual_leaves} S:{t.sick_leaves} E:{t.earned_leaves}
        </option>
      ))}
    </select>
  ) : (
    <div style={{ 
      padding: '10px 14px', 
      background: 'var(--bg-secondary)', 
      border: '1px solid var(--border)', 
      borderRadius: 8,
      fontSize: 13,
      color: 'var(--text-muted)'
    }}>
      Default Template (you don't have permission to change)
    </div>
  )}
</div>
              </div>

              <div className="form-group">
                <label className="form-label">Address</label>
                <textarea className="form-textarea" name="address" value={form.address || ''} onChange={f} placeholder="Full address" rows={2} />
              </div>

              <div className="form-group">
                <label className="form-label">Employee Type</label>
                <select className="form-select" name="employee_type" value={form.employee_type} onChange={f}>
                  {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
                            <div className="form-group">
                <label className="form-label">Monthly Hours Target</label>
                <input 
                  className="form-input" 
                  type="number" 
                  name="monthly_hours_target"
                  min={0} 
                  max={744}
                  value={form.monthly_hours_target || 160}
                  onChange={f}
                  placeholder="160"
                />
                <small style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4, display: 'block' }}>
                  Standard: 160 hours/month for full-time (40 hrs/week). Part-time: 80-120 hrs.
                </small>
              </div>

              <div className="form-group">
                <label style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  padding: '12px 16px',
                  background: form.earned_leave_enabled ? '#f0fdf4' : '#fef2f2',
                  border: `1px solid ${form.earned_leave_enabled ? '#bbf7d0' : '#fecaca'}`,
                  borderRadius: 10,
                  transition: 'all 0.2s ease'
                }}>
                  <input
                    type="checkbox"
                    checked={form.earned_leave_enabled}
                    onChange={e => setForm(p => ({ ...p, earned_leave_enabled: e.target.checked }))}
                    style={{ width: 18, height: 18, cursor: 'pointer', accentColor: 'var(--primary)' }}
                  />
                  <div>
                    <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>
                      Earned Leave Enabled
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {form.earned_leave_enabled
                        ? 'Employee will be eligible for earned leave after 1 year of service.'
                        : 'Employee will NOT receive earned leave benefits.'}
                    </span>
                  </div>
                </label>
              </div>

              {FLEXIBLE_TYPES.includes(form.employee_type) && (
                <div className="form-group">
                  <label className="form-label">Working Days *</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                    {WEEKDAYS.map(day => {
                      const active = (form.working_days || []).includes(day.value);
                      return (
                        <label
                          key={day.value}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '8px 14px',
                            border: `1px solid ${active ? 'var(--primary)' : 'var(--border-strong)'}`,
                            borderRadius: 8,
                            cursor: 'pointer',
                            background: active ? 'var(--primary)' : '#fff',
                            fontSize: 13,
                            fontWeight: 600,
                            color: active ? '#fff' : 'var(--text-secondary)',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleWorkingDay(day.value)}
                            style={{ display: 'none' }}
                          />
                          {day.label}
                        </label>
                      );
                    })}
                  </div>
                  {errors.working_days && <span className="error-text">{errors.working_days}</span>}
                </div>
              )}

              {form.employee_type === 'full_time' && (
                <div className="form-group">
                  <label className="form-label">Working Days</label>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(day => (
                      <span key={day} style={{
                        padding: '8px 14px',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        background: 'var(--bg-tertiary)',
                        fontSize: 13,
                        fontWeight: 500,
                        color: 'var(--text-secondary)'
                      }}>
                        {day}
                      </span>
                    ))}
                  </div>
                  <small style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4, display: 'block' }}>
                    Full-time employees work Monday–Friday
                  </small>
                </div>
              )}

              <div className="form-grid-3">
                <div className="form-group">
                  <label className="form-label">Joining Date</label>
                  <input
                    className={`form-input ${errors.joining_date ? 'error' : ''}`}
                    name="joining_date"
                    type="date"
                    value={form.joining_date || ''}
                    onChange={f}
                  />
                  {errors.joining_date && <span className="error-text">{errors.joining_date}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label">Contract Start</label>
                  <input
                    className={`form-input ${errors.contract_start_date ? 'error' : ''}`}
                    name="contract_start_date"
                    type="date"
                    value={form.contract_start_date || ''}
                    onChange={f}
                  />
                  {errors.contract_start_date && <span className="error-text">{errors.contract_start_date}</span>}
                </div>
                <div className="form-group">
                  <label className="form-label">Contract End</label>
                  <input
                    className={`form-input ${errors.contract_end_date ? 'error' : ''}`}
                    name="contract_end_date"
                    type="date"
                    value={form.contract_end_date || ''}
                    onChange={f}
                  />
                  {errors.contract_end_date && <span className="error-text">{errors.contract_end_date}</span>}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={close}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : modal === 'add' ? 'Create Employee' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {modal === 'delete' && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && close()}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3>Delete Employee</h3>
              <button className="btn btn-ghost btn-icon" onClick={close}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6 }}>
                Are you sure you want to delete <strong style={{ color: 'var(--text-primary)' }}>{selected?.full_name}</strong>?
                This will permanently remove all of their attendance and leave records.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={close}>Cancel</button>
              <button className="btn btn-danger" onClick={handleDelete} disabled={saving}>
                {saving ? 'Deleting…' : 'Delete Employee'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 767px) {
          .page-header {
            flex-direction: column !important;
            align-items: flex-start !important;
            gap: 12px !important;
          }
          .page-header .btn {
            width: 100%;
          }
          .filters {
            flex-direction: column !important;
          }
          .filters .form-input {
            min-width: unset !important;
            width: 100% !important;
          }
          .accordion-header {
            flex-wrap: wrap;
            gap: 8px;
          }
          .accordion-header-right {
            flex-wrap: wrap;
          }
          .employee-details-grid {
            grid-template-columns: 1fr !important;
          }
        }
        @media (max-width: 480px) {
          .form-grid-3 {
            grid-template-columns: 1fr !important;
          }
          .accordion-employee-meta {
            flex-direction: column !important;
            gap: 2px !important;
          }
          .meta-separator {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}