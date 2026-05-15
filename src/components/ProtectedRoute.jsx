import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

/* ── Full-screen branded loading splash ───────────────────── */
function AppLoadingSplash() {
  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-emerald-100">
      {/* Glow ring */}
      <div className="relative flex items-center justify-center mb-8">
        <span className="absolute w-28 h-28 rounded-full bg-emerald-400/20 animate-ping" style={{ animationDuration: '1.6s' }} />
        <span className="absolute w-20 h-20 rounded-full bg-emerald-400/15 animate-ping" style={{ animationDuration: '1.2s', animationDelay: '0.2s' }} />
        {/* Logo circle */}
        <div className="relative w-20 h-20 rounded-full border-4 border-emerald-400 bg-white shadow-xl flex items-center justify-center">
          {/* Rotating border arc */}
          <svg className="absolute inset-0 w-full h-full animate-spin" style={{ animationDuration: '1.4s' }} viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="37" fill="none" stroke="#0ea5e9" strokeWidth="4"
              strokeDasharray="60 160" strokeLinecap="round" />
          </svg>
          {/* App initial */}
          <span className="text-2xl font-black text-emerald-600 select-none">L</span>
        </div>
      </div>

      {/* Brand name */}
      <h1 className="text-2xl font-black text-gray-900 tracking-tight mb-1">
        Lead <span className="text-emerald-500">To</span> Order
      </h1>
      <p className="text-sm text-gray-400 font-medium mb-8 tracking-widest uppercase">
        Management System
      </p>

      {/* Animated progress bar */}
      <div className="w-48 h-1 bg-emerald-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 rounded-full"
          style={{
            animation: 'splashBar 1.8s ease-in-out infinite',
          }}
        />
      </div>

      {/* Bouncing dots */}
      <div className="flex gap-1.5 mt-5">
        {[0, 1, 2].map(i => (
          <span
            key={i}
            className="w-2 h-2 rounded-full bg-emerald-400"
            style={{ animation: `bounce 1s ease-in-out infinite`, animationDelay: `${i * 0.18}s` }}
          />
        ))}
      </div>

      <p className="mt-5 text-xs text-gray-400 animate-pulse">Loading your workspace…</p>

      {/* Keyframe injection */}
      <style>{`
        @keyframes splashBar {
          0%   { width: 0%;   margin-left: 0; }
          50%  { width: 70%;  margin-left: 0; }
          80%  { width: 20%;  margin-left: 80%; }
          100% { width: 0%;   margin-left: 100%; }
        }
      `}</style>
    </div>
  );
}

const ProtectedRoute = ({ children }) => {
  const { user, isInitialized } = useAuthStore();

  if (!isInitialized) {
    return <AppLoadingSplash />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;