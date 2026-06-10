import React, { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { User, Mail, Shield, Copy, Check, Save, Sparkles, CheckCircle } from 'lucide-react'

export const Profile: React.FC = () => {
  const { profile, setProfile } = useAuth()
  const [name, setName] = useState(profile?.name || '')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const handleCopyId = () => {
    if (profile?.public_id) {
      navigator.clipboard.writeText(profile.public_id)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return
    setLoading(true)
    setError(null)
    setSuccess(false)

    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ name })
        .eq('id', profile.id)

      if (updateError) {
        setError(updateError.message)
      } else {
        setProfile({ ...profile, name })
        setSuccess(true)
        setTimeout(() => setSuccess(false), 3000)
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <div className="glass-card p-6 md:p-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-violet-500/5 blur-[80px] pointer-events-none" />
        
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative group shrink-0">
            <img
              className="w-24 h-24 rounded-full object-cover border-2 border-white/20 shadow-xl"
              src={
                profile?.avatar_url ||
                `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(
                  profile?.name || 'User'
                )}`
              }
              alt="Avatar"
            />
          </div>

          <div className="text-center sm:text-left space-y-2">
            <div className="flex flex-col sm:flex-row items-center gap-2.5">
              <h2 className="text-2xl font-bold text-white tracking-tight">
                {profile?.name || 'User'}
              </h2>
              <span className="text-[9px] uppercase tracking-widest font-extrabold bg-white px-2 py-0.5 rounded-full text-slate-950 shadow-sm flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5 text-amber-500 fill-amber-500" /> Premium Account
              </span>
            </div>
            
            <p className="text-sm text-slate-400">
              Personal ledger profile on SplitFlow.
            </p>
            
            <div className="flex items-center justify-center sm:justify-start gap-2 bg-white/5 border border-white/5 px-3 py-1.5 rounded-xl max-w-fit mx-auto sm:mx-0">
              <span className="text-xs text-slate-400 font-mono select-all">
                UID: {profile?.public_id || '------'}
              </span>
              <button
                onClick={handleCopyId}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Copy public ID"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid split */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Profile Form settings */}
        <div className="glass-card p-6 space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <User className="w-4 h-4 text-violet-400" /> Account Metrics
          </h3>
          
          {success && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
              <CheckCircle className="w-4 h-4" />
              <span>Details saved successfully.</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                required
                className="w-full glass-input px-3.5 py-2.5 text-sm"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Sarah Jenkins"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Authentication Email
              </label>
              <div className="relative">
                <input
                  type="email"
                  disabled
                  className="w-full glass-input pl-3.5 pr-10 py-2.5 text-sm opacity-50 cursor-not-allowed"
                  value={profile?.email || ''}
                />
                <Mail className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5">
                Authentication email is secured and cannot be updated directly.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || name === profile?.name}
              className="bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        {/* Security details cards */}
        <div className="glass-card p-6 space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" /> Vault Security Vector
          </h3>
          
          <div className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.01] border border-white/[0.04]">
              <div>
                <p className="text-xs text-white font-semibold">Row-Level Security (RLS)</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Enforces data scoping per group membership</p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                ACTIVE
              </span>
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.01] border border-white/[0.04]">
              <div>
                <p className="text-xs text-white font-semibold">Unique Public ID Alias</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Allows group lookup without sharing phone or email</p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/20">
                ENABLED
              </span>
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.01] border border-white/[0.04]">
              <div>
                <p className="text-xs text-white font-semibold">Supabase Storage Encryption</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Invoice and receipt assets are locked per group scope</p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-violet-400 bg-violet-500/10 px-2.5 py-1 rounded-lg border border-violet-500/20">
                PROTECTED
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
