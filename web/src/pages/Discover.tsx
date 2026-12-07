import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { useFetch } from '../lib/useFetch'
import type { Collection } from '../lib/types'
import { ErrorBox, Loading, RowSkeleton, SectionHead } from '../components/ui'
import { CollectionCard, Row } from '../components/Cards'

const COUNTRIES = [['IN', 'India'], ['US', 'United States'], ['GB', 'United Kingdom'], ['ZZ', 'Global']]

export default function Discover() {
  const [country, setCountry] = useState('IN')
  const charts = useFetch<{ playlists: Collection[]; artists: Collection[] }>(`/api/catalog/charts?country=${country}`)
  const nr = useFetch<Collection[]>('/api/catalog/new-releases')
  const moods = useFetch<{ group: string; title: string; params: string }[]>('/api/catalog/moods')
  const nav = useNavigate()
  const groups = moods.data ? Array.from(new Set(moods.data.map(m => m.group))) : []
  return (
    <div className="px-4 md:px-8 py-6 flex flex-col gap-10">
      <div><h1 className="text-3xl md:text-4xl font-extrabold">Discover</h1><p className="text-mist-400 mt-1">Charts, new releases, moods and genres from the live catalogue.</p></div>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><h2 className="h-title flex items-center gap-3"><span className="w-1 h-6 rounded bg-emerald-500" />Charts</h2>
          <div className="flex gap-2">{COUNTRIES.map(([c, l]) => <button key={c} className={`chip ${country === c ? 'chip-on' : ''}`} onClick={() => setCountry(c)}>{l}</button>)}</div></div>
        {charts.loading ? <RowSkeleton /> : charts.error ? <ErrorBox error={charts.error} retry={charts.reload} /> : <Row items={charts.data!.playlists} />}
      </section>
      {charts.data && charts.data.artists.length > 0 && <section><SectionHead title="Popular artists" /><Row items={charts.data.artists} /></section>}
      <section><SectionHead title="New releases" />{nr.loading ? <RowSkeleton /> : nr.error ? <ErrorBox error={nr.error} retry={nr.reload} /> : <Row items={nr.data!} />}</section>
      {moods.loading ? <Loading label="Loading moods" /> : groups.map(g => (
        <section key={g}><SectionHead title={g} />
          <div className="flex flex-wrap gap-2">{moods.data!.filter(m => m.group === g).map(m => <button key={m.params} className="chip h-10" onClick={() => nav(`/mood/${encodeURIComponent(m.params)}?title=${encodeURIComponent(m.title)}`)}>{m.title}</button>)}</div>
        </section>
      ))}
    </div>
  )
}

export function MoodPage() {
  const { params } = useParams(); const [sp] = useSearchParams()
  const r = useFetch<Collection[]>(`/api/catalog/moods/${encodeURIComponent(params!)}`)
  return (
    <div className="px-4 md:px-8 py-6">
      <h1 className="text-3xl md:text-4xl font-extrabold mb-6">{sp.get('title') || 'Mood'}</h1>
      {r.loading ? <Loading /> : r.error ? <ErrorBox error={r.error} retry={r.reload} /> :
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5 [&>*]:w-auto">{r.data!.map(c => <CollectionCard key={c.id} c={c} />)}</div>}
    </div>
  )
}
