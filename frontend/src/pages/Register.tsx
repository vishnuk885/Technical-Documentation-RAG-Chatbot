import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, LoaderCircle, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthLayout } from '../components/auth/AuthLayout';
import { PasswordInput } from '../components/auth/PasswordInput';

export const Register: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password.trim()) {
      setError('Please provide both username and password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 4) {
      setError('Password should be at least 4 characters long.');
      return;
    }

    try {
      setSubmitting(true);
      await register(username.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Registration failed. The username may already be taken.');
    } finally {
      setSubmitting(false);
    }
  };

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 4) score++;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }, [password]);

  return (
    <AuthLayout>
      <div className="auth-form-card register-card">
        <div className="auth-form-heading">
          <span className="auth-overline">Start your workspace</span>
          <h2>Create account</h2>
          <p>Turn your technical documentation into answers.</p>
        </div>

        {error && (
          <div className="auth-alert" role="alert" aria-live="polite">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="register-username">Username</label>
            <div className="input-shell">
              <UserRound className="input-icon" size={18} />
              <input
                id="register-username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Choose a username"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <PasswordInput
            id="register-password"
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="Create a password"
            autoComplete="new-password"
          />

          {password && (
            <div className="password-strength" aria-label={`Password strength ${strength} of 4`}>
              <div className="strength-bars">
                {[1, 2, 3, 4].map((level) => (
                  <span key={level} className={level <= strength ? `strength-${strength}` : ''} />
                ))}
              </div>
              <span>{strength < 2 ? 'Weak' : strength < 4 ? 'Good' : 'Strong'} password</span>
            </div>
          )}

          <PasswordInput
            id="register-confirm"
            label="Confirm password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Repeat your password"
            autoComplete="new-password"
          />

          <button type="submit" className="auth-submit" disabled={submitting}>
            {submitting ? (
              <>
                <LoaderCircle className="spinner" size={18} />
                Creating account
              </>
            ) : (
              <>
                Create account
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </AuthLayout>
  );
};
