import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Calendar,
  Flame,
  Home,
  KeyRound,
  LogOut,
  QrCode,
  Settings,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TEAM_NAME } from '../firebase';

export default function Layout() {
  const { profile, isStaff, logout } = useAuth();

  const initials = (profile?.displayName || 'KP')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { to: '/', label: 'Dashboard', short: 'Home', icon: Home },
    { to: '/scan', label: 'QR Check-In & Gym', short: 'Scan QR', icon: QrCode, highlight: true },
    { to: '/schedule', label: 'Practice & Matches', short: 'Schedule', icon: Calendar },
    { to: '/profile', label: 'Profile, BMI & Growth', short: 'Profile', icon: User },
    { to: '/profile/edit', label: 'Edit Profile & Password', short: 'Account', icon: KeyRound, sidebarOnly: true },
    { to: '/coach', label: 'AI Coach (Gemini)', short: 'AI Coach', icon: Sparkles },
    ...(isStaff ? [{ to: '/admin', label: 'Coach / Admin Hub', short: 'Admin', icon: Shield }] : []),
  ];

  const mobileNavItems = navItems.filter((item) => !item.sidebarOnly);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Flame size={21} />
          </div>
          <div>
            <div className="brand-title">{TEAM_NAME}</div>
            <div className="brand-sub">Attendance & Performance</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/' || item.to === '/profile'}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <Link to="/profile/edit" className="user-chip" title="Open Edit Profile & Change Password">
            <div className="avatar">{initials}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {profile?.displayName || 'Player'}
                {profile?.jerseyNumber ? ` #${profile.jerseyNumber}` : ''}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {profile?.position || 'All-Rounder'}
                {profile?.bmi ? ` · BMI ${profile.bmi}` : ''}
                {profile?.registrationNo ? ` · ${profile.registrationNo}` : ''}
              </div>
              <div style={{ fontSize: 10.5, color: '#fb923c', marginTop: 2 }}>
                Edit Profile &amp; Password →
              </div>
            </div>
            <Settings size={15} color="#fb923c" />
          </Link>
          <button type="button" className="btn btn-secondary btn-sm btn-full" onClick={logout}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark" style={{ width: 32, height: 32, borderRadius: 9 }}>
              <Flame size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14.5, lineHeight: 1.1 }}>{TEAM_NAME}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {profile?.displayName} · {profile?.position || 'Player'}
              </div>
            </div>
          </div>
          <div className="row-actions" style={{ gap: 4 }}>
            <Link to="/profile/edit" className="btn btn-ghost btn-sm" aria-label="Edit profile and password">
              <Settings size={16} />
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout} aria-label="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </header>

        <main className="page-container">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile Navigation">
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `bottom-nav-item${isActive ? ' active' : ''}${item.highlight ? ' bottom-nav-scan' : ''}`
              }
            >
              <Icon size={item.highlight ? 20 : 18} />
              <span>{item.short}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
