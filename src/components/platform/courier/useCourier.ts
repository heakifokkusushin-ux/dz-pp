import { useEffect, useRef, useState } from "react"
import { api } from "../../../api/client"
import { guildDemoEvent } from "../../../lib/guildDemo"
import {
  newSince,
  notificationPresentation,
  type GuildNotification,
} from "../../../lib/guildNotifications"

export function useCourier(user: { id: number } | null) {
  const [notifications, setNotifications] = useState<GuildNotification[]>([])
  const [queue, setQueue] = useState<GuildNotification[]>([])
  const [error, setError] = useState<string | null>(null)
  const refreshRef = useRef<() => Promise<void>>(async () => {})
  useEffect(() => {
    let live = true
    let loading = false
    let previous: GuildNotification[] | null = null
    setNotifications([])
    setQueue([])
    setError(null)
    const refresh = async () => {
      if (!user || loading) return
      loading = true
      try {
        const result = await api.guild.notifications()
        if (!live) return
        if (!result.ok) {
          setError(result.error)
          return
        }
        setError(null)
        if (previous) {
          const incoming = newSince(previous, result.data).filter(
            (item) => notificationPresentation(item).delivery !== "inbox",
          )
          setQueue((current) => [...current, ...incoming])
        }
        previous = result.data
        setNotifications(result.data)
      } finally {
        loading = false
      }
    }
    refreshRef.current = refresh
    void refresh()
    const timer = window.setInterval(() => void refresh(), 30000)
    const changed = () => void refresh()
    window.addEventListener(guildDemoEvent, changed)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener(guildDemoEvent, changed)
    }
  }, [user?.id])
  const read = async (id?: number) => {
    const result =
      id === undefined
        ? await api.guild.readAllNotifications()
        : await api.guild.readNotification(id)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setQueue((current) =>
      id === undefined ? [] : current.filter((item) => item.id !== id),
    )
    setNotifications((current) =>
      current.map((item) =>
        id === undefined || item.id === id
          ? { ...item, read_at: item.read_at ?? new Date().toISOString() }
          : item,
      ),
    )
    await refreshRef.current()
  }
  return {
    notifications,
    queue,
    error,
    read,
    dismiss: () => setQueue((current) => current.slice(1)),
  }
}
