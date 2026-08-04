import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import logo from '../assets/collsol cube high res.png';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const [form, setForm]       = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const handleSubmit = async e => {
    e.preventDefault();
    setError('');
    if (!form.email || !form.password) { setError('Please fill in all fields'); return; }
    setLoading(true);
    try {
      const user = await login(form.email, form.password);
      toast.success(`Welcome back!`);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

 // Replace the existing return statement's style block and add responsive classes
return (
  <div className="login-shell" style={{
    minHeight: '100vh',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    background: '#fff'
  }}>
    {/* Left brand panel */}
    <div className="login-brand" style={{
      background: '#0a0a0a',
      color: '#fff',
      padding: '48px 56px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      position: 'relative',
      overflow: 'hidden'
    }}>
      <div style={{
        position: 'absolute', top: -120, right: -120,
        width: 360, height: 360, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(221,19,19,0.35) 0%, transparent 70%)'
      }} />
      
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
        <img 
          src={logo} 
          alt="Collectum Solutions" 
          style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            objectFit: 'cover'
          }}
        />
        <span className="login-brand-name" style={{ 
          fontFamily: 'Syne', 
          fontWeight: 700, 
          fontSize: 18, 
          letterSpacing: '-0.01em' 
        }}>
          <span style={{ color: 'white' }}>Collectum</span>{' '}
          <span style={{ color: '#dd1313' }}>Solutions</span>
        </span>
      </div>

      <div className="login-brand-text" style={{ position: 'relative', maxWidth: 420 }}>
        <h2 style={{ fontFamily: 'Syne', fontSize: 38, fontWeight: 700, lineHeight: 1.15, color: '#fff' }}>
          Manage attendance and leave with quiet precision.
        </h2>
        <p style={{ marginTop: 16, fontSize: 15, color: 'rgba(255,255,255,0.65)', lineHeight: 1.6 }}>
          A focused workspace for HR teams and employees. No clutter. No friction.
        </p>
      </div>

      <div className="login-brand-footer" style={{ position: 'relative', fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>
        © {new Date().getFullYear()} Collectum Solutions
      </div>
    </div>

    {/* Right form panel */}
    <div className="login-form-panel" style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '48px 24px'
    }}>
      <div className="login-form-container" style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ marginBottom: 36 }}>
          <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>Sign in</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
            Welcome back. Enter your details to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{
              padding: '10px 14px',
              background: 'var(--red-dim)',
              border: '1px solid #fde2e2',
              borderRadius: 'var(--radius)',
              fontSize: 13,
              color: 'var(--red)'
            }}>{error}</div>
          )}

          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input
              className="form-input"
              type="email"
              placeholder="admin@company.com"
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              autoFocus
            />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              className="form-input"
              type="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            />
          </div>

          <button className="btn btn-primary login-submit-btn" type="submit" disabled={loading}
            style={{ width: '100%', padding: '13px', fontSize: 15, marginTop: 8 }}>
            {loading ? <><span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Signing in…</> : 'Sign In'}
          </button>
        </form>

        <p className="login-footer-text" style={{ marginTop: 28, fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
          Employee Attendance & Leave Management System
        </p>
      </div>
    </div>

    <style>{`
      @media (max-width: 900px) {
        .login-shell { grid-template-columns: 1fr !important; }
        .login-brand { display: none !important; }
        .login-form-panel { padding: 32px 20px !important; }
      }
      
      @media (max-width: 480px) {
        .login-form-panel { padding: 24px 16px !important; }
        .login-form-container h1 { font-size: 24px !important; }
        .login-submit-btn { font-size: 14px !important; }
        .login-footer-text { margin-top: 20px !important; }
      }
      
      @media (max-height: 600px) {
        .login-form-panel { align-items: flex-start !important; padding-top: 32px !important; }
        .login-brand { padding: 32px 40px !important; }
        .login-brand-text h2 { font-size: 28px !important; }
      }
    `}</style>
  </div>
);
}