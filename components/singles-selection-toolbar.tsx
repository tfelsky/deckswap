'use client'

import { useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'

type SelectionTotals = {
  selected: number
  eligible: number
  recommended: number
}

export default function SinglesSelectionToolbar() {
  const rootRef = useRef<HTMLDivElement>(null)
  const { pending } = useFormStatus()
  const [totals, setTotals] = useState<SelectionTotals>({
    selected: 0,
    eligible: 0,
    recommended: 0,
  })

  function getCheckboxes() {
    const form = rootRef.current?.closest('form')
    return Array.from(
      form?.querySelectorAll<HTMLInputElement>('input[name="item_ids"]') ?? []
    )
  }

  function refreshTotals() {
    const checkboxes = getCheckboxes()
    setTotals({
      selected: checkboxes.filter((checkbox) => checkbox.checked).length,
      eligible: checkboxes.filter((checkbox) => !checkbox.disabled).length,
      recommended: checkboxes.filter(
        (checkbox) => !checkbox.disabled && checkbox.dataset.sellCandidate === 'true'
      ).length,
    })
  }

  useEffect(() => {
    const checkboxes = getCheckboxes()
    checkboxes.forEach((checkbox) => checkbox.addEventListener('change', refreshTotals))
    refreshTotals()

    return () => {
      checkboxes.forEach((checkbox) => checkbox.removeEventListener('change', refreshTotals))
    }
  }, [])

  function selectCards(mode: 'recommended' | 'page', limit?: number) {
    const checkboxes = getCheckboxes()
    const candidates = checkboxes.filter(
      (checkbox) =>
        !checkbox.disabled &&
        (mode === 'page' || checkbox.dataset.sellCandidate === 'true')
    ).sort(
      (left, right) =>
        Number(right.dataset.sellScore ?? 0) - Number(left.dataset.sellScore ?? 0)
    )
    const selectedCandidates = typeof limit === 'number' ? candidates.slice(0, limit) : candidates
    const selectedSet = new Set(selectedCandidates)

    checkboxes.forEach((checkbox) => {
      checkbox.checked = selectedSet.has(checkbox)
    })
    refreshTotals()
  }

  function clearSelection() {
    getCheckboxes().forEach((checkbox) => {
      checkbox.checked = false
    })
    refreshTotals()
  }

  return (
    <div ref={rootRef} className="rounded-3xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="text-sm font-semibold text-white">Choose what to sell</div>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-zinc-300">
            “Recommended” means staged, priced at $2 or more, free of import warnings, and not flagged as a scarce vintage collectible. Review condition and recent comps before listing.
            For a larger batch, choose 100 or 150 cards per page under Filters &amp; display, then use Whole page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => selectCards('recommended', 5)} disabled={totals.recommended === 0} className="rounded-full border border-white/10 bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:border-emerald-400/30 disabled:cursor-not-allowed disabled:opacity-40">
            Best 5
          </button>
          <button type="button" onClick={() => selectCards('recommended', 20)} disabled={totals.recommended === 0} className="rounded-full border border-white/10 bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:border-emerald-400/30 disabled:cursor-not-allowed disabled:opacity-40">
            Best 20
          </button>
          <button type="button" onClick={() => selectCards('recommended')} disabled={totals.recommended === 0} className="rounded-full border border-white/10 bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:border-emerald-400/30 disabled:cursor-not-allowed disabled:opacity-40">
            All recommended ({totals.recommended})
          </button>
          <button type="button" onClick={() => selectCards('page')} disabled={totals.eligible === 0} className="rounded-full border border-white/10 bg-zinc-950 px-3 py-2 text-xs font-medium text-white hover:border-emerald-400/30 disabled:cursor-not-allowed disabled:opacity-40">
            Whole page ({totals.eligible})
          </button>
          <button type="button" onClick={clearSelection} disabled={totals.selected === 0} className="rounded-full px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
            Clear
          </button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <div className="text-sm text-zinc-200" aria-live="polite">
          <span className="font-semibold text-emerald-300">{totals.selected}</span> selected on this page
        </div>
        <button
          type="submit"
          disabled={pending || totals.selected === 0}
          className="rounded-2xl bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? 'Publishing selected…' : `Publish selected${totals.selected ? ` (${totals.selected})` : ''}`}
        </button>
      </div>
    </div>
  )
}
