import { useEffect } from "react"
import { Sparkles, X } from "lucide-react"
import type { GuildNotification } from "../../../lib/guildNotifications"

export function MessageSpell({
  message,
  dismiss,
  onAction,
  sound,
}: {
  message?: GuildNotification
  dismiss: () => void
  onAction: (item: GuildNotification) => void
  sound: boolean
}) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(dismiss, 5000)
    return () => window.clearTimeout(timer)
  }, [message?.id])
  useEffect(() => {
    if (!message || !sound) return
    const context = new AudioContext()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = "sine"
    oscillator.frequency.setValueAtTime(660, context.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(
      330,
      context.currentTime + 0.6,
    )
    gain.gain.setValueAtTime(0.025, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.7)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.7)
    oscillator.onended = () => {
      if (context.state !== "closed") void context.close().catch(() => {})
    }
    return () => {
      void context.close().catch(() => {})
    }
  }, [message?.id, sound])
  if (!message) return null
  return (
    <aside
      key={message.id}
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-4 z-[110] w-[min(360px,calc(100vw-32px))] rounded-lg border border-cyan-200/30 bg-slate-950/95 p-4 text-slate-100 shadow-[0_0_30px_#67e8f91a] motion-safe:animate-[message-spell_5s_ease-in-out_both]"
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 font-serif text-sm text-cyan-100">
          <Sparkles size={16} /> [Message]
        </span>
        <button
          aria-label="Dismiss spell"
          onClick={dismiss}
          className="p-1 text-slate-400"
        >
          <X size={15} />
        </button>
      </div>
      <button
        onClick={() => {
          onAction(message)
          dismiss()
        }}
        className="mt-3 w-full text-left"
      >
        <strong className="text-xs text-amber-100">{message.title}</strong>
        <p className="mt-2 text-xs leading-5 text-slate-300">{message.body}</p>
        <span className="mt-3 block text-[10px] text-cyan-200">
          Read at the Courier Desk →
        </span>
      </button>
    </aside>
  )
}
