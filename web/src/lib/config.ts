import { Capacitor } from '@capacitor/core'
// Web: same origin as the backend. Android bundle: the deployed backend URL (set VITE_API_URL in .env.android).
export const API_BASE: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || ''
export const IS_NATIVE = Capacitor.isNativePlatform()
export const PUBLIC_URL = (import.meta.env.VITE_PUBLIC_URL as string | undefined) || API_BASE || window.location.origin
