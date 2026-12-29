import React, { useState } from 'react';
import { X, ShieldCheck, ArrowRight } from 'lucide-react';
import { signInWithGooglePopup } from '../lib/firebase.ts';
import {
  createGuestProfile,
  loginLocalAccount,
  registerLocalAccount,
  saveSession,
} from '../lib/storage.ts';
import type { UserProfile } from '../types.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (profile: UserProfile) => void;
}

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const profile =
        mode === 'register'
          ? await registerLocalAccount({ name, email, password })
          : await loginLocalAccount({ email, password });
      onAuthenticated(profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setError('');
    setBusy(true);
    try {
      const cred = await signInWithGooglePopup();
      const user = cred.user;
      const profile: UserProfile = {
        id: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Patient',
        email: user.email || '',
        authProvider: 'google',
        preferredLanguage: 'en',
        seniorMode: false,
        photoURL: user.photoURL ?? undefined,
      };
      saveSession(profile);
      onAuthenticated(profile);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in could not be completed. You can also continue with a local account or guest access.'
      );
    } finally {
      setBusy(false);
    }
  }

  function handleGuest() {
    const profile = createGuestProfile();
    onAuthenticated(profile);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12261D]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-[#DCE7E0] rounded-xl p-6 sm:p-8 shadow-xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-2 text-[#4D6659] hover:text-[#12261D] rounded-lg hover:bg-[#EFF5F1] transition-colors"
          aria-label="Close sign in dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 id="auth-modal-title" className="text-2xl font-bold text-[#12261D] tracking-tight">
          {mode === 'login' ? 'Sign in to MediExplain AI' : 'Create your private account'}
        </h2>
        <p className="mt-1.5 text-sm text-[#4D6659]">
          Your reports stay stored privately in this browser session so you can review trends anytime.
        </p>

        {/* Segmented mode switch */}
        <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-[#EFF5F1] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-[#12261D] shadow-sm'
                : 'text-[#4D6659] hover:text-[#12261D]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white text-[#12261D] shadow-sm'
                : 'text-[#4D6659] hover:text-[#12261D]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-[#12261D] mb-1">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Kulkarni"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE7E0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F6E48]/30 focus:border-[#0F6E48]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-[#12261D] mb-1">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE7E0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F6E48]/30 focus:border-[#0F6E48]"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-[#12261D] mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DCE7E0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F6E48]/30 focus:border-[#0F6E48]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEE2E2] text-[#B91C1C] text-sm" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F6E48] hover:bg-[#0B5537] rounded-lg transition-colors disabled:opacity-60"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-[#4D6659]">
          <div className="flex-1 h-px bg-[#DCE7E0]" />
          <span>or</span>
          <div className="flex-1 h-px bg-[#DCE7E0]" />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-4 text-sm font-medium text-[#12261D] bg-white border border-[#DCE7E0] hover:bg-[#EFF5F1] rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleGuest}
            className="w-full py-2.5 px-4 text-sm font-medium text-[#0F6E48] bg-[#E6F4EC] hover:bg-[#D1EFE0] rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <span>Explore as Guest with Sample Reports</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-5 flex items-start gap-2 text-xs text-[#4D6659] leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#0F6E48] shrink-0 mt-0.5" />
          <span>
            Educational tool only. Uploaded files are processed securely for extraction and never sold or used for diagnosis.
          </span>
        </p>
      </div>
    </div>
  );
}
