import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import RubberSegment from './RubberSegment';
import LogoutButton from './vault-buttons/LogoutButton';

function KeyLogoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#00E5A0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6" />
      <path d="m15.5 7.5 3 3L22 7l-3-3" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function UploadNavIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

export default function NavBar({ user, onLoggedOut }) {
  const location = useLocation();
  const navigate = useNavigate();
  const lastSectionRef = useRef('/documents');
  const [isCompact, setIsCompact] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const items = useMemo(() => {
    const base = [
      {
        value: '/documents',
        icon: <FolderIcon />,
        label: (
          <span>
            <span className="hidden sm:inline">My Documents</span>
            <span className="sr-only sm:hidden">My Documents</span>
          </span>
        ),
      },
      {
        value: '/shared',
        icon: <UsersIcon />,
        label: (
          <span>
            <span className="hidden sm:inline">Shared With Me</span>
            <span className="sr-only sm:hidden">Shared With Me</span>
          </span>
        ),
      },
      {
        value: '/upload',
        icon: <UploadNavIcon />,
        label: (
          <span>
            <span className="hidden sm:inline">Upload</span>
            <span className="sr-only sm:hidden">Upload</span>
          </span>
        ),
      },
    ];
    if (user?.role === 'admin') {
      base.push({
        value: '/admin',
        icon: <ShieldIcon />,
        label: (
          <span>
            <span className="hidden sm:inline">Admin</span>
            <span className="sr-only sm:hidden">Admin</span>
          </span>
        ),
      });
    }
    return base;
  }, [user?.role]);

  const activeValue = useMemo(() => {
    const path = location.pathname;
    if (path === '/' || path === '/documents') {
      lastSectionRef.current = '/documents';
      return '/documents';
    }
    if (path.startsWith('/shared')) {
      lastSectionRef.current = '/shared';
      return '/shared';
    }
    if (path.startsWith('/upload')) {
      lastSectionRef.current = '/upload';
      return '/upload';
    }
    if (path.startsWith('/admin') && user?.role === 'admin') {
      lastSectionRef.current = '/admin';
      return '/admin';
    }
    if (path.startsWith('/documents/')) {
      return lastSectionRef.current === '/shared' ? '/shared' : '/documents';
    }
    return lastSectionRef.current;
  }, [location.pathname, user?.role]);

  function handleNavChange(nextValue) {
    if (nextValue === activeValue) return;
    lastSectionRef.current = nextValue;
    navigate(nextValue);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#262B31] bg-[#14171A]">
      <div className="mx-auto flex max-w-[960px] flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link to="/documents" className="inline-flex items-center gap-2 font-bold tracking-wide text-[#D9FFF1] no-underline">
          <KeyLogoIcon />
          <span className="hidden sm:inline">Keystone Vault</span>
        </Link>

        <div className="max-w-full overflow-x-auto">
          <RubberSegment
            items={items}
            value={activeValue}
            onChange={handleNavChange}
            aria-label="Main navigation"
            trackColor="#1C2024"
            thumbColor="#00E5A0"
            textColor="#D9FFF1"
            activeTextColor="#14171A"
            size={isCompact ? 'sm' : 'md'}
            radius={12}
            inset={3}
            equalSlots
            stretch={100}
            squash={3}
            speed={1}
            glide={75}
            draggable
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-[#D9FFF1] opacity-85 md:inline">{user.name}</span>
          <LogoutButton onLoggedOut={onLoggedOut} />
        </div>
      </div>
    </header>
  );
}
