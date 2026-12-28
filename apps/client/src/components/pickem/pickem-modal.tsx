import { useCan } from '@/features/server/hooks';
import { useOwnUserId, useUserById } from '@/features/server/users/hooks';
import { getFileUrl } from '@/helpers/get-file-url';
import { Permission } from '@sharkord/shared';
import { Dialog, DialogContent, DialogTitle } from '@sharkord/ui';
import { ArrowLeft, Package, RefreshCw, Shield, Trophy } from 'lucide-react';
import { memo, useCallback, useEffect, useState } from 'react';
import { CasesView } from './cases-view';
import './cs2-hub.css';
import { FantasyView } from './fantasy-view';
import { RedondoView } from './redondo-view';
import type { TPickemStateV2 } from './types';

type THubMode = 'redondo' | 'fantasy' | 'cases';
const PICKEM_CACHE_KEY = 'revo_pickem_state_v1';

type TPickemModalProps = {
  open: boolean;
  onClose: () => void;
};

const PickemModal = memo(({ open, onClose }: TPickemModalProps) => {
  const ownUserId = useOwnUserId();
  const ownUser = useUserById(ownUserId ?? 0);
  const can = useCan();
  const isAdmin = can(Permission.MANAGE_SETTINGS);

  const [mode, setMode] = useState<THubMode>('cases');
  const [data, setData] = useState<TPickemStateV2 | null>(() => {
    try {
      const cached = localStorage.getItem(PICKEM_CACHE_KEY);
      return cached ? (JSON.parse(cached) as TPickemStateV2) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);

  const fetchState = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch('/api/pickem/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as TPickemStateV2;
      if (!json.ok || !json.stages) throw new Error('Invalid state');
      setData(json);
      try {
        localStorage.setItem(PICKEM_CACHE_KEY, JSON.stringify(json));
      } catch {
        // ignore quota
      }
    } catch {
      setLoadError('Pick’Em indisponível neste ambiente. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setFeedback(null);
      fetchState();
    }
  }, [open, fetchState]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/pickem/sync', { method: 'POST' });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error('Sync failed');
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

  if (!open) return null;

  const ownAvatarUrl = ownUser?.avatar ? getFileUrl(ownUser.avatar) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="revo-cs2-hub" aria-describedby={undefined}>
        <header className="revo-hub-header">
          <div className="revo-hub-heading">
            <Trophy size={24} aria-hidden="true" />
            <div>
              <DialogTitle>REVO CS2 HUB</DialogTitle>
              <p>Simulador de Caixas CS2 · FURIA Campeã do Major</p>
            </div>
          </div>
          <div
            className="revo-hub-modes"
            role="group"
            aria-label="Modalidade CS2"
          >
            <button
              type="button"
              aria-pressed={mode === 'cases'}
              onClick={() => {
                setMode('cases');
                setFeedback(null);
              }}
            >
              <Package size={16} /> CAIXAS <span>· Simulador</span>
            </button>
          </div>
          <div className="revo-hub-actions">
            {isAdmin && (
              <button
                type="button"
                aria-pressed={showAdmin}
                onClick={() => setShowAdmin((p) => !p)}
              >
                <Shield size={16} /> Admin
              </button>
            )}
            <button type="button" onClick={onClose} aria-label="Voltar ao chat">
              <ArrowLeft size={16} />
              <span>Voltar ao chat</span>
            </button>
          </div>
        </header>
        {feedback && (
          <div className="revo-hub-feedback" role="status">
            {feedback}
          </div>
        )}
        {/* Active Hub View */}
        {mode === 'redondo' && loading && !data ? (
          <div className="revo-hub-state" role="status">
            <RefreshCw className="animate-spin" /> Carregando Pick’Em…
          </div>
        ) : mode === 'redondo' && loadError ? (
          <div className="revo-hub-state" role="alert">
            <p>{loadError}</p>
            <button type="button" onClick={fetchState}>
              Tentar novamente
            </button>
          </div>
        ) : mode === 'redondo' ? (
          <RedondoView
            data={data}
            ownUserId={ownUser?.id}
            ownUserName={ownUser?.name}
            ownAvatarUrl={ownAvatarUrl}
            isAdmin={isAdmin}
            showAdmin={showAdmin}
            syncing={syncing}
            onSync={handleSync}
            onUpdateData={setData}
            onFeedback={setFeedback}
          />
        ) : mode === 'cases' ? (
          <CasesView />
        ) : (
          <FantasyView
            fallbackTeams={data?.teams || {}}
            ownUserId={ownUser?.id}
            ownUserName={ownUser?.name}
            ownAvatarUrl={ownAvatarUrl}
            isAdmin={isAdmin}
            showAdmin={showAdmin}
            onFeedback={setFeedback}
          />
        )}
      </DialogContent>
    </Dialog>
  );
});

export { PickemModal };
