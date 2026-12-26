import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import { ensureUserProfile, subscribeUserProfile } from '../services/db';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const registeringRef = useRef(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return undefined;
    }

    let unsubProfile = null;
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(fbUser);
      try {
        // Avoid racing with registerWithEmail() which writes full registration fields first
        if (!registeringRef.current) {
          await ensureUserProfile(fbUser);
        }
        unsubProfile = subscribeUserProfile(fbUser.uid, (prof) => {
          setProfile(prof);
          if (prof || !registeringRef.current) {
            setLoading(false);
          }
        });
      } catch (err) {
        setAuthError(err.message || 'Failed to load profile.');
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  async function loginWithEmail(email, password) {
    setAuthError('');
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await ensureUserProfile(cred.user);
    return cred.user;
  }

  async function registerWithEmail({
    email,
    password,
    displayName,
    position,
    heightCm,
    weightKg,
    targetWeightKg,
    jerseyNumber,
    phone,
    age,
    dateOfBirth,
    gender,
    bloodGroup,
    registrationNo,
    facultyBatch,
    emergencyContact,
    experienceLevel,
    dominantSide,
  }) {
    setAuthError('');
    registeringRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        await updateProfile(cred.user, { displayName });
      }
      const createdProfile = await ensureUserProfile(
        cred.user,
        {
          displayName,
          position,
          heightCm,
          weightKg,
          targetWeightKg,
          jerseyNumber,
          phone,
          age,
          dateOfBirth,
          gender,
          bloodGroup,
          registrationNo,
          facultyBatch,
          emergencyContact,
          experienceLevel,
          dominantSide,
        },
        { overwriteRegistration: true }
      );
      setProfile(createdProfile);
      setLoading(false);
      return cred.user;
    } finally {
      registeringRef.current = false;
    }
  }

  async function updateAuthDisplayName(displayName) {
    if (!auth?.currentUser || !displayName) return;
    await updateProfile(auth.currentUser, { displayName: displayName.trim() });
  }

  async function changeUserPassword(currentPassword, newPassword) {
    const fbUser = auth?.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new Error('No signed-in account found.');
    }
    const hasPasswordProvider = fbUser.providerData.some((p) => p.providerId === 'password');
    if (hasPasswordProvider) {
      if (!currentPassword) {
        throw new Error('Please enter your current password.');
      }
      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);
    } else {
      // Account signed in with Google only: link an Email/Password credential so they can also sign in with password
      const credential = EmailAuthProvider.credential(fbUser.email, newPassword);
      await linkWithCredential(fbUser, credential);
    }
  }

  async function sendPasswordReset(emailAddress) {
    if (!auth) throw new Error('Firebase Auth is not configured.');
    const targetEmail = (emailAddress || auth.currentUser?.email || '').trim();
    if (!targetEmail) throw new Error('Enter your email address first.');
    await sendPasswordResetEmail(auth, targetEmail);
  }

  async function loginWithGoogle() {
    setAuthError('');
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserProfile(cred.user);
    return cred.user;
  }

  async function logout() {
    if (!auth) return;
    await signOut(auth);
  }

  const isStaff = profile?.role === 'admin' || profile?.role === 'coach';
  const isAdmin = profile?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authError,
        isStaff,
        isAdmin,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        updateAuthDisplayName,
        changeUserPassword,
        sendPasswordReset,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
