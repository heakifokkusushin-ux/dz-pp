import { useEffect, useRef, useState } from "react"
import { Mail, ScrollText, Volume2, VolumeX, X } from "lucide-react"
import {
  dominantSeal,
  groupByDay,
  notificationPresentation,
  type GuildNotification,
  type Seal,
} from "../../../lib/guildNotifications"

export const sealClasses: Record<Seal, string> = {
  red: "bg-red-900 border-red-400/50 text-red-100",
  gold: "bg-amber-700 border-amber-300/50 text-amber-100",
  blue: "bg-blue-900 border-blue-400/50 text-blue-100",
  silver: "bg-slate-500 border-slate-200/50 text-white",
  black: "bg-slate-950 border-slate-400/50 text-slate-100",
}

export function CourierDesk({
  notifications,
  error,
  read,
  onAction,
  sound,
  onSound,
}: {
  notifications: GuildNotification[]
  error: string | null
  read: (id?: number) => Promise<void>
  onAction: (item: GuildNotification) => void
  sound: boolean
  onSound: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const unread = notifications.filter((item) => !item.read_at).length
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", escape)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button
        ref={button}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="courier-ledger"
        aria-label={`Courier Desk, ${unread} unread messages`}
        className="relative flex h-9 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-amber-200 transition hover:border-amber-500/50 focus-visible:outline-2 focus-visible:outline-amber-400"
      >
        <Mail size={19} />
        {unread > 0 && (
          <span
            className={`absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border px-1 text-[9px] font-bold ${sealClasses[dominantSeal(notifications)]}`}
          >
            {unread}
          </span>
        )}
      </button>
      {open && (
        <section
          id="courier-ledger"
          aria-label="Courier Desk inbox"
          className="fixed left-3 right-3 top-20 z-[100] overflow-hidden rounded-lg border border-amber-700/40 bg-slate-900 shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[390px]"
        >
          <header className="flex items-center justify-between border-b border-amber-800/40 px-4 py-4">
            <div>
              <div className="flex items-center gap-2 font-serif text-lg text-amber-100">
                <ScrollText size={18} /> Courier Desk
              </div>
              <p className="mt-1 text-[10px] uppercase tracking-widest text-slate-400">
                Sealed correspondence · {unread} unread
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onSound}
                aria-label={
                  sound ? "Mute message spells" : "Enable message spell sound"
                }
                aria-pressed={sound}
                className="p-2 text-slate-300 hover:text-amber-200"
              >
                {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
              <button
                aria-label="Close inbox"
                onClick={() => setOpen(false)}
                className="p-2 text-slate-300"
              >
                <X size={16} />
              </button>
            </div>
          </header>
          {error && (
            <p role="alert" className="px-4 py-2 text-xs text-red-300">
              {error}
            </p>
          )}
          <div className="max-h-[60vh] overflow-y-auto p-3">
            {notifications.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-400">
                <Mail className="mx-auto mb-3 text-amber-200/50" />
                No letters await your seal.
              </div>
            ) : (
              groupByDay(notifications).map(([day, items]) => (
                <div key={day}>
                  <h3 className="px-1 py-2 text-[10px] uppercase tracking-[.18em] text-slate-400">
                    {day}
                  </h3>
                  {items.map((item) => {
                    const presentation = notificationPresentation(item)
                    return (
                      <article
                        key={item.id}
                        className={`mb-2 border border-amber-900/30 bg-[#e5d3b2] p-3 text-[#352719] ${
                          item.read_at ? "opacity-75" : ""
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 shadow-inner ${sealClasses[presentation.seal]}`}
                          >
                            <Mail size={13} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-wider">
                              <span>{presentation.ledger}</span>
                              <span>{item.read_at ? "Opened" : "Sealed"}</span>
                            </div>
                            <h4 className="mt-1 font-serif text-sm font-bold">
                              {item.title}
                            </h4>
                            <p className="mt-2 text-xs leading-5">
                              {item.body}
                            </p>
                            <div className="mt-3 flex flex-wrap justify-between gap-2">
                              <button
                                className="text-[10px] font-bold underline underline-offset-4"
                                onClick={() => {
                                  onAction(item)
                                  setOpen(false)
                                }}
                              >
                                {presentation.action} →
                              </button>
                              {!item.read_at && (
                                <button
                                  className="text-[10px]"
                                  onClick={() => void read(item.id)}
                                >
                                  Break seal
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ))
            )}
          </div>
          <footer className="border-t border-slate-700 px-4 py-3">
            <button
              disabled={!unread}
              onClick={() => void read()}
              className="text-xs text-amber-200 disabled:text-slate-500"
            >
              Mark all as read
            </button>
          </footer>
        </section>
      )}
    </div>
  )
}
