import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

export function useFetch<T>(path: string | null, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<any>(null)
  const [loading, setLoading] = useState(!!path)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!path) { setLoading(false); return }
    const ac = new AbortController()
    setLoading(true); setError(null)
    api<T>(path, { signal: ac.signal }).then(d => { setData(d); setLoading(false) }).catch(e => { if (e?.name !== 'AbortError') { setError(e); setLoading(false) } })
    return () => ac.abort()
  }, [path, n, ...deps])
  const reload = useCallback(() => setN(x => x + 1), [])
  return { data, error, loading, reload, setData }
}
