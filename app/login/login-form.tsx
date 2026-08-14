'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/client'
import { Eye, EyeOff, LogIn, UserPlus, AlertCircle, CheckCircle } from 'lucide-react'
import { motion } from 'framer-motion'

const authSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().optional(),
})

type AuthFormData = z.infer<typeof authSchema>

export default function LoginForm() {
  const router = useRouter()
  const supabase = createClient()
  const [isSignUp, setIsSignUp] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AuthFormData>({
    resolver: zodResolver(authSchema),
    defaultValues: {
      email: '',
      password: '',
      fullName: '',
    }
  })

  const onSubmit = async (data: AuthFormData) => {
    setIsLoading(true)
    setError(null)
    setSuccessMsg(null)

    if (isSignUp) {
      if (!data.fullName?.trim()) {
        setError('Please enter your full name')
        setIsLoading(false)
        return
      }

      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: data.fullName.trim(),
          },
        },
      })

      if (signUpError) {
        setError(signUpError.message)
        setIsLoading(false)
        return
      }

      // If user is created but session is null, email confirmation is active
      if (signUpData.user && !signUpData.session) {
        setSuccessMsg('Registration successful! Please check your email inbox to verify your account.')
        reset()
        setIsSignUp(false)
      } else {
        // New public registrations are always pending manager approval.
        router.push('/pending-approval')
        router.refresh()
      }
    } else {
      // Sign In
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: data.password,
      })

      if (signInError) {
        setError(
          signInError.message === 'Invalid login credentials'
            ? 'Incorrect email or password. Please try again.'
            : signInError.message
        )
        setIsLoading(false)
        return
      }

      router.push('/dashboard')
      router.refresh()
    }
    setIsLoading(false)
  }

  const toggleMode = () => {
    setIsSignUp(!isSignUp)
    setError(null)
    setSuccessMsg(null)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
      className="glass rounded-[2rem] p-8 shadow-2xl border border-white/10 w-full"
    >
      <div className="text-center mb-6">
        <h2 className="text-xl font-extrabold text-white tracking-tight">
          {isSignUp ? 'Create an Account' : 'Welcome Back'}
        </h2>
        <p className="text-xs text-slate-400 mt-1.5 font-medium">
          {isSignUp ? 'Sign up to join the Taiwan 2026 trip' : 'Sign in to access your travel planner'}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Full Name (Only on Sign Up) */}
        {isSignUp && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-1.5 overflow-hidden"
          >
            <label className="text-xs font-semibold text-slate-400 block">Full Name</label>
            <input
              {...register('fullName')}
              type="text"
              placeholder="e.g. Kurt Yermo"
              autoComplete="name"
              className="input-base text-white border-white/10 bg-slate-950/40 focus:border-cyan-500"
            />
          </motion.div>
        )}

        {/* Email */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400 block">Email Address</label>
          <input
            {...register('email')}
            type="email"
            placeholder="your@email.com"
            autoComplete="email"
            className="input-base text-white border-white/10 bg-slate-950/40 focus:border-cyan-500"
          />
          {errors.email && (
            <p className="text-[11px] text-red-400 flex items-center gap-1 font-semibold">
              <AlertCircle size={11} />
              {errors.email.message}
            </p>
          )}
        </div>

        {/* Password */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400 block">Password</label>
          <div className="relative">
            <input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              className="input-base text-white border-white/10 bg-slate-950/40 focus:border-cyan-500 pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors p-1 cursor-pointer"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && (
            <p className="text-[11px] text-red-400 flex items-center gap-1 font-semibold">
              <AlertCircle size={11} />
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 text-red-400 text-xs border border-red-500/20 font-semibold"
          >
            <AlertCircle size={14} className="shrink-0" />
            {error}
          </motion.div>
        )}

        {/* Success Message */}
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 text-emerald-400 text-xs border border-emerald-500/20 font-semibold"
          >
            <CheckCircle size={14} className="shrink-0" />
            {successMsg}
          </motion.div>
        )}

        {/* Submit */}
        <motion.button
          type="submit"
          disabled={isLoading}
          whileTap={{ scale: 0.98 }}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold text-sm
                     flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20
                     disabled:opacity-70 disabled:cursor-not-allowed transition-all duration-200
                     hover:shadow-xl hover:shadow-blue-500/30 mt-6 cursor-pointer"
        >
          {isLoading ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              {isSignUp ? <UserPlus size={16} /> : <LogIn size={16} />}
              <span>{isSignUp ? 'Register Account' : 'Sign In'}</span>
            </>
          )}
        </motion.button>

        {/* Toggle Mode Link at the bottom */}
        <div className="text-center mt-6 pt-4 border-t border-white/5">
          <p className="text-xs text-slate-400 font-medium">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={toggleMode}
              className="text-cyan-400 hover:text-cyan-300 font-bold transition-all ml-1 cursor-pointer focus:outline-none"
            >
              {isSignUp ? 'Sign In' : 'Register now'}
            </button>
          </p>
        </div>
      </form>
    </motion.div>
  )
}
