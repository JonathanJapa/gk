'use client'

import { useState, useEffect, useCallback } from 'react'

export interface AuthUser {
  userId: string
  username: string
  token: string
}

const TOKEN_KEY = 'gk_token'

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  // Validate token stored in localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY)
    if (!stored) {
      setLoading(false)
      return
    }
    fetch('/api/auth/validate', {
      headers: { Authorization: `Bearer ${stored}` },
    })
      .then(r => r.json())
      .then((data: { valid: boolean; userId?: string; username?: string }) => {
        if (data.valid && data.userId && data.username) {
          setUser({ token: stored, userId: data.userId, username: data.username })
        } else {
          localStorage.removeItem(TOKEN_KEY)
        }
      })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (username: string, password: string): Promise<string | null> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    })
    const data = (await res.json()) as { token?: string; userId?: string; username?: string; error?: string }
    if (!res.ok || !data.token) return data.error ?? 'Erro ao fazer login.'
    localStorage.setItem(TOKEN_KEY, data.token)
    setUser({ token: data.token, userId: data.userId!, username: data.username! })
    return null
  }, [])

  const register = useCallback(async (username: string, password: string, inviteCode?: string): Promise<string | null> => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, inviteCode }),
    })
    const data = (await res.json()) as { token?: string; userId?: string; username?: string; error?: string }
    if (!res.ok || !data.token) return data.error ?? 'Erro ao criar conta.'
    localStorage.setItem(TOKEN_KEY, data.token)
    setUser({ token: data.token, userId: data.userId!, username: data.username! })
    return null
  }, [])

  const logout = useCallback(async () => {
    const stored = localStorage.getItem(TOKEN_KEY)
    if (stored) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${stored}` },
      }).catch(() => {})
    }
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }, [])

  return { user, loading, login, register, logout }
}
