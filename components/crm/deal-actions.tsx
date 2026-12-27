'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { CheckCircle, XCircle, Loader2 } from 'lucide-react'

export function DealActions({ dealId, currentStatus }: { dealId: string; currentStatus: string }) {
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState<string | null>(null)

  async function update(status: string) {
    setLoading(status)
    await supabase.from('deals').update({ status }).eq('id', dealId)
    setLoading(null)
    router.refresh()
  }

  if (currentStatus === 'won' || currentStatus === 'lost') {
    return (
      <Button variant="outline" size="sm" onClick={() => update('open')}>
        Reopen
      </Button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={() => update('won')}
        disabled={!!loading}
        className="gap-1.5 border-green-200 text-green-700 hover:bg-green-50"
      >
        {loading === 'won' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
        Won
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => update('lost')}
        disabled={!!loading}
        className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50"
      >
        {loading === 'lost' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
        Lost
      </Button>
    </div>
  )
}
