import { useCallback, useEffect, useRef, useState } from "react"
import {
  api,
  type ApiChallengeBeatmap,
  type ApiFavorite,
  type ApiSiteSettings,
  type ApiSubmission,
} from "../api/client"

import { type CurrentRound, toCurrentRound } from "./round"

import { toBeatmap } from "./submission"

import type { Beatmap } from "../types"

/** Public data survives transient failures; private data follows the current session. */

export function useCoreAppData(userId: number | null) {
  const requestGeneration = useRef(0)

  const currentUser = useRef(userId)

  currentUser.current = userId

  const [round, setRound] = useState<CurrentRound | null>(null)

  const [apiError, setApiError] = useState<string | null>(null)

  const [maps, setMaps] = useState<Beatmap[]>([])

  const [mySubmissions, setMySubmissions] = useState<ApiSubmission[]>([])

  const [myVote, setMyVote] = useState<number | null>(null)

  const [challengeBeatmaps, setChallengeBeatmaps] =
    useState<ApiChallengeBeatmap[]>([])

  const [selectedChallengeId, setSelectedChallengeId] = useState<number | null>(
    null,
  )

  const [favorites, setFavorites] = useState<ApiFavorite[]>([])

  const [settings, setSettings] = useState<ApiSiteSettings | null>(null)

  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    requestGeneration.current++
    setMySubmissions([])
    setMyVote(null)
    setFavorites([])
    setMaps((previous) => previous.map((map) => ({ ...map, isVoted: false })))
    setLoaded(false)
    return () => {
      requestGeneration.current++
    }
  }, [userId])

  const refresh = useCallback(
    async (authenticated = userId !== null) => {
      const generation = ++requestGeneration.current

      const owner = userId

      const guestMine = { ok: true as const, data: [] as ApiSubmission[] }

      const guestVote = {
        ok: true as const,
        data: null as { submissionId: number } | null,
      }

      const guestFavorites = { ok: true as const, data: [] as ApiFavorite[] }

      const results = await Promise.all([
        api.rounds.current(),

        api.submissions.list(),

        authenticated ? api.submissions.mine() : Promise.resolve(guestMine),

        authenticated ? api.votes.my() : Promise.resolve(guestVote),

        api.challenge.beatmaps(),

        authenticated ? api.favorites.list() : Promise.resolve(guestFavorites),

        api.settings.get(),
      ])

      if (
        generation !== requestGeneration.current ||
        owner !== currentUser.current
      )
        return

      const [current, submissions, mine, vote, beatmaps, favs, rules] = results

      const failed = results.find((result) => !result.ok)

      if (failed && !failed.ok) {
        setApiError(
          failed.kind === "network"
            ? "The API is unavailable. Check that the server is running and try again."
            : failed.error,
        )
      } else {
        setApiError(null)
      }

      if (current.ok) setRound(toCurrentRound(current.data))

      if (submissions.ok) {
        setMaps((previous) =>
          submissions.data.map((submission) => ({
            ...toBeatmap(submission),

            isVoted: vote.ok
              ? submission.id === vote.data?.submissionId
              : previous.some(
                  (map) => map.id === String(submission.id) && map.isVoted,
                ),
          })),
        )
      } else if (vote.ok) {
        setMaps((previous) =>
          previous.map((map) => ({
            ...map,
            isVoted: map.id === String(vote.data?.submissionId),
          })),
        )
      }

      if (beatmaps.ok) {
        setChallengeBeatmaps(beatmaps.data)

        setSelectedChallengeId((previous) => {
          if (
            previous !== null &&
            beatmaps.data.some((map) => map.submissionId === previous)
          )
            return previous

          return beatmaps.data[0]?.submissionId ?? null
        })
      }

      if (favs.ok) setFavorites(favs.data)

      if (rules.ok) setSettings(rules.data)

      if (mine.ok) setMySubmissions(mine.data ?? [])

      if (vote.ok) setMyVote(vote.data?.submissionId ?? null)

      setLoaded(true)
    },
    [userId],
  )

  return {
    round,
    apiError,
    setApiError,
    maps,
    mySubmissions,
    myVote,
    challengeBeatmaps,

    selectedChallengeId,
    setSelectedChallengeId,
    favorites,
    setFavorites,
    settings,
    loaded,

    setLoaded,
    refresh,
  }
}
