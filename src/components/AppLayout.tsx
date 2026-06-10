import React from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { LayoutDashboard, Users, User as UserIcon, LogOut, Layers, Copy, Check } from 'lucide-react'

export const AppLayout: React.FC = () => {
  const { user, profile, loading, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [copied, setCopied] = React.useState(false)

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F172A]">
        <div className="relative flex items-center justify-center">
          <div className="w-12 h-12 border-2 border-violet-500/20 border-t-violet-500 rounded-full animate-spin"></div>
          <Layers className="w-5 h-5 text-violet-400 absolute animate-pulse" />
        </div>
        <p className="text-xs text-slate-400 mt-4 tracking-wider uppercase font-semibold">
          Synchronizing Ledger...
        </p>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const handleCopyId = () => {
    if (profile?.public_id) {
      navigator.clipboard.writeText(profile.public_id)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/groups', label: 'Groups', icon: Users },
    { path: '/profile', label: 'Profile', icon: UserIcon },
  ]

  const isActive = (path: string) => {
    if (path === '/groups') {
      return location.pathname.startsWith('/groups') || location.pathname.startsWith('/group/')
    }
    return location.pathname === path
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#0F172A]">
      {/* Background gradients */}
      <div className="fixed inset-0 bg-radial-gradient(circle at 50% 0%, #1E293B 0%, #111827 50%, #0F172A 100%) pointer-events-none z-0" />
      
      {/* Desktop Sidebar (hidden on mobile) */}
      <nav className="glass-card hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col justify-between p-6 backdrop-blur-[15px] z-40 sticky top-4 m-4 h-[calc(100vh-32px)]">
        <div className="flex flex-col gap-8">
          {/* Logo */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-md shadow-white/10">
              <Layers className="w-4.5 h-4.5 text-slate-900 stroke-[2.5]" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">SplitFlow</span>
          </div>

          {/* Links */}
          <div className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = isActive(item.path)
              return (
                <button
                  key={item.path}
                  onClick={() => navigate(item.path)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-150 cursor-pointer ${
                    active
                      ? 'text-white bg-white/10 shadow-inner'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* User Card at the Bottom */}
        <div className="flex flex-col gap-4 border-t border-white/5 pt-4">
          <div className="flex items-center gap-3">
            <img
              className="w-9 h-9 rounded-full object-cover border border-white/20 shadow-sm"
              src={
                profile?.avatar_url ||
                `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(
                  profile?.name || 'User'
                )}`
              }
              alt={profile?.name || 'Avatar'}
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-white truncate">{profile?.name || 'User'}</p>
              <button
                onClick={handleCopyId}
                className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-white font-mono mt-0.5 truncate bg-transparent border-none p-0 cursor-pointer"
              >
                ID: {profile?.public_id || '------'}
                {copied ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
              </button>
            </div>
            <button
              onClick={signOut}
              title="Sign Out"
              className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Header (hidden on desktop) */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-white/5 bg-[#0F172A]/50 backdrop-blur-md sticky top-0 z-40 w-full">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-white flex items-center justify-center">
            <Layers className="w-4 h-4 text-slate-900 stroke-[2.5]" />
          </div>
          <span className="text-base font-bold text-white">SplitFlow</span>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/profile')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <img
              className="w-7 h-7 rounded-full object-cover border border-white/20"
              src={
                profile?.avatar_url ||
                `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(
                  profile?.name || 'User'
                )}`
              }
              alt="Avatar"
            />
          </button>
          <button
            onClick={signOut}
            className="text-slate-400 hover:text-rose-400 p-1 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 md:pl-2 pb-24 md:pb-8 z-10 flex flex-col">
        <div className="flex-1 w-full max-w-[1100px]">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation (hidden on desktop) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-[#0F172A]/80 backdrop-blur-xl border-t border-white/5 z-40 flex items-center justify-around px-6">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = isActive(item.path)
          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center gap-1.5 py-1 px-3 rounded-xl cursor-pointer ${
                active ? 'text-white' : 'text-slate-400'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
              <span className="text-[10px] font-semibold tracking-wide">{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
