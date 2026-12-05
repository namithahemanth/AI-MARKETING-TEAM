/**
 * AuthContext
 *
 * Provides sign-in, sign-up, and sign-out to the entire app.
 *
 * IMPORTANT — TRANSPARENCY:
 * This implementation stores a hashed password and user record in localStorage.
 * It provides UI isolation between users on the same browser but is NOT a
 * production-grade authentication system. It does not use:
 *   - A real auth server (e.g. Auth0, Supabase, Firebase Auth)
 *   - Secure HTTP-only cookies or JWTs
 *   - Server-side session validation
 *
 * To upgrade to a real provider, replace the signIn / signUp / signOut
 * implementations below and keep the context shape identical.
 */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext(null);

// Minimal non-cryptographic hash — NOT secure, just prevents plaintext storage.
// Replace with bcrypt on a real backend.
async function weakHash(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const USERS_KEY = 'muse_users_v1';
const SESSION_KEY = 'muse_session_v1';

function loadUsers() {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || '{}'); }
  catch { return {}; }
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function loadSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
  catch { return null; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadSession());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Clear error on new interactions
  const clearError = useCallback(() => setError(null), []);

  const signUp = useCallback(async ({ name, email, password }) => {
    setLoading(true);
    setError(null);
    try {
      const users = loadUsers();
      const id = email.toLowerCase().trim();
      if (users[id]) {
        setError('An account with this email already exists.');
        return false;
      }
      const hash = await weakHash(password);
      const newUser = {
        id,
        name: name.trim(),
        email: id,
        createdAt: new Date().toISOString(),
        onboardingComplete: false,
      };
      users[id] = { ...newUser, hash };
      saveUsers(users);
      const session = { id, name: newUser.name, email: id, onboardingComplete: false };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setUser(session);
      return true;
    } catch (e) {
      setError('Sign-up failed. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const signIn = useCallback(async ({ email, password }) => {
    setLoading(true);
    setError(null);
    try {
      const users = loadUsers();
      const id = email.toLowerCase().trim();
      const record = users[id];
      if (!record) {
        setError('No account found with this email address.');
        return false;
      }
      const hash = await weakHash(password);
      if (hash !== record.hash) {
        setError('Incorrect password.');
        return false;
      }
      const session = {
        id: record.id,
        name: record.name,
        email: record.email,
        onboardingComplete: record.onboardingComplete ?? false,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setUser(session);
      return true;
    } catch (e) {
      setError('Sign-in failed. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
    setError(null);
  }, []);

  // Allow other parts of the app to mark onboarding complete
  const markOnboardingComplete = useCallback(() => {
    setUser(prev => {
      if (!prev) return prev;
      const updated = { ...prev, onboardingComplete: true };
      localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
      // Also persist to user record
      const users = loadUsers();
      if (users[prev.id]) {
        users[prev.id].onboardingComplete = true;
        saveUsers(users);
      }
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, error, clearError, signIn, signUp, signOut, markOnboardingComplete }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
