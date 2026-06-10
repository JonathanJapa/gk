'use client'

import { useState } from 'react'

interface LoginPageProps {
  onLogin: (username: string, password: string) => Promise<string | null>
  onRegister: (username: string, password: string, inviteCode?: string) => Promise<string | null>
}

export default function LoginPage({ onLogin, onRegister }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const err = mode === 'login'
        ? await onLogin(username, password)
        : await onRegister(username, password, inviteCode || undefined)
      if (err) setError(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-stone-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <p className="text-[10px] font-mono text-stone-600 uppercase tracking-widest mb-1">
            sistema imperial
          </p>
          <h1 className="text-stone-200 text-2xl font-semibold tracking-wide">ARCHON-01 · Ω</h1>
        </div>

        <form
          onSubmit={(e) => void submit(e)}
          className="bg-stone-900 border border-stone-800 rounded-xl px-6 py-7 flex flex-col gap-4"
        >
          <div className="flex gap-1 text-xs font-mono mb-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null) }}
              className={`px-3 py-1 rounded transition-colors ${mode === 'login' ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-900/60' : 'text-stone-500 hover:text-stone-300'}`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null) }}
              className={`px-3 py-1 rounded transition-colors ${mode === 'register' ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-900/60' : 'text-stone-500 hover:text-stone-300'}`}
            >
              Criar conta
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-mono text-stone-500 uppercase tracking-widest">
              Usuário
            </label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
              className="bg-stone-800 border border-stone-700 text-stone-200 text-sm rounded-lg px-3 py-2.5 placeholder:text-stone-600 focus:outline-none focus:border-emerald-800 transition-colors"
              placeholder="seu usuário"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-mono text-stone-500 uppercase tracking-widest">
              Senha
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              className="bg-stone-800 border border-stone-700 text-stone-200 text-sm rounded-lg px-3 py-2.5 placeholder:text-stone-600 focus:outline-none focus:border-emerald-800 transition-colors"
              placeholder="••••••••"
            />
          </div>

          {mode === 'register' && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-mono text-stone-500 uppercase tracking-widest">
                Código de convite <span className="normal-case">(se necessário)</span>
              </label>
              <input
                type="text"
                value={inviteCode}
                onChange={e => setInviteCode(e.target.value)}
                className="bg-stone-800 border border-stone-700 text-stone-200 text-sm rounded-lg px-3 py-2.5 placeholder:text-stone-600 focus:outline-none focus:border-emerald-800 transition-colors"
                placeholder="opcional"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-red-400 font-mono">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full px-4 py-2.5 rounded-lg text-sm font-medium bg-emerald-800 text-emerald-100 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors mt-1"
          >
            {loading ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'}
          </button>
        </form>
      </div>
    </div>
  )
}
