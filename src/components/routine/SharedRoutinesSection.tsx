"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, limit, where } from 'firebase/firestore';
import { SharedCommunityRoutine, DMRoutineFileFormat, CustomRoutineProfile } from '@/types/routineTuner';
import { cosineSimilarity } from '@/lib/clientEmbedder';
import {
  exportRoutineToDMFile, sendCoOpInviteForRoutine, getLocalSharedRoutinesCache,
  saveRoutineToLocalCache, removeRoutineFromLocalCache, unshareRoutineFromCommunity,
} from '@/lib/dmFileHandler';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, CheckCircle2, Users, Sparkles, Clock, BookOpen, Sun, Flame, Search, Loader2, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';

interface SharedRoutinesSectionProps {
  currentRoutineVector?: number[];
  onApplyRoutine: (dmContainer: DMRoutineFileFormat) => Promise<CustomRoutineProfile>;
  className?: string;
}

function toSharedRoutine(
  src: any,
  fallbackId: string,
  authorFallback: { uid: string; displayName: string; profession: string },
  defaultProfileName: string,
  vecFallback: number[] = []
): SharedCommunityRoutine {
  return {
    id: src.id || fallbackId,
    author: src.author || authorFallback,
    profileName: src.profileName || defaultProfileName,
    wakeTime: src.wakeTime || '06:30',
    sleepTime: src.sleepTime || '23:00',
    studyWindow: src.studyWindow || 'split_blocks',
    routineVector: src.routineVector || vecFallback,
    tasksCount: src.tasksCount || src.dmPayload?.tasks?.length || 0,
    sustainabilityScore: src.sustainabilityScore || 90,
    optimizationSummary: src.optimizationSummary,
    sharedAt: src.sharedAt,
    dmPayload: src.dmPayload,
  };
}

export function SharedRoutinesSection({ currentRoutineVector, onApplyRoutine, className }: SharedRoutinesSectionProps) {
  const { user } = useAuth();
  const { profileData } = useProfile();
  const [cachedRoutines, setCachedRoutines] = useState<SharedCommunityRoutine[]>(() =>
    typeof window !== 'undefined' ? getLocalSharedRoutinesCache() : []
  );
  const [coopRoutines, setCoopRoutines] = useState<SharedCommunityRoutine[]>([]);
  const [sharedColRoutines, setSharedColRoutines] = useState<SharedCommunityRoutine[]>([]);
  const [userDocRoutines, setUserDocRoutines] = useState<SharedCommunityRoutine[]>([]);
  const [loading, setLoading] = useState(cachedRoutines.length === 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  const userVector = useMemo(() => {
    if (currentRoutineVector?.length) return currentRoutineVector;
    return profileData?.lifestyleVector?.length ? profileData.lifestyleVector : [];
  }, [currentRoutineVector, profileData?.lifestyleVector]);

  useEffect(() => {
    if (!db) { setLoading(false); return; }

    const subscribe = (q: any, setter: (v: SharedCommunityRoutine[]) => void, extract: (d: any, id: string) => SharedCommunityRoutine[]) => {
      try {
        return onSnapshot(q, (snap: any) => {
          const loaded: SharedCommunityRoutine[] = [];
          snap.forEach((docSnap: any) => {
            const data = docSnap.data();
            if (!data) return;
            for (const r of extract(data, docSnap.id)) {
              loaded.push(r);
              saveRoutineToLocalCache(r);
            }
          });
          setter(loaded);
          setLoading(false);
        }, () => setLoading(false));
      } catch {
        return () => {};
      }
    };

    const u1 = subscribe(
      query(collection(db, 'coop_sessions'), where('isCommunityRoutine', '==', true), limit(60)),
      setCoopRoutines,
      (d, id) => d.dmPayload ? [toSharedRoutine(d, id.replace('coop_routine_', ''), { uid: d.createdBy || '', displayName: 'Anonymous Reformer', profession: 'General' }, 'Community Routine')] : []
    );
    const u2 = subscribe(
      query(collection(db, 'shared_routines'), limit(60)),
      setSharedColRoutines,
      (d, id) => d.dmPayload ? [toSharedRoutine({ ...d, id }, id, { uid: '', displayName: 'Anonymous Reformer', profession: 'General' }, 'Shared Routine')] : []
    );
    const u3 = subscribe(
      query(collection(db, 'users'), where('hasSharedRoutine', '==', true), limit(60)),
      setUserDocRoutines,
      (d, id) => {
        const out: SharedCommunityRoutine[] = [];
        const fallbackAuthor = { uid: id, displayName: d.displayName || 'Reformer', profession: d.profile || 'General' };
        const fallbackName = `${d.displayName || 'Reformer'}'s Routine`;
        if (d.sharedRoutines && typeof d.sharedRoutines === 'object') {
          Object.values(d.sharedRoutines).forEach((sr: any) => {
            if (sr?.dmPayload) out.push(toSharedRoutine(sr, `${id}_${sr.profileName}`, fallbackAuthor, fallbackName, d.lifestyleVector || []));
          });
        }
        if (d.sharedRoutine?.dmPayload) {
          out.push(toSharedRoutine(d.sharedRoutine, id, fallbackAuthor, fallbackName, d.lifestyleVector || []));
        }
        return out;
      }
    );
    return () => { u1(); u2(); u3(); };
  }, []);

  const routines = useMemo(() => {
    const map = new Map<string, SharedCommunityRoutine>();
    [cachedRoutines, userDocRoutines, sharedColRoutines, coopRoutines].forEach((arr) =>
      arr.forEach((r) => r?.id && map.set(r.id, r))
    );
    return Array.from(map.values());
  }, [cachedRoutines, userDocRoutines, sharedColRoutines, coopRoutines]);

  const rankedRoutines = useMemo(() => {
    const list = routines.map((r) => {
      const sim =
        userVector.length > 0 && r.routineVector?.length === userVector.length
          ? Math.max(0, Math.min(1, cosineSimilarity(userVector, r.routineVector)))
          : 0.5;
      return { ...r, similarityScore: Number(sim.toFixed(3)) };
    });
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? list.filter((r) => [r.profileName, r.author?.displayName, r.author?.profession].some((v) => (v || '').toLowerCase().includes(q)))
      : list;
    return filtered.sort((a, b) => (b.similarityScore || 0) - (a.similarityScore || 0));
  }, [routines, userVector, searchQuery]);

  const runRoutineAction = async (key: string, fn: () => Promise<void>, errTitle: string, errFallback: string) => {
    setActionInProgress(key);
    try { await fn(); }
    catch (err: any) { toast({ variant: 'destructive', title: errTitle, description: err?.message || errFallback }); }
    finally { setActionInProgress(null); }
  };

  const handleApply = (r: SharedCommunityRoutine) =>
    runRoutineAction(`apply_${r.id}`, async () => {
      await onApplyRoutine(r.dmPayload);
      toast({ title: 'Routine Applied!', description: `"${r.profileName}" by ${r.author.displayName} has been added to your profile switcher.` });
    }, 'Apply Failed', 'Could not apply routine.');

  const handleDownload = (r: SharedCommunityRoutine) =>
    runRoutineAction(`download_${r.id}`, async () => {
      await exportRoutineToDMFile({
        id: r.id, name: r.profileName, updatedAt: new Date().toISOString(),
        tuningAnswers: r.dmPayload.tuningParameters, tasks: r.dmPayload.tasks,
        routineVector: r.routineVector, sustainabilityScore: r.sustainabilityScore, optimizationSummary: r.optimizationSummary,
      }, r.author);
      toast({ title: 'File Downloaded', description: `Saved "${r.profileName}.dm" to your device.` });
    }, 'Download Failed', 'Could not export .dm file.');

  const handleCoOpInvite = (r: SharedCommunityRoutine) => {
    if (!user) {
      toast({ variant: 'destructive', title: 'Sign In Required', description: 'You must be signed in to initiate a Co-Op focus partnership.' });
      return;
    }
    if (r.author.uid === user.uid) {
      toast({ variant: 'destructive', title: 'Action Not Permitted', description: 'You cannot initiate a Co-Op session with yourself.' });
      return;
    }
    return runRoutineAction(`coop_${r.id}`, async () => {
      await sendCoOpInviteForRoutine(r.author.uid, r.author.displayName, r.profileName, { uid: user.uid, displayName: user.displayName || 'Reformer' });
      toast({ title: 'Co-Op Invite Sent! 🤝', description: `Invited ${r.author.displayName} to sync schedule "${r.profileName}". Session initialized in IDLE mode until you start focus.` });
    }, 'Co-Op Invite Failed', 'Could not send Co-Op invitation.');
  };

  const handleUnshare = (r: SharedCommunityRoutine) => {
    if (!user) return;
    return runRoutineAction(`unshare_${r.id}`, async () => {
      await unshareRoutineFromCommunity(r.id, user.uid);
      removeRoutineFromLocalCache(r.id);
      const drop = (prev: SharedCommunityRoutine[]) => prev.filter((x) => x.id !== r.id);
      setCachedRoutines(drop); setCoopRoutines(drop); setSharedColRoutines(drop); setUserDocRoutines(drop);
      toast({ title: 'Routine Unshared', description: `"${r.profileName}" was removed from the community marketplace.` });
    }, 'Unshare Failed', 'Could not unshare routine.');
  };

  return (
    <Card className={cn('overflow-hidden border-border/70 bg-card/70 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-sm', className)}>
      <CardHeader className="p-5 sm:p-6 border-b border-border/50 bg-gradient-to-r from-primary/10 via-amber-500/5 to-transparent">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="font-headline text-lg sm:text-xl flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary shrink-0" />Community Routines
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">Browse daily schedules shared by other members and find routines that fit your day.</CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search routines or creators..." className="text-xs pl-9 h-9 bg-background/60 rounded-xl border-border/80" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 sm:p-6">
        {loading && routines.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-muted-foreground"><Loader2 className="w-6 h-6 animate-spin text-primary" /><p className="text-xs">Loading community routines...</p></div>
        ) : rankedRoutines.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="p-3 w-12 h-12 mx-auto rounded-full bg-primary/10 border border-primary/20 text-primary flex items-center justify-center"><BookOpen className="w-6 h-6" /></div>
            <p className="text-sm font-semibold">No shared routines found</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">Be the first to share your custom schedule by clicking Share on your active routine.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rankedRoutines.map((routine) => {
              const matchPercent = Math.round((routine.similarityScore || 0.7) * 100);
              const isMine = Boolean(user?.uid && (routine.author.uid === user.uid || routine.id.startsWith(user.uid)));
              return (
                <div key={routine.id} className="p-4 sm:p-5 rounded-2xl border border-border/70 bg-background/50 hover:border-primary/40 transition-all flex flex-col justify-between gap-4 group hover:shadow-md relative">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 pr-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors truncate">{routine.profileName}</h4>
                          {isMine && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">Yours</span>}
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          by <span className="font-medium text-foreground/80">{routine.author?.displayName || 'Member'}</span> • <span className="text-primary">{routine.author?.profession || 'General'}</span>
                        </p>
                      </div>
                      <span className={cn('text-[10px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0', matchPercent >= 85 ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : matchPercent >= 70 ? 'bg-primary/15 text-primary border-primary/30' : 'bg-muted text-muted-foreground border-border/50')}>
                        {matchPercent}% Match
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded-md border border-border/40"><Sun className="w-3 h-3 text-amber-400" /> Wake {routine.wakeTime}</span>
                      <span className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded-md border border-border/40"><Clock className="w-3 h-3 text-indigo-400" /> Sleep {routine.sleepTime}</span>
                      <span className="flex items-center gap-1 bg-muted/40 px-2 py-0.5 rounded-md border border-border/40"><Flame className="w-3 h-3 text-emerald-400" /> {routine.tasksCount} Tasks</span>
                    </div>
                    {routine.optimizationSummary && <p className="text-[11px] text-muted-foreground/90 line-clamp-2 leading-relaxed">{routine.optimizationSummary}</p>}
                  </div>
                  <div className="pt-2 border-t border-border/40 grid grid-cols-3 gap-2">
                    <Button size="sm" variant="outline" disabled={actionInProgress !== null} onClick={() => handleApply(routine)} className="text-xs h-9 px-2 hover:border-emerald-500 hover:text-emerald-400 gap-1.5 rounded-xl" title="Apply to your profile switcher">
                      {actionInProgress === `apply_${routine.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}<span className="truncate">Apply</span>
                    </Button>
                    <Button size="sm" variant="outline" disabled={actionInProgress !== null} onClick={() => handleDownload(routine)} className="text-xs h-9 px-2 hover:border-blue-500 hover:text-blue-400 gap-1.5 rounded-xl" title="Download .dm container to device">
                      {actionInProgress === `download_${routine.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-blue-400" />}<span className="truncate">Save .dm</span>
                    </Button>
                    {isMine ? (
                      <Button size="sm" variant="outline" disabled={actionInProgress !== null} onClick={() => handleUnshare(routine)} className="text-xs h-9 px-2 gap-1.5 rounded-xl border-rose-500/30 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10" title="Withdraw your routine from the Reformers Marketplace">
                        {actionInProgress === `unshare_${routine.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5 text-rose-400" />}<span className="truncate">Unshare</span>
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" disabled={actionInProgress !== null} onClick={() => handleCoOpInvite(routine)} className="text-xs h-9 px-2 gap-1.5 rounded-xl hover:border-purple-500 hover:text-purple-400" title="Send non-intrusive IDLE Co-Op invite to creator">
                        {actionInProgress === `coop_${routine.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5 text-purple-400" />}<span className="truncate">Co-Op</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
