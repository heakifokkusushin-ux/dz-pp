import { useCallback, useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Coins,
  Crown,
  Flag,
  Hammer,
  LockKeyhole,
  MapPinned,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from "lucide-react"
import { api } from "../../../api/client"
import type { ApiGuildProfile } from "../../../api/guild"
import type {
  ApiHunt,
  ApiHuntAttempt,
  HuntTier,
} from "../../../api/beatmapHunts"
import type { DzpLedgerEntry } from "../shop/shop.types"
import { GuildCreateHunt } from "./GuildCreateHunt"
import { GuildHuntDetails } from "./GuildHuntDetails"
import { GuildPartyPanel } from "./GuildPartyPanel"
import { GuildWarPanel } from "./GuildWarPanel"
import {
  GuildSummons,
  GuildQuestDesk,
  KingdomLeaderboard,
  KingdomWelcome,
} from "./GuildKingdomPanels"
import { GuildWelcomeModal } from "./GuildWelcomeModal"
import { GuildGateTest } from "./GuildGateTest"
import { GuildWorldMap } from "./GuildWorldMap"
import { kingdomThreat } from "./guildWorld"
import { AdminGuildTab } from "../admin/AdminGuildTab"
import { getKingdomDesign, GuildKingdomPrelude } from "./GuildKingdomDesign"
import {
  GuildPromotionModal,
  type GuildPromotionNotification,
} from "./GuildPromotionModal"
import "./guildHall.css"
import {
  guildDemoAvailable,
  guildDemoEvent,
  startGuildDemo,
  isGuildDemoActive,
} from "../../../lib/guildDemo"

type Section = "board" | "desk" | "party" | "map" | "war" | "ranks" | "summons" | "leaderboard" | "administration"
type Kingdom = {
  kingdom: string
  display_name: string
  capital: string
  lore: string
  travel_cost_dzp: number
  travel_duration_hours: number
  cooldown_months: number
}
const ranks = [
  "IRON",
  "COPPER",
  "SILVER",
  "GOLD",
  "PLATINUM",
  "MITHRIL",
  "ORICHALCUM",
  "ADAMANTITE",
]
const rankColors = [
  "text-[var(--guild-muted)]",
  "text-orange-300",
  "text-slate-200",
  "text-[var(--guild-accent)]",
  "text-sky-200",
  "text-cyan-200",
  "text-orange-400",
  "text-purple-300",
]
const tiers: { value: HuntTier; label: string; ranks: string }[] = [
  { value: "BEGINNER", label: "Beginner", ranks: "Iron · Copper" },
  { value: "ADVANCED", label: "Advanced", ranks: "Silver · Gold" },
  { value: "ELITE", label: "Elite", ranks: "Platinum · Mithril" },
  {
    value: "LEGENDARY_MASTER",
    label: "Legendary Master",
    ranks: "Orichalcum · Adamantite",
  },
]
const navigation = [
  { id: "board", label: "Quest board", icon: ScrollText },
  { id: "desk", label: "Adventurer desk", icon: BookOpen },
  { id: "party", label: "The round table", icon: Users },
  { id: "map", label: "World map", icon: MapPinned },
  { id: "summons", label: "War summons", icon: Sparkles },
  { id: "leaderboard", label: "Kingdom leaderboard", icon: Crown },
  { id: "war", label: "Kingdoms war", icon: Swords },
  { id: "ranks", label: "The eight ranks", icon: Shield },
  { id: "administration", label: "Guild administration", icon: Hammer },
] as const
const display = "font-[Cinzel,Georgia,serif]"
const primaryButton =
  "inline-flex items-center justify-center gap-2 border border-amber-300/30 bg-[var(--guild-accent,#fde68a)] px-4 py-2.5 text-xs font-semibold text-[var(--guild-button-ink,#1c1917)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
const secondaryButton =
  "inline-flex items-center justify-center gap-2 border border-[var(--guild-edge)] bg-white/5 px-4 py-2.5 text-xs text-[var(--guild-accent)] transition hover:border-[var(--guild-edge)] hover:bg-white/10 disabled:opacity-40"

function remaining(date: string | null | undefined, now: number) {
  if (!date) return "—"
  const seconds = Math.max(
    0,
    Math.floor((new Date(date).getTime() - now) / 1000),
  )
  const hours = Math.floor(seconds / 3600)
  return `${String(hours).padStart(2, "0")}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
}

function requirementLabels(hunt: ApiHunt) {
  const requirements = hunt.requirements
  const mods = Array.isArray(requirements.requiredMods)
    ? requirements.requiredMods.join(" / ")
    : ""
  return [
    mods === "NM" ? "NM · No Mods" : mods || "FM · Free Mods",
    requirements.fullCombo ? "Full combo" : null,
    typeof requirements.minAccuracy === "number"
      ? `Min ${requirements.minAccuracy}% acc`
      : null,
    typeof requirements.maxMisses === "number"
      ? `Max ${requirements.maxMisses} misses`
      : null,
    typeof requirements.minCombo === "number"
      ? `Min ${requirements.minCombo}× combo`
      : null,
    typeof requirements.minScore === "number"
      ? `Min ${requirements.minScore.toLocaleString()} score`
      : null,
    typeof requirements.minPp === "number"
      ? `Min ${requirements.minPp} pp`
      : null,
    requirements.exactMods ? "Exact mods" : null,
  ].filter(Boolean) as string[]
}

export function GuildPage({
  userId,
  osuId,
  username,
  isAdmin,
}: {
  userId: number
  osuId?: number
  username: string
  isAdmin: boolean
}) {
  const [section, setSection] = useState<Section>("board")
  const [profile, setProfile] = useState<ApiGuildProfile | null>(null)
  const [hunts, setHunts] = useState<ApiHunt[]>([])
  const [personalHunts, setPersonalHunts] = useState<ApiHunt[]>([])
  const [archive, setArchive] = useState<ApiHunt[]>([])
  const [kingdoms, setKingdoms] = useState<Kingdom[]>([])
  const [selectedKingdom, setSelectedKingdom] = useState<string>("")
  const [promotion, setPromotion] = useState<GuildPromotionNotification | null>(
    null,
  )
  const [ledger, setLedger] = useState<DzpLedgerEntry[]>([])
  const [tier, setTier] = useState<HuntTier>("BEGINNER")
  const [search, setSearch] = useState("")
  const [showArchive, setShowArchive] = useState(false)
  const [deskTab, setDeskTab] =
    useState<"posters" | "quests" | "bank" | "reports" | "gate">("posters")
  const [kingdomWelcome, setKingdomWelcome] = useState<{
    kingdom: string
    summoned: boolean
    key: string
  } | null>(null)
  const [summonedVisit, setSummonedVisit] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [detail, setDetail] = useState<{
    hunt: ApiHunt
    leaderboard: ApiHuntAttempt[]
    myHistory: ApiHuntAttempt[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reportId, setReportId] = useState("")
  const [reportReason, setReportReason] = useState("")
  const [now, setNow] = useState(Date.now())
  const requestVersion = useRef(0)
  const trigger = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const identity = profile?.profile
    if (
      !identity?.onboarding_completed ||
      !identity.kingdom ||
      identity.travel_destination
    )
      return
    const key = `osudz:kingdom-welcome:${userId}:${identity.kingdom}:${identity.kingdom_cooldown_until ?? identity.registered_at ?? "first"}`
    if (!sessionStorage.getItem(key))
      setKingdomWelcome({ kingdom: identity.kingdom, summoned: false, key })
  }, [
    profile?.profile.kingdom,
    profile?.profile.onboarding_completed,
    profile?.profile.travel_destination,
    profile?.profile.kingdom_cooldown_until,
    profile?.profile.registered_at,
    userId,
  ])

  function welcomeSummoned() {
    setSummonedVisit(true)
    setKingdomWelcome({ kingdom: "SORCERER_KINGDOM", summoned: true, key: "" })
  }

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current
    setError(null)
    try {
      const profileResult = await api.guild.profile()
      if (version !== requestVersion.current) return
      if (!profileResult.ok) {
        setError(profileResult.error)
        return
      }
      setProfile(profileResult.data)
      const boardOpen =
        profileResult.data.profile.onboarding_completed &&
        !profileResult.data.profile.travel_destination
      const [
        huntsResult,
        kingdomsResult,
        archiveResult,
        notificationResult,
        personalResult,
        warResult,
      ] = await Promise.all([
        boardOpen
          ? api.beatmapHunts.list()
          : Promise.resolve({ ok: true as const, data: [] as ApiHunt[] }),
        api.guild.kingdoms(),
        boardOpen
          ? api.beatmapHunts.claimed()
          : Promise.resolve({ ok: true as const, data: [] as ApiHunt[] }),
        api.guild.notifications(),
        boardOpen
          ? api.beatmapHunts.mine()
          : Promise.resolve({ ok: true as const, data: [] as ApiHunt[] }),
        api.guild.war(),
      ])
      if (version !== requestVersion.current) return
      const failed = [
        huntsResult,
        kingdomsResult,
        archiveResult,
        notificationResult,
        personalResult,
      ].find((result) => !result.ok)
      if (failed && !failed.ok) setError(failed.error)
      if (huntsResult.ok) setHunts(huntsResult.data)
      if (personalResult.ok) setPersonalHunts(personalResult.data)
      if (warResult.ok)
        setSummonedVisit(
          Boolean(
            warResult.data?.viewerSummonsActive &&
              warResult.data?.cycle.phase === "MASCARA",
          ),
        )
      if (kingdomsResult.ok) setKingdoms(kingdomsResult.data)
      if (archiveResult.ok) setArchive(archiveResult.data)
      if (notificationResult.ok)
        setPromotion(
          notificationResult.data.find(
            (item) =>
              !item.read_at &&
              item.kind === "GUILD_RANK_ADJUSTED" &&
              ranks.slice(1).includes(String(item.payload.newRank)),
          ) ?? null,
        )
    } catch {
      if (version === requestVersion.current)
        setError("The guild records could not be reached. Please try again.")
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void refresh()
    const updateDemo = (event: Event) => {
      const target = (event as CustomEvent<{ section: Section }>).detail
        ?.section
      setSummonedVisit(false)
      if (target) setSection(target)
      if (
        (event as CustomEvent<{ deskTab?: string }>).detail?.deskTab ===
        "quests"
      )
        setDeskTab("quests")
      if (
        (event as CustomEvent<{ deskTab?: string }>).detail?.deskTab === "gate"
      )
        setDeskTab("gate")
      setDetail(null)
      setCreateOpen(false)
      setNotice(null)
      void refresh()
    }
    window.addEventListener(guildDemoEvent, updateDemo)
    return () => {
      requestVersion.current++
      window.removeEventListener(guildDemoEvent, updateDemo)
    }
  }, [refresh])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (section !== "desk" || deskTab !== "bank") return
    let live = true
    void api.dzp.history().then((result) => {
      if (!live) return
      if (result.ok) setLedger(result.data)
      else setError(result.error)
    })
    return () => {
      live = false
    }
  }, [section, deskTab])
  useEffect(() => {
    if (!detail && !createOpen) return
    trigger.current = (document.activeElement as HTMLElement)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const modal = document.querySelector<HTMLElement>(".guild-modal-shell")
    modal?.querySelector<HTMLElement>("button:not(:disabled), input")?.focus()
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetail(null)
        setCreateOpen(false)
      }
      if (event.key === "Tab") {
        const elements = modal?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]",
        )
        if (!elements?.length) return
        const first = elements[0]
        const last = elements[elements.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener("keydown", handleKey)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener("keydown", handleKey)
      trigger.current?.focus()
    }
  }, [Boolean(detail), createOpen])

  const perform = async (
    action: () => Promise<{ ok: boolean; error?: string }>,
    success: string,
  ) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await action()
      if (!result.ok) {
        setError(result.error ?? "The Guild could not complete this request.")
        return false
      }
      setNotice(success)
      await refresh()
      return true
    } catch {
      setError("The Guild could not be reached. Please try again.")
      return false
    } finally {
      setBusy(false)
    }
  }
  const openHunt = async (id: string) => {
    setBusy(true)
    setError(null)
    try {
      const result = await api.beatmapHunts.get(id)
      if (result.ok)
        setDetail({
          ...result.data,
          leaderboard: [...result.data.leaderboard].sort(
            (first, second) =>
              Number(second.qualifies) - Number(first.qualifies) ||
              second.score - first.score,
          ),
        })
      else setError(result.error)
    } catch {
      setError("This contract could not be retrieved.")
    } finally {
      setBusy(false)
    }
  }
  const identity = profile?.profile
  useEffect(() => {
    if (!identity?.onboarding_completed) return
    const open = () => {
      const huntId = sessionStorage.getItem("osudz:guild-open-hunt")
      const desk = sessionStorage.getItem("osudz:guild-open-desk")
      if (huntId) {
        sessionStorage.removeItem("osudz:guild-open-hunt")
        void openHunt(huntId)
      }
      if (desk) {
        sessionStorage.removeItem("osudz:guild-open-desk")
        if (desk === "bank" || desk === "quests") {
          setSection("desk")
          setDeskTab(desk)
        } else if (desk === "war" || desk === "party") setSection(desk)
      }
      void refresh()
    }
    open()
    window.addEventListener("osudz:courier-open", open)
    return () => window.removeEventListener("osudz:courier-open", open)
  }, [identity?.onboarding_completed])
  const rankIndex = Math.max(0, ranks.indexOf(identity?.guild_rank ?? "IRON"))
  const kingdom = kingdoms.find((item) => item.kingdom === identity?.kingdom)
  const inTransit = Boolean(identity?.travel_destination)
  const transitLocked = new Set<Section>([
    "board",
    "desk",
    "party",
    "leaderboard",
    "war",
    "ranks",
    "administration",
  ])
  const onCooldown = Boolean(
    identity?.kingdom_cooldown_until &&
      new Date(identity.kingdom_cooldown_until).getTime() > now,
  )
  const filtered = (showArchive ? archive : hunts).filter(
    (hunt) =>
      hunt.tier === tier &&
      `${hunt.beatmap.title} ${hunt.beatmap.artist} ${hunt.description}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  const ownHunts = personalHunts
  const presentedKingdom =
    summonedVisit && ["war", "summons"].includes(section)
      ? "SORCERER_KINGDOM"
      : identity?.kingdom
  const design = getKingdomDesign(presentedKingdom)

  return (
    <div
      data-guild-kingdom={presentedKingdom ?? "SORCERER_KINGDOM"}
      className={`${design.tokens} min-h-screen bg-[var(--guild-canvas)] text-[var(--guild-ink)] selection:bg-amber-200/30 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-4 [&_button]:focus-visible:outline-[var(--guild-accent)]`}
    >
      <div className="relative isolate min-h-64 overflow-hidden border-b border-[var(--guild-edge)] text-[#e9e3d5] [--guild-muted:#c4bdb2] [--guild-accent:#fde1b3]">
        <img
          src={design.image}
          alt={`${design.name} guild interior`}
          className="absolute inset-0 -z-20 h-full w-full object-cover object-[50%_60%]"
        />
        <div
          className={`absolute inset-0 -z-10 bg-gradient-to-r ${design.hero}`}
        />
        <div
          className={`absolute inset-0 -z-10 bg-gradient-to-t ${design.fade} to-transparent`}
        />
        <div className="mx-auto flex max-w-[1440px] items-end justify-between gap-6 px-5 py-10 sm:px-9 lg:px-12 lg:py-14">
          <div>
            <div className="mb-4 flex items-center gap-2 text-[10px] uppercase tracking-[.28em] text-[var(--guild-accent)]/80">
              <span className="h-px w-7 bg-amber-200/50" /> osu!dz · A different
              kind of challenge
            </div>
            <h1 className={`${display} text-3xl leading-tight sm:text-5xl`}>
              {design.title}
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--guild-muted)]">
              {design.tagline}
            </p>
            <div className="mt-6 flex items-center gap-2 text-xs text-[var(--guild-accent)]/80">
              <MapPinned size={14} />
              {summonedVisit && presentedKingdom !== identity?.kingdom
                ? "E-Rantel · temporary War Summons visit"
                : kingdom
                  ? `${kingdom.capital} · ${kingdom.display_name}`
                  : "Four kingdoms. One guild."}
              <span className="mx-2 text-[var(--guild-accent)]/25">/</span>
              <span className="text-[var(--guild-muted)]">Adventurer hall</span>
            </div>
          </div>
          <img
            src={design.icon}
            alt={`${design.name} Guild insignia`}
            className="hidden h-32 w-32 object-contain opacity-90 md:block"
          />
        </div>
      </div>
      <div className="mx-auto grid max-w-[1440px] gap-8 px-5 pb-16 pt-6 sm:px-9 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-9 lg:px-12">
        <aside className="min-w-0">
          <div className="relative border border-[var(--guild-edge)] bg-[var(--guild-panel)] p-5 text-center shadow-xl">
            <div className="absolute left-2 top-2 h-3 w-3 border-l border-t border-[var(--guild-edge)]" />
            <div className="absolute bottom-2 right-2 h-3 w-3 border-b border-r border-[var(--guild-edge)]" />
            <div className="text-[9px] uppercase tracking-[.25em] text-[var(--guild-muted)]">
              {design.profileLabel}
            </div>
            <img
              src={profile?.badgeAsset ?? "/guild/badges/iron.png"}
              alt={`${identity?.guild_rank ?? "Iron"} rank badge`}
              className="mx-auto my-5 h-24 w-24 object-contain"
            />
            <h2 className={`${display} text-xl`}>
              {identity?.adventurer_name ?? username}
            </h2>
            <div
              className={`mt-2 text-[10px] uppercase tracking-[.22em] ${
                presentedKingdom === "ROBLE_HOLY_KINGDOM"
                  ? "text-teal-800"
                  : rankColors[rankIndex]
              }`}
            >
              {identity?.guild_rank ?? "Unregistered"} adventurer
            </div>
            <div className="mt-6 flex justify-between text-[10px] text-[var(--guild-muted)]">
              <span>Guild EXP</span>
              <span className="font-mono text-[var(--guild-ink)]">
                {identity?.guild_exp.toLocaleString() ?? "—"}
                {profile?.nextRankExp
                  ? ` / ${profile.nextRankExp.toLocaleString()}`
                  : ""}
              </span>
            </div>
            <progress
              aria-label="Progress to next guild rank"
              max={100}
              value={profile?.progressPercent ?? 0}
              className="mt-2 h-1.5 w-full overflow-hidden rounded-none [&::-webkit-progress-bar]:bg-stone-700 [&::-webkit-progress-value]:bg-[var(--guild-accent)] [&::-moz-progress-bar]:bg-[var(--guild-accent)]"
            />
            <p className="mt-2 text-left text-[10px] text-[var(--guild-muted)]">
              {profile?.nextRank
                ? `Next badge: ${profile.nextRank}`
                : profile
                  ? "The highest rank"
                  : "Awaiting guild records"}
            </p>
            <div className="mt-5 grid grid-cols-2 border-t border-[var(--guild-edge)] pt-4 text-left">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[var(--guild-muted)]">
                  EXP multiplier
                </div>
                <div className="mt-1 text-sm text-[var(--guild-accent)]">
                  {profile ? `${profile.rankMultiplier}×` : "—"}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[var(--guild-muted)]">
                  Guild debt
                </div>
                <div className="mt-1 text-sm">
                  {profile?.loan
                    ? `${profile.loan.remainingDzp.toLocaleString()} DZP`
                    : profile
                      ? "None"
                      : "—"}
                </div>
              </div>
            </div>
            {profile?.demotionWarning && (
              <div
                role="alert"
                className="mt-4 border border-red-400/30 bg-red-950/30 p-3 text-left text-xs text-red-300"
              >
                <div className="font-semibold">Demotion warning</div>
                <div className="mt-1 font-mono">
                  {remaining(profile.demotionWarning.expiresAt, now)}
                </div>
              </div>
            )}
          </div>
          <div className="mb-3 mt-7 text-[9px] uppercase tracking-[.25em] text-[var(--guild-muted)]">
            Within the guild
          </div>
          <nav
            aria-label="Guild sections"
            className="grid grid-cols-2 gap-1 lg:grid-cols-1"
          >
            {navigation
              .filter(
                (item) =>
                  item.id !== "administration" ||
                  isAdmin ||
                  isGuildDemoActive(),
              )
              .map((item) =>
                (() => {
                  const disabled = inTransit && transitLocked.has(item.id)
                  return (
                    <button
                      key={item.id}
                      aria-current={section === item.id ? "page" : undefined}
                      disabled={disabled}
                      onClick={() => {
                        if (disabled) return
                        setSection(item.id)
                        setNotice(null)
                      }}
                      className={`flex items-center gap-3 border-l-2 px-3 py-3 text-left text-xs transition ${
                        section === item.id
                          ? "border-amber-200 bg-amber-200/5 text-[var(--guild-accent)]"
                          : "border-transparent text-[var(--guild-muted)] hover:bg-white/5 hover:text-[var(--guild-ink)]"
                      }`}
                    >
                      <item.icon size={16} />
                      <span>{item.label}</span>
                      {item.id === "party" && rankIndex < 4 ? (
                        <LockKeyhole size={12} className="ml-auto" />
                      ) : (
                        section === item.id && (
                          <ChevronRight size={13} className="ml-auto" />
                        )
                      )}
                      {disabled && (
                        <span className="ml-auto text-[8px] uppercase tracking-wider text-[var(--guild-muted)]">
                          On road
                        </span>
                      )}
                    </button>
                  )
                })(),
              )}
          </nav>
          <div className="mt-7 hidden border-t border-[var(--guild-edge)] pt-5 lg:block">
            <p className={`${display} text-sm text-[var(--guild-muted)]`}>
              “Strength is not given.
              <br />
              It is proven.”
            </p>
            <p className="mt-3 text-[9px] uppercase tracking-[.2em] text-[var(--guild-muted)]">
              The guild master
            </p>
          </div>
        </aside>
        <main className="min-w-0">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-4 border border-red-300/25 bg-red-950/30 p-4 text-xs text-red-200"
            >
              <span>{error}</span>
              <button
                onClick={() => void refresh()}
                className="flex shrink-0 items-center gap-2"
              >
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="mb-5 flex items-center justify-between border border-emerald-200/20 bg-emerald-950/30 p-4 text-xs text-[var(--guild-positive)]"
            >
              <span>{notice}</span>
              <button
                aria-label="Dismiss notice"
                onClick={() => setNotice(null)}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {inTransit &&
          section !== "war" &&
          section !== "summons" &&
          section !== "map" ? (
            <section className="relative grid min-h-[480px] place-items-center overflow-hidden border border-[var(--guild-edge)] bg-stone-950 p-8 text-center">
              <img
                src="/guild/scenes/worldmap.jpg"
                alt="The continent along your travel route"
                className="absolute inset-0 h-full w-full object-cover opacity-15"
              />
              <div className="relative">
                <MapPinned
                  className="mx-auto mb-5 text-[var(--guild-accent)]"
                  size={36}
                />
                <div className="text-[10px] uppercase tracking-[.3em] text-[var(--guild-accent)]">
                  The road calls
                </div>
                <h2 className={`${display} mt-4 text-3xl`}>In transit</h2>
                <p className="mt-4 text-sm text-[var(--guild-muted)]">
                  Traveling to{" "}
                  {kingdoms.find(
                    (item) => item.kingdom === identity?.travel_destination,
                  )?.display_name ?? identity?.travel_destination}
                  . The quest board is closed until you arrive.
                </p>
                <div className="mt-8 font-mono text-4xl text-[var(--guild-accent)]">
                  {remaining(identity?.travel_arrives_at, now)}
                </div>
                <button
                  className={`${secondaryButton} mt-6`}
                  onClick={() => void refresh()}
                >
                  Check arrival
                </button>
              </div>
            </section>
          ) : (
            <>
              {section === "summons" && (
                <GuildSummons
                  onArrived={welcomeSummoned}
                  onQuests={() => setSection("war")}
                />
              )}
              {section === "administration" &&
                (isAdmin || isGuildDemoActive()) && (
                  <div className="min-w-0 overflow-x-auto border border-[var(--guild-edge)] bg-[#101718] p-4 text-[#e9e3d5] [--guild-accent:#fde68a] [--guild-ink:#e9e3d5] [--guild-muted:#a8a29e] sm:p-6">
                    <SectionHeading
                      eyebrow={
                        isGuildDemoActive()
                          ? "Mocker · isolated administration preview"
                          : "Guild authority"
                      }
                      title="Guild Administration"
                    />
                    <AdminGuildTab />
                  </div>
                )}
              {section === "leaderboard" && (
                <KingdomLeaderboard
                  kingdom={identity?.kingdom ?? ""}
                  userId={userId}
                />
              )}
              {section === "board" && (
                <>
                  <GuildKingdomPrelude
                    kingdom={presentedKingdom}
                    name={identity?.adventurer_name ?? username}
                    onExplore={() => {
                      setSelectedKingdom(identity?.kingdom ?? "")
                      setSection("map")
                    }}
                    onGate={() => {
                      setDeskTab("gate")
                      setSection("desk")
                    }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[9px] uppercase tracking-[.25em] text-[var(--guild-accent)]/65">
                        Contracts of the realm
                      </div>
                      <h2 className={`${display} mt-2 text-2xl sm:text-3xl`}>
                        The Quest Board
                      </h2>
                    </div>
                    <button
                      disabled={busy || !identity?.onboarding_completed}
                      onClick={() => setCreateOpen(true)}
                      className={primaryButton}
                    >
                      <Plus size={15} /> Post a hunt
                    </button>
                  </div>
                  <p className="mt-3 text-xs leading-6 text-[var(--guild-muted)]">
                    Choose your contract carefully, adventurer. Glory has a
                    price.
                  </p>
                  <div className="my-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-[var(--guild-edge)] py-4 text-[11px] text-[var(--guild-muted)]">
                    <span className="flex items-center gap-2">
                      <ScrollText
                        size={14}
                        className="text-[var(--guild-accent)]/70"
                      />
                      <b className="text-[var(--guild-ink)]">
                        {loading ? "—" : hunts.length}
                      </b>{" "}
                      open contracts
                    </span>
                    <span className="flex items-center gap-2">
                      <Coins
                        size={14}
                        className="text-[var(--guild-accent)]/70"
                      />
                      <b className="text-[var(--guild-ink)]">
                        {loading
                          ? "—"
                          : hunts
                              .reduce(
                                (total, hunt) => total + hunt.bountyDzp,
                                0,
                              )
                              .toLocaleString()}
                      </b>{" "}
                      DZP in bounties
                    </span>
                    <span className="ml-auto flex items-center gap-2 text-[10px]">
                      <Shield size={13} /> osu! score verification
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                    role="tablist"
                    aria-label="Quest tier"
                  >
                    {tiers.map((item, index) => (
                      <button
                        key={item.value}
                        role="tab"
                        aria-selected={tier === item.value}
                        onClick={() => setTier(item.value)}
                        className={`border px-3 py-3 text-left transition ${
                          tier === item.value
                            ? "border-[var(--guild-edge)] bg-amber-200/10"
                            : "border-white/10 bg-white/[.02] hover:border-[var(--guild-edge)]"
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs">
                          <img
                            src={`/guild/badges/${ranks[index * 2].toLowerCase()}.png`}
                            alt=""
                            className="h-6 w-6 object-contain"
                          />
                          <span
                            className={
                              tier === item.value
                                ? "text-[var(--guild-accent)]"
                                : "text-[var(--guild-muted)]"
                            }
                          >
                            {item.label}
                          </span>
                        </div>
                        <div className="mt-2 pl-8 text-[9px] text-[var(--guild-muted)]">
                          {item.ranks}
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="mb-5 mt-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-4 text-[11px]">
                      <button
                        onClick={() => setShowArchive(false)}
                        aria-pressed={!showArchive}
                        className={
                          !showArchive
                            ? "text-[var(--guild-accent)]"
                            : "text-[var(--guild-muted)]"
                        }
                      >
                        Active contracts
                      </button>
                      <button
                        onClick={() => setShowArchive(true)}
                        aria-pressed={showArchive}
                        className={
                          showArchive
                            ? "text-[var(--guild-accent)]"
                            : "text-[var(--guild-muted)]"
                        }
                      >
                        Sealed archive
                      </button>
                    </div>
                    <label className="flex items-center gap-2 border border-white/10 bg-black/20 px-3 py-2 text-[var(--guild-muted)]">
                      <Search size={13} />
                      <input
                        aria-label="Search contracts"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Find a contract…"
                        className="w-40 bg-transparent text-xs outline-none"
                      />
                    </label>
                  </div>
                  <div
                    className={`relative min-h-72 border-[6px] border-[var(--guild-frame)] bg-[var(--guild-board)] p-4 shadow-[inset_0_0_60px_#0008,0_12px_35px_#0003] sm:p-7 ${design.board}`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[url('/guild/scenes/quest-board.jpg')] bg-cover opacity-[.08]"
                    />
                    <div className="relative mb-7 flex items-center justify-center gap-4">
                      <span className="h-px w-12 bg-amber-200/20" />
                      <span
                        className={`${display} text-sm text-[var(--guild-accent)]/80`}
                      >
                        {showArchive
                          ? "The sealed records"
                          : `${tiers.find((item) => item.value === tier)?.label} contracts`}
                      </span>
                      <span className="h-px w-12 bg-amber-200/20" />
                    </div>
                    <div className="relative grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                      {filtered.map((hunt, index) => (
                        <button
                          key={hunt.id}
                          disabled={busy}
                          onClick={() => void openHunt(hunt.id)}
                          className={`group relative flex min-h-80 flex-col border border-[#9c8259] bg-[var(--guild-paper)] p-4 text-left text-[#322b20] shadow-[3px_7px_15px_#0007] transition duration-200 hover:-translate-y-1 hover:rotate-0 ${
                            presentedKingdom !== "BAHARUTH" && index % 3 === 0
                              ? "-rotate-1"
                              : presentedKingdom !== "BAHARUTH" &&
                                  index % 3 === 2
                                ? "rotate-1"
                                : ""
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="absolute -top-1.5 left-1/2 h-3 w-3 rounded-full border border-[#b7aa87] bg-[#565345] shadow-md"
                          />
                          <div className="flex justify-between border-b border-[#5a4630]/25 pb-3 text-[8px] uppercase tracking-[.15em]">
                            <span>
                              {kingdomThreat(
                                presentedKingdom,
                                hunt.beatmap.stars,
                              )}{" "}
                              · {hunt.tier.replace(/_/g, " ")}
                            </span>
                            <span>★ {hunt.beatmap.stars.toFixed(2)}</span>
                          </div>
                          <div
                            className={`${display} mt-3 text-center text-lg font-semibold`}
                          >
                            {hunt.huntType === "BEATMAP_CHALLENGE"
                              ? "Quest"
                              : "Wanted"}
                          </div>
                          <div className="mt-3 h-28 overflow-hidden border border-[#5a4630]/30 bg-[#a49479]">
                            {hunt.beatmap.coverUrl ? (
                              <img
                                src={hunt.beatmap.coverUrl}
                                alt={`${hunt.beatmap.artist} — ${hunt.beatmap.title}`}
                                className="h-full w-full object-cover saturate-50 sepia-30 transition group-hover:saturate-100"
                              />
                            ) : (
                              <Swords
                                className="mx-auto h-full opacity-40"
                                size={32}
                              />
                            )}
                          </div>
                          <h3
                            className={`${display} mt-3 text-base font-semibold leading-6`}
                          >
                            {hunt.beatmap.title}
                          </h3>
                          <p className="mt-1 text-[10px] opacity-75">
                            {hunt.beatmap.artist} ·{" "}
                            {hunt.beatmap.difficultyName}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {requirementLabels(hunt).map((label) => (
                              <span
                                key={label}
                                className="border border-[#5a4630]/25 bg-[#5a4630]/5 px-1.5 py-1 text-[9px] font-semibold"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                          <div className="mt-auto flex items-end justify-between border-t border-[#5a4630]/25 pt-3">
                            <div>
                              <div className="mt-4 text-[8px] uppercase tracking-wider">
                                {hunt.huntType.replace(/_/g, " ")}
                              </div>
                              <div
                                className={`${display} mt-1 text-xl font-semibold`}
                              >
                                {hunt.bountyDzp.toLocaleString()}{" "}
                                <span className="text-xs">DZP</span>
                              </div>
                            </div>
                            <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-red-950/30 bg-[#812e29] text-[#e7c7a0] shadow-md">
                              <ScrollText size={17} />
                            </span>
                          </div>
                          {hunt.reinforceCount > 0 && (
                            <span className="mt-2 ml-auto inline-flex items-center gap-1.5 border border-amber-300/50 bg-slate-900 px-2 py-1 text-[9px] font-bold text-amber-100 shadow-[0_0_10px_#c69b4550]">
                              <Shield size={12} /> Reinforced x
                              {hunt.reinforceCount}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    {!filtered.length && (
                      <div className="relative grid min-h-52 place-items-center border border-dashed border-[var(--guild-edge)] p-6 text-center">
                        <div>
                          <ScrollText
                            className="mx-auto mb-4 text-[var(--guild-accent)]/40"
                            size={30}
                          />
                          <h3
                            className={`${display} text-lg text-[var(--guild-accent)]`}
                          >
                            {loading
                              ? "Opening the guild records…"
                              : search
                                ? "No matching contracts"
                                : showArchive
                                  ? "No sealed records in this tier"
                                  : "The board awaits its next hunt"}
                          </h3>
                          <p className="mx-auto mt-3 max-w-sm text-xs leading-6 text-[var(--guild-muted)]">
                            {loading
                              ? "Fetching your kingdom, rank and contracts."
                              : "Only real guild contracts appear here. Try another tier or bring a new challenge to the hall."}
                          </p>
                          {!loading && !showArchive && (
                            <button
                              disabled={!identity?.onboarding_completed}
                              onClick={() => setCreateOpen(true)}
                              className={`${secondaryButton} mt-5`}
                            >
                              <Plus size={14} /> Pin the first poster
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mt-6 flex gap-3 border border-[var(--guild-edge)] bg-amber-200/[.025] p-4">
                    <Flag
                      className="mt-0.5 shrink-0 text-[var(--guild-accent)]/60"
                      size={16}
                    />
                    <div>
                      <h3 className="text-xs text-[var(--guild-accent)]">
                        A word from the guild master
                      </h3>
                      <p className="mt-1 text-[11px] leading-6 text-[var(--guild-muted)]">
                        Read every requirement before importing a score. Failed
                        and terrible attempts can cost Guild EXP. Completed
                        contracts are sealed; their records remain intact.
                      </p>
                    </div>
                  </div>
                </>
              )}
              {section === "desk" && (
                <section>
                  <SectionHeading
                    eyebrow="Your place in the ledger"
                    title="The Adventurer Desk"
                  />
                  <div className="mt-6 flex flex-wrap gap-2">
                    {([
                      "posters",
                      "quests",
                      "bank",
                      "reports",
                      "gate",
                    ] as const).map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setDeskTab(tab)}
                        aria-pressed={deskTab === tab}
                        className={
                          deskTab === tab ? primaryButton : secondaryButton
                        }
                      >
                        {
                          {
                            posters: "My posters",
                            quests: "Quests",
                            bank: "Banking ledger",
                            reports: "Moderation",
                            gate: "The Gate Test",
                          }[tab]
                        }
                      </button>
                    ))}
                  </div>
                  {deskTab === "quests" && (
                    <GuildQuestDesk onClaimed={() => void refresh()} />
                  )}
                  {deskTab === "posters" && (
                    <div className="mt-6 space-y-3">
                      <button
                        disabled={!identity?.onboarding_completed || busy}
                        onClick={() => setCreateOpen(true)}
                        className={primaryButton}
                      >
                        <Plus size={14} /> Create a hunt
                      </button>
                      {!ownHunts.length && (
                        <p className="border border-white/10 p-6 text-sm text-[var(--guild-muted)]">
                          You have no active posters. Your next contract begins
                          here.
                        </p>
                      )}
                      {ownHunts.map((hunt) => (
                        <div
                          key={hunt.id}
                          className="flex flex-wrap justify-between gap-4 border border-[var(--guild-edge)] bg-white/[.02] p-5"
                        >
                          <div>
                            <h3 className={`${display} text-lg`}>
                              {hunt.beatmap.title}
                            </h3>
                            <p className="mt-2 text-xs text-[var(--guild-muted)]">
                              {hunt.bountyDzp.toLocaleString()} DZP ·{" "}
                              {hunt.status} · {hunt.tier.replace(/_/g, " ")}
                            </p>
                            {hunt.reinforceCount > 0 && (
                              <span className="mt-2 inline-flex items-center gap-1.5 text-[10px] text-amber-200">
                                <Shield size={12} /> Reinforced x
                                {hunt.reinforceCount}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              disabled={busy}
                              onClick={() => void openHunt(hunt.id)}
                              className={secondaryButton}
                            >
                              View
                            </button>
                            {hunt.upgradeRequiredDzp > 0 && (
                              <>
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    void perform(
                                      () =>
                                        api.beatmapHunts.payUpgrade(hunt.id),
                                      "Tier upgrade paid.",
                                    )
                                  }
                                  className={secondaryButton}
                                >
                                  <Hammer size={12} /> Upgrade ·{" "}
                                  {hunt.upgradeRequiredDzp} DZP
                                </button>
                                <button
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Borrow ${hunt.upgradeRequiredDzp} DZP from the Guild to upgrade this hunt? This creates a repayable Guild debt.`,
                                      )
                                    )
                                      void perform(
                                        () =>
                                          api.beatmapHunts.takeUpgradeLoan(
                                            hunt.id,
                                          ),
                                        "Guild loan issued.",
                                      )
                                  }}
                                  className={secondaryButton}
                                >
                                  Guild loan
                                </button>
                              </>
                            )}
                            {hunt.status === "ACTIVE" && (
                              <button
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm("Cancel this active hunt?")
                                  )
                                    void perform(
                                      () => api.beatmapHunts.cancel(hunt.id),
                                      "Contract cancelled.",
                                    )
                                }}
                                className={secondaryButton}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {deskTab === "bank" && (
                    <div className="mt-6 border border-[var(--guild-edge)] p-5">
                      <div className="flex items-center gap-3">
                        <Coins
                          size={22}
                          className="text-[var(--guild-accent)]"
                        />
                        <div>
                          <h3 className={`${display} text-xl`}>
                            The Guild Ledger
                          </h3>
                          <p className="mt-2 text-xs leading-6 text-[var(--guild-muted)]">
                            Claim completed bounties from the Quests tab. The
                            ledger does not alter your Duel balance.
                          </p>
                        </div>
                      </div>
                      {ledger.length ? (
                        <>
                          <div className="mt-6 border-y border-[var(--guild-edge)] py-4">
                            <span className="text-[10px] uppercase tracking-wider text-[var(--guild-muted)]">
                              Spendable DZP · current season
                            </span>
                            <div className="mt-2 font-mono text-2xl text-[var(--guild-accent)]">
                              {ledger
                                .filter((entry) => entry.spendable)
                                .reduce(
                                  (total, entry) => total + entry.amountDzp,
                                  0,
                                )
                                .toLocaleString()}{" "}
                              DZP
                            </div>
                          </div>
                          <div className="mt-6 divide-y divide-white/10">
                            {ledger.map((entry) => (
                              <div
                                key={entry.id}
                                className="flex justify-between gap-4 py-4 text-xs"
                              >
                                <div>
                                  <div>{entry.description}</div>
                                  <div className="mt-2 text-[var(--guild-muted)]">
                                    {new Date(
                                      entry.createdAt,
                                    ).toLocaleDateString()}{" "}
                                    ·{" "}
                                    {entry.spendable
                                      ? "Current season"
                                      : "Archived season"}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 font-mono ${
                                    entry.amountDzp > 0
                                      ? "text-[var(--guild-positive)]"
                                      : "text-[var(--guild-muted)]"
                                  }`}
                                >
                                  {entry.amountDzp > 0 ? "+" : ""}
                                  {entry.amountDzp.toLocaleString()} DZP
                                </span>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="mt-8 text-xs text-[var(--guild-muted)]">
                          No ledger entries to display.
                        </p>
                      )}
                    </div>
                  )}
                  {deskTab === "reports" && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault()
                        void perform(
                          () =>
                            api.beatmapHunts.reportAttempt(
                              reportId.trim(),
                              reportReason.trim(),
                            ),
                          "Report submitted to Guild moderation.",
                        ).then((success) => {
                          if (success) {
                            setReportId("")
                            setReportReason("")
                          }
                        })
                      }}
                      className="mt-6 space-y-5 border border-[var(--guild-edge)] p-6"
                    >
                      <h3 className={`${display} text-xl`}>
                        Report a suspicious attempt
                      </h3>
                      <p className="text-xs leading-6 text-[var(--guild-muted)]">
                        Provide an attempt ID and evidence. Reports are sent
                        privately to Guild moderators.
                      </p>
                      <label className="block text-xs">
                        Attempt ID
                        <input
                          required
                          value={reportId}
                          onChange={(event) => setReportId(event.target.value)}
                          className="mt-2 block w-full border border-white/20 bg-black/20 p-3 outline-amber-200"
                        />
                      </label>
                      <label className="block text-xs">
                        Reason and evidence
                        <textarea
                          required
                          minLength={5}
                          value={reportReason}
                          onChange={(event) =>
                            setReportReason(event.target.value)
                          }
                          rows={4}
                          className="mt-2 block w-full border border-white/20 bg-black/20 p-3 outline-amber-200"
                        />
                      </label>
                      <button
                        disabled={
                          busy ||
                          !reportId.trim() ||
                          reportReason.trim().length < 5
                        }
                        className={primaryButton}
                      >
                        <Flag size={14} /> Submit report
                      </button>
                    </form>
                  )}
                  {deskTab === "gate" && (
                    <GuildGateTest onChanged={() => void refresh()} />
                  )}
                </section>
              )}
              {section === "party" && (
                <section>
                  <SectionHeading
                    eyebrow="No legend is written alone"
                    title="The Round Table"
                  />
                  <p className="mt-3 text-xs leading-6 text-[var(--guild-muted)]">
                    A party earns a 25% Quest EXP bonus. Each passive member
                    receives 5%; qualifying members split the remaining EXP by
                    verified score.
                  </p>
                  {rankIndex >= 4 ? (
                    <div
                      className={`${getKingdomDesign("SORCERER_KINGDOM").tokens} bg-[#101210] p-4`}
                    >
                      <GuildPartyPanel unlocked userId={userId} />
                    </div>
                  ) : (
                    <div className="relative mt-7 grid min-h-80 place-items-center overflow-hidden border border-stone-600/30 bg-stone-950 p-8 text-center">
                      <div
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-5 w-full -rotate-12 border-y-4 border-dashed border-stone-600/30"
                      />
                      <div className="relative">
                        <LockKeyhole
                          className="mx-auto mb-5 text-[var(--guild-muted)]"
                          size={32}
                        />
                        <h3 className={`${display} text-2xl`}>
                          A seat must be earned
                        </h3>
                        <p className="mt-4 text-sm text-[var(--guild-muted)]">
                          Parties unlock at Platinum rank.
                        </p>
                        <button
                          onClick={() => setSection("ranks")}
                          className={`${secondaryButton} mt-6`}
                        >
                          Explore the ranks <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
              {section === "map" && (
                <GuildWorldMap
                  kingdoms={kingdoms}
                  current={identity?.kingdom}
                  selected={selectedKingdom}
                  onSelect={setSelectedKingdom}
                  cooldownUntil={identity?.kingdom_cooldown_until}
                  inTransit={inTransit}
                  busy={busy}
                  registered={Boolean(identity?.onboarding_completed)}
                  hunts={hunts}
                  onTravel={(key) => {
                    void perform(
                      () => api.guild.travel(key),
                      "Your journey has begun.",
                    )
                  }}
                  onBoard={() => setSection("board")}
                  onLeaderboard={() => setSection("leaderboard")}
                />
              )}
              {section === "war" && (
                <section
                  className={`${getKingdomDesign("SORCERER_KINGDOM").tokens} bg-[#101210] p-4 text-[#e9e3d5]`}
                >
                  <div className="relative overflow-hidden border border-purple-200/15 p-7 sm:p-10">
                    <img
                      src="/guild/scenes/throne.jpg"
                      alt="The throne hall of E-Rantel"
                      className="absolute inset-0 h-full w-full object-cover opacity-25"
                    />
                    <div className="relative">
                      <Crown
                        className="mb-4 text-[var(--guild-accent)]"
                        size={30}
                      />
                      <SectionHeading
                        eyebrow="A summons from E-Rantel"
                        title="The Kingdoms War"
                      />
                      <p className="mt-4 max-w-lg text-xs leading-6 text-[var(--guild-muted)]">
                        Four kingdoms. Twelve contenders. Ten Throne Quests.
                        Stand before the throne and prove who deserves to lead.
                      </p>
                    </div>
                  </div>
                  <GuildWarPanel
                    userId={userId}
                    kingdom={identity?.kingdom}
                    inTransit={inTransit}
                    onOpenSummons={() => setSection("summons")}
                  />
                </section>
              )}
              {section === "ranks" && (
                <section>
                  <SectionHeading
                    eyebrow="From rusted iron to legend"
                    title="The Eight Ranks"
                  />
                  <p className="mt-3 text-xs leading-6 text-[var(--guild-muted)]">
                    Rank is earned through Guild EXP and qualified contracts.
                    Family boundaries require more than experience alone.
                  </p>
                  <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {ranks.map((rank, index) => (
                      <div
                        key={rank}
                        className={`relative border p-5 text-center ${
                          rank === identity?.guild_rank
                            ? "border-[var(--guild-edge)] bg-amber-200/5"
                            : "border-white/10 bg-white/[.02]"
                        }`}
                      >
                        <div className="text-[9px] uppercase tracking-widest text-[var(--guild-muted)]">
                          Rank {String(index + 1).padStart(2, "0")}
                        </div>
                        <img
                          src={`/guild/badges/${rank.toLowerCase()}.png`}
                          alt={`${rank} rank badge`}
                          className="mx-auto my-5 h-24 w-24 object-contain"
                        />
                        <h3
                          className={`${display} text-sm ${
                            presentedKingdom === "ROBLE_HOLY_KINGDOM"
                              ? "text-teal-800"
                              : rankColors[index]
                          }`}
                        >
                          {rank}
                        </h3>
                        <p className="mt-2 text-[10px] text-[var(--guild-muted)]">
                          {tiers[Math.floor(index / 2)].label} family
                        </p>
                        {rank === identity?.guild_rank && (
                          <div className="mt-3 text-[9px] uppercase tracking-wider text-[var(--guild-accent)]">
                            Your current badge
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          <footer className="mt-10 flex flex-wrap justify-between gap-3 border-t border-[var(--guild-edge)] pt-5 text-[9px] uppercase tracking-[.18em] text-[var(--guild-muted)]">
            <span>The Adventurer Guild · osu!dz</span>
            <span>Contracts honored. Legends remembered.</span>
          </footer>
        </main>
      </div>
      {kingdomWelcome &&
        identity?.onboarding_completed &&
        !promotion &&
        !detail &&
        !createOpen && (
          <KingdomWelcome
            kingdom={kingdomWelcome.kingdom}
            name={identity.adventurer_name ?? username}
            summoned={kingdomWelcome.summoned}
            onEnter={(destination) => {
              if (kingdomWelcome.key)
                sessionStorage.setItem(kingdomWelcome.key, "1")
              if (destination === "map")
                setSelectedKingdom(kingdomWelcome.kingdom)
              setSection(
                destination === "board" && kingdomWelcome.summoned
                  ? "war"
                  : destination,
              )
              setKingdomWelcome(null)
            }}
          />
        )}
      {profile && !identity?.onboarding_completed && (
        <GuildWelcomeModal
          onClose={() => {}}
          onOpenGuild={() => {
            void refresh()
          }}
        />
      )}
      {createOpen && (
        <GuildCreateHunt
          onClose={() => setCreateOpen(false)}
          onCreated={(hunt) => {
            setCreateOpen(false)
            setNotice(
              hunt.status === "PENDING_UPGRADE"
                ? "Your hunt requires a tier upgrade before it can be published."
                : "Your hunt has been pinned to the board.",
            )
            void refresh()
            if (hunt.status === "PENDING_UPGRADE") void openHunt(hunt.id)
          }}
        />
      )}
      {detail && (
        <GuildHuntDetails
          hunt={detail.hunt}
          leaderboard={detail.leaderboard}
          history={detail.myHistory}
          isOwner={detail.hunt.poster.userId === userId}
          isTarget={
            detail.hunt.huntType !== "BEATMAP_CHALLENGE" &&
            detail.hunt.targetScore?.userId === osuId
          }
          onClose={() => setDetail(null)}
          onRefresh={async () => {
            await openHunt(detail.hunt.id)
            await refresh()
          }}
        />
      )}
      {promotion && (
        <GuildPromotionModal
          notification={promotion}
          onClose={() => {
            void perform(
              () => api.guild.readNotification(promotion.id),
              "Your new badge has been accepted.",
            ).then((success) => {
              if (success) setPromotion(null)
            })
          }}
        />
      )}
    </div>
  )
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-[.25em] text-[var(--guild-accent)]/65">
        {eyebrow}
      </div>
      <h2 className={`${display} mt-2 text-2xl sm:text-3xl`}>{title}</h2>
    </div>
  )
}

export function GuildEntrance({ onLogin }: { onLogin: () => void }) {
  const [briefingOpen, setBriefingOpen] = useState(false)
  return (
    <div className="relative isolate grid min-h-[calc(100dvh-90px)] place-items-center overflow-hidden bg-[#101210] px-6 py-16 text-stone-200">
      <img
        src="/guild/scenes/hall.png"
        alt="An immense dark hall with kingdom banners"
        className="absolute inset-0 -z-20 h-full w-full object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-[#101210]/75" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#101210] via-transparent to-[#101210]/30" />
      <div className="max-w-2xl text-center">
        <img
          src="/guild/guild-icon.png"
          alt="Adventurer Guild insignia"
          className="mx-auto mb-8 h-28 w-28 object-contain"
        />
        <div className="text-[10px] uppercase tracking-[.35em] text-amber-200">
          Beyond the ordinary · osu!dz
        </div>
        <h1 className={`${display} mt-5 text-4xl leading-snug sm:text-6xl`}>
          The Adventurer
          <br />
          Guild
        </h1>
        <p className="mx-auto mt-6 max-w-md text-sm leading-8 text-stone-300">
          Four kingdoms. Eight ranks. A thousand stories yet to be told. Step
          into the hall and make one of them yours.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => setBriefingOpen(true)}
            className={primaryButton}
          >
            Enter the guild <ArrowRight size={15} />
          </button>
          <button onClick={onLogin} className={secondaryButton}>
            Sign the register with osu!
          </button>
          {guildDemoAvailable && (
            <button onClick={startGuildDemo} className={secondaryButton}>
              Explore as Mocker · Demo
            </button>
          )}
        </div>
        <div className="mt-12 flex flex-wrap justify-center gap-7 text-[10px] uppercase tracking-widest text-stone-400">
          <span className="flex items-center gap-2">
            <ScrollText size={13} /> Beatmap hunts
          </span>
          <span className="flex items-center gap-2">
            <Shield size={13} /> Earn your rank
          </span>
          <span className="flex items-center gap-2">
            <Crown size={13} /> Kingdoms war
          </span>
        </div>
      </div>
      {briefingOpen && (
        <GuildWelcomeModal
          isGuest
          onLogin={onLogin}
          onClose={() => setBriefingOpen(false)}
          onOpenGuild={() => {}}
        />
      )}
    </div>
  )
}

export default GuildPage
