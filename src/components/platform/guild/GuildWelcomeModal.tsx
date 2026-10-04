import { useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  ChevronLeft,
  Crown,
  MapPinned,
  Pause,
  Play,
  Shield,
  Sparkles,
  X,
} from "lucide-react"
import { api } from "../../../api/client"
import { GuildOathMap } from "./GuildOathMap"
import { worldRegions } from "./guildWorld"
import { getKingdomDesign } from "./GuildKingdomDesign"

type Kingdom = {
  kingdom: string
  display_name: string
  capital: string
  lore: string
  travel_cost_dzp: number
  travel_duration_hours: number
  cooldown_months: number
}
const briefings = [
  {
    official: "The Guild Registrar",
    title: "Welcome, adventurer.",
    text: "By leave of His Majesty, the register is open. Take contracts, prove your skill and discover the unknown. Sign in with your Algerian osu! account, then choose the name by which this Guild shall know you.",
  },
  {
    official: "Keeper of the Metals",
    title: "Earn your badge.",
    text: "Begin at Iron, or attempt the one-time Placement Exam. Qualified quests earn EXP. Each later badge upgrade requires its Gate Test. At Platinum, you may join a party. Failures can cost EXP—read your contracts carefully.",
  },
  {
    official: "The Contract Examiner",
    title: "Take the quest. Meet its terms.",
    text: "Choose a beatmap challenge, beat a rival or snipe a score. Meet the Challenge and Mod Requirements; NM means No Mods. Import your own score, then claim an available bounty at Adventurer desk → Quests. Your Duel purse stays separate.",
  },
  {
    official: "Warden of the Gate",
    title: "Choose your home on the atlas.",
    text: "Select a kingdom’s territory, read its welcome and swear your oath. Your first home costs nothing. Later travel costs 500 DZP and takes eight hours, followed by a two-month cooldown. A War Summons is temporary—it never changes your home.",
  },
]

const button =
  "inline-flex items-center justify-center gap-2 border border-amber-200/30 bg-amber-200 px-5 py-3 text-xs font-semibold text-stone-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"

export function GuildWelcomeModal({
  onClose,
  onOpenGuild,
  isGuest = false,
  onLogin,
}: {
  onClose: () => void
  onOpenGuild: () => void
  isGuest?: boolean
  onLogin?: () => void
}) {
  const [step, setStep] = useState(0)
  const [chapter, setChapter] = useState(0)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(true)
  const [oathAccepted, setOathAccepted] = useState(false)
  const [name, setName] = useState("")
  const [kingdoms, setKingdoms] = useState<Kingdom[]>([])
  const [kingdom, setKingdom] = useState("")
  const [path, setPath] = useState<"IRON" | "EXAM" | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialog = useRef<HTMLDivElement>(null)

  const loadKingdoms = async () => {
    setError(null)
    try {
      const result = await api.guild.kingdoms()
      if (result.ok) {
        setKingdoms(result.data)
      } else setError(result.error)
    } catch {
      setError("The kingdom register could not be reached. Please try again.")
    }
  }
  useEffect(() => {
    if (!isGuest) void loadKingdoms()
  }, [isGuest])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    dialog.current?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return
      const elements = dialog.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input, [tabindex="0"]',
      )
      if (!elements?.length) return
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === dialog.current)
      ) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener("keydown", handleKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener("keydown", handleKey)
      previous?.focus()
    }
  }, [])
  useEffect(() => {
    if (step !== 0 || paused) return
    const timer = window.setInterval(
      () => setProgress((value) => Math.min(100, value + 1)),
      650,
    )
    return () => window.clearInterval(timer)
  }, [step, chapter, paused])
  useEffect(() => {
    if (step !== 0 || progress < 100) return
    if (chapter < briefings.length - 1) {
      setChapter((value) => value + 1)
      setProgress(0)
    } else setStep(1)
  }, [progress, chapter, step])

  const submit = async () => {
    if (!path || !kingdom || !validName || !oathAccepted || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await api.guild.onboarding(name.trim(), kingdom, path)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onClose()
      onOpenGuild()
    } catch {
      setError("Registration could not be completed. Please try again.")
    } finally {
      setBusy(false)
    }
  }
  const selected = kingdoms.find((item) => item.kingdom === kingdom)
  const selectedDesign = getKingdomDesign(kingdom)
  const validName = /^[A-Za-z0-9 _'-]{2,32}$/.test(name.trim())

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center overflow-y-auto bg-black/85 p-3 backdrop-blur-sm sm:p-8">
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guild-register-title"
        className="relative my-auto max-h-[calc(100dvh-48px)] w-full max-w-5xl overflow-y-auto border border-amber-200/25 bg-[#131611] text-stone-200 shadow-2xl outline-none [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-amber-200"
      >
        <div className="flex items-center justify-between border-b border-amber-200/15 px-6 py-4">
          <span className="flex items-center gap-2 text-[9px] uppercase tracking-[.24em] text-amber-200">
            <Crown size={14} /> The Adventurer Register
          </span>
          <span className="text-[9px] uppercase tracking-wider text-stone-400">
            {
              [
                "The briefing",
                isGuest ? "The locked door" : "Your identity",
                "The crossroads",
                "The territorial oath",
              ][step]
            }{" "}
            · {step + 1} / 4
          </span>
          {isGuest && (
            <button aria-label="Close introduction" onClick={onClose}>
              <X size={18} />
            </button>
          )}
        </div>
        <div className={step === 3 ? "block" : "grid md:grid-cols-[.7fr_1fr]"}>
          <div className={`relative hidden min-h-[510px] overflow-hidden bg-slate-950 ${step === 3 ? "" : "md:block"}`}>
            <img
              src={
                step === 3
                  ? "/guild/scenes/worldmap.jpg"
                  : "/guild/scenes/entrance.jpg"
              }
              alt={
                step === 3
                  ? "Map of the four kingdoms"
                  : "A moonlit stone entrance to the guild"
              }
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101210] via-[#101210]/15 to-transparent" />
            <div className="absolute bottom-9 left-7 right-7">
              <div className="text-[9px] uppercase tracking-[.25em] text-amber-200">
                Your story begins here
              </div>
              <p className="mt-4 font-[Cinzel,Georgia,serif] text-2xl leading-relaxed text-amber-50">
                By leave of the Guild.
                <br />
                By merit of your deeds.
              </p>
            </div>
          </div>
          <div className="p-6 sm:p-9">
            <div className="mb-8 flex gap-2">
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  className={`h-1 flex-1 ${
                    step >= index ? "bg-amber-200/70" : "bg-white/10"
                  }`}
                />
              ))}
            </div>
            <h2
              id="guild-register-title"
              className="font-[Cinzel,Georgia,serif] text-2xl leading-relaxed"
            >
              {step === 0
                ? briefings[chapter].title
                : step === 1
                  ? isGuest
                    ? "Sign the register."
                    : "What shall we call you?"
                  : step === 2
                    ? "Choose your first step."
                    : "Declare the kingdom of your first service."}
            </h2>
            {step === 0 && (
              <div>
                <div className="mt-6 flex items-center gap-3">
                  <img
                    src="/guild/guild-icon.png"
                    alt="Adventurer Guild insignia"
                    className="h-12 w-12 object-contain"
                  />
                  <div>
                    <div className="text-xs text-amber-200">
                      {briefings[chapter].official}
                    </div>
                    <div className="mt-1 text-[9px] uppercase tracking-wider text-stone-500">
                      Guild briefing · {chapter + 1} of {briefings.length}
                    </div>
                  </div>
                </div>
                <p
                  aria-live="polite"
                  className="mt-5 min-h-40 font-[EB_Garamond,Georgia,serif] text-lg leading-8 text-stone-300"
                >
                  {briefings[chapter].text}
                </p>
                {chapter === 1 && (
                  <div className="mb-5 grid grid-cols-8 gap-1">
                    {[
                      "iron",
                      "copper",
                      "silver",
                      "gold",
                      "platinum",
                      "mithril",
                      "orichalcum",
                      "adamantite",
                    ].map((rank) => (
                      <img
                        key={rank}
                        src={`/guild/badges/${rank}.png`}
                        alt={`${rank} badge`}
                        className="h-10 w-full object-contain"
                      />
                    ))}
                  </div>
                )}
                <progress
                  aria-label="Briefing auto-advance"
                  max={100}
                  value={progress}
                  className="h-1 w-full [&::-webkit-progress-bar]:bg-stone-700 [&::-webkit-progress-value]:bg-amber-200 [&::-moz-progress-bar]:bg-amber-200"
                />
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <button
                    onClick={() => setPaused(!paused)}
                    className="flex items-center gap-2 text-[10px] text-stone-400"
                  >
                    {paused ? <Play size={13} /> : <Pause size={13} />}
                    {paused ? "Resume briefing" : "Pause briefing"}
                  </button>
                  <button
                    onClick={() => setStep(1)}
                    className="text-[10px] text-stone-400"
                  >
                    Skip briefing
                  </button>
                  <button
                    className={button}
                    onClick={() => {
                      if (chapter < briefings.length - 1) {
                        setChapter(chapter + 1)
                        setProgress(0)
                      } else setStep(1)
                    }}
                  >
                    Continue <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
            {step === 1 &&
              (isGuest ? (
                <div>
                  <p className="mt-5 text-sm leading-7 text-stone-400">
                    The hall welcomes curious travelers. To earn a badge, take a
                    hunt or enter the placement exam, sign in with your osu!
                    account. Guild eligibility is checked by the server.
                  </p>
                  <button onClick={onLogin} className={`${button} mt-8 w-full`}>
                    Sign the register with osu! <ArrowRight size={14} />
                  </button>
                  <button
                    className="mt-4 w-full text-xs text-stone-400"
                    onClick={onClose}
                  >
                    Return to the guild entrance
                  </button>
                </div>
              ) : (
                <div>
                  <p className="mt-4 text-sm leading-7 text-stone-400">
                    Not your osu! username. The name that will live on your
                    contracts, leaderboards and guild records.
                  </p>
                  <label className="mt-7 block text-[10px] uppercase tracking-widest text-amber-200">
                    Adventurer name
                    <input
                      autoFocus
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={32}
                      placeholder="Your name in this realm"
                      className="mt-3 block w-full border border-[#9a8057] bg-[#e3d1b1] px-4 py-4 font-[Cinzel,Georgia,serif] text-base normal-case tracking-normal text-[#33291d] outline-amber-200"
                    />
                  </label>
                  <p className="mt-3 text-[11px] leading-6 text-stone-400">
                    Permanent guild identity · 2–32 characters. Letters,
                    numbers, spaces, apostrophes, hyphens and underscores.
                  </p>
                  <button
                    disabled={!validName}
                    onClick={() => setStep(2)}
                    className={`${button} mt-7 w-full`}
                  >
                    This is my name <ArrowRight size={13} />
                  </button>
                </div>
              ))}
            {step === 2 && (
              <div>
                <p className="mt-4 text-sm leading-7 text-stone-400">
                  A steady ascent or a trial by skill. Your path is yours to
                  choose.
                </p>
                <div className="mt-7 grid gap-3 sm:grid-cols-2">
                  <button
                    onClick={() => {
                      setPath("IRON")
                      setStep(3)
                    }}
                    className="group border border-stone-400/30 bg-stone-400/5 p-5 text-left hover:border-amber-200/50"
                  >
                    <img
                      src="/guild/badges/iron.png"
                      alt="Iron tag"
                      className="mb-5 h-20 w-20 object-contain"
                    />
                    <h3 className="font-[Cinzel,Georgia,serif] text-base">
                      Take the Iron tag
                    </h3>
                    <p className="mt-3 text-xs leading-6 text-stone-400">
                      Begin at Iron. 0 EXP. Every step earned.
                    </p>
                    <Shield size={16} className="mt-5 text-stone-400" />
                  </button>
                  <button
                    onClick={() => {
                      setPath("EXAM")
                      setStep(3)
                    }}
                    className="border border-sky-200/30 bg-sky-200/5 p-5 text-left hover:border-sky-200/60"
                  >
                    <div className="mb-5 grid h-20 w-20 place-items-center border border-sky-200/20 text-sky-200">
                      <Sparkles size={35} />
                    </div>
                    <h3 className="font-[Cinzel,Georgia,serif] text-base text-sky-100">
                      The placement exam
                    </h3>
                    <p className="mt-3 text-xs leading-6 text-stone-400">
                      Six trials. One attempt. A chance to skip ranks.
                    </p>
                    <ArrowRight size={16} className="mt-5 text-sky-200" />
                  </button>
                </div>
              </div>
            )}
            {step === 3 && (
              <div>
                <p className="mt-3 text-xs leading-6 text-stone-400">
                  Select a kingdom on the map. This will be your first Guild home. Your oath is only sealed when you confirm below.
                </p>
                <GuildOathMap kingdoms={kingdoms} selected={kingdom} onSelect={(key) => { setKingdom(key); setOathAccepted(false) }} />
                {selected && (
                  <div className={`${selectedDesign.tokens} mt-5 border border-[var(--guild-edge)] bg-[var(--guild-panel)] p-5 text-[var(--guild-ink)]`}>
                    <div className="flex items-center gap-4">
                      <img src={selectedDesign.icon} alt={`${selected.display_name} Guild insignia`} className="h-16 w-16 object-contain" />
                      <h3 className="font-[family-name:var(--guild-heading-font)] text-2xl">{selected.display_name}</h3>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-amber-200">
                      <MapPinned size={13} />
                      {worldRegions[kingdom]?.capital ?? selected.capital}
                    </div>
                    <p className="mt-2 text-xs leading-6 text-stone-300">
                      {worldRegions[kingdom]?.lore ?? selected.lore}
                    </p>
                    <p className="mt-3 text-[10px] leading-5 text-stone-400">
                      Future travel: {selected.travel_cost_dzp} DZP ·{" "}
                      {selected.travel_duration_hours} hours ·{" "}
                      {selected.cooldown_months}-month cooldown.
                    </p>
                  </div>
                )}
                <div className="mt-5 border border-amber-200/20 p-4 text-xs leading-6 text-stone-300">
                  <p>Register: <strong>{name.trim()}</strong> · {path === "IRON" ? "Iron · 0 EXP" : "One-time Placement Exam"}</p>
                  <label className="mt-3 flex items-start gap-3"><input type="checkbox" checked={oathAccepted} onChange={(event) => setOathAccepted(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-amber-200"/>I have read the charter. I accept my permanent Adventurer Name, the chosen starting kingdom and the duties of a neutral Guild adventurer.</label>
                </div>
                <button
                  disabled={busy || !kingdom || !path || !validName || !oathAccepted}
                  onClick={() => void submit()}
                  className={`${button} mt-6 w-full`}
                >
                  {busy ? "Signing the register…" : "Swear the oath and enter"}{" "}
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="mt-5 border border-red-300/25 bg-red-950/25 p-3 text-xs text-red-200"
              >
                {error}
                <button
                  onClick={() => void loadKingdoms()}
                  className="ml-2 underline"
                >
                  Retry kingdom register
                </button>
              </div>
            )}
            {step > 0 && !busy && (
              <button
                onClick={() => setStep(step - 1)}
                className="mt-6 flex items-center gap-2 text-[10px] text-stone-400"
              >
                <ChevronLeft size={12} /> Back
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
