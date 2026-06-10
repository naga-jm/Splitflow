import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Layers, Eye, EyeOff, AlertCircle, Sparkles, CheckCircle } from 'lucide-react'

export const Signup: React.FC = () => {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<boolean>(false)

  const navigate = useNavigate()

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(false)

    try {
      const { data: signupData, error: signupError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name,
          },
        },
      })

      if (signupError) {
        setError(signupError.message)
      } else {
        if (signupData.session) {
          navigate('/dashboard')
        } else {
          // Attempt auto sign-in
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password,
          })
          if (signInError) {
            setSuccess(true)
          } else {
            navigate('/dashboard')
          }
        }
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      {/* Glow backgrounds */}
      <div className="absolute top-1/4 left-1/4 w-72 h-72 rounded-full bg-violet-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full bg-cyan-600/10 blur-[120px] pointer-events-none" />

      <div className="glass-card w-full max-w-[440px] p-8 relative overflow-hidden backdrop-blur-[30px] shadow-2xl">
        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-white/20 to-transparent" />
        
        <div className="flex items-center gap-2.5 mb-8 justify-center">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-lg shadow-white/10">
            <Layers className="w-5 h-5 text-slate-900 stroke-[2.5]" />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">SplitFlow</span>
        </div>

        {success ? (
          <div className="text-center py-6">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mx-auto mb-4">
              <CheckCircle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-semibold text-white mb-2">Registration Complete</h2>
            <p className="text-sm text-slate-400 mb-6 leading-relaxed">
              Your account has been created successfully. You can now sign in.
            </p>
            <button
              onClick={() => navigate('/login')}
              className="w-full bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm py-2.5 rounded-xl transition-all cursor-pointer"
            >
              Proceed to Sign In
            </button>
          </div>
        ) : (
          <>
            <div className="text-center mb-6">
              <h1 className="text-2xl font-semibold tracking-tight text-white mb-1.5 flex items-center justify-center gap-1.5">
                Create account <Sparkles className="w-5 h-5 text-yellow-400 fill-yellow-400/20" />
              </h1>
              <p className="text-sm text-slate-400">Start splitting premium, precision-engineered expenses.</p>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm mb-4">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}

            <form onSubmit={handleSignup} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5" htmlFor="signup-name">
                  Full Name
                </label>
                <input
                  type="text"
                  id="signup-name"
                  required
                  className="w-full glass-input px-3.5 py-2.5 text-sm"
                  placeholder="Sarah Jenkins"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5" htmlFor="signup-email">
                  Email Address
                </label>
                <input
                  type="email"
                  id="signup-email"
                  required
                  className="w-full glass-input px-3.5 py-2.5 text-sm"
                  placeholder="sarah@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5" htmlFor="signup-password">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="signup-password"
                    required
                    minLength={6}
                    className="w-full glass-input pl-3.5 pr-10 py-2.5 text-sm"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2.5 pt-1">
                <input
                  type="checkbox"
                  id="terms"
                  required
                  className="mt-1 rounded border-white/10 bg-white/5 text-slate-900 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                />
                <label htmlFor="terms" className="text-xs text-slate-400 leading-normal">
                  I accept the SplitFlow terms of service and dynamic real-time ledger compliance metrics.
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 font-semibold text-sm py-2.5 rounded-xl transition-all duration-200 shadow-xl shadow-white/5 hover:scale-[1.01] active:scale-[0.99] mt-2 cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Get Started'}
              </button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-sm text-slate-400">
                Already verified?{' '}
                <Link to="/login" className="text-white font-semibold hover:underline">
                  Sign in
                </Link>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
