import { useCan } from '@/features/server/hooks';
import { useOwnUserId, useUserById } from '@/features/server/users/hooks';
import { getFileUrl } from '@/helpers/get-file-url';
import { Permission } from '@sharkord/shared';
import { IconButton } from '@sharkord/ui';
import {
  Check,
  CheckCircle2,
  Crown,
  Lock,
  RefreshCw,
  Shield,
  Unlock,
  X
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';

type TTeam = {
  id: string;
  name: string;
  short: string;
  color: string;
  logo: string;
};

type TMatch = {
  a: string;
  b: string;
  sa?: number;
  sb?: number;
  live?: boolean;
};

type TSwissStage = {
  id: 'stage1' | 'stage2' | 'stage3';
  label: string;
  type: 'swiss';
  status: 'completed' | 'live' | 'upcoming';
  locked: boolean;
  teams: string[];
  rounds: Record<string, TMatch[]>;
  results: {
    threeZero: string[];
    advancing: string[];
    twoThree: string[];
    oneThree: string[];
    zeroThree: string[];
  };
};

type TPlayoffsStage = {
  id: 'playoffs';
  label: string;
  type: 'bracket';
  status: 'completed' | 'live' | 'upcoming';
  locked: boolean;
  teams: string[];
  results: {
    qf: (string | null)[];
    sf: (string | null)[];
    champion: string | null;
  };
};

type TStage = TSwissStage | TPlayoffsStage;

type TUserStagePick = {
  threeZero?: string[];
  advancing?: string[];
  zeroThree?: string[];
  qf?: (string | null)[];
  sf?: (string | null)[];
  champion?: string | null;
};

type TUserPickRecord = {
  userId: string;
  userName: string;
  avatarUrl?: string | null;
  stages: Record<string, TUserStagePick>;
  updatedAt: number;
};

type TLeaderboardRow = {
  userId: string;
  userName: string;
  avatarUrl?: string | null;
  points: number;
  hits30: number;
  hitsAdv: number;
  hits03: number;
  challenges: number;
  coin: string;
  updatedAt: number;
};

type TPickemStateV2 = {
  ok: boolean;
  tournament: {
    id: string;
    eventId: number;
    name: string;
    subtitle: string;
    hltvUrl: string;
  };
  teams: Record<string, TTeam>;
  stages: Record<string, TStage>;
  picks: Record<string, TUserPickRecord>;
  leaderboard: TLeaderboardRow[];
  lastSyncAt: number;
};

type TSlotKey = 'threeZero' | 'advancing' | 'zeroThree';

const SLOT_LIMITS: Record<TSlotKey, number> = {
  threeZero: 2,
  advancing: 6,
  zeroThree: 2
};

const CHALLENGES = [
  'Ative sua moeda antes do fim do torneio',
  'Faça todos os palpites da 1ª Fase',
  'Acerte cinco palpites da 1ª Fase',
  'Faça todos os palpites da 2ª Fase',
  'Acerte cinco palpites da 2ª Fase',
  'Faça todos os palpites da 3ª Fase',
  'Acerte cinco palpites da 3ª Fase',
  'Faça todos os palpites do Mata-Mata',
  'Acerte dois palpites das Quartas',
  'Acerte um palpite da Semifinal',
  'Acerte o Campeão da Grande Final'
];

const TeamLogo = memo(
  ({ team, size = 'md' }: { team?: TTeam; size?: 'xs' | 'sm' | 'md' }) => {
    const [err, setErr] = useState(false);
    const dim = size === 'xs' ? 'size-4' : size === 'sm' ? 'size-5' : 'size-7';

    if (!team) {
      return (
        <div
          className={`${dim} rounded-full bg-black/40 border border-amber-500/20 flex items-center justify-center text-[9px] text-amber-200/40 shrink-0`}
        >
          ?
        </div>
      );
    }

    if (!err && team.logo) {
      return (
        <img
          src={team.logo}
          alt={team.name}
          onError={() => setErr(true)}
          className={`${dim} object-contain shrink-0 drop-shadow`}
        />
      );
    }

    return (
      <div
        className={`${dim} rounded flex items-center justify-center font-extrabold text-[8px] shrink-0 border border-white/15`}
        style={{ backgroundColor: `${team.color}28`, color: team.color }}
      >
        {team.short.slice(0, 4)}
      </div>
    );
  }
);

const MatchRow = memo(
  ({ match, teams }: { match: TMatch; teams: Record<string, TTeam> }) => {
    const ta = teams[match.a];
    const tb = teams[match.b];
    const hasScore =
      typeof match.sa === 'number' && typeof match.sb === 'number';
    const aWon = hasScore && (match.sa ?? 0) > (match.sb ?? 0);
    const bWon = hasScore && (match.sb ?? 0) > (match.sa ?? 0);

    return (
      <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-[#2d1307]/90 border border-[#6b3617]/60 text-[11px]">
        <div
          className={`flex items-center gap-1 min-w-0 flex-1 ${
            bWon ? 'opacity-45' : ''
          }`}
        >
          <TeamLogo team={ta} size="sm" />
          <span className="truncate font-semibold text-amber-50 text-[10px]">
            {ta?.short || match.a}
          </span>
        </div>

        {match.live ? (
          <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold tracking-wider animate-pulse shrink-0">
            LIVE
          </span>
        ) : hasScore ? (
          <span className="font-mono text-[10px] font-bold text-amber-200/90 shrink-0">
            {match.sa}:{match.sb}
          </span>
        ) : (
          <span className="text-[10px] text-amber-200/40 shrink-0">x</span>
        )}

        <div
          className={`flex items-center justify-end gap-1 min-w-0 flex-1 ${
            aWon ? 'opacity-45' : ''
          }`}
        >
          <span className="truncate font-semibold text-amber-50 text-[10px]">
            {tb?.short || match.b}
          </span>
          <TeamLogo team={tb} size="sm" />
        </div>
      </div>
    );
  }
);

type TPickemModalProps = {
  open: boolean;
  onClose: () => void;
};

const PickemModal = memo(({ open, onClose }: TPickemModalProps) => {
  const ownUserId = useOwnUserId();
  const ownUser = useUserById(ownUserId ?? 0);
  const can = useCan();
  const isAdmin = can(Permission.MANAGE_SETTINGS);

  const [data, setData] = useState<TPickemStateV2 | null>(null);
  const [stageId, setStageId] = useState<
    'stage1' | 'stage2' | 'stage3' | 'playoffs'
  >('stage3');
  const [activeSlot, setActiveSlot] = useState<TSlotKey>('threeZero');
  const [showFinalPlacements, setShowFinalPlacements] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  const [draftSwiss, setDraftSwiss] = useState<{
    threeZero: string[];
    advancing: string[];
    zeroThree: string[];
  }>({ threeZero: [], advancing: [], zeroThree: [] });

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/pickem/state');
      const json = (await res.json()) as TPickemStateV2;
      if (json.ok) {
        setData(json);
      }
    } catch {
      setFeedback("Erro ao carregar Pick'Em.");
    }
  }, []);

  useEffect(() => {
    if (open) {
      setFeedback(null);
      fetchState();
    }
  }, [open, fetchState]);

  useEffect(() => {
    if (!data || !ownUserId) return;
    const myPick = data.picks[String(ownUserId)]?.stages?.[stageId];
    if (stageId !== 'playoffs') {
      setDraftSwiss({
        threeZero: myPick?.threeZero || [],
        advancing: myPick?.advancing || [],
        zeroThree: myPick?.zeroThree || []
      });
    }
  }, [data, ownUserId, stageId]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/pickem/sync', { method: 'POST' });
      const json = await res.json();
      if (json.ok) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                teams: json.teams || prev.teams,
                stages: json.stages,
                leaderboard: json.leaderboard,
                lastSyncAt: json.lastSyncAt
              }
            : prev
        );
        setFeedback('Sincronizado com Liquipedia!');
      }
    } catch {
      setFeedback('Falha ao sincronizar.');
    } finally {
      setSyncing(false);
    }
  }, []);

  const currentStage = data?.stages?.[stageId];

  const assignTeamToSlot = useCallback(
    (teamId: string, targetSlot: TSlotKey) => {
      if (!currentStage || currentStage.locked) return;
      setFeedback(null);
      setDraftSwiss((prev) => {
        if (prev[targetSlot].includes(teamId)) {
          return {
            ...prev,
            [targetSlot]: prev[targetSlot].filter((id) => id !== teamId)
          };
        }
        const next = {
          threeZero: prev.threeZero.filter((id) => id !== teamId),
          advancing: prev.advancing.filter((id) => id !== teamId),
          zeroThree: prev.zeroThree.filter((id) => id !== teamId)
        };
        if (next[targetSlot].length >= SLOT_LIMITS[targetSlot]) return prev;
        next[targetSlot] = [...next[targetSlot], teamId];
        return next;
      });
    },
    [currentStage]
  );

  const toggleSwissTeam = useCallback(
    (teamId: string) => assignTeamToSlot(teamId, activeSlot),
    [activeSlot, assignTeamToSlot]
  );

  const handleSave = useCallback(async () => {
    if (!ownUser?.id || !currentStage) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/pickem/picks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: String(ownUser.id),
          userName: ownUser.name,
          avatarUrl: ownUser.avatar ? getFileUrl(ownUser.avatar) : null,
          stageId,
          ...draftSwiss
        })
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback(json.error || 'Erro ao salvar.');
        return;
      }
      setData((prev) =>
        prev
          ? { ...prev, picks: json.picks, leaderboard: json.leaderboard }
          : prev
      );
      setFeedback('Palpites salvos!');
    } catch {
      setFeedback('Erro de rede.');
    } finally {
      setSaving(false);
    }
  }, [currentStage, draftSwiss, ownUser, stageId]);

  const handleToggleLock = useCallback(async () => {
    if (!currentStage) return;
    const res = await fetch('/api/pickem/admin/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stageId, locked: !currentStage.locked })
    });
    const json = await res.json();
    if (json.ok) {
      setData((prev) =>
        prev
          ? { ...prev, stages: json.stages, leaderboard: json.leaderboard }
          : prev
      );
      setFeedback(!currentStage.locked ? 'Fase travada!' : 'Fase destravada!');
    }
  }, [currentStage, stageId]);

  const myRow = useMemo(() => {
    if (!ownUserId || !data) return undefined;
    return data.leaderboard.find((r) => r.userId === String(ownUserId));
  }, [data, ownUserId]);

  if (!open) return null;

  const teams = data?.teams || {};
  const inspectedPick = inspectedUserId
    ? data?.picks[inspectedUserId]
    : undefined;

  const getHitStatus = (
    slot: TSlotKey,
    teamId: string,
    stage: TSwissStage
  ): 'hit' | 'miss' | null => {
    const res30 = stage.results.threeZero || [];
    const resAdv = stage.results.advancing || [];
    const res03 = stage.results.zeroThree || [];
    const resOut = [
      ...(stage.results.twoThree || []),
      ...(stage.results.oneThree || [])
    ];
    const hasAnyResult =
      res30.length + resAdv.length + res03.length + resOut.length > 0;
    if (!hasAnyResult) return null;

    if (slot === 'threeZero') {
      if (res30.includes(teamId)) return 'hit';
      if (
        resAdv.includes(teamId) ||
        res03.includes(teamId) ||
        resOut.includes(teamId)
      )
        return 'miss';
    } else if (slot === 'advancing') {
      if (resAdv.includes(teamId) || res30.includes(teamId)) return 'hit';
      if (res03.includes(teamId) || resOut.includes(teamId)) return 'miss';
    } else if (slot === 'zeroThree') {
      if (res03.includes(teamId)) return 'hit';
      if (
        res30.includes(teamId) ||
        resAdv.includes(teamId) ||
        resOut.includes(teamId)
      )
        return 'miss';
    }
    return null;
  };

  const renderOutcomeSlot = (
    slot: TSlotKey,
    idx: number,
    stage: TSwissStage
  ) => {
    const list = showFinalPlacements
      ? stage.results[slot] || []
      : draftSwiss[slot] || [];
    const teamId = list[idx];
    const team = teamId ? teams[teamId] : undefined;
    const hit =
      !showFinalPlacements && teamId ? getHitStatus(slot, teamId, stage) : null;

    return (
      <button
        key={idx}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (teamId && !showFinalPlacements && !stage.locked) {
            setActiveSlot(slot);
            toggleSwissTeam(teamId);
          }
        }}
        className="relative size-11 rounded-full bg-black/45 border border-white/15 flex items-center justify-center hover:border-amber-400/60 transition-colors"
      >
        <TeamLogo team={team} size="md" />
        {hit === 'hit' && (
          <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow">
            <Check className="size-2.5 stroke-[3]" />
          </span>
        )}
        {hit === 'miss' && (
          <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full bg-rose-500 text-white flex items-center justify-center shadow">
            <X className="size-2.5 stroke-[3]" />
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4">
      <div
        className="w-full max-w-[1400px] h-[90vh] flex flex-col rounded-xl border border-[#7c411d] shadow-2xl overflow-hidden text-amber-50"
        style={{
          background:
            'radial-gradient(circle at 65% 35%, #461f0b 0%, #2b1206 55%, #1a0b04 100%)'
        }}
      >
        {/* Top CS2 Major Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#6b3617]/80 bg-[#1b0b04]/85 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <span className="text-xs font-extrabold tracking-widest uppercase text-amber-200/90">
              BOLÃO
            </span>

            <div className="flex items-center gap-1">
              {(['stage1', 'stage2', 'stage3', 'playoffs'] as const).map(
                (sid) => {
                  const st = data?.stages?.[sid];
                  const active = stageId === sid;
                  const isLive = st?.status === 'live';
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => setStageId(sid)}
                      className={`px-3 py-1 rounded text-[11px] font-bold tracking-wide transition-colors flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#5a4235] text-white border border-amber-400/40'
                          : 'text-amber-100/70 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {isLive && (
                        <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      )}
                      {st?.label || sid}
                    </button>
                  );
                }
              )}
            </div>

            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              title="Sincronizar placares da Liquipedia"
              className="p-1.5 rounded hover:bg-white/10 text-amber-200/80 hover:text-white transition-colors"
            >
              <RefreshCw
                className={`size-3.5 ${syncing ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {feedback && (
              <span className="text-xs font-semibold text-emerald-400 mr-2">
                {feedback}
              </span>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAdmin((p) => !p)}
                className="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 flex items-center gap-1"
              >
                <Shield className="size-3" />
                Admin
              </button>
            )}
            <IconButton icon={X} size="sm" variant="ghost" onClick={onClose} />
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Sidebar: Singapore Pass + Challenges */}
          <div className="w-full lg:w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#6b3617]/70 bg-[#1a0a03]/65 p-3.5 flex flex-col gap-3 overflow-y-auto">
            <div className="rounded-lg border border-[#8a4b22]/70 bg-gradient-to-br from-[#5a1414]/90 via-[#2d0a0a]/90 to-[#1a0606] p-2.5 flex flex-col gap-2 shadow-inner">
              <img
                src="/pickem-logos/singapore-pass.png"
                alt="PGL Major Singapore 2026"
                className="w-full rounded-md border border-amber-400/35 shadow-lg object-cover"
              />
              <div className="flex items-center justify-between px-1">
                <div className="text-xs font-extrabold text-amber-200 truncate">
                  Moeda {myRow?.coin || 'Bronze'}
                </div>
                <div className="text-[11px] font-mono text-amber-200/80">
                  {myRow?.points ?? 0} pts · {myRow?.challenges ?? 1}/11
                </div>
              </div>
            </div>

            {showAdmin && currentStage && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold">
                  {currentStage.locked ? 'Fase Travada' : 'Fase Aberta'}
                </span>
                <button
                  type="button"
                  onClick={handleToggleLock}
                  className="px-2 py-1 rounded bg-amber-500 text-black text-[10px] font-bold flex items-center gap-1"
                >
                  {currentStage.locked ? (
                    <>
                      <Unlock className="size-3" /> Destravar
                    </>
                  ) : (
                    <>
                      <Lock className="size-3" /> Travar
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              {CHALLENGES.map((label, idx) => {
                const done = idx < (myRow?.challenges ?? 1);
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-[11px] ${
                      done
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#251006]/70 border-[#5a2e14]/60 text-amber-100/65'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Lock className="size-3 text-amber-200/40 shrink-0" />
                    )}
                    <span className="leading-tight">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center & Right Area */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Sub-header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-[#6b3617]/50 bg-[#220e05]/60 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {currentStage?.locked ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-200/75 font-semibold">
                    <Lock className="size-3.5" />
                    Palpites encerrados
                  </span>
                ) : (
                  <>
                    <span className="text-[11px] text-amber-200/70 font-medium">
                      Arraste ou clique:
                    </span>
                    {(
                      [
                        ['threeZero', '3:0', 'bg-emerald-600'],
                        ['advancing', 'Avançam', 'bg-sky-600'],
                        ['zeroThree', '0:3', 'bg-rose-600']
                      ] as const
                    ).map(([key, label, bg]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActiveSlot(key)}
                        className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition-all ${
                          activeSlot === key
                            ? `${bg} text-white ring-1 ring-white/60`
                            : 'bg-[#2e1509] text-amber-100/75 hover:text-white'
                        }`}
                      >
                        {label} ({draftSwiss[key].length}/{SLOT_LIMITS[key]})
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="ml-1 px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-[11px] flex items-center gap-1"
                    >
                      <Check className="size-3" />
                      {saving ? 'Salvando...' : 'Salvar Palpites'}
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/60 shrink-0">
                  Classificação:
                </span>
                {(data?.leaderboard || []).slice(0, 5).map((row, idx) => (
                  <button
                    key={row.userId}
                    type="button"
                    onClick={() =>
                      setInspectedUserId(
                        inspectedUserId === row.userId ? null : row.userId
                      )
                    }
                    className={`px-2 py-0.5 rounded text-[11px] border flex items-center gap-1.5 shrink-0 ${
                      inspectedUserId === row.userId
                        ? 'bg-amber-500/25 border-amber-400 text-white'
                        : 'bg-[#2d1408] border-[#6b3617]/70 text-amber-100/90 hover:border-amber-400/50'
                    }`}
                  >
                    <span className="font-mono text-amber-400 font-bold">
                      {idx + 1}º
                    </span>
                    <span className="font-semibold">{row.userName}</span>
                    <span className="font-mono font-bold text-emerald-400">
                      {row.points}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {inspectedPick && (
              <div className="px-4 py-1.5 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between text-xs shrink-0">
                <span>
                  Espiando{' '}
                  <strong className="text-amber-300">
                    {inspectedPick.userName}
                  </strong>{' '}
                  ({currentStage?.label}): 3:0 (
                  {(inspectedPick.stages?.[stageId]?.threeZero || [])
                    .map((id) => teams[id]?.short || id)
                    .join(', ') || '—'}
                  ) · Avançam (
                  {(inspectedPick.stages?.[stageId]?.advancing || [])
                    .map((id) => teams[id]?.short || id)
                    .join(', ') || '—'}
                  ) · 0:3 (
                  {(inspectedPick.stages?.[stageId]?.zeroThree || [])
                    .map((id) => teams[id]?.short || id)
                    .join(', ') || '—'}
                  )
                </span>
                <button
                  type="button"
                  onClick={() => setInspectedUserId(null)}
                  className="text-amber-300 hover:text-white font-semibold"
                >
                  Fechar
                </button>
              </div>
            )}

            {/* Stage Canvas */}
            <div className="flex-1 overflow-auto p-4 relative">
              {currentStage?.type === 'swiss' ? (
                <div className="min-w-[1020px] flex gap-3 items-start">
                  {/* Left 16-Team Column (Drag or Click) */}
                  <div className="w-[155px] shrink-0 flex flex-col gap-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-center text-amber-200/70 mb-0.5">
                      Equipes ({currentStage.teams.length})
                    </div>
                    <div className="flex flex-col gap-1">
                      {currentStage.teams.map((id) => {
                        const t = teams[id];
                        const tag = draftSwiss.threeZero.includes(id)
                          ? '3:0'
                          : draftSwiss.advancing.includes(id)
                            ? 'ADV'
                            : draftSwiss.zeroThree.includes(id)
                              ? '0:3'
                              : null;
                        return (
                          <button
                            key={id}
                            type="button"
                            draggable={!currentStage.locked}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', id);
                            }}
                            disabled={currentStage.locked}
                            title={t?.name || id}
                            onClick={() => toggleSwissTeam(id)}
                            className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded border text-left transition-all ${
                              tag
                                ? 'border-amber-400/70 bg-amber-500/15 opacity-55'
                                : 'border-[#6b3617]/60 bg-[#2b1207]/80 hover:border-amber-400/70 cursor-grab active:cursor-grabbing'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <TeamLogo team={t} size="sm" />
                              <span className="text-[10px] font-bold truncate">
                                {t?.short || id}
                              </span>
                            </div>
                            {tag && (
                              <span className="text-[9px] font-extrabold px-1 rounded bg-amber-400 text-black shrink-0">
                                {tag}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Swiss Tree 5 Columns */}
                  <div className="flex-1 grid grid-cols-5 gap-3 items-start">
                    {/* Col 1: 0x0 */}
                    <div className="rounded-lg border border-[#6b3617]/80 bg-[#2b1207]/85 p-2 space-y-1.5">
                      <div className="text-[10px] font-bold text-center text-amber-200/70">
                        0x0
                      </div>
                      {(currentStage.rounds.r0x0 || []).map((m, i) => (
                        <MatchRow key={i} match={m} teams={teams} />
                      ))}
                    </div>

                    {/* Col 2: 1x0 & 0x1 */}
                    <div className="space-y-3">
                      <div className="rounded-lg border border-[#6b3617]/80 bg-[#2b1207]/85 p-2 space-y-1.5">
                        <div className="text-[10px] font-bold text-center text-amber-200/70">
                          1x0
                        </div>
                        {(currentStage.rounds.r1x0 || []).map((m, i) => (
                          <MatchRow key={i} match={m} teams={teams} />
                        ))}
                      </div>
                      <div className="rounded-lg border border-[#6b3617]/80 bg-[#2b1207]/85 p-2 space-y-1.5">
                        <div className="text-[10px] font-bold text-center text-amber-200/70">
                          0x1
                        </div>
                        {(currentStage.rounds.r0x1 || []).map((m, i) => (
                          <MatchRow key={i} match={m} teams={teams} />
                        ))}
                      </div>
                    </div>

                    {/* Col 3: 2x0, 1x1, 0x2 */}
                    <div className="space-y-3">
                      {[
                        ['2x0', currentStage.rounds.r2x0],
                        ['1x1', currentStage.rounds.r1x1],
                        ['0x2', currentStage.rounds.r0x2]
                      ].map(([label, list]) => (
                        <div
                          key={label as string}
                          className="rounded-lg border border-[#6b3617]/80 bg-[#2b1207]/85 p-2 space-y-1.5"
                        >
                          <div className="text-[10px] font-bold text-center text-amber-200/70">
                            {label as string}
                          </div>
                          {(list as TMatch[]).length > 0 ? (
                            (list as TMatch[]).map((m, i) => (
                              <MatchRow key={i} match={m} teams={teams} />
                            ))
                          ) : (
                            <div className="py-3 text-center text-[10px] text-amber-200/35">
                              ? x ?
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Col 4: 3x0 (interactive), 2x1, 1x2, 0x3 (interactive) */}
                    <div className="space-y-3">
                      <div
                        onClick={() => setActiveSlot('threeZero')}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const tid = e.dataTransfer.getData('text/plain');
                          if (tid) assignTeamToSlot(tid, 'threeZero');
                        }}
                        className={`rounded-lg border border-emerald-500/40 bg-[#145a47]/85 p-2.5 cursor-pointer transition-all ${
                          !currentStage.locked && activeSlot === 'threeZero'
                            ? 'ring-2 ring-emerald-400'
                            : ''
                        }`}
                      >
                        <div className="text-[10px] font-extrabold text-center text-emerald-200 mb-2">
                          3x0 — CLASSIFICADAS
                        </div>
                        <div className="flex justify-center gap-2">
                          {[0, 1].map((idx) =>
                            renderOutcomeSlot('threeZero', idx, currentStage)
                          )}
                        </div>
                      </div>

                      {[
                        ['2x1', currentStage.rounds.r2x1],
                        ['1x2', currentStage.rounds.r1x2]
                      ].map(([label, list]) => (
                        <div
                          key={label as string}
                          className="rounded-lg border border-[#6b3617]/80 bg-[#2b1207]/85 p-2 space-y-1.5"
                        >
                          <div className="text-[10px] font-bold text-center text-amber-200/70">
                            {label as string}
                          </div>
                          {(list as TMatch[]).length > 0 ? (
                            (list as TMatch[]).map((m, i) => (
                              <MatchRow key={i} match={m} teams={teams} />
                            ))
                          ) : (
                            <div className="py-3 text-center text-[10px] text-amber-200/35">
                              ? x ?
                            </div>
                          )}
                        </div>
                      ))}

                      <div
                        onClick={() => setActiveSlot('zeroThree')}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const tid = e.dataTransfer.getData('text/plain');
                          if (tid) assignTeamToSlot(tid, 'zeroThree');
                        }}
                        className={`rounded-lg border border-rose-500/40 bg-[#6e1b2f]/85 p-2.5 cursor-pointer transition-all ${
                          !currentStage.locked && activeSlot === 'zeroThree'
                            ? 'ring-2 ring-rose-400'
                            : ''
                        }`}
                      >
                        <div className="text-[10px] font-extrabold text-center text-rose-200 mb-2">
                          0x3 — ELIMINADAS
                        </div>
                        <div className="flex justify-center gap-2">
                          {[0, 1].map((idx) =>
                            renderOutcomeSlot('zeroThree', idx, currentStage)
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Col 5: 3x1/3x2 (interactive), 2x2, Eliminadas */}
                    <div className="space-y-3">
                      <div
                        onClick={() => setActiveSlot('advancing')}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const tid = e.dataTransfer.getData('text/plain');
                          if (tid) assignTeamToSlot(tid, 'advancing');
                        }}
                        className={`rounded-lg border border-emerald-500/40 bg-[#145a47]/85 p-2.5 cursor-pointer transition-all ${
                          !currentStage.locked && activeSlot === 'advancing'
                            ? 'ring-2 ring-sky-400'
                            : ''
                        }`}
                      >
                        <div className="text-[10px] font-extrabold text-center text-emerald-200 mb-2">
                          3x1 E 3x2 CLASSIFICADAS
                        </div>
                        <div className="grid grid-cols-3 gap-2 justify-items-center">
                          {[0, 1, 2, 3, 4, 5].map((idx) =>
                            renderOutcomeSlot('advancing', idx, currentStage)
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#6b3617]/80 bg-[#2b1207]/85 p-2 space-y-1.5">
                        <div className="text-[10px] font-bold text-center text-amber-200/70">
                          2x2
                        </div>
                        {(currentStage.rounds.r2x2 || []).length > 0 ? (
                          currentStage.rounds.r2x2.map((m, i) => (
                            <MatchRow key={i} match={m} teams={teams} />
                          ))
                        ) : (
                          <div className="py-3 text-center text-[10px] text-amber-200/35">
                            ? x ?
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg border border-[#6b3617]/80 bg-[#3a160a]/85 p-2">
                        <div className="text-[10px] font-bold text-center text-rose-300/80 mb-1.5">
                          ELIMINADAS (2x3 / 1x3)
                        </div>
                        <div className="flex flex-wrap justify-center gap-2 min-h-[28px]">
                          {[
                            ...(currentStage.results.twoThree || []),
                            ...(currentStage.results.oneThree || [])
                          ].map((id) => (
                            <TeamLogo key={id} team={teams[id]} size="sm" />
                          ))}
                        </div>
                      </div>

                      <label className="flex items-center justify-end gap-2 text-[11px] font-semibold text-amber-100/80 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={showFinalPlacements}
                          onChange={(e) =>
                            setShowFinalPlacements(e.target.checked)
                          }
                          className="accent-amber-500"
                        />
                        EXIBIR COLOCAÇÕES FINAIS
                      </label>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="min-w-[760px] flex flex-col gap-6 py-4">
                  <div className="grid grid-cols-4 gap-4 items-center">
                    <div className="space-y-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200/70 text-center">
                        Quartas de Final
                      </div>
                      {[0, 1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-dashed border-[#7c411d] bg-[#240f06]/80 p-3 text-center text-xs text-amber-200/50"
                        >
                          Indefinido
                        </div>
                      ))}
                    </div>
                    <div className="space-y-12">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200/70 text-center">
                        Semifinais
                      </div>
                      {[0, 1].map((idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-dashed border-[#7c411d] bg-[#240f06]/80 p-3 text-center text-xs text-amber-200/50"
                        >
                          Faça a sua escolha
                        </div>
                      ))}
                    </div>
                    <div className="space-y-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200/70 text-center">
                        Grande Final
                      </div>
                      <div className="rounded-lg border border-dashed border-amber-500/50 bg-[#2d1307]/90 p-4 text-center text-xs text-amber-200/70">
                        Faça a sua escolha
                      </div>
                    </div>
                    <div className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-amber-500/40 bg-amber-500/10">
                      <Crown className="size-8 text-amber-400" />
                      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                        Campeão do Major
                      </div>
                      <div className="text-[11px] text-amber-100/70 text-center">
                        Libera após o fim da 3ª Fase
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export { PickemModal };
