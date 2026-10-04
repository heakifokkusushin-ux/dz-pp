import { useCallback, useEffect, useState } from "react"
import { Crown, Plus, Users } from "lucide-react"
import { api } from "../../../api/client"
import { guildDemoEvent } from "../../../lib/guildDemo"

type PartyMember = {
  user_id: number
  username: string
  adventurer_name?: string
  outcome?: string
  exp_awarded?: number
}
type PartyQuest = {
  id: string
  title: string
  status: string
  exp_bounty: number
  members: PartyMember[]
}
type JoinRequest = {
  id: string
  party_id: string
  applicant_user_id: number
  status: string
  username?: string
  adventurer_name?: string
  party_name?: string
}
type ExpulsionMeeting = {
  id: string
  target_user_id: number
  target_username: string
  target_adventurer_name?: string
  opened_by: number
  closes_at: string
  status: string
}
type LeadershipElection = {
  id: string
  outgoing_leader_user_id: number
  opened_at: string
  closes_at: string
  status: string
  elected_user_id: number | null
}
type GuildExpulsionReview = {
  id: string
  target_user_id: number
  cause: string
  status: string
  response_note: string
  requested_at: string
}
type PartyDashboard = {
  party: {
    id: string
    name: string
    leader_user_id: number
    members: PartyMember[]
  } | null
  templates: Array<{ id: string; title: string; exp_bounty: number }>
  quests?: PartyQuest[]
  joinRequests?: JoinRequest[]
  expulsionMeetings?: ExpulsionMeeting[]
  leadershipElections?: LeadershipElection[]
  guildExpulsionReviews?: GuildExpulsionReview[]
}
const button =
  "inline-flex items-center gap-2 border border-amber-200/25 bg-amber-200 px-4 py-2.5 text-xs font-semibold text-stone-950 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"
const field =
  "mt-2 block w-full border border-white/20 bg-black/20 px-3 py-3 text-xs text-stone-200 outline-amber-200"

export function GuildPartyPanel({
  unlocked,
  userId,
}: {
  unlocked: boolean
  userId: number
}) {
  const [data, setData] = useState<PartyDashboard | null>(null)
  const [name, setName] = useState("")
  const [joinId, setJoinId] = useState("")
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempts, setAttempts] = useState<Record<number, string>>({})
  const [causes, setCauses] = useState<Record<number, string>>({})
  const [details, setDetails] = useState<Record<string, string>>({})
  const refresh = useCallback(async () => {
    const result = await api.guild.party()
    if (result.ok) setData(result.data)
    else setNotice(result.error)
  }, [])
  useEffect(() => {
    if (!unlocked) return
    void refresh()
    const update = () => {
      void refresh()
    }
    window.addEventListener(guildDemoEvent, update)
    return () => window.removeEventListener(guildDemoEvent, update)
  }, [unlocked, refresh])
  if (!unlocked) return null
  const run = async (
    action: () => Promise<{ ok: boolean; error?: string }>,
    message: string,
  ) => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await action()
      setNotice(result.ok ? message : (result.error ?? "Party request failed."))
      if (result.ok) await refresh()
    } finally {
      setBusy(false)
    }
  }
  const leader = data?.party?.leader_user_id === userId
  const active = data?.quests?.find((quest) => quest.status === "ACCEPTED")
  return (
    <section className="mt-7 text-stone-200">
      {!data ? (
        <p
          role="status"
          className="border border-white/10 p-5 text-xs text-stone-400"
        >
          {notice ?? "Opening the party register…"}
        </p>
      ) : !data.party ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void run(
                () => api.guild.createParty(name.trim()),
                "Your party has been formed.",
              )
            }}
            className="border border-amber-200/15 p-6"
          >
            <h3 className="font-[Cinzel,Georgia,serif] text-xl">
              Form a Party
            </h3>
            <label className="mt-5 block text-xs">
              Party name
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={field}
              />
            </label>
            <button
              disabled={busy || !name.trim()}
              className={`${button} mt-4`}
            >
              Create Party
            </button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void run(
                () => api.guild.joinParty(joinId.trim()),
                "You have joined the party.",
              )
            }}
            className="border border-amber-200/15 p-6"
          >
            <h3 className="font-[Cinzel,Georgia,serif] text-xl">Take a Seat</h3>
            <label className="mt-5 block text-xs">
              Party ID
              <input
                required
                value={joinId}
                onChange={(event) => setJoinId(event.target.value)}
                className={field}
              />
            </label>
            <button
              disabled={busy || !joinId.trim()}
              className={`${button} mt-4`}
            >
              Join Party
            </button>
          </form>
        </div>
      ) : (
        <>
          <div className="relative border border-amber-200/20 bg-[#191c16] p-6 sm:p-8">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <div className="text-[9px] uppercase tracking-[.2em] text-amber-200/60">
                  The adventurer fellowship
                </div>
                <h3 className="mt-2 font-[Cinzel,Georgia,serif] text-2xl">
                  {data.party.name}
                </h3>
                <p className="mt-2 break-all font-mono text-[10px] text-stone-400">
                  Party ID · {data.party.id}
                </p>
              </div>
              <span className="flex h-fit items-center gap-2 border border-amber-200/20 px-3 py-2 text-[10px] text-amber-200">
                <Users size={14} /> {data.party.members.length}/4 members
              </span>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data.party.members.map((member) => (
                <div
                  key={member.user_id}
                  className="border border-amber-200/15 bg-black/15 p-5 text-center"
                >
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-amber-200/25 bg-amber-200/5 font-[Cinzel,Georgia,serif] text-xl text-amber-100">
                    {(member.adventurer_name ?? member.username).slice(0, 1)}
                  </div>
                  <h4 className="mt-4 text-sm">
                    {member.adventurer_name ?? member.username}
                  </h4>
                  <p className="mt-1 text-[9px] text-stone-500">
                    {member.username}
                  </p>
                  <span className="mt-2 flex items-center justify-center gap-1.5 text-[9px] uppercase tracking-wider text-stone-400">
                    {member.user_id === data.party!.leader_user_id ? (
                      <>
                        <Crown size={12} className="text-amber-200" />
                        Party Leader
                      </>
                    ) : (
                      "Party member"
                    )}
                  </span>
                  {leader && member.user_id !== userId && (
                    <div className="mt-3 space-y-2 text-left">
                      <input
                        value={causes[member.user_id] ?? ""}
                        onChange={(event) =>
                          setCauses({
                            ...causes,
                            [member.user_id]: event.target.value,
                          })
                        }
                        placeholder="Cause for Guild investigation"
                        maxLength={2000}
                        className={field}
                      />
                      <button
                        disabled={
                          busy || !(causes[member.user_id] ?? "").trim()
                        }
                        onClick={() =>
                          void run(
                            () =>
                              api.guild.requestPartyExpulsionReview(
                                data.party!.id,
                                member.user_id,
                                causes[member.user_id],
                              ),
                            "The Guild expulsion investigation request has been submitted.",
                          )
                        }
                        className={button}
                      >
                        Ask Guild to Investigate
                      </button>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () =>
                              api.guild.openPartyExpulsionMeeting(
                                data.party!.id,
                                member.user_id,
                              ),
                            "The 24-hour expulsion meeting has been opened.",
                          )
                        }
                        className={button}
                      >
                        Open Expulsion Meeting
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {data.party.members.length < 4 && (
                <div className="grid min-h-40 place-items-center border border-dashed border-white/15 p-5 text-center text-stone-500">
                  <div>
                    <Plus className="mx-auto mb-3" size={20} />
                    <span className="text-xs">An open seat</span>
                  </div>
                </div>
              )}
            </div>
            {!leader && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(
                    () => api.guild.leaveParty(),
                    "You have left the party.",
                  )
                }
                className={button + " mt-5"}
              >
                Leave Party
              </button>
            )}
          </div>
          {leader &&
            !!data.joinRequests?.filter(
              (request) => request.status === "PENDING",
            ).length && (
              <div className="mt-6 border border-amber-200/20 p-6">
                <h3 className="font-[Cinzel,Georgia,serif] text-xl">
                  Join Requests
                </h3>
                <div className="mt-4 space-y-3">
                  {data.joinRequests
                    .filter((request) => request.status === "PENDING")
                    .map((request) => (
                      <div
                        key={request.id}
                        className="flex flex-wrap items-center justify-between gap-3 border border-white/10 p-4"
                      >
                        <span className="text-xs">
                          {request.adventurer_name ?? request.username ?? request.applicant_user_id}
                          {request.username && request.adventurer_name && request.username !== request.adventurer_name && <span className="ml-2 text-[9px] text-stone-500">{request.username}</span>}
                        </span>
                        <div className="flex gap-2">
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api.guild.decidePartyJoinRequest(
                                    data.party!.id,
                                    request.id,
                                    "ACCEPTED",
                                  ),
                                "The adventurer has been accepted into the party.",
                              )
                            }
                            className={button}
                          >
                            Accept
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api.guild.decidePartyJoinRequest(
                                    data.party!.id,
                                    request.id,
                                    "REJECTED",
                                  ),
                                "The join request has been declined.",
                              )
                            }
                            className={button}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          {!!data.guildExpulsionReviews?.length && (
            <div className="mt-6 border border-amber-200/20 p-6">
              <h3 className="font-[Cinzel,Georgia,serif] text-xl">
                Guild Investigation Requests
              </h3>
              <div className="mt-4 space-y-4">
                {data.guildExpulsionReviews.map((review) => (
                  <div key={review.id} className="border border-white/10 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs">
                        Target ·{" "}
                        {data.party!.members.find(
                          (member) => member.user_id === review.target_user_id,
                        )?.adventurer_name ?? data.party!.members.find(
                          (member) => member.user_id === review.target_user_id,
                        )?.username ?? review.target_user_id}
                      </p>
                      <span className="text-[9px] uppercase tracking-wider text-amber-200">
                        {review.status}
                      </span>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-stone-400">
                      {review.cause}
                    </p>
                    {review.status === "MORE_DETAILS" && (
                      <>
                        <p className="mt-3 border-l border-amber-200/30 pl-3 text-xs leading-6 text-amber-100">
                          Guild request:{" "}
                          {review.response_note ||
                            "The Guild requested more details."}
                        </p>
                        <textarea
                          value={details[review.id] ?? ""}
                          onChange={(event) =>
                            setDetails({
                              ...details,
                              [review.id]: event.target.value,
                            })
                          }
                          maxLength={2000}
                          placeholder="Provide the additional details requested by the Guild"
                          className={field + " min-h-28"}
                        />
                        <button
                          disabled={busy || !(details[review.id] ?? "").trim()}
                          onClick={() =>
                            void run(
                              () =>
                                api.guild.providePartyExpulsionReviewDetails(
                                  review.id,
                                  details[review.id],
                                ),
                              "The additional details have been submitted to the Guild.",
                            )
                          }
                          className={button + " mt-3"}
                        >
                          Resubmit to Guild
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {leader && (
            <button
              disabled={
                busy ||
                data.leadershipElections?.some(
                  (election) => election.status === "OPEN",
                )
              }
              onClick={() =>
                void run(
                  () => api.guild.leaveParty(),
                  "A 3-day Party leadership election has been opened. You will leave after a successor is selected.",
                )
              }
              className={button + " mt-5"}
            >
              Leave & Start Leadership Election
            </button>
          )}
          {!!data.leadershipElections?.filter(
            (election) => election.status === "OPEN",
          ).length && (
            <div className="mt-6 border border-amber-200/20 p-6">
              <h3 className="font-[Cinzel,Georgia,serif] text-xl">
                Leadership Election
              </h3>
              {data.leadershipElections
                .filter((election) => election.status === "OPEN")
                .map((election) => (
                  <div key={election.id} className="mt-3">
                    <p className="text-xs leading-6 text-stone-400">
                      Members have until{" "}
                      {new Date(election.closes_at).toLocaleString()} to choose
                      the next Party Leader. At least half of the remaining
                      members must vote. If participation fails, the
                      highest-ranked remaining member becomes Leader.
                    </p>
                    {!leader && (
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {data
                          .party!.members.filter(
                            (member) =>
                              member.user_id !==
                              election.outgoing_leader_user_id,
                          )
                          .map((candidate) => (
                            <button
                              key={candidate.user_id}
                              disabled={busy || candidate.user_id === userId}
                              onClick={() =>
                                void run(
                                  () =>
                                    api.guild.votePartyLeadership(
                                      election.id,
                                      candidate.user_id,
                                    ),
                                  "You voted for " + (candidate.adventurer_name ?? candidate.username) + ".",
                                )
                              }
                              className={button}
                            >
                              Choose {candidate.adventurer_name ?? candidate.username}
                              {candidate.adventurer_name && candidate.adventurer_name !== candidate.username && <span className="ml-2 text-[9px] text-stone-500">{candidate.username}</span>}
                            </button>
                          ))}
                      </div>
                    )}
                    {leader && (
                      <button
                        disabled={
                          busy ||
                          new Date(election.closes_at).getTime() > Date.now()
                        }
                        onClick={() =>
                          void run(
                            () => api.guild.resolvePartyLeadership(election.id),
                            "The leadership election has been resolved.",
                          )
                        }
                        className={button + " mt-4"}
                      >
                        Resolve After 3 Days
                      </button>
                    )}
                  </div>
                ))}
            </div>
          )}
          {!!data.expulsionMeetings?.filter(
            (meeting) => meeting.status === "OPEN",
          ).length && (
            <div className="mt-6 border border-red-200/20 p-6">
              <h3 className="font-[Cinzel,Georgia,serif] text-xl">
                Expulsion Meeting
              </h3>
              {data.expulsionMeetings
                .filter((meeting) => meeting.status === "OPEN")
                .map((meeting) => (
                  <div key={meeting.id} className="mt-3">
                    <p className="text-xs leading-6 text-stone-400">
                      Subject: {meeting.target_adventurer_name ?? meeting.target_username}. Voting closes{" "}
                      {meeting.target_adventurer_name && meeting.target_adventurer_name !== meeting.target_username && <span className="text-[9px] text-stone-500">({meeting.target_username})</span>} {" "}
                      {new Date(meeting.closes_at).toLocaleString()}. The leader
                      does not vote.
                    </p>
                    {meeting.target_user_id !== userId &&
                      meeting.opened_by !== userId && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {(["EXPEL", "KEEP", "NOT_MY_BUSINESS"] as const).map(
                            (choice) => (
                              <button
                                key={choice}
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      api.guild.votePartyExpulsion(
                                        meeting.id,
                                        choice,
                                      ),
                                    "Your expulsion vote has been recorded.",
                                  )
                                }
                                className={button}
                              >
                                {choice}
                              </button>
                            ),
                          )}
                        </div>
                      )}
                    {leader && (
                      <button
                        disabled={
                          busy ||
                          new Date(meeting.closes_at).getTime() > Date.now()
                        }
                        onClick={() =>
                          void run(
                            () => api.guild.resolvePartyExpulsion(meeting.id),
                            "The expulsion meeting has been resolved.",
                          )
                        }
                        className={button + " mt-3"}
                      >
                        Resolve After 24 Hours
                      </button>
                    )}
                  </div>
                ))}
            </div>
          )}
          <h3 className="mb-4 mt-8 font-[Cinzel,Georgia,serif] text-xl">
            Party Quests
          </h3>
          {!leader && (
            <p className="mb-4 text-xs text-stone-400">
              Only your Party Leader can accept or finalize a Quest.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {data.templates.map((template) => (
              <div key={template.id} className="border border-amber-200/15 p-5">
                <h4 className="font-[Cinzel,Georgia,serif] text-base">
                  {template.title}
                </h4>
                <p className="my-3 text-xs leading-6 text-stone-400">
                  {Number(template.exp_bounty).toLocaleString()} base EXP ·{" "}
                  {Math.round(template.exp_bounty * 1.25).toLocaleString()} with
                  party bonus · two qualified members required
                </p>
                <button
                  disabled={!leader || busy || Boolean(active)}
                  onClick={() =>
                    void run(
                      () =>
                        api.guild.acceptPartyQuest(data.party!.id, template.id),
                      "Party Quest accepted.",
                    )
                  }
                  className={button}
                >
                  {active ? "Active Quest in progress" : "Accept Party Quest"}
                </button>
              </div>
            ))}
          </div>
          {active && (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const results = active.members.map((member) => ({
                  userId: member.user_id,
                  outcome: attempts[member.user_id]?.trim()
                    ? "ACTIVE" as const
                    : "LEECH" as const,
                  attemptId: attempts[member.user_id]?.trim() || null,
                }))
                void run(
                  () => api.guild.resolvePartyQuest(active.id, results),
                  "Quest resolved. The server has recorded the final EXP distribution.",
                )
              }}
              className="mt-6 border border-amber-200/20 p-6"
            >
              <h4 className="font-[Cinzel,Georgia,serif] text-xl">
                Active contract · {active.title}
              </h4>
              <p className="mt-3 text-xs leading-6 text-stone-400">
                The leader provides each active member’s qualifying Hunt attempt
                ID. Leave a field empty for a passive member. Each passive
                member receives 5% of the total; qualifying members split the
                rest by verified score.
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {active.members.map((member) => (
                  <label key={member.user_id} className="text-xs">
                    {member.adventurer_name ?? member.username}
                    {member.adventurer_name && member.adventurer_name !== member.username && <span className="ml-2 text-[9px] text-stone-500">{member.username}</span>}
                    <input
                      disabled={!leader || busy}
                      value={attempts[member.user_id] ?? ""}
                      onChange={(event) =>
                        setAttempts({
                          ...attempts,
                          [member.user_id]: event.target.value,
                        })
                      }
                      placeholder="Qualifying attempt ID, or passive"
                      className={field}
                    />
                  </label>
                ))}
              </div>
              <button
                disabled={
                  !leader ||
                  busy ||
                  Object.values(attempts).filter((value) => value.trim())
                    .length < 2
                }
                className={`${button} mt-5`}
              >
                Finalize Quest & EXP split
              </button>
            </form>
          )}
          {(data.quests ?? [])
            .filter((quest) => quest.status !== "ACCEPTED")
            .map((quest) => (
              <div key={quest.id} className="mt-6 border border-white/15 p-6">
                <div className="flex justify-between gap-3">
                  <h4 className="font-[Cinzel,Georgia,serif]">{quest.title}</h4>
                  <span className="text-[10px] text-emerald-200">
                    {quest.status}
                  </span>
                </div>
                <div className="mt-4 divide-y divide-white/10">
                  {quest.members.map((member) => (
                    <div
                      key={member.user_id}
                      className="flex justify-between gap-3 py-3 text-xs"
                    >
                      <span>
                        {member.username}{" "}
                        <span className="ml-2 text-[9px] text-stone-400">
                          {member.outcome === "ACTIVE"
                            ? "Qualified contribution"
                            : "Passive · 5% share"}
                        </span>
                      </span>
                      <span className="font-mono text-amber-100">
                        +{Number(member.exp_awarded ?? 0).toLocaleString()} EXP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </>
      )}
      {notice && (
        <p
          role="status"
          className="mt-5 border border-amber-200/15 p-4 text-xs leading-6 text-amber-100"
        >
          {notice}
        </p>
      )}
    </section>
  )
}
