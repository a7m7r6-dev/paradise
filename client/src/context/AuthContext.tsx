import React, { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AuthUserDTO } from '@paradise/shared';
import { apiFetch } from '../lib/api';

interface AuthContextValue {
  user: AuthUserDTO | null;
  isLoading: boolean;
  isAdmin: boolean;
  login: (phone: string, password: string) => Promise<AuthUserDTO>;
  register: (name: string, phone: string, password: string) => Promise<AuthUserDTO>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<AuthUserDTO | null>({
    queryKey: ['auth-me'],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: AuthUserDTO | null }>('/api/auth/me');
        return res.user;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const user = data ?? null;

  const login = async (phone: string, password: string) => {
    const res = await apiFetch<{ user: AuthUserDTO }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    });
    queryClient.setQueryData(['auth-me'], res.user);
    return res.user;
  };

  const register = async (name: string, phone: string, password: string) => {
    const res = await apiFetch<{ user: AuthUserDTO }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, phone, password }),
    });
    queryClient.setQueryData(['auth-me'], res.user);
    return res.user;
  };

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    queryClient.setQueryData(['auth-me'], null);
    queryClient.removeQueries({ queryKey: ['admin-'] });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAdmin: user?.role === 'ADMIN',
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
