import { useEffect, useRef, useState } from 'react';
import { clearSession, getReturnToPath, hasActiveStoredSession, loginWithPin, storeSession } from '../services/auth';
import './Login.css';

function Login() {
  const inputRef = useRef(null);
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pinCells, setPinCells] = useState(['', '', '', '', '', '']);

  useEffect(() => {
    if (hasActiveStoredSession()) {
      window.location.replace('/');
      return;
    }

    inputRef.current?.focus();
  }, []);

  function handleSubmit() {
    if (loading || pin.length !== 6) {
      return;
    }

    setLoading(true);
    setError('');

    loginWithPin(pin)
      .then((session) => {
        storeSession(session);
        window.location.assign(getReturnToPath());
      })
      .catch((loginError) => {
        clearSession();
        setPin('');
        setPinCells(['', '', '', '', '', '']);
        setError(loginError.message || 'Login failed');
        inputRef.current?.focus();
      })
      .finally(() => {
        setLoading(false);
      });
  }

  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <p className="login-kicker">
          <span className="login-kicker-dot" />
          Secure access
        </p>

        <h1 id="login-title" className="login-title">
          تسجيل الدخول برمز PIN
        </h1>
        <p className="login-subtitle">أدخل الرقم السري المكون من 6 أرقام للوصول إلى لوحة التحكم.</p>

        <input
          ref={inputRef}
          className="login-hidden-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="PIN code"
          value={pin}
          onChange={(event) => {
            const nextValue = event.target.value.replace(/\D/g, '').slice(0, 6);
            setPin(nextValue);
            setPinCells(nextValue.split('').concat(['', '', '', '', '', '']).slice(0, 6));
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleSubmit();
            }
          }}
        />

        <div className="login-pin-display" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={`login-pin-cell ${pin[index] ? 'is-filled' : ''}`}>
              {pinCells[index] ? '•' : ''}
            </div>
          ))}
        </div>

        <p className="login-error" role="status" aria-live="polite">
          {error}
        </p>

        <button
          type="button"
          className="login-submit"
          onClick={handleSubmit}
          disabled={loading || pin.length !== 6}
        >
          {loading ? 'جاري التحقق...' : 'دخول'}
        </button>

        <p className="login-footer">يتم حفظ الجلسة محليًا وتنتهي تلقائيًا بعد 30 دقيقة.</p>

        {loading ? <div className="login-loading">Verifying PIN...</div> : null}
      </section>
    </main>
  );
}

export default Login;
