import React, { useEffect, useState } from 'react';
import {
  getSubAdminsApi,
  createSubAdminApi,
  updateSubAdminApi,
  deleteSubAdminApi,
} from '../services/api';
import toast from 'react-hot-toast';

/* ─── Injected styles ──────────────────────────────────────────────────────── */
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600&display=swap');

  .sa-root * { box-sizing: border-box; margin: 0; padding: 0; }

  .sa-root {
    font-family: 'DM Sans', sans-serif;
    padding: 32px 28px;
    min-height: 100vh;
  }

  /* ── Header ── */
  .sa-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 32px;
    flex-wrap: wrap;
  }
  .sa-header-left {}
  .sa-eyebrow {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--text-muted);
    margin-bottom: 6px;
  }
  .sa-title {
    font-family: 'Lora', Georgia, serif;
    font-size: clamp(24px, 3vw, 32px);
    font-weight: 500;
    color: var(--text-primary);
    line-height: 1.2;
    letter-spacing: -0.02em;
  }
  .sa-subtitle {
    font-size: 13.5px;
    color: var(--text-muted);
    margin-top: 5px;
    font-weight: 400;
  }

  /* ── Add button ── */
  .sa-btn-add {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--primary, #3b82f6);
    color: #fff;
    font-family: 'DM Sans', sans-serif;
    font-size: 13.5px;
    font-weight: 500;
    padding: 10px 20px;
    border-radius: 10px;
    border: none;
    cursor: pointer;
    white-space: nowrap;
    box-shadow: 0 2px 8px rgba(59,130,246,0.3);
    transition: opacity 0.15s, transform 0.15s, box-shadow 0.15s;
  }
  .sa-btn-add:hover { opacity: 0.88; transform: translateY(-1px); box-shadow: 0 4px 16px rgba(59,130,246,0.38); }
  .sa-btn-add svg { width: 15px; height: 15px; }

  /* ── Toolbar ── */
  .sa-toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
    flex-wrap: wrap;
  }
  .sa-search-wrap {
    position: relative;
    flex: 1;
    max-width: 360px;
    min-width: 180px;
  }
  .sa-search-wrap svg {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-muted);
    width: 15px;
    height: 15px;
    pointer-events: none;
  }
  .sa-search {
    width: 100%;
    padding: 9px 14px 9px 36px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg-secondary);
    color: var(--text-primary);
    font-family: 'DM Sans', sans-serif;
    font-size: 13.5px;
    outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .sa-search:focus { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.12); }
  .sa-count {
    font-size: 12.5px;
    color: var(--text-muted);
    padding: 6px 12px;
    background: var(--bg-tertiary);
    border-radius: 8px;
    border: 1px solid var(--border);
  }

  /* ── Cards grid (mobile) / Table (desktop) ── */
  .sa-table-card {
    border: 1px solid var(--border);
    border-radius: 14px;
    overflow: hidden;
    background: var(--bg-secondary);
  }
  .sa-table-scroll { overflow-x: auto; }
  .sa-table {
    width: 100%;
    border-collapse: collapse;
    min-width: 640px;
  }
  .sa-table thead tr {
    background: var(--bg-tertiary);
    border-bottom: 1px solid var(--border);
  }
  .sa-table th {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
    padding: 12px 18px;
    text-align: left;
    white-space: nowrap;
  }
  .sa-table td {
    padding: 14px 18px;
    vertical-align: middle;
    border-bottom: 1px solid var(--border);
  }
  .sa-table tbody tr:last-child td { border-bottom: none; }
  .sa-table tbody tr { transition: background 0.12s; }
  .sa-table tbody tr:hover { background: var(--bg-tertiary); }

  .sa-name {
    font-weight: 600;
    font-size: 14px;
    color: var(--text-primary);
  }
  .sa-email {
    font-size: 12.5px;
    color: var(--text-muted);
    margin-top: 2px;
  }
  .sa-avatar {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 14px;
    flex-shrink: 0;
    background: linear-gradient(135deg, #3b82f6 0%, #6366f1 100%);
    color: #fff;
  }
  .sa-name-cell { display: flex; align-items: center; gap: 12px; }

  /* ── Badges ── */
  .sa-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    font-weight: 500;
    padding: 3px 10px;
    border-radius: 99px;
  }
  .sa-badge-green {
    background: rgba(16,185,129,0.1);
    color: #059669;
    border: 1px solid rgba(16,185,129,0.25);
  }
  .sa-badge-red {
    background: rgba(239,68,68,0.1);
    color: #dc2626;
    border: 1px solid rgba(239,68,68,0.2);
  }
  .sa-badge-dot {
    width: 5px; height: 5px; border-radius: 50%; background: currentColor;
  }
  .sa-perm-pill {
    display: inline-flex;
    font-size: 11px;
    font-weight: 500;
    padding: 2px 9px;
    border-radius: 99px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border);
    color: var(--text-secondary);
  }
  .sa-perm-full {
    background: rgba(16,185,129,0.08);
    border-color: rgba(16,185,129,0.2);
    color: #059669;
  }
  .sa-perm-none { color: var(--text-muted); font-size: 12px; }

  /* ── Action buttons ── */
  .sa-actions { display: flex; gap: 6px; align-items: center; }
  .sa-btn-edit, .sa-btn-del {
    font-family: 'DM Sans', sans-serif;
    font-size: 12px;
    font-weight: 500;
    padding: 5px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    cursor: pointer;
    transition: all 0.13s;
  }
  .sa-btn-edit {
    background: var(--bg-tertiary);
    color: var(--text-secondary);
  }
  .sa-btn-edit:hover { border-color: #3b82f6; color: #3b82f6; background: rgba(59,130,246,0.06); }
  .sa-btn-del {
    background: transparent;
    color: var(--text-muted);
  }
  .sa-btn-del:hover { border-color: #ef4444; color: #ef4444; background: rgba(239,68,68,0.06); }

  /* ── Empty / Loading ── */
  .sa-empty {
    padding: 64px 32px;
    text-align: center;
  }
  .sa-empty-icon {
    width: 56px; height: 56px; border-radius: 16px;
    background: var(--bg-tertiary);
    border: 1px solid var(--border);
    margin: 0 auto 16px;
    display: flex; align-items: center; justify-content: center;
  }
  .sa-empty-icon svg { color: var(--text-muted); width: 24px; height: 24px; }
  .sa-empty h3 { font-size: 15px; font-weight: 600; color: var(--text-primary); margin-bottom: 6px; }
  .sa-empty p { font-size: 13px; color: var(--text-muted); }
  .sa-spinner {
    width: 28px; height: 28px; margin: 60px auto;
    border: 2px solid var(--border);
    border-top-color: #3b82f6;
    border-radius: 50%;
    animation: sa-spin 0.65s linear infinite;
  }
  @keyframes sa-spin { to { transform: rotate(360deg); } }

  /* ── Modal ── */
  .sa-overlay {
    position: fixed; inset: 0; z-index: 1000;
    background: rgba(0,0,0,0.45);
    backdrop-filter: blur(4px);
    display: flex; align-items: center; justify-content: center;
    padding: 16px;
    animation: sa-fade-in 0.18s ease;
  }
  @keyframes sa-fade-in { from { opacity: 0; } to { opacity: 1; } }

  .sa-modal {
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: 18px;
    width: 100%;
    max-width: 600px;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 24px 80px rgba(0,0,0,0.2);
    animation: sa-slide-up 0.2s cubic-bezier(.22,.8,.36,1);
    scrollbar-width: thin;
    scrollbar-color: var(--border) transparent;
  }
  @keyframes sa-slide-up {
    from { opacity: 0; transform: translateY(20px) scale(0.98); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }

  .sa-modal-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 22px 24px 18px;
    border-bottom: 1px solid var(--border);
    position: sticky; top: 0;
    background: var(--bg-secondary);
    z-index: 1;
  }
  .sa-modal-title {
    font-family: 'Lora', Georgia, serif;
    font-size: 19px;
    font-weight: 500;
    color: var(--text-primary);
    letter-spacing: -0.01em;
  }
  .sa-modal-close {
    width: 30px; height: 30px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg-tertiary);
    color: var(--text-muted);
    cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    font-size: 16px;
    transition: all 0.13s;
    line-height: 1;
  }
  .sa-modal-close:hover { color: var(--text-primary); border-color: var(--text-secondary); }

  .sa-modal-body { padding: 24px; display: flex; flex-direction: column; gap: 20px; }
  .sa-modal-footer {
    display: flex; justify-content: flex-end; gap: 10px;
    padding: 18px 24px;
    border-top: 1px solid var(--border);
    position: sticky; bottom: 0;
    background: var(--bg-secondary);
  }

  /* ── Section card inside modal ── */
  .sa-section {
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
  }
  .sa-section-header {
    padding: 12px 16px;
    background: var(--bg-tertiary);
    border-bottom: 1px solid var(--border);
    display: flex; align-items: center; gap: 8px;
  }
  .sa-section-title {
    font-size: 11px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.1em;
    color: var(--text-muted);
    flex: 1;
  }
  .sa-section-body { padding: 16px; display: flex; flex-direction: column; gap: 14px; }

  /* ── Form controls ── */
  .sa-label {
    display: block;
    font-size: 12px; font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--text-secondary);
    margin-bottom: 5px;
  }
  .sa-label-hint { font-weight: 400; color: var(--text-muted); margin-left: 4px; }
  .sa-input {
    width: 100%;
    padding: 9px 13px;
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--bg-primary, var(--bg-tertiary));
    color: var(--text-primary);
    font-family: 'DM Sans', sans-serif;
    font-size: 13.5px;
    outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .sa-input:focus { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
  .sa-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  @media (max-width: 480px) { .sa-grid-2 { grid-template-columns: 1fr; } }

  /* ── Toggle switch for active ── */
  .sa-toggle-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 13px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: var(--bg-tertiary);
    cursor: pointer;
    gap: 12px;
  }
  .sa-toggle-label { font-size: 13px; font-weight: 500; color: var(--text-primary); }
  .sa-toggle-desc { font-size: 11.5px; color: var(--text-muted); }
  .sa-switch {
    position: relative; width: 38px; height: 22px; flex-shrink: 0;
  }
  .sa-switch input { opacity: 0; width: 0; height: 0; }
  .sa-switch-track {
    position: absolute; inset: 0;
    background: var(--border);
    border-radius: 99px;
    transition: background 0.2s;
  }
  .sa-switch input:checked + .sa-switch-track { background: #10b981; }
  .sa-switch-thumb {
    position: absolute;
    top: 3px; left: 3px;
    width: 16px; height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.2s cubic-bezier(.22,.8,.36,1);
    box-shadow: 0 1px 4px rgba(0,0,0,0.2);
    pointer-events: none;
  }
  .sa-switch input:checked ~ .sa-switch-thumb { transform: translateX(16px); }

  /* ── Permission groups ── */
  .sa-perm-group {
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
    transition: box-shadow 0.15s;
  }
  .sa-perm-group:hover { box-shadow: 0 2px 12px rgba(0,0,0,0.06); }
  .sa-perm-group-header {
    display: flex; align-items: center; gap: 10px;
    padding: 11px 14px;
    background: var(--bg-tertiary);
    border-bottom: 1px solid var(--border);
  }
  .sa-perm-group-icon {
    width: 28px; height: 28px; border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
    font-size: 14px; flex-shrink: 0;
  }
  .sa-perm-group-name { font-size: 13px; font-weight: 600; color: var(--text-primary); flex: 1; }
  .sa-perm-group-count { font-size: 11px; color: var(--text-muted); }
  .sa-perm-sel-btn {
    font-family: 'DM Sans', sans-serif;
    font-size: 11px; font-weight: 600;
    padding: 3px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.13s;
  }
  .sa-perm-rows { padding: 4px 0; }
  .sa-perm-row {
    display: flex; align-items: center; gap: 12px;
    padding: 9px 14px;
    cursor: pointer;
    transition: background 0.1s;
    user-select: none;
  }
  .sa-perm-row:hover { background: var(--bg-tertiary); }
  .sa-custom-check {
    width: 17px; height: 17px; border-radius: 5px;
    border: 2px solid var(--border);
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
    transition: all 0.15s;
    background: var(--bg-secondary);
  }
  .sa-custom-check.checked {
    border-color: transparent;
  }
  .sa-custom-check svg { width: 10px; height: 10px; color: #fff; }
  .sa-perm-text { font-size: 13px; font-weight: 500; color: var(--text-primary); }
  .sa-perm-desc { font-size: 11.5px; color: var(--text-muted); margin-top: 1px; }

  /* ── Footer buttons ── */
  .sa-btn-cancel {
    font-family: 'DM Sans', sans-serif;
    font-size: 13.5px; font-weight: 500;
    padding: 9px 18px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg-tertiary);
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.13s;
  }
  .sa-btn-cancel:hover { border-color: var(--text-secondary); color: var(--text-primary); }
  .sa-btn-save {
    font-family: 'DM Sans', sans-serif;
    font-size: 13.5px; font-weight: 500;
    padding: 9px 22px;
    border-radius: 10px;
    border: none;
    background: #3b82f6;
    color: #fff;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(59,130,246,0.3);
    transition: all 0.13s;
  }
  .sa-btn-save:hover:not(:disabled) { opacity: 0.88; transform: translateY(-1px); }
  .sa-btn-save:disabled { opacity: 0.55; cursor: not-allowed; }

  /* ── Responsive: mobile card view for table ── */
  @media (max-width: 600px) {
    .sa-root { padding: 20px 16px; }
    .sa-table-hidden { display: none !important; }
    .sa-card-list { display: flex !important; flex-direction: column; gap: 10px; }
  }
  @media (min-width: 601px) {
    .sa-card-list { display: none !important; }
  }
  .sa-card-list { display: none; }
  .sa-mobile-card {
    border: 1px solid var(--border);
    border-radius: 13px;
    background: var(--bg-secondary);
    padding: 16px;
    display: flex; flex-direction: column; gap: 12px;
  }
  .sa-mobile-card-top { display: flex; align-items: center; gap: 12px; }
  .sa-mobile-card-info { flex: 1; min-width: 0; }
  .sa-mobile-card-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .sa-mobile-card-actions { display: flex; gap: 8px; }
`;

/* ─── Permission definitions ─────────────────────────────────────────────── */
const PERM_GROUPS = [
  {
    label: 'Attendance Portal',
    icon: '👥',
    color: '#3b82f6',
    bg: 'rgba(59,130,246,0.12)',
    perms: [
      { key: 'perm_employees_view',   label: 'View Employees',   desc: 'Access the Employees page' },
      { key: 'perm_employees_add',    label: 'Add Employees',    desc: 'Create new employee records' },
      { key: 'perm_employees_edit',   label: 'Edit Employees',   desc: 'Update employee details' },
      { key: 'perm_employees_delete', label: 'Delete Employees', desc: 'Permanently remove employees' },
    ],
  },
  {
    label: 'Attendance',
    icon: '📅',
    color: '#10b981',
    bg: 'rgba(16,185,129,0.12)',
    perms: [
      { key: 'perm_attendance_view', label: 'View Attendance', desc: 'Access the Attendance page' },
      { key: 'perm_attendance_mark', label: 'Mark Attendance', desc: 'Mark / edit attendance records' },
    ],
  },
  {
    label: 'Leave Management',
    icon: '🏖️',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.12)',
    perms: [
      { key: 'perm_leaves_view',         label: 'View Leaves',         desc: 'Access the Leaves page' },
      { key: 'perm_leaves_apply',        label: 'Apply Leave',         desc: 'Submit leave on behalf of employees' },
      { key: 'perm_leaves_approve',      label: 'Approve / Reject',    desc: 'Process pending leave requests' },
      { key: 'perm_leaves_balance_edit', label: 'Edit Leave Balances', desc: 'Manually adjust leave quotas' },
      { key: 'perm_leaves_templates',    label: 'Manage Templates',    desc: 'Create / edit leave templates' },
      { key: 'perm_leaves_carry_forward',label: 'Year-End Carry Forward', desc: 'Run year-end carry-forward process' },
    ],
  },
  // ADD THIS NEW GROUP ▼
  {
    label: 'Company Settings',
    icon: '⚙️',
    color: '#8b5cf6',
    bg: 'rgba(139,92,246,0.12)',
    perms: [
      { key: 'perm_settings_manage', label: 'Manage Settings', desc: 'Configure office hours, late threshold, auto checkout' },
    ],
  },
];

const ALL_PERM_KEYS = PERM_GROUPS.flatMap(g => g.perms.map(p => p.key));
const emptyForm = () => ({
  full_name: '', email: '', password: '', is_active: true,
  ...Object.fromEntries(ALL_PERM_KEYS.map(k => [k, false])),
});

/* ─── Helpers ────────────────────────────────────────────────────────────── */
function initials(name = '') {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}

function PermSummary({ subAdmin, total, count }) {
  if (count === 0) return <span className="sa-perm-none">No permissions</span>;
  if (count === total) return <span className="sa-badge sa-perm-pill sa-perm-full">Full access</span>;
  const areas = PERM_GROUPS.filter(g => g.perms.some(p => subAdmin[p.key])).map(g => g.label);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {areas.map((a, idx) => <span key={`${a}-${idx}`} className="sa-perm-pill">{a.split(' ')[0]}</span>)}
    </div>
  );
}

function CustomCheckbox({ checked, color }) {
  return (
    <div className={`sa-custom-check ${checked ? 'checked' : ''}`}
      style={checked ? { background: color } : {}}>
      {checked && (
        <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1.5,5 4,7.5 8.5,2.5" />
        </svg>
      )}
    </div>
  );
}

/* ─── Main component ─────────────────────────────────────────────────────── */
export default function SubAdminsPage() {
  const [subAdmins, setSubAdmins] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [modal,     setModal]     = useState(null);
  const [editId,    setEditId]    = useState(null);
  const [form,      setForm]      = useState(emptyForm());
  const [saving,    setSaving]    = useState(false);
  const [search,    setSearch]    = useState('');

  const load = () => {
    setLoading(true);
    getSubAdminsApi()
      .then(r => setSubAdmins(r.data.data || []))
      .catch(() => toast.error('Failed to load sub-admins'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(emptyForm()); setEditId(null); setModal('create'); };
  const openEdit   = (sa) => {
    setForm({ full_name: sa.full_name, email: sa.email, password: '', is_active: !!sa.is_active,
      ...Object.fromEntries(ALL_PERM_KEYS.map(k => [k, !!sa[k]])) });
    setEditId(sa.id);
    setModal('edit');
  };
  const closeModal = () => { setModal(null); setEditId(null); };

  const handleSave = async () => {
    if (!form.full_name.trim()) { toast.error('Full name is required'); return; }
    if (!form.email.trim())     { toast.error('Email is required'); return; }
    if (modal === 'create' && !form.password) { toast.error('Password is required'); return; }
    setSaving(true);
    try {
      const payload = { ...form, ...Object.fromEntries(ALL_PERM_KEYS.map(k => [k, form[k] ? 1 : 0])) };
      if (modal === 'create') { await createSubAdminApi(payload); toast.success('Sub-admin created'); }
      else { if (!payload.password) delete payload.password; await updateSubAdminApi(editId, payload); toast.success('Sub-admin updated'); }
      closeModal(); load();
    } catch (err) { toast.error(err.response?.data?.message || 'Error saving sub-admin'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try { await deleteSubAdminApi(id); toast.success('Sub-admin deleted'); load(); }
    catch { toast.error('Error deleting sub-admin'); }
  };

  const togglePerm  = (key) => setForm(f => ({ ...f, [key]: !f[key] }));
  const toggleGroup = (group) => {
    const keys = group.perms.map(p => p.key);
    const allOn = keys.every(k => form[k]);
    setForm(f => ({ ...f, ...Object.fromEntries(keys.map(k => [k, !allOn])) }));
  };

  const filtered   = subAdmins.filter(sa =>
    sa.full_name.toLowerCase().includes(search.toLowerCase()) ||
    sa.email.toLowerCase().includes(search.toLowerCase())
  );
  const permCount  = (sa) => ALL_PERM_KEYS.filter(k => sa[k]).length;

  return (
    <div className="sa-root">
      <style>{STYLES}</style>

      {/* ── Header ── */}
      <div className="sa-header">
        <div className="sa-header-left">
          <div className="sa-eyebrow">Access Control</div>
          <h1 className="sa-title">Sub-Admins</h1>
          <p className="sa-subtitle">Manage restricted admin accounts and their permissions</p>
        </div>
        <button className="sa-btn-add" onClick={openCreate}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="8" y1="2" x2="8" y2="14"/><line x1="2" y1="8" x2="14" y2="8"/>
          </svg>
          Add Sub-Admin
        </button>
      </div>

      {/* ── Toolbar ── */}
      <div className="sa-toolbar">
        <div className="sa-search-wrap">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="6.5" cy="6.5" r="4.5"/><line x1="10" y1="10" x2="14" y2="14"/>
          </svg>
          <input className="sa-search" placeholder="Search by name or email…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {!loading && (
          <div className="sa-count">
            {filtered.length} {filtered.length === 1 ? 'account' : 'accounts'}
          </div>
        )}
      </div>

      {/* ── Content ── */}
      {loading ? (
        <div className="sa-spinner" />
      ) : filtered.length === 0 ? (
        <div className="sa-table-card">
          <div className="sa-empty">
            <div className="sa-empty-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/><line x1="23" y1="11" x2="17" y2="11"/>
              </svg>
            </div>
            <h3>{search ? 'No results found' : 'No sub-admins yet'}</h3>
            <p>{search ? 'Try adjusting your search.' : 'Create your first sub-admin account above.'}</p>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="sa-table-card sa-table-hidden" style={{ display: 'block' }}>
            <div className="sa-table-scroll">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Status</th>
                    <th>Permissions</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(sa => (
                    <tr key={sa.id}>
                      <td>
                        <div className="sa-name-cell">
                          <div className="sa-avatar">{initials(sa.full_name)}</div>
                          <div>
                            <div className="sa-name">{sa.full_name}</div>
                            <div className="sa-email">{sa.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`sa-badge ${sa.is_active ? 'sa-badge-green' : 'sa-badge-red'}`}>
                          <span className="sa-badge-dot" />
                          {sa.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td><PermSummary subAdmin={sa} total={ALL_PERM_KEYS.length} count={permCount(sa)} /></td>
                      <td style={{ fontSize: 13, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {sa.created_at ? new Date(sa.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                      </td>
                      <td>
                        <div className="sa-actions">
                          <button className="sa-btn-edit" onClick={() => openEdit(sa)}>Edit</button>
                          <button className="sa-btn-del" onClick={() => handleDelete(sa.id, sa.full_name)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="sa-card-list">
            {filtered.map(sa => (
              <div key={sa.id} className="sa-mobile-card">
                <div className="sa-mobile-card-top">
                  <div className="sa-avatar">{initials(sa.full_name)}</div>
                  <div className="sa-mobile-card-info">
                    <div className="sa-name">{sa.full_name}</div>
                    <div className="sa-email">{sa.email}</div>
                  </div>
                  <span className={`sa-badge ${sa.is_active ? 'sa-badge-green' : 'sa-badge-red'}`}>
                    <span className="sa-badge-dot" />
                    {sa.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div><PermSummary subAdmin={sa} total={ALL_PERM_KEYS.length} count={permCount(sa)} /></div>
                <div className="sa-mobile-card-row">
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {sa.created_at ? new Date(sa.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                  </span>
                  <div className="sa-mobile-card-actions">
                    <button className="sa-btn-edit" onClick={() => openEdit(sa)}>Edit</button>
                    <button className="sa-btn-del" onClick={() => handleDelete(sa.id, sa.full_name)}>Delete</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ── Modal ── */}
      {modal && (
        <div className="sa-overlay" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div className="sa-modal">
            <div className="sa-modal-header">
              <h2 className="sa-modal-title">
                {modal === 'create' ? 'Add Sub-Admin' : 'Edit Sub-Admin'}
              </h2>
              <button className="sa-modal-close" onClick={closeModal}>×</button>
            </div>

            <div className="sa-modal-body">
              {/* Account Details */}
              <div className="sa-section">
                <div className="sa-section-header">
                  <span style={{ fontSize: 15 }}>🔐</span>
                  <span className="sa-section-title">Account Details</span>
                </div>
                <div className="sa-section-body">
                  <div>
                    <label className="sa-label">Full Name <span style={{ color: '#ef4444' }}>*</span></label>
                    <input className="sa-input" placeholder="Jane Smith"
                      value={form.full_name}
                      onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
                  </div>
                  <div className="sa-grid-2">
                    <div>
                      <label className="sa-label">Email <span style={{ color: '#ef4444' }}>*</span></label>
                      <input className="sa-input" type="email" placeholder="jane@company.com"
                        value={form.email}
                        onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                    </div>
                    <div>
                      <label className="sa-label">
                        Password
                        {modal === 'create' && <span style={{ color: '#ef4444' }}> *</span>}
                        {modal === 'edit' && <span className="sa-label-hint">(leave blank to keep)</span>}
                      </label>
                      <input className="sa-input" type="password"
                        placeholder={modal === 'edit' ? '••••••••' : 'Min 8 characters'}
                        value={form.password}
                        onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                    </div>
                  </div>
                  {modal === 'edit' && (
                    <label className="sa-toggle-row" style={{ cursor: 'pointer' }}>
                      <div>
                        <div className="sa-toggle-label">Account Active</div>
                        <div className="sa-toggle-desc">Allow this sub-admin to log in</div>
                      </div>
                      <div className="sa-switch">
                        <input type="checkbox" checked={!!form.is_active}
                          onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} />
                        <div className="sa-switch-track" />
                        <div className="sa-switch-thumb" />
                      </div>
                    </label>
                  )}
                </div>
              </div>

              {/* Permissions */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
                    Permissions
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {ALL_PERM_KEYS.filter(k => form[k]).length} / {ALL_PERM_KEYS.length} enabled
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {PERM_GROUPS.map(group => {
                    const keys = group.perms.map(p => p.key);
                    const allOn = keys.every(k => form[k]);
                    const someOn = keys.some(k => form[k]);
                    const onCount = keys.filter(k => form[k]).length;
                    return (
                      <div key={group.label} className="sa-perm-group">
                        <div className="sa-perm-group-header">
                          <div className="sa-perm-group-icon" style={{ background: group.bg }}>
                            {group.icon}
                          </div>
                          <span className="sa-perm-group-name">{group.label}</span>
                          {someOn && !allOn && (
                            <span className="sa-perm-group-count">{onCount}/{keys.length}</span>
                          )}
                          <button type="button" className="sa-perm-sel-btn" onClick={() => toggleGroup(group)}
                            style={{
                              border: `1px solid ${allOn ? group.color : 'var(--border)'}`,
                              background: allOn ? group.color : 'transparent',
                              color: allOn ? '#fff' : 'var(--text-secondary)',
                            }}>
                            {allOn ? 'Deselect All' : 'Select All'}
                          </button>
                        </div>
                        <div className="sa-perm-rows">
                          {group.perms.map(perm => (
                            <div key={perm.key} className="sa-perm-row" onClick={() => togglePerm(perm.key)}>
                              <CustomCheckbox checked={!!form[perm.key]} color={group.color} />
                              <div>
                                <div className="sa-perm-text">{perm.label}</div>
                                <div className="sa-perm-desc">{perm.desc}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="sa-modal-footer">
              <button className="sa-btn-cancel" onClick={closeModal}>Cancel</button>
              <button className="sa-btn-save" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : modal === 'create' ? 'Create Sub-Admin' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}