import { useState, FormEvent } from 'react';
import { supabase } from './lib/supabase';

export default function AuthGate() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!supabase) {
      setErrorMsg('Supabase is not configured. Check your environment variables.');
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (!data.session) {
          setInfoMsg('Check your email to confirm your coach account, then log in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 380, margin: '80px auto', padding: 24, fontFamily: 'sans-serif' }}>
      <h1 style={{ marginBottom: 6 }}>CoachPulse</h1>
      <p style={{ marginTop: 0, color: '#555' }}>
        {isSignUp ? 'Create your coach account' : 'Sign in to your coach account'}
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="coach@example.com"
            style={{ padding: 10, fontSize: 15 }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            style={{ padding: 10, fontSize: 15 }}
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          style={{ padding: 11, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}
        >
          {loading ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
        </button>
      </form>

      {errorMsg && (
        <p style={{ color: '#b91c1c', marginTop: 12, fontSize: 14 }}>{errorMsg}</p>
      )}
      {infoMsg && (
        <p style={{ color: '#065f46', marginTop: 12, fontSize: 14 }}>{infoMsg}</p>
      )}

      <button
        type="button"
        onClick={() => {
          setIsSignUp(!isSignUp);
          setErrorMsg(null);
          setInfoMsg(null);
        }}
        style={{
          marginTop: 16,
          background: 'none',
          border: 'none',
          padding: 0,
          textDecoration: 'underline',
          cursor: 'pointer',
          fontSize: 14,
        }}
      >
        {isSignUp ? 'Already have an account? Sign in' : 'Need a coach account? Sign up'}
      </button>
    </div>
  );
}