"use client";

import { encryptText, decryptText } from '@/lib/crypto';
import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { motion } from "framer-motion";
import {
    Users, Globe2, ShieldCheck, MapPin, Activity, CheckCircle2, MessageSquare,
    LayoutDashboard, Lock, Unlock, Phone, Linkedin, Instagram, LockKeyhole,
    ArrowLeft, Send, Edit, Save, Camera, TrendingUp, Share2, Copy, Zap, Gift,
    LogOut, Loader2, ArrowRight, BrainCircuit, Wind, Dumbbell, BookOpen,
    PenSquare, Sparkles, Trophy, Award, Medal
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/hooks/useAuth";
import { useWeather } from "@/hooks/useWeather";
import { useCoOpSession } from "@/hooks/useCoOpSession";
import { db } from "@/lib/firebase";
import {
    collection, query, where, onSnapshot, addDoc, serverTimestamp,
    orderBy, getDocs, limit, updateDoc, doc, setDoc, writeBatch, increment, getDoc
} from "firebase/firestore";
import type { UserProfile } from "@/types";
import { useTasks } from "@/hooks/useFirestore";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { RewardsContent } from "@/components/RewardsContent";
import { SharedRoutinesSection } from "@/components/routine/SharedRoutinesSection";
import { useRoutineStore } from "@/hooks/useRoutineStore";
import { toast } from "@/hooks/use-toast";
import { generateAndPersistLifestyleVector, rankCoReformersByVector, type CoReformerMatch } from "@/lib/lifestyleVector";
import type { SynergyResponse } from "@/app/api/reformers/synergy/route";
import { coinFieldsUpdate, computeTaskStats, getUserCoins } from "@/lib/userMetrics";

const DEFAULT_WHATSAPP_LINK = "https://chat.whatsapp.com/K2xFpbUYhXaBe7EsOYXmkJ";
const MEMBERS_CACHE_KEY = "reformers_live_members_v1";

const MOVERS_PILLARS = [
    { key: 'M', title: 'Meditation', icon: BrainCircuit, color: 'text-purple-400', bg: 'bg-purple-500/10', desc: 'Center your mind before the day begins.' },
    { key: 'O', title: 'Oxygenation', icon: Wind, color: 'text-blue-400', bg: 'bg-blue-500/10', desc: 'Power your cells with deep focused breathing.' },
    { key: 'V', title: 'Visualization', icon: Sparkles, color: 'text-amber-400', bg: 'bg-amber-500/10', desc: 'Manifest your goals with mental clarity.' },
    { key: 'E', title: 'Exercise', icon: Dumbbell, color: 'text-emerald-400', bg: 'bg-emerald-500/10', desc: 'Ignite your metabolism and physical strength.' },
    { key: 'R', title: 'Reading Positive', icon: BookOpen, color: 'text-sky-400', bg: 'bg-sky-500/10', desc: 'Feed your consciousness with wisdom.' },
    { key: 'S', title: 'Scribing', icon: PenSquare, color: 'text-rose-400', bg: 'bg-rose-500/10', desc: 'Journal your intent and track progress.' }
];

const safeStr = (val: unknown, fallback = "") => (typeof val === "string" ? val : fallback);
const nonNegNum = (val: unknown) => {
    const n = Number(val);
    return isNaN(n) ? 0 : Math.max(0, n);
};

const formatRegion = (regionVal: unknown) => {
    const region = safeStr(regionVal).trim();
    if (!region) return "Global";
    return region.includes("/") ? region.split("/").reverse()[0].replace(/_/g, " ") : region;
};

const parseAgeDays = (data: any) => {
    if (data?.appAge !== undefined && !isNaN(Number(data.appAge))) return Math.max(0, Number(data.appAge));
    if (data?.createdAt) {
        const raw = typeof data.createdAt?.toDate === "function" ? data.createdAt.toDate() : new Date(data.createdAt);
        const ms = raw instanceof Date ? raw.getTime() : NaN;
        if (!isNaN(ms)) return Math.max(0, Math.floor((Date.now() - ms) / 86400000));
    }
    return 0;
};

const memberScore = (m: any) =>
    m.streak * 100 + m.appAge * 10 + m.totalTasks * 5 + m.totalWaterGlasses * 2 + m.coins;

const isShyamIdentity = (email?: string | null, displayName?: string | null) =>
    (typeof displayName === "string" && displayName.toLowerCase() === "shyam pandey") ||
    (typeof email === "string" && email.toLowerCase() === "shyamp028@gmail.com");

const openTimerWithParams = (entries: Record<string, string>) => {
    window.location.href = `/timer?${new URLSearchParams(entries).toString()}`;
};

type LiveMember = {
    id: string;
    docId?: string;
    userId?: string;
    email?: string;
    isMe?: boolean;
    name: string;
    location: string;
    status: string;
    online: boolean;
    avatar: string;
    streak: number;
    profession: string;
    isPrivate: boolean;
    bio: string;
    gender: string;
    permissions: any;
    socialUrls: any;
    coins: number;
    appAge: number;
    totalTasks: number;
    totalWaterGlasses: number;
    isEnrolled: boolean;
    reformersStatus: string | null;
    isReformersAdmin: boolean;
    pendingCoWorkerId?: string;
    activeSession?: any;
};

function toMemberRecord(data: Partial<UserProfile> & Record<string, any>, uid: string, docId: string, opts: {
    email?: string;
    isMe: boolean;
    fallbackName?: string;
    online?: boolean;
    isEnrolled?: boolean;
    reformersStatus?: string | null;
    isAdmin?: boolean;
}): LiveMember {
    return {
        id: uid,
        docId,
        userId: safeStr(data?.userId) || uid,
        email: opts.email ?? safeStr(data?.email || data?.userEmail).toLowerCase().trim(),
        isMe: opts.isMe,
        name: safeStr(data?.displayName, opts.fallbackName || "Anonymous Reformer") || opts.fallbackName || "Anonymous Reformer",
        location: formatRegion(data?.region),
        status: safeStr(data?.currentTaskStatus) || "Idle",
        online: opts.online ?? Boolean(data?.isOnline),
        avatar: safeStr(data?.displayPicture) || `https://api.dicebear.com/9.x/fun-emoji/svg?seed=${docId || uid}`,
        streak: Number(data?.streak?.currentStreak) || 0,
        profession: safeStr(data?.profile) || "General",
        isPrivate: Boolean(data?.isPrivateProfile),
        bio: safeStr(data?.bio) || "Building disciplined habits.",
        gender: safeStr(data?.gender) || "Prefer not to share",
        permissions: data?.googleSyncPermissions || {},
        socialUrls: data?.socialUrls || {},
        coins: getUserCoins(data),
        appAge: parseAgeDays(data),
        totalTasks: Number(data?.totalTasks) || 0,
        totalWaterGlasses: Number(data?.totalWaterGlasses) || 0,
        isEnrolled: opts.isEnrolled ?? Boolean(data?.isReformersEnrolled),
        reformersStatus: opts.reformersStatus !== undefined ? opts.reformersStatus : (data?.reformersStatus || null),
        isReformersAdmin: opts.isAdmin ?? Boolean(data?.isReformersAdmin),
        pendingCoWorkerId: data?.pendingCoWorkerId,
        activeSession: data?.activeSession,
    };
}

function ReformersOnboarding({ onEnroll, enrolling }: { onEnroll: () => void; enrolling: boolean }) {
    return (
        <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/30">
            <section className="relative h-screen flex flex-col items-center justify-center overflow-hidden p-6 text-center">
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }} className="absolute inset-0 z-0">
                    <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[120px] animate-pulse" />
                    <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-[120px] animate-pulse delay-700" />
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 space-y-6">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-bold tracking-widest uppercase mb-4">
                        <Zap className="w-4 h-4" /> The Elite Network
                    </div>
                    <h1 className="text-6xl md:text-8xl font-black tracking-tighter mb-4 leading-none">
                        REFORMERS <span className="text-transparent bg-clip-text bg-gradient-to-b from-primary to-orange-500/60">LEAGUE</span>
                    </h1>
                    <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl mx-auto font-medium">
                        Join the top 1% of producers aligning their biology with their ambitions.
                    </p>
                    <motion.div animate={{ y: [0, 10, 0] }} transition={{ repeat: Infinity, duration: 2 }} className="pt-12 opacity-40">
                        <div className="w-6 h-10 border-2 border-foreground/50 rounded-full flex justify-center p-1">
                            <div className="w-1 h-2 bg-foreground/70 rounded-full" />
                        </div>
                    </motion.div>
                </motion.div>
            </section>

            <section className="max-w-6xl mx-auto px-6 py-24 space-y-32">
                <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} className="grid md:grid-cols-2 gap-12 items-center">
                    <div className="space-y-6">
                        <div className="w-16 h-16 rounded-2xl bg-primary/20 flex items-center justify-center border border-primary/30">
                            <Activity className="w-8 h-8 text-primary" />
                        </div>
                        <h2 className="text-4xl font-bold">Healthy Routine Tracking</h2>
                        <p className="text-lg text-muted-foreground leading-relaxed">
                            Stay accountable with automated habit loops. Our engine monitors your hydration, eye health,
                            and task completion in real-time, enforcing a state of peak productivity.
                        </p>
                        <ul className="space-y-3">
                            {['Biological Syncing', 'Accountability Partner Alerts', 'Deep Focus Intervals'].map((item, i) => (
                                <li key={i} className="flex items-center gap-2 text-foreground/85">
                                    <CheckCircle2 className="w-5 h-5 text-primary" /> {item}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="relative aspect-square rounded-[3rem] bg-card/70 border border-border backdrop-blur-3xl overflow-hidden shadow-2xl p-8 group">
                        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent" />
                        <div className="relative space-y-4">
                            {[
                                { name: 'Hydration Ping', time: 'Every 45m', status: 'Active' },
                                { name: 'Eye Relief', time: '20-20-20 Rule', status: 'Pending' },
                                { name: 'Strategic Architecture', time: 'Deep Block', status: 'Completed' }
                            ].map((task, i) => (
                                <motion.div key={i} initial={{ x: -20, opacity: 0 }} whileInView={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.2 }} className="p-4 rounded-xl bg-background/70 border border-border/60 flex justify-between items-center">
                                    <div>
                                        <div className="font-bold flex items-center gap-2">
                                            {task.status === 'Completed' ? <CheckCircle2 className="w-4 h-4 text-primary" /> : <div className="w-4 h-4 rounded-full border border-border" />}
                                            {task.name}
                                        </div>
                                        <div className="text-xs text-muted-foreground">{task.time}</div>
                                    </div>
                                    <Badge className={task.status === 'Completed' ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}>{task.status}</Badge>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </motion.div>

                <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, margin: "-100px" }} className="grid md:grid-cols-2 gap-12 items-center md:flex-row-reverse">
                    <div className="md:order-2 space-y-6">
                        <div className="w-16 h-16 rounded-2xl bg-amber-500/20 flex items-center justify-center border border-amber-500/30">
                            <Zap className="w-8 h-8 text-amber-400" />
                        </div>
                        <h2 className="text-4xl font-bold">Hydration & Exercise = DM Coins</h2>
                        <p className="text-lg text-slate-400 leading-relaxed">
                            Your discipline is now a currency. Every task logged and every hydration target met mints DM Coins directly into your digital vault.
                        </p>
                        <div className="flex gap-4">
                            {[{ label: 'Workout', val: '+150', cls: 'text-amber-500' }, { label: 'Water', val: '+50', cls: 'text-blue-400' }].map((c) => (
                                <div key={c.label} className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center flex-1">
                                    <p className="text-xs text-slate-500 uppercase font-bold mb-1">{c.label}</p>
                                    <p className={`text-2xl font-black ${c.cls}`}>{c.val}</p>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="md:order-1 relative aspect-square rounded-[3rem] bg-white/5 border border-white/10 backdrop-blur-3xl overflow-hidden shadow-2xl flex items-center justify-center">
                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-amber-500/10 via-transparent to-transparent" />
                        <div className="relative">
                            <motion.div animate={{ rotateY: 360 }} transition={{ repeat: Infinity, duration: 3, ease: "linear" }} className="w-32 h-32 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 border-4 border-amber-200/50 flex items-center justify-center shadow-[0_0_50px_rgba(245,158,11,0.4)]">
                                <span className="text-4xl font-black text-amber-900">$</span>
                            </motion.div>
                            {[...Array(5)].map((_, i) => (
                                <motion.div key={i} initial={{ y: -100, x: Math.random() * 200 - 100, opacity: 0 }} animate={{ y: 200, opacity: [0, 1, 0] }} transition={{ repeat: Infinity, duration: 2 + Math.random(), delay: i * 0.4 }} className="absolute top-0 w-6 h-6 rounded-full bg-amber-500/30" />
                            ))}
                        </div>
                    </div>
                </motion.div>
            </section>

            <section className="max-w-6xl mx-auto px-6 py-32 space-y-20">
                <div className="text-center space-y-4">
                    <h2 className="text-5xl md:text-7xl font-black tracking-tighter">THE <span className="text-primary">MOVERS</span> PROTOCOL</h2>
                    <p className="text-xl text-muted-foreground max-w-2xl mx-auto">The blueprint of a successful Reformer. Master these six pillars to dominate your day.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {MOVERS_PILLARS.map((item, i) => (
                        <motion.div key={item.key} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="group relative p-8 rounded-[2rem] bg-card border border-border hover:bg-muted/50 transition-all duration-500 hover:-translate-y-2 shadow-sm">
                            <div className={`w-16 h-16 ${item.bg} rounded-2xl flex items-center justify-center mb-6 transition-transform group-hover:scale-110 duration-500`}>
                                <item.icon className={`w-8 h-8 ${item.color}`} />
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-baseline gap-2">
                                    <span className={`text-4xl font-black ${item.color}`}>{item.key}</span>
                                    <h3 className="text-2xl font-bold text-foreground">{item.title}</h3>
                                </div>
                                <p className="text-muted-foreground leading-relaxed font-medium">{item.desc}</p>
                            </div>
                            <div className={`absolute top-4 right-6 text-6xl font-black opacity-[0.03] ${item.color} select-none transition-opacity group-hover:opacity-10`}>{item.key}</div>
                        </motion.div>
                    ))}
                </div>

                <motion.div initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} className="p-12 rounded-[3rem] bg-gradient-to-br from-primary/10 via-orange-500/5 to-transparent border border-border text-center space-y-8">
                    <h3 className="text-3xl md:text-5xl font-black">YOUR SCHEDULE, <span className="text-primary">AUTOMATICALLY TUNED</span></h3>
                    <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                        Joining the league doesn't just give you a rank. It realigns your entire existence. Our engine automatically injects the MOVERS protocol into your daily routine, optimizing your habits from the moment you wake up.
                    </p>
                    <div className="flex flex-wrap justify-center gap-4 py-4">
                        {['6:00 AM Meditation', '6:15 AM Breathing', '6:30 AM Visualization'].map((tag, i) => (
                            <Badge key={i} variant="outline" className="px-4 py-2 border-border bg-card text-foreground/80">{tag}</Badge>
                        ))}
                        <span className="text-muted-foreground font-bold self-center">...and more</span>
                    </div>
                </motion.div>
            </section>

            <motion.div initial={{ y: 100 }} animate={{ y: 0 }} className="fixed bottom-0 left-0 right-0 p-6 z-50 bg-gradient-to-t from-background via-background/80 to-transparent pointer-events-none">
                <div className="max-w-md mx-auto pointer-events-auto">
                    <Button onClick={onEnroll} disabled={enrolling} className="w-full h-16 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-primary-foreground font-black text-lg shadow-[0_0_30px_rgba(245,158,11,0.3)] group relative overflow-hidden">
                        <span className="relative z-10 flex items-center justify-center gap-2">
                            {enrolling ? <Loader2 className="w-5 h-5 animate-spin" /> : "JOIN THE LEAGUE"}
                            {!enrolling && <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />}
                        </span>
                        <motion.div animate={{ x: ['100%', '-100%'] }} transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }} className="absolute inset-0 bg-white/20 -skew-x-12" />
                    </Button>
                    <p className="text-[10px] text-center text-slate-500 mt-2 uppercase tracking-widest font-bold">Standard enrollment protocol active</p>
                </div>
            </motion.div>
            <div className="h-32" />
        </div>
    );
}

function ReformersPageContent() {
    const { profileData, updateUserProfileData, loading: profileLoading } = useProfile();
    const { user } = useAuth();
    const { location } = useWeather();
    const { tasks } = useTasks();
    const { activeTimer } = useActiveTimer();
    const { createSession, joinSession, session: activeCoOp } = useCoOpSession(undefined, !!profileData?.coWorkerId);
    const { importDMProfile, activeCustomProfile } = useRoutineStore();

    useEffect(() => {
        if (!user?.uid) return;
        (async () => {
            try {
                const selfFollowingRef = doc(db, "users", user.uid, "user_following", user.uid);
                const selfFollowerRef = doc(db, "users", user.uid, "user_followers", user.uid);
                const [fSnap, follSnap] = await Promise.all([getDoc(selfFollowingRef), getDoc(selfFollowerRef)]);
                if (fSnap.exists() || follSnap.exists()) {
                    const batch = writeBatch(db);
                    if (fSnap.exists()) batch.delete(selfFollowingRef);
                    if (follSnap.exists()) batch.delete(selfFollowerRef);
                    await batch.commit();
                }
            } catch {}
        })();
    }, [user?.uid]);

    const isEnrolled = profileData?.isReformersEnrolled || false;
    const reformersStatus = profileData?.reformersStatus || null;
    const isShyamUser =
        isShyamIdentity(profileData?.email, profileData?.displayName) ||
        isShyamIdentity(user?.email, user?.displayName);
    const isAdmin = isShyamUser || Boolean(profileData?.isReformersAdmin);
    const canViewLeague = Boolean(isEnrolled || reformersStatus === 'approved' || isAdmin);

    const [enrolling, setEnrolling] = useState(false);
    const [socialModalOpen, setSocialModalOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState<any>(null);
    const [whatsappJoinLink, setWhatsappJoinLink] = useState("");
    const [editWhatsappJoinLink, setEditWhatsappJoinLink] = useState("");
    const [whatsappSync, setWhatsappSync] = useState(profileData?.googleSyncPermissions?.whatsapp || false);
    const [metaSync, setMetaSync] = useState(profileData?.googleSyncPermissions?.meta || false);
    const [linkedinSync, setLinkedinSync] = useState(profileData?.googleSyncPermissions?.linkedin || false);
    const [showTunedPopup, setShowTunedPopup] = useState(false);

    const [isEditing, setIsEditing] = useState(false);
    const [editBio, setEditBio] = useState("");
    const [editProfession, setEditProfession] = useState("");
    const [editGender, setEditGender] = useState("Prefer not to share");
    const [editDP, setEditDP] = useState("");
    const [editSocialUrls, setEditSocialUrls] = useState<{ meta?: string; linkedin?: string; whatsapp?: string }>({});

    const [liveMembers, setLiveMembers] = useState<LiveMember[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const parsed = JSON.parse(localStorage.getItem(MEMBERS_CACHE_KEY) || 'null');
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [membersLoading, setMembersLoading] = useState(true);
    const [membersSyncNonce, setMembersSyncNonce] = useState(0);

    const [referralModalOpen, setReferralModalOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const [chatMode, setChatMode] = useState(false);
    const [messageText, setMessageText] = useState("");
    const [conversation, setConversation] = useState<any[]>([]);
    const [isFollowing, setIsFollowing] = useState(false);
    const [myFollowers, setMyFollowers] = useState(0);
    const [myFollowing, setMyFollowing] = useState(0);
    const [selectedUserFollowers, setSelectedUserFollowers] = useState(0);
    const [selectedUserFollowing, setSelectedUserFollowing] = useState(0);
    const [peerLatestData, setPeerLatestData] = useState<any>(null);
    const [currentTime, setCurrentTime] = useState(Date.now());

    const [myLifestyleVector, setMyLifestyleVector] = useState<number[]>(profileData?.lifestyleVector || []);
    const [isMatchmakingModalOpen, setIsMatchmakingModalOpen] = useState(false);
    const [isSearchingPartners, setIsSearchingPartners] = useState(false);
    const [matchedCandidates, setMatchedCandidates] = useState<CoReformerMatch[]>([]);
    const [selectedMatch, setSelectedMatch] = useState<CoReformerMatch | null>(null);
    const [synergyData, setSynergyData] = useState<SynergyResponse | null>(null);
    const [isSynergyLoading, setIsSynergyLoading] = useState(false);
    const [adminModalOpen, setAdminModalOpen] = useState(false);
    const [redemptionRequests, setRedemptionRequests] = useState<any[]>([]);

    const isMemberMe = (m: any): boolean => {
        if (!m) return false;
        if (m.isMe) return true;
        if (user?.uid && (m.id === user.uid || m.docId === user.uid || m.userId === user.uid)) return true;
        if (profileData?.userId && (m.id === profileData.userId || m.docId === profileData.userId || m.userId === profileData.userId)) return true;
        const myEmail = (user?.email || profileData?.email || '').toLowerCase().trim();
        const mEmail = (m.email || '').toLowerCase().trim();
        if (myEmail && mEmail && myEmail === mEmail) return true;
        const myName = (profileData?.displayName || user?.displayName || '').toLowerCase().trim();
        const mName = (m.name || '').toLowerCase().trim();
        return Boolean(myName && mName && myName === mName);
    };

    const fetchSynergyForCandidate = async (candidate: CoReformerMatch) => {
        setIsSynergyLoading(true);
        try {
            const res = await fetch('/api/reformers/synergy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    currentUser: {
                        id: user?.uid,
                        displayName: profileData?.displayName || user?.displayName || 'Reformer',
                        profile: profileData?.profile || 'General',
                        reformerPreference: profileData?.reformerPreference || 'morning_primer',
                        routineTasks: (tasks || []).slice(0, 5).map(t => t.name),
                    },
                    matchedPartner: {
                        id: candidate.userId,
                        name: candidate.name,
                        profession: candidate.profession,
                        reformerPreference: candidate.reformerPreference,
                        routineTasks: ['Deep Work Sprint', 'Hydration Focus'],
                        similarity: candidate.similarity,
                    }
                })
            });
            if (res.ok) setSynergyData(await res.json());
        } catch (err) {
            console.error('Synergy evaluation error:', err);
        } finally {
            setIsSynergyLoading(false);
        }
    };

    useEffect(() => {
        if (!user?.uid || !profileData) return;
        const routineTasks = (tasks || []).map(t => ({ name: t.name, duration: t.duration, category: t.category }));
        generateAndPersistLifestyleVector(user.uid, profileData, routineTasks).then((vec) => {
            if (vec && vec.length > 0) setMyLifestyleVector(vec);
        });
    }, [user?.uid, profileData?.profile, profileData?.reformerPreference, tasks?.length]);

    const renderPendingApprovals = (compactDialog: boolean) => {
        if (pendingApprovals.length === 0) {
            return compactDialog ? (
                <p className="text-sm text-muted-foreground bg-muted/20 p-4 rounded-lg">No pending requests.</p>
            ) : (
                <p className="text-sm font-medium text-amber-800/80 dark:text-yellow-500/70 p-2">No pending reformers at the moment. You're all caught up!</p>
            );
        }
        return pendingApprovals.map(m => (
            <div key={m.id} className={`flex items-center justify-between p-3 border rounded-xl ${compactDialog ? 'border-border' : 'border-amber-500/20 dark:border-yellow-500/20 bg-card dark:bg-black/40 shadow-sm'}`}>
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Avatar className="w-10 h-10 shrink-0"><AvatarImage src={m.avatar} /></Avatar>
                    <div className="min-w-0 flex-1">
                        <p className={`font-bold ${compactDialog ? '' : 'text-foreground text-sm truncate'}`}>{m.name}</p>
                        <p className={`${compactDialog ? 'text-xs' : 'text-[10px] uppercase'} text-muted-foreground truncate`}>{m.profession}</p>
                    </div>
                </div>
                <Button size="sm" className={`bg-primary hover:bg-primary/90 text-primary-foreground font-bold shrink-0 ${compactDialog ? '' : 'text-xs h-7 ml-2'}`} onClick={() => updateUserDoc(m.id, { reformersStatus: 'approved', isReformersEnrolled: true }, "Approval failed")}>Approve</Button>
            </div>
        ));
    };

    const handleFindPartner = async () => {
        setIsMatchmakingModalOpen(true);
        setIsSearchingPartners(true);
        setSynergyData(null);
        setSelectedMatch(null);
        try {
            let vec = myLifestyleVector;
            if (!vec || vec.length === 0) {
                const routineTasks = (tasks || []).map(t => ({ name: t.name, duration: t.duration, category: t.category }));
                vec = await generateAndPersistLifestyleVector(user?.uid || '', profileData || {}, routineTasks);
                setMyLifestyleVector(vec);
            }
            const candidates = liveMembers.map(m => ({
                id: m.id,
                name: m.name,
                avatar: m.avatar,
                profession: m.profession,
                reformerPreference: (m as any).reformerPreference || 'morning_primer',
                online: m.online,
                status: m.status,
                lifestyleVector: (m as any).lifestyleVector,
            }));
            const ranked = rankCoReformersByVector(vec, candidates, user?.uid);
            setMatchedCandidates(ranked);
            if (ranked.length > 0) {
                setSelectedMatch(ranked[0]);
                await fetchSynergyForCandidate(ranked[0]);
            }
        } catch (err) {
            console.error('Matchmaking error:', err);
        } finally {
            setIsSearchingPartners(false);
            setIsSynergyLoading(false);
        }
    };

    const handleSelectCandidate = async (candidate: CoReformerMatch) => {
        setSelectedMatch(candidate);
        await fetchSynergyForCandidate(candidate);
    };

    const handleStartCoOpFromSynergy = async () => {
        if (!selectedMatch || !user) return;
        const task = synergyData?.recommendedSprintTopic || 'Co-Op Synergy Sprint';
        const duration = synergyData?.recommendedDurationMinutes || 25;
        try {
            const sid = await createSession({
                taskName: task,
                initialDuration: duration,
                participants: [user.uid, selectedMatch.userId],
                createdBy: user.uid,
            });
            if (sid) {
                openTimerWithParams({ task, duration: duration.toString(), coOpSessionId: sid, forceRestart: "true", autoStart: "true" });
            }
        } catch (err) {
            console.error('Failed to start synergy session:', err);
        }
    };

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!user?.uid) return;
        const unsubFoll = onSnapshot(collection(db, "users", user.uid, "user_followers"), (s: any) => setMyFollowers(s.size), (e) => console.warn("Followers listener error:", e));
        const unsubFollowing = onSnapshot(collection(db, "users", user.uid, "user_following"), (s: any) => setMyFollowing(s.size), (e) => console.warn("Following listener error:", e));
        return () => { unsubFoll(); unsubFollowing(); };
    }, [user?.uid]);

    useEffect(() => {
        return onSnapshot(doc(db, "config", "reformers"), (snap) => {
            const link = snap.exists() ? (snap.data().whatsappJoinLink || DEFAULT_WHATSAPP_LINK) : DEFAULT_WHATSAPP_LINK;
            setWhatsappJoinLink(link);
            setEditWhatsappJoinLink(link);
        }, (err) => console.warn("Config reformers snapshot error:", err));
    }, []);

    useEffect(() => {
        if (!selectedUser?.id || chatMode) return;
        try {
            const unsubFoll = onSnapshot(collection(db, "users", selectedUser.id, "user_followers"), (s: any) => setSelectedUserFollowers(s.size), (e: any) => console.warn("User followers listener error:", e));
            const unsubFollowing = onSnapshot(collection(db, "users", selectedUser.id, "user_following"), (s: any) => setSelectedUserFollowing(s.size), (e: any) => console.warn("User following listener error:", e));
            return () => { unsubFoll(); unsubFollowing(); };
        } catch {}
    }, [selectedUser?.id, chatMode]);

    useEffect(() => {
        if (!profileData) return;
        setEditBio(profileData.bio || "Building disciplined habits.");
        setEditProfession(profileData.profile || "General");
        setEditGender(profileData.gender || "Prefer not to share");
        setEditDP(profileData.displayPicture || "");
        setEditSocialUrls(profileData.socialUrls || {});
        setWhatsappSync(Boolean(profileData.googleSyncPermissions?.whatsapp));
        setMetaSync(Boolean(profileData.googleSyncPermissions?.meta));
        setLinkedinSync(Boolean(profileData.googleSyncPermissions?.linkedin));
    }, [profileData?.bio, profileData?.gender, profileData?.profile, profileData?.displayPicture, profileData?.socialUrls, profileData?.googleSyncPermissions]);

    useEffect(() => {
        if (location && location !== 'Auto' && location !== 'Current Location' && location !== profileData?.region) {
            updateUserProfileData({ region: location });
        }
    }, [location, profileData?.region, updateUserProfileData]);

    useEffect(() => {
        if (!canViewLeague) return;
        let cancelled = false;
        let unsubscribeFallback: (() => void) | null = null;

        const parseSnapshotDocs = (snapshot: any) => {
            const members: LiveMember[] = [];
            const myEmail = safeStr(user?.email || profileData?.email).toLowerCase().trim();
            const myName = safeStr(profileData?.displayName || user?.displayName).toLowerCase().trim();

            snapshot.forEach((docSnap: any) => {
                try {
                    const data = docSnap.data() as UserProfile;
                    const uid = safeStr(data?.userId) || docSnap.id;
                    const docId = docSnap.id;
                    const dataEmail = safeStr(data?.email || (data as any)?.userEmail).toLowerCase().trim();
                    const dataName = safeStr(data?.displayName).toLowerCase().trim();
                    const isMe = Boolean(
                        (user?.uid && (uid === user.uid || docId === user.uid)) ||
                        (profileData?.userId && (uid === profileData.userId || docId === profileData.userId)) ||
                        (myEmail && dataEmail && myEmail === dataEmail) ||
                        (myName && dataName && myName === dataName)
                    );
                    members.push(toMemberRecord(data as any, uid, docId, { email: dataEmail, isMe }));
                } catch (docErr) {
                    console.warn("Skipped malformed user doc on leaderboard:", docSnap?.id, docErr);
                }
            });

            if (!members.some(m => m.isMe || (user?.uid && (m.id === user.uid || m.docId === user.uid))) && user?.uid && profileData) {
                members.push(toMemberRecord(profileData as any, profileData.userId || user.uid, user.uid, {
                    email: myEmail,
                    isMe: true,
                    fallbackName: safeStr(user.displayName) || "Reformer",
                    online: true,
                    isEnrolled: Boolean(profileData.isReformersEnrolled || canViewLeague),
                    reformersStatus: profileData.reformersStatus || (isAdmin ? "approved" : null),
                    isAdmin,
                }));
            }

            members.sort((a, b) => memberScore(b) - memberScore(a));
            if (!cancelled) {
                setLiveMembers(members);
                setMembersLoading(false);
                try { localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(members.slice(0, 100))); } catch {}
            }
        };

        setMembersLoading(true);
        const unsubscribe = onSnapshot(
            query(collection(db, "users"), orderBy("slakeCoins", "desc"), limit(100)),
            (snapshot) => {
                if (snapshot.empty) {
                    getDocs(query(collection(db, "users"), limit(100)))
                        .then((snap) => { if (!cancelled) parseSnapshotDocs(snap); })
                        .catch(() => { if (!cancelled) parseSnapshotDocs(snapshot); });
                    return;
                }
                parseSnapshotDocs(snapshot);
            },
            (err) => {
                console.warn("Primary leaderboard query failed, using fallback query:", err);
                unsubscribeFallback = onSnapshot(
                    query(collection(db, "users"), limit(100)),
                    (snapshot) => parseSnapshotDocs(snapshot),
                    (fallbackErr) => {
                        console.warn("Live members fallback snapshot error:", fallbackErr);
                        if (!cancelled) setMembersLoading(false);
                    }
                );
            }
        );

        return () => {
            cancelled = true;
            unsubscribe();
            if (unsubscribeFallback) unsubscribeFallback();
        };
    }, [canViewLeague, user?.uid, membersSyncNonce]);

    useEffect(() => {
        const isShyamAdmin = (user?.email?.toLowerCase() === 'shyamp028@gmail.com') || (profileData?.isReformersAdmin === true);
        if (isShyamAdmin) fetch('/api/admin/restore-coins', { method: 'POST' }).catch(() => {});
    }, [user?.email, profileData?.isReformersAdmin]);

    useEffect(() => {
        if (!chatMode || !selectedUser || !user?.uid) return;
        const currentUid = profileData?.userId || user.uid;
        const sharedSeed = [currentUid, selectedUser.id].sort().join(':');
        const qMerge = query(collection(db, "messages"), where("senderId", "in", [currentUid, selectedUser.id]), orderBy("timestamp", "asc"));
        return onSnapshot(qMerge, async (snap) => {
            const msgs: any[] = [];
            for (const d of snap.docs) {
                const data = d.data();
                if ((data.senderId === currentUid && data.receiverId === selectedUser.id) ||
                    (data.senderId === selectedUser.id && data.receiverId === currentUid)) {
                    msgs.push({ id: d.id, ...data, text: await decryptText(data.text, sharedSeed) });
                }
            }
            setConversation(msgs);
        }, (err) => console.warn("Merge conversation snapshot error:", err));
    }, [chatMode, selectedUser, user?.uid, profileData?.userId]);

    const handleEnroll = async () => {
        if (!user) return;
        setEnrolling(true);
        try {
            const moversTasks = MOVERS_PILLARS.map((p, idx) => ({
                name: `${p.key}: ${p.title === 'Reading Positive' ? 'Reading Positive Content' : p.title === 'Exercise' ? 'Exercise & Morning Warm-up' : p.title === 'Oxygenation' ? 'Oxygenation (Deep Breathing)' : p.title === 'Scribing' ? 'Scribing (Journaling)' : p.title}`,
                duration: [15, 3, 10, 20, 20, 15][idx],
                icon: p.icon.displayName || ['BrainCircuit', 'Wind', 'Sparkles', 'Dumbbell', 'BookOpen', 'PenSquare'][idx],
                category: "Morning Kickstart",
                order: idx,
            }));
            const tasksCollectionRef = collection(db, 'users', user.uid, 'userPresetTasks');
            const snap = await getDocs(query(tasksCollectionRef, where('profession', '==', profileData?.profile || 'General')));
            const batch = writeBatch(db);
            snap.forEach((d) => batch.update(d.ref, { order: (d.data().order || 0) + 6 }));
            moversTasks.forEach((task) => batch.set(doc(tasksCollectionRef), { ...task, profession: profileData?.profile || 'General' }));
            await batch.commit();

            const alreadyApproved = profileData?.reformersStatus === 'approved' || profileData?.isReformersEnrolled === true || isShyamUser;
            await updateUserProfileData({
                reformersStatus: alreadyApproved ? 'approved' : 'pending',
                isReformersEnrolled: alreadyApproved,
                activeSession: null,
                currentTaskStatus: 'Idle',
            });
            setEnrolling(false);
            setShowTunedPopup(true);
            setTimeout(() => { setShowTunedPopup(false); setSocialModalOpen(true); }, 4000);
        } catch (err) {
            console.error("Enrollment failed:", err);
            setEnrolling(false);
        }
    };

    const handleSavePermissions = () => {
        const alreadyApproved = profileData?.reformersStatus === 'approved' || profileData?.isReformersEnrolled === true;
        updateUserProfileData({
            isReformersEnrolled: isShyamUser || alreadyApproved,
            reformersStatus: alreadyApproved || isShyamUser ? 'approved' : 'pending',
            isReformersAdmin: isShyamUser || profileData?.isReformersAdmin,
            googleSyncPermissions: { whatsapp: whatsappSync, meta: metaSync, linkedin: linkedinSync },
            socialUrls: editSocialUrls,
        });
        setSocialModalOpen(false);
    };

    const updateUserDoc = async (userId: string, fields: Record<string, any>, label: string) => {
        try {
            await updateDoc(doc(db, "users", userId), fields);
        } catch (err) {
            console.error(label, err);
        }
    };

    useEffect(() => {
        if (!isAdmin) return;
        try {
            return onSnapshot(query(collection(db, "redemption_requests"), orderBy("timestamp", "desc")), (snap) => {
                setRedemptionRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
            }, (err) => console.warn("Redemption requests snapshot error:", err));
        } catch (e) {
            console.error("Failed to load redemption requests:", e);
        }
    }, [isAdmin]);

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement("canvas");
                let { width, height } = img;
                if (width > height && width > 300) { height *= 300 / width; width = 300; }
                else if (height > 300) { width *= 300 / height; height = 300; }
                canvas.width = width;
                canvas.height = height;
                canvas.getContext("2d")?.drawImage(img, 0, 0, width, height);
                setEditDP(canvas.toDataURL("image/jpeg", 0.7));
            };
            img.src = event.target?.result as string;
        };
        reader.readAsDataURL(file);
    };

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!messageText.trim() || !selectedUser || !user?.uid) return;
        const currentUid = profileData?.userId || user.uid;
        const sharedSeed = [currentUid, selectedUser.id].sort().join(':');
        try {
            const text = await encryptText(messageText.trim(), sharedSeed);
            await addDoc(collection(db, "messages"), { senderId: currentUid, receiverId: selectedUser.id, text, timestamp: serverTimestamp() });
            setMessageText("");
        } catch (err) {
            console.error("Messaging failed:", err);
        }
    };

    const handleFollow = async () => {
        if (!selectedUser || !user?.uid || isMemberMe(selectedUser) || selectedUser.id === user.uid) {
            console.warn("Follow self blocked.");
            return;
        }
        const next = !isFollowing;
        setIsFollowing(next);
        const delta = next ? 1 : -1;
        setSelectedUserFollowers((p) => Math.max(0, p + delta));
        setMyFollowing((p) => Math.max(0, p + delta));

        try {
            const followerRef = doc(db, "users", selectedUser.id, "user_followers", user.uid);
            const followingRef = doc(db, "users", user.uid, "user_following", selectedUser.id);
            const batch = writeBatch(db);
            if (next) {
                batch.set(followerRef, { timestamp: serverTimestamp(), name: profileData?.displayName || "Anonymous", avatar: profileData?.displayPicture || "" });
                batch.set(followingRef, { timestamp: serverTimestamp(), name: selectedUser.name, avatar: selectedUser.avatar });
            } else {
                batch.delete(followerRef);
                batch.delete(followingRef);
            }
            batch.update(doc(db, "users", selectedUser.id), { followersCount: increment(delta) });
            batch.update(doc(db, "users", user.uid), { followingCount: increment(delta) });
            await batch.commit();
            if (next) {
                await addDoc(collection(db, "messages"), { senderId: user.uid, receiverId: selectedUser.id, text: "started following you!", timestamp: serverTimestamp() });
            }
        } catch (e) {
            console.error("Follow action failed:", e);
            setIsFollowing(!next);
        }
    };

    const handleAcceptCoWorker = async (peerId: string) => {
        if (!user) return;
        try {
            const batch = writeBatch(db);
            const payload = { coWorkerId: peerId, pendingCoWorkerId: "", activeSession: null, currentTaskStatus: 'Idle' };
            batch.update(doc(db, "users", user.uid), payload);
            batch.update(doc(db, "users", peerId), { ...payload, coWorkerId: user.uid });
            await batch.commit();
            updateUserProfileData(payload);
            alert("🤝 You are now Co-Reformers! Stay focused together.");
        } catch (e) {
            console.error("Accept failed:", e);
        }
    };

    useEffect(() => {
        if (!selectedUser?.id || !user?.uid) { setPeerLatestData(null); return; }
        if (isMemberMe(selectedUser) || selectedUser.id === user.uid) { setIsFollowing(false); return; }
        (async () => {
            const [followSnap, peerSnap] = await Promise.all([
                getDoc(doc(db, "users", user.uid, "user_following", selectedUser.id)),
                getDoc(doc(db, "users", selectedUser.id)),
            ]);
            setIsFollowing(followSnap.exists());
            if (peerSnap.exists()) {
                const data = peerSnap.data();
                setPeerLatestData(data);
                if (data.pendingCoWorkerId === user.uid && profileData?.pendingCoWorkerId === selectedUser.id) {
                    handleAcceptCoWorker(selectedUser.id);
                }
            }
        })();
    }, [selectedUser?.id, user?.uid, profileData?.pendingCoWorkerId]);

    const handleWithdrawRequest = async () => {
        if (!user) return;
        try {
            await updateUserProfileData({ pendingCoWorkerId: "" });
            alert("Request withdrawn.");
        } catch (e) {
            console.error("Withdraw failed:", e);
        }
    };

    const handleUnlinkCoWorker = async (peerId: string) => {
        if (!user) return;
        try {
            const batch = writeBatch(db);
            batch.update(doc(db, "users", user.uid), { coWorkerId: "" });
            batch.update(doc(db, "users", peerId), { coWorkerId: "" });
            await batch.commit();
            updateUserProfileData({ coWorkerId: "" });
            alert("Unlinked successfully.");
        } catch (e) {
            console.error("Unlink failed:", e);
        }
    };

    const handleConnectCoWorker = async (peerId: string) => {
        if (!user) return;
        if (peerId === user.uid || (selectedUser && isMemberMe(selectedUser))) {
            alert("You cannot connect with yourself as a Co-Reformer.");
            return;
        }
        if (liveMembers.find(m => m.id === peerId)?.pendingCoWorkerId === user.uid) {
            handleAcceptCoWorker(peerId);
            return;
        }
        await updateUserProfileData({ pendingCoWorkerId: peerId });
        try {
            await addDoc(collection(db, "messages"), {
                senderId: user.uid,
                receiverId: peerId,
                text: "🤝 I'd like to join you as a Co-Reformer! Let's stay focused together.",
                timestamp: serverTimestamp()
            });
        } catch {}
    };

    const taskStats = computeTaskStats(tasks);
    const hasCompletedTaskDate = tasks.some((t) => t.completed && t.createdAt);
    const currentStreakLocal = hasCompletedTaskDate ? taskStats.currentStreak : (profileData?.streak?.currentStreak || 0);
    const rawAppAge = (profileData as any)?.appAge;
    const appAgeDays = rawAppAge !== undefined && !isNaN(Number(rawAppAge))
        ? Number(rawAppAge)
        : (tasks.length > 0 && tasks[tasks.length - 1]?.createdAt && !isNaN(new Date(tasks[tasks.length - 1].createdAt).getTime()))
            ? Math.floor((Date.now() - new Date(tasks[tasks.length - 1].createdAt).getTime()) / 86400000)
            : (profileData?.createdAt && !isNaN(new Date(profileData.createdAt).getTime()))
                ? Math.floor((Date.now() - new Date(profileData.createdAt).getTime()) / 86400000)
                : 0;
    const safeAppAgeDays = isNaN(appAgeDays) ? 0 : Math.max(0, appAgeDays);
    const myRankIndex = liveMembers.findIndex(m => isMemberMe(m));
    const myRank = myRankIndex !== -1 ? myRankIndex + 1 : 'Unranked';

    useEffect(() => {
        if (profileLoading || !profileData) return;
        if (profileData.isReformersEnrolled && profileData.reformersStatus !== 'approved') {
            updateUserProfileData({ reformersStatus: 'approved' });
        } else if ((profileData.reformersStatus === 'approved' || isAdmin) && !profileData.isReformersEnrolled) {
            updateUserProfileData({ isReformersEnrolled: true, reformersStatus: 'approved' });
        }
    }, [profileLoading, profileData?.isReformersEnrolled, profileData?.reformersStatus, isAdmin, updateUserProfileData]);

    if (profileLoading || !profileData) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 space-y-4">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <p className="text-sm font-medium text-muted-foreground">Loading Reformers League...</p>
            </div>
        );
    }

    if (reformersStatus === 'pending' && !isEnrolled && !enrolling && !socialModalOpen && !isAdmin) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center text-center p-6 space-y-6 pt-16 font-sans">
                <ShieldCheck className="w-24 h-24 text-primary animate-pulse drop-shadow-[0_0_20px_rgba(245,158,11,0.4)]" />
                <h1 className="text-4xl md:text-5xl font-extrabold text-foreground tracking-tight">Access Restricted</h1>
                <p className="text-lg text-muted-foreground max-w-md">Your application to join the Reformers League is pending review. An administrator will verify your profile shortly.</p>
            </div>
        );
    }

    if (!isEnrolled && reformersStatus !== 'approved' && !enrolling && !socialModalOpen && !isAdmin) {
        return <ReformersOnboarding onEnroll={handleEnroll} enrolling={enrolling} />;
    }

    const pendingApprovals = liveMembers.filter(m => m.reformersStatus === 'pending');
    const incomingCoRequests = liveMembers.filter(m => m.pendingCoWorkerId === user?.uid);
    const coWorker = liveMembers.find(m => m.id === profileData?.coWorkerId);

    const socialChannels = [
        { key: 'whatsapp' as const, label: 'WhatsApp Reminders', desc: 'Send automated alerts to your accountability partner.', placeholder: 'WhatsApp URL/Number', Icon: Phone, color: 'text-[#25D366]', checked: whatsappSync, setChecked: setWhatsappSync },
        { key: 'meta' as const, label: 'Instagram Share', desc: 'Post your completion cards to your network.', placeholder: 'Instagram URL', Icon: Instagram, color: 'text-[#E1306C]', checked: metaSync, setChecked: setMetaSync },
        { key: 'linkedin' as const, label: 'LinkedIn Career Sync', desc: 'Publish productivity milestones automatically.', placeholder: 'LinkedIn URL', Icon: Linkedin, color: 'text-[#0077b5]', checked: linkedinSync, setChecked: setLinkedinSync },
    ];

    const myStatsGrid = [
        { label: 'Followers', val: myFollowers, valCls: 'text-foreground' },
        { label: 'Following', val: myFollowing, valCls: 'text-foreground' },
        { label: 'Streak', val: `${currentStreakLocal}D`, valCls: 'text-foreground' },
        { label: 'App Days', val: `${safeAppAgeDays}D`, valCls: 'text-foreground' },
        { label: 'Coins', val: getUserCoins(profileData).toLocaleString(), valCls: 'text-amber-500' },
        { label: 'Rank', val: `#${myRank}`, valCls: 'text-primary', isRank: true },
    ];

    return (
        <div className="min-h-screen bg-background pb-24 text-foreground selection:bg-primary/30 overflow-x-hidden">
            <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-5 sm:space-y-6 min-w-0 overflow-x-hidden">
                <div className="bg-primary/10 dark:bg-primary/5 border border-primary/20 rounded-xl p-2 flex items-center gap-3 overflow-hidden shadow-inner group">
                    <div className="flex items-center gap-1.5 shrink-0 bg-primary/20 px-2.5 py-1 rounded-lg border border-primary/30">
                        <Zap className="w-3 h-3 text-primary fill-primary" />
                        <span className="text-[10px] font-black tracking-widest uppercase text-primary">Live Activity</span>
                    </div>
                    <div className="flex-1 overflow-hidden">
                        <motion.div animate={{ x: [320, -1100] }} transition={{ repeat: Infinity, duration: 28, ease: "linear" }} className="flex items-center gap-10 whitespace-nowrap text-[11px] font-bold text-muted-foreground">
                            {liveMembers.slice(0, 5).map((m, i) => (
                                <span key={m.id || i} className="flex items-center gap-2">
                                    <span className="text-foreground font-extrabold">{m.name}</span> has <span className="text-primary font-extrabold">{(Number(m.coins) || 0).toLocaleString()} Coins</span>
                                    <span className="opacity-30">•</span>
                                </span>
                            ))}
                            <span className="flex items-center gap-2"><span className="text-foreground font-extrabold">Community:</span> {liveMembers.length} active Reformers</span>
                            <span className="flex items-center gap-2"><span className="text-primary font-extrabold">Streak:</span> {currentStreakLocal} Days achieved by you!</span>
                        </motion.div>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
                    <div className="space-y-1">
                        <h1 className="text-2xl font-black flex items-center gap-2 tracking-tight">
                            <ShieldCheck className="text-primary w-6 h-6 shrink-0" /> Reformers Community
                        </h1>
                        <p className="text-xs text-muted-foreground max-w-xl leading-relaxed">Team up with people who share your daily goals, stay accountable together, and build lasting habits.</p>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
                        <Button
                            onClick={() => window.open(whatsappJoinLink || DEFAULT_WHATSAPP_LINK, "_blank")}
                            className={`${isAdmin ? '' : 'col-span-2 sm:col-span-1'} sm:flex-none bg-gradient-to-r from-[#25D366] to-[#128C7E] hover:from-[#20ba5a] hover:to-[#075E54] text-white font-black border-none shadow-[0_0_20px_rgba(37,211,102,0.25)] px-3 sm:px-5 whitespace-nowrap text-xs h-10 rounded-xl`}
                        >
                            <Phone className="w-3.5 h-3.5 mr-1.5 shrink-0" /> JOIN WHATSAPP
                        </Button>
                        {isAdmin && (
                            <Dialog open={adminModalOpen} onOpenChange={setAdminModalOpen}>
                                <DialogTrigger asChild>
                                    <Button variant="outline" className="sm:flex-none border-amber-500/30 bg-card hover:bg-muted text-amber-600 dark:text-yellow-500 hover:text-amber-700 dark:hover:text-yellow-400 text-xs h-10 px-3 sm:px-4 shadow-sm rounded-xl"><LockKeyhole className="w-3.5 h-3.5 mr-1.5 shrink-0" /> Admin</Button>
                                </DialogTrigger>
                                <DialogContent className="bg-card border-border text-foreground max-w-2xl max-h-[80vh] overflow-y-auto">
                                    <DialogHeader><DialogTitle className="text-primary flex items-center gap-2 text-xl font-bold"><ShieldCheck /> Admin Access</DialogTitle></DialogHeader>
                                    <div className="space-y-4 py-4">
                                        <h3 className="font-bold text-sm text-muted-foreground uppercase tracking-widest">Pending Approvals</h3>
                                        {renderPendingApprovals(true)}

                                        <h3 className="font-bold text-sm text-primary uppercase tracking-widest mt-6 flex items-center gap-2">
                                            <Gift className="w-4 h-4 text-primary" /> Reward Redemption Requests ({redemptionRequests.filter(r => r.status !== 'completed').length} Pending)
                                        </h3>
                                        {redemptionRequests.length > 0 ? redemptionRequests.map(r => (
                                            <div key={r.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 border border-border rounded-xl bg-muted/20 gap-2">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className="font-bold text-sm text-foreground">{r.userName || "Anonymous"} <span className="text-xs font-normal text-muted-foreground">({r.userEmail || "No Email"})</span></p>
                                                        {r.payoutMethod && <Badge variant="outline" className="text-[10px] uppercase font-mono font-bold bg-primary/10 border-primary/30 text-primary">{r.payoutMethod.replace(/_/g, ' ')}</Badge>}
                                                    </div>
                                                    <p className="text-xs text-primary font-semibold">{r.rewardName} • {r.creditsRedeemed ? Number(r.creditsRedeemed).toLocaleString() : (r.amount * 1000).toLocaleString()} Coins</p>
                                                    <p className="text-xs font-mono text-foreground/80 break-all">{r.formattedPayout || (r.upiId ? `UPI ID: ${r.upiId}` : "No destination recorded")}</p>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <Badge variant={r.status === 'completed' ? 'default' : 'secondary'} className={r.status === 'completed' ? 'bg-primary/20 text-primary border-primary/30' : 'bg-amber-500/20 text-amber-500 border-amber-500/30'}>
                                                        {r.status === 'completed' ? 'Paid' : 'Pending'}
                                                    </Badge>
                                                    {r.status !== 'completed' && (
                                                        <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs" onClick={async () => { try { await updateDoc(doc(db, "redemption_requests", r.id), { status: "completed" }); } catch (e) { console.error("Error marking redemption as completed:", e); } }}>Mark Paid</Button>
                                                    )}
                                                </div>
                                            </div>
                                        )) : <p className="text-sm text-muted-foreground bg-muted/20 p-4 rounded-lg">No redemption requests recorded yet.</p>}

                                        <h3 className="font-bold text-sm text-muted-foreground uppercase tracking-widest mt-6">Manage Members (Enrolled)</h3>
                                        {liveMembers.filter(m => m.isEnrolled).map(m => (
                                            <div key={m.id} className="flex items-center justify-between p-3 border border-border rounded-xl">
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="w-10 h-10"><AvatarImage src={m.avatar} /></Avatar>
                                                    <p className="font-bold">{m.name} {m.isReformersAdmin && <Badge className="ml-2 bg-yellow-500 text-black text-[9px]">ADMIN</Badge>}</p>
                                                </div>
                                                {!m.isReformersAdmin && (
                                                    <Button size="sm" variant="outline" className="text-yellow-500 border-yellow-500/50 hover:bg-yellow-500 hover:text-black" onClick={() => updateUserDoc(m.id, { isReformersAdmin: true }, "Admin promotion failed")}>Promote</Button>
                                                )}
                                            </div>
                                        ))}

                                        <h3 className="font-bold text-sm text-gray-400 uppercase tracking-widest mt-6">Global League Settings</h3>
                                        <div className="space-y-4 p-4 border border-border rounded-xl bg-muted/10">
                                            <div className="space-y-2">
                                                <label className="text-xs text-muted-foreground font-bold uppercase">WhatsApp Group Joining Link</label>
                                                <div className="flex gap-2">
                                                    <Input value={editWhatsappJoinLink} onChange={(e) => setEditWhatsappJoinLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="bg-muted/50 border-none text-foreground" />
                                                    <Button onClick={async () => { try { await setDoc(doc(db, "config", "reformers"), { whatsappJoinLink: editWhatsappJoinLink }, { merge: true }); } catch (err) { console.error("Failed to update WhatsApp link", err); } }} size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground">Update</Button>
                                                </div>
                                                <p className="text-[10px] text-muted-foreground">This link will be visible as a "Join Group" button for all reformers.</p>
                                            </div>
                                        </div>
                                    </div>
                                </DialogContent>
                            </Dialog>
                        )}
                        <Button variant="outline" className="sm:flex-none border-border bg-card hover:bg-muted text-foreground text-xs h-10 px-3 sm:px-4 shadow-sm rounded-xl" onClick={() => setReferralModalOpen(true)}>
                            <Share2 className="w-3.5 h-3.5 mr-1.5 shrink-0" /> Invite
                        </Button>
                        <Dialog open={socialModalOpen} onOpenChange={setSocialModalOpen}>
                            <DialogTrigger asChild>
                                <Button variant="outline" className="sm:flex-none border-border bg-card hover:bg-muted text-foreground text-xs h-10 px-3 sm:px-4 shadow-sm rounded-xl"><LayoutDashboard className="w-3.5 h-3.5 mr-1.5 shrink-0" />Social Sync</Button>
                            </DialogTrigger>
                            <DialogContent className="bg-card border-border text-foreground sm:max-w-md">
                                <DialogHeader><DialogTitle className="text-primary flex items-center gap-2 text-xl font-bold"><ShieldCheck /> Social Network Access</DialogTitle></DialogHeader>
                                <div className="space-y-6 py-4">
                                    {socialChannels.map(({ key, label, desc, Icon, color, checked, setChecked }) => (
                                        <div key={key} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
                                            <div>
                                                <p className="font-medium text-sm flex items-center gap-2"><Icon className={`w-4 h-4 ${color}`} /> {label}</p>
                                                <p className="text-xs text-muted-foreground max-w-[200px]">{desc}</p>
                                            </div>
                                            <Switch checked={checked} onCheckedChange={setChecked} className="data-[state=checked]:bg-primary" />
                                        </div>
                                    ))}
                                    {(whatsappSync || metaSync || linkedinSync) && (
                                        <div className="pt-4 border-t border-border space-y-3">
                                            <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest mb-2">Social Profile URLs</p>
                                            {socialChannels.filter((c) => c.checked).map((c) => (
                                                <Input key={c.key} value={editSocialUrls[c.key] || ""} onChange={(e) => setEditSocialUrls({ ...editSocialUrls, [c.key]: e.target.value })} placeholder={c.placeholder} className="bg-muted/50 border-none text-foreground h-10" />
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <DialogFooter className="border-t border-border pt-4 mt-2">
                                    <Button onClick={handleSavePermissions} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-extrabold text-sm h-12">Save Configuration</Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <Dialog open={referralModalOpen} onOpenChange={setReferralModalOpen}>
                        <DialogContent className="bg-card border-border text-foreground sm:max-w-md">
                            <DialogHeader><DialogTitle className="text-primary flex items-center gap-2 text-xl font-bold"><Share2 /> Invite to Reformers League</DialogTitle></DialogHeader>
                            <div className="space-y-6 py-4">
                                <div className="text-center p-4 bg-muted/40 rounded-xl border border-border">
                                    <TrendingUp className="w-10 h-10 text-primary mx-auto mb-2" />
                                    <h3 className="font-bold text-foreground">Get 1,000 DM Coins</h3>
                                    <p className="text-xs text-muted-foreground mt-1">For every friend who joins using your unique profile link, you earn 1,000 DM Coins towards rewards!</p>
                                </div>
                                <div className="space-y-3">
                                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest">Share Your Link</p>
                                    <div className="flex gap-2">
                                        <Input readOnly value={`https://slake-deadlines-met.vercel.app/?ref=${user?.uid}`} className="bg-muted/50 border-border text-foreground h-12" />
                                        <Button
                                            onClick={() => {
                                                navigator.clipboard.writeText(`Look at my profile on Slake DeadlinesMet!\n\nMetrics: ${appAgeDays} Days App Age, ${currentStreakLocal} Logbook Streak.\nJoin my accountability network natively here & grab coins:\nhttps://slake-deadlines-met.vercel.app/?ref=${user?.uid}`);
                                                setCopied(true);
                                                setTimeout(() => setCopied(false), 2000);
                                            }}
                                            className="bg-primary hover:bg-primary/90 text-primary-foreground h-12 px-4 shadow-md"
                                        >
                                            {copied ? "Copied!" : <Copy className="w-5 h-5" />}
                                        </Button>
                                    </div>
                                </div>
                                <div className="flex justify-around pt-2">
                                    {[
                                        { Icon: Phone, cls: "bg-[#25D366]/10 border-[#25D366]/30 text-[#25D366] hover:bg-[#25D366]/20", onClick: () => window.open(`https://wa.me/?text=${encodeURIComponent(`Check out my accountability profile logging ${currentStreakLocal} straight days!\nJoin me natively on Reformers:\nhttps://slake-deadlines-met.vercel.app/?ref=${user?.uid}`)}`, "_blank") },
                                        { Icon: Linkedin, cls: "bg-[#0077b5]/10 border-[#0077b5]/30 text-[#0077b5] hover:bg-[#0077b5]/20", onClick: () => window.open(`https://www.linkedin.com/sharing/share-offsite/?url=https://slake-deadlines-met.vercel.app/&summary=${encodeURIComponent(`Check out my accountability profile!\nJoin me here:\nhttps://slake-deadlines-met.vercel.app/?ref=${user?.uid}`)}`, "_blank") },
                                        { Icon: Instagram, cls: "bg-[#E1306C]/10 border-[#E1306C]/30 text-[#E1306C] hover:bg-[#E1306C]/20", onClick: () => { navigator.clipboard.writeText(`https://slake-deadlines-met.vercel.app/?ref=${user?.uid}`); window.open(`https://instagram.com/`, "_blank"); } },
                                    ].map(({ Icon, cls, onClick }, idx) => (
                                        <Button key={idx} variant="outline" size="icon" onClick={onClick} className={`w-14 h-14 rounded-full ${cls}`}><Icon className="w-6 h-6" /></Button>
                                    ))}
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>
                </div>

                <Tabs defaultValue="league" className="w-full">
                    <TabsList className="grid w-full grid-cols-3 mb-8 bg-card/80 backdrop-blur-md h-12 rounded-2xl border border-border/50 p-1">
                        <TabsTrigger value="league" className="rounded-xl font-bold flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Globe2 className="w-4 h-4" /> League</TabsTrigger>
                        <TabsTrigger value="rewards" className="rounded-xl font-bold flex items-center gap-2 data-[state=active]:bg-amber-500 data-[state=active]:text-black"><Trophy className="w-4 h-4" /> Rewards</TabsTrigger>
                        <TabsTrigger value="shared_routines" className="rounded-xl font-bold flex items-center gap-2 data-[state=active]:bg-orange-500 data-[state=active]:text-white"><Sparkles className="w-4 h-4" /> Routines (.dm)</TabsTrigger>
                    </TabsList>

                    <TabsContent value="league" className="space-y-6">
                        <div className="pt-2">
                            <Card className="bg-card border border-border shadow-md dark:shadow-2xl relative overflow-hidden transition-all duration-300 hover:border-primary/30">
                                <div className="absolute top-0 left-0 w-full h-28 bg-gradient-to-br from-primary/20 to-transparent" />
                                <CardContent className="pt-6 relative z-10">
                                    {isEditing ? (
                                        <div className="space-y-4 animate-in fade-in zoom-in duration-300">
                                            <div className="flex items-center gap-4">
                                                <Avatar className="w-20 h-20 border-4 border-primary">
                                                    <AvatarImage src={editDP || profileData?.displayPicture || "https://i.pravatar.cc/150"} />
                                                    <AvatarFallback>{profileData?.displayName?.charAt(0) || "U"}</AvatarFallback>
                                                </Avatar>
                                                <div className="flex-1 space-y-2">
                                                    <label className="text-xs text-muted-foreground font-bold tracking-widest uppercase">Display Picture</label>
                                                    <div className="flex gap-2">
                                                        <Button variant="outline" className="bg-muted border-none hover:bg-muted/80 hover:text-foreground text-foreground h-10 relative overflow-hidden">
                                                            <Camera className="w-4 h-4 mr-2" /> Upload
                                                            <input type="file" accept="image/*" onChange={handleImageUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                                                        </Button>
                                                        <Button variant="outline" onClick={() => setEditDP(`https://api.dicebear.com/9.x/fun-emoji/svg?seed=${Math.random().toString(36).substring(7)}`)} className="bg-muted hover:bg-muted/80 hover:text-foreground border-none text-foreground h-10">Vector</Button>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-xs text-muted-foreground font-bold tracking-widest uppercase">Profession / Focus</label>
                                                <Input value={editProfession} onChange={(e) => setEditProfession(e.target.value)} placeholder="e.g. Software Engineer" className="bg-muted border-none text-foreground h-12 text-sm" />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-xs text-muted-foreground font-bold tracking-widest uppercase">Gender</label>
                                                <select value={editGender} onChange={(e) => setEditGender(e.target.value)} className="w-full bg-muted border-none text-foreground h-12 text-sm rounded-md px-3 outline-none">
                                                    <option value="Male">Male</option>
                                                    <option value="Female">Female</option>
                                                    <option value="Prefer not to share">Prefer not to share</option>
                                                </select>
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-xs text-muted-foreground font-bold tracking-widest uppercase">Bio</label>
                                                <Textarea value={editBio} onChange={(e) => setEditBio(e.target.value)} placeholder="Your vision..." className="bg-muted border-none text-foreground resize-none" rows={3} />
                                            </div>
                                            <div className="flex gap-3 pt-2">
                                                <Button onClick={() => { updateUserProfileData({ bio: editBio, profile: editProfession, gender: editGender, displayPicture: editDP || profileData?.displayPicture }); setIsEditing(false); }} className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-bold h-12"><Save className="w-4 h-4 mr-2" /> Save Profile</Button>
                                                <Button onClick={() => setIsEditing(false)} variant="secondary" className="bg-muted hover:bg-muted/80 text-foreground h-12">Cancel</Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between">
                                                <Badge className="bg-primary/15 text-primary border border-primary/30 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                                    Reformer: {isEnrolled || reformersStatus === 'approved' || isAdmin ? 'ACTIVE' : 'PENDING'}
                                                </Badge>
                                                <div className="flex items-center gap-1.5">
                                                    <Button onClick={() => setIsEditing(true)} variant="outline" size="icon" className="w-8 h-8 rounded-full border-border bg-card/80 hover:bg-muted text-foreground" title="Edit Profile" aria-label="Edit Profile">
                                                        <Edit className="w-3.5 h-3.5" />
                                                    </Button>
                                                    <Button onClick={() => updateUserProfileData({ isPrivateProfile: !profileData?.isPrivateProfile })} size="icon" variant="outline" className="w-8 h-8 rounded-full border-border bg-card/80 hover:bg-muted" title={profileData?.isPrivateProfile ? "Private Profile (Click to make Public)" : "Public Profile (Click to make Private)"} aria-label={profileData?.isPrivateProfile ? "Private Profile" : "Public Profile"}>
                                                        {profileData?.isPrivateProfile ? <Lock className="w-3.5 h-3.5 text-muted-foreground" /> : <Unlock className="w-3.5 h-3.5 text-primary" />}
                                                    </Button>
                                                    <Button onClick={async () => { if (window.confirm("Are you sure you want to leave the Reformers League? Your profile will no longer be visible on the leaderboard.")) await updateUserProfileData({ isReformersEnrolled: false, reformersStatus: null }); }} size="icon" variant="outline" className="w-8 h-8 rounded-full border-red-500/30 bg-card/80 hover:bg-red-500 text-red-500 hover:text-white" title="Exit League" aria-label="Exit League">
                                                        <LogOut className="w-3.5 h-3.5" />
                                                    </Button>
                                                </div>
                                            </div>

                                            <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 sm:gap-5">
                                                <div className="relative shrink-0 group">
                                                    <Avatar className="w-20 h-20 sm:w-24 sm:h-24 border-2 sm:border-4 border-primary/40 shadow-lg group-hover:border-primary transition-colors">
                                                        <AvatarImage src={profileData?.displayPicture || "https://i.pravatar.cc/150"} />
                                                        <AvatarFallback className="text-xl font-bold">{profileData?.displayName?.charAt(0) || "U"}</AvatarFallback>
                                                    </Avatar>
                                                    <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-primary border-2 border-card" />
                                                </div>

                                                <div className="flex-1 text-center sm:text-left min-w-0 space-y-1">
                                                    <h2 className="text-xl sm:text-2xl font-black text-foreground truncate">{profileData?.displayName || "Reformer"}</h2>
                                                    <p className="text-xs sm:text-sm font-semibold text-primary tracking-wider uppercase">{profileData?.profile || "General"} • {formatRegion(profileData?.region)}</p>
                                                    <p className="text-xs sm:text-sm text-muted-foreground dark:text-gray-300 max-w-lg pt-1 leading-relaxed">{profileData?.bio || "Building disciplined habits and enforcing high-performance standards."}</p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 w-full p-2.5 sm:p-3 rounded-2xl bg-muted/40 border border-border/50 shadow-inner">
                                                {myStatsGrid.map((s) => (
                                                    <div key={s.label} className="h-16 flex flex-col items-center justify-center text-center p-1 rounded-xl bg-background/50 border border-border/30">
                                                        <p className={`text-[10px] uppercase text-muted-foreground font-black tracking-wider leading-tight ${s.isRank ? 'flex items-center gap-1 justify-center' : ''}`}>
                                                            {s.label} {s.isRank && <TrendingUp className="w-2.5 h-2.5 text-primary" />}
                                                        </p>
                                                        <p className={`text-lg font-black ${s.valCls}`}>{s.val}</p>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="w-full space-y-2">
                                                <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-5 justify-center sm:justify-start">
                                                    {profileData?.googleSyncPermissions?.linkedin && profileData?.socialUrls?.linkedin && (
                                                        <Badge variant="outline" className="bg-[#0077b5]/10 text-[#0077b5] border-[#0077b5]/30 cursor-pointer text-[9px] sm:text-xs" onClick={() => window.open(profileData.socialUrls!.linkedin, "_blank")}>Linked</Badge>
                                                    )}
                                                    {profileData?.googleSyncPermissions?.meta && profileData?.socialUrls?.meta && (
                                                        <Badge variant="outline" className="bg-[#E1306C]/10 text-[#E1306C] border-[#E1306C]/30 cursor-pointer text-[9px] sm:text-xs" onClick={() => window.open(profileData.socialUrls!.meta, "_blank")}>Instagram</Badge>
                                                    )}
                                                    {profileData?.isPrivateProfile && <Badge variant="outline" className="bg-gray-800 text-muted-foreground border-gray-700 text-[9px] sm:text-xs"><LockKeyhole className="w-3 h-3 mr-1" /> Private</Badge>}
                                                </div>

                                                {profileData?.pinnedCertificateIds && profileData.pinnedCertificateIds.length > 0 && (
                                                    <div className="mt-8 pt-6 border-t border-border/50">
                                                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground mb-4 flex items-center gap-2 justify-center sm:justify-start">
                                                            <Award className="w-4 h-4 text-yellow-500" /> Pinned Certificates
                                                        </h3>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            {profileData.pinnedCertificateIds.map(certId => {
                                                                const certTitle = certId.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').replace('Cert ', '');
                                                                return (
                                                                    <div key={certId} className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 shadow-sm hover:border-primary/30 transition-all">
                                                                        <div className="w-10 h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center border border-yellow-500/20 shrink-0"><Medal className="w-5 h-5 text-yellow-500" /></div>
                                                                        <div className="overflow-hidden">
                                                                            <p className="text-sm font-bold truncate text-foreground">{certTitle}</p>
                                                                            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-tighter">Slake Certified</p>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        {isAdmin && (
                            <div className="bg-amber-500/10 dark:bg-yellow-500/10 border border-amber-500/30 dark:border-yellow-500/30 p-4 rounded-xl mb-6 shadow-sm">
                                <h3 className="font-bold text-amber-700 dark:text-yellow-400 flex items-center gap-2 mb-3"><ShieldCheck className="w-5 h-5" /> Pending Approvals</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{renderPendingApprovals(false)}</div>
                            </div>
                        )}

                        {incomingCoRequests.length > 0 && (
                            <div className="bg-primary/10 border border-primary/30 p-4 rounded-xl mb-6 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="font-bold text-primary flex items-center gap-2"><Users className="w-5 h-5" /> Co-Reformer Requests</h3>
                                    <Badge variant="outline" className="bg-primary/20 text-primary border-primary/30">Action Required</Badge>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {incomingCoRequests.map(m => (
                                        <div key={m.id} className="flex items-center justify-between p-3 border border-primary/20 bg-card rounded-xl hover:bg-muted/50 transition-colors shadow-sm">
                                            <div className="flex items-center gap-3 w-full overflow-hidden">
                                                <Avatar className="w-10 h-10 shrink-0 border border-primary/30"><AvatarImage src={m.avatar} /></Avatar>
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-bold text-foreground text-sm truncate">{m.name}</p>
                                                    <p className="text-[10px] uppercase text-muted-foreground truncate">{m.profession}</p>
                                                </div>
                                                <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs h-8 px-4 shrink-0" onClick={() => handleAcceptCoWorker(m.id)}>Accept</Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeCoOp && (
                            <div className="bg-primary text-primary-foreground p-3 rounded-xl mb-6 flex items-center justify-between shadow-[0_0_20px_rgba(245,158,11,0.3)] animate-pulse">
                                <div className="flex items-center gap-3">
                                    <Users className="w-5 h-5" />
                                    <span className="font-black uppercase tracking-widest text-xs sm:text-sm">Joined as Co-Reformers</span>
                                </div>
                                <Button variant="ghost" size="sm" className="text-primary-foreground hover:bg-black/10 font-bold text-xs" onClick={() => openTimerWithParams({ task: activeCoOp.taskName, duration: activeCoOp.initialDuration.toString(), coOpSessionId: activeCoOp.id, forceRestart: "true", autoStart: "true" })}>
                                    Open Live Timer →
                                </Button>
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-primary/10 via-amber-500/10 to-orange-500/10 border border-primary/30 shadow-lg mb-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-primary/20 text-primary border border-primary/30"><Users className="w-5 h-5 text-primary" /></div>
                                <div>
                                    <h4 className="font-bold text-sm text-foreground">Find Your Focus Partner</h4>
                                    <p className="text-xs text-muted-foreground">Connect with someone who works on a similar schedule and shares your daily goals so you can stay focused together.</p>
                                </div>
                            </div>
                            <Button onClick={handleFindPartner} className="w-full sm:w-auto bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-primary-foreground font-extrabold text-xs h-10 px-5 rounded-xl shadow-md transition-all active:scale-95">
                                <Users className="w-3.5 h-3.5 mr-1.5" /> Find Your Focus Partner
                            </Button>
                        </div>

                        <div className="space-y-4 pt-2">
                            <h3 className="text-sm font-bold tracking-widest uppercase text-muted-foreground flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2"><Users className="w-4 h-4" /> Global Leaderboard <span className="text-[11px] font-semibold text-muted-foreground/70">({liveMembers.length})</span></span>
                                <span className="text-[10px] text-primary bg-primary/10 px-2.5 py-1 rounded-md border border-primary/20 flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /> LIVE SYNC
                                </span>
                            </h3>

                            {coWorker?.activeSession && (() => {
                                const s = coWorker.activeSession;
                                const isPaused = !!s.isPaused;
                                const timeLeft = isPaused && s.timeLeftWhenPaused != null ? s.timeLeftWhenPaused : Math.max(0, Math.round(((s.expectedEndTime || 0) - currentTime) / 1000));
                                const progress = Math.min(100, Math.max(0, (timeLeft / ((s.duration || 25) * 60)) * 100));
                                const mins = Math.floor(timeLeft / 60);
                                const secs = timeLeft % 60;
                                return (
                                    <div className="bg-gradient-to-r from-primary/10 to-orange-500/10 border border-primary/30 p-6 rounded-2xl mb-8 shadow-xl relative overflow-hidden group border-2 animate-in fade-in zoom-in duration-500">
                                        <div className="absolute -top-12 -right-12 w-32 h-32 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-all duration-700" />
                                        <div className="flex flex-col md:flex-row items-center gap-6 relative z-10">
                                            <div className="relative">
                                                <Avatar className="w-20 h-20 border-4 border-primary/20 shadow-lg ring-2 ring-primary/20 ring-offset-2 ring-offset-background">
                                                    <AvatarImage src={coWorker.avatar} />
                                                    <AvatarFallback className="bg-primary/15 text-primary">{coWorker.name.charAt(0)}</AvatarFallback>
                                                </Avatar>
                                                <span className={`absolute bottom-1 right-1 w-5 h-5 border-4 border-card rounded-full flex ${isPaused ? 'bg-amber-500' : 'bg-primary animate-pulse'}`} />
                                            </div>
                                            <div className="flex-1 text-center md:text-left space-y-1">
                                                <div className="flex items-center justify-center md:justify-start gap-3">
                                                    <h3 className="text-xl font-black text-foreground">{coWorker.name} is Focused</h3>
                                                    <Badge className="bg-primary text-primary-foreground font-black text-[10px] animate-pulse">LIVE CO-OP</Badge>
                                                </div>
                                                <p className="text-muted-foreground font-medium flex items-center justify-center md:justify-start gap-2">
                                                    Focusing on: <span className="text-foreground font-bold">{s.taskName}</span>
                                                    {isPaused && <span className="text-amber-500 font-black text-[10px] uppercase tracking-widest">[PAUSED]</span>}
                                                </p>
                                                <div className="flex flex-col gap-2 mt-4 max-w-xs mx-auto md:mx-0">
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-xs font-black text-primary font-mono uppercase tracking-widest">{isPaused ? "Paused" : "Remaining"}</span>
                                                        <span className="text-lg font-black text-foreground font-mono">{mins}:{secs < 10 ? "0" : ""}{secs} · {100 - Math.round(progress)}%</span>
                                                    </div>
                                                    <div className="w-full h-3 bg-muted rounded-full overflow-hidden border border-border p-0.5">
                                                        <motion.div initial={{ width: 0 }} animate={{ width: `${100 - progress}%` }} className={`h-full rounded-full ${isPaused ? 'bg-amber-500' : 'bg-primary'} shadow-[0_0_15px_rgba(245,158,11,0.5)]`} />
                                                    </div>
                                                </div>
                                            </div>
                                            <Button
                                                onClick={async () => {
                                                    if (s.coOpSessionId) {
                                                        await joinSession(s.coOpSessionId);
                                                        openTimerWithParams({ task: s.taskName, duration: s.duration.toString(), coOpSessionId: s.coOpSessionId, forceRestart: "true", autoStart: "true" });
                                                    } else {
                                                        openTimerWithParams({ task: s.taskName, duration: s.duration.toString(), expectedEndTime: s.expectedEndTime ? s.expectedEndTime.toString() : "", category: s.category || "Co-op Session", color: s.color || "", forceRestart: "true", autoStart: "true" });
                                                    }
                                                }}
                                                className="h-16 px-10 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-primary-foreground font-black text-xl rounded-2xl shadow-[0_0_40px_rgba(245,158,11,0.3)] transition-all hover:scale-105 active:scale-95 group/btn"
                                            >
                                                <Activity className="mr-3 w-6 h-6 group-hover/btn:animate-bounce" /> JOIN CO-OP
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })()}

                            <div className="grid grid-cols-1 gap-3">
                                {membersLoading && liveMembers.length === 0 ? (
                                    <div className="space-y-3">
                                        {[0, 1, 2].map((i) => (
                                            <div key={i} className="bg-card border border-border p-4 rounded-xl flex items-center justify-between animate-pulse">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-7 h-7 rounded-lg bg-muted" />
                                                    <div className="w-11 h-11 rounded-full bg-muted" />
                                                    <div className="space-y-2"><div className="h-4 w-32 bg-muted rounded" /><div className="h-3 w-24 bg-muted rounded" /></div>
                                                </div>
                                                <div className="flex gap-3"><div className="h-8 w-12 bg-muted rounded" /><div className="h-8 w-10 bg-muted rounded" /></div>
                                            </div>
                                        ))}
                                    </div>
                                ) : liveMembers.length === 0 ? (
                                    <div className="bg-card border border-border rounded-2xl p-6 text-center space-y-3">
                                        <p className="text-sm font-bold text-foreground">Leaderboard is syncing</p>
                                        <p className="text-xs text-muted-foreground">No Reformers loaded yet. Tap retry to refresh member rankings.</p>
                                        <Button variant="outline" size="sm" onClick={() => setMembersSyncNonce((n) => n + 1)} className="border-primary/30 text-primary hover:bg-primary/10">Refresh Leaderboard</Button>
                                    </div>
                                ) : liveMembers.map((member, index) => {
                                    const isSelf = isMemberMe(member);
                                    const rankBadgeStyle = [
                                        "bg-amber-500/20 text-amber-500 border-amber-500/40",
                                        "bg-slate-400/20 text-slate-300 border-slate-400/40",
                                        "bg-orange-500/20 text-orange-400 border-orange-500/40",
                                    ][index] || "bg-muted text-muted-foreground border-border";

                                    const memberDialogStats = [
                                        { label: 'Followers', val: selectedUserFollowers, cls: 'text-foreground' },
                                        { label: 'Following', val: selectedUserFollowing, cls: 'text-foreground' },
                                        { label: 'App Days', val: `${nonNegNum(member.appAge)}D`, cls: 'text-foreground' },
                                        { label: 'Logbook', val: nonNegNum(member.streak), cls: 'text-foreground' },
                                        { label: 'DM Coins', val: nonNegNum(member.coins).toLocaleString(), cls: 'text-amber-600 dark:text-amber-500' },
                                        { label: 'Certs', val: Math.floor(nonNegNum(member.streak) / 7), cls: 'text-primary' },
                                        { label: 'Tasks', val: nonNegNum(member.totalTasks), cls: 'text-foreground' },
                                        { label: 'Water', val: nonNegNum(member.totalWaterGlasses), cls: 'text-blue-600 dark:text-blue-400' },
                                    ];

                                    return (
                                        <Dialog key={member.id} open={selectedUser?.id === member.id} onOpenChange={(open) => { if (!open) { setSelectedUser(null); setChatMode(false); } }}>
                                            <DialogTrigger asChild>
                                                <div onClick={() => setSelectedUser(member)} className={`cursor-pointer bg-card hover:bg-muted/50 border p-3.5 sm:p-4 rounded-xl flex items-center justify-between gap-3 hover:border-primary/50 transition-all duration-300 shadow-sm group ${isSelf ? 'border-primary/40 bg-primary/[0.04]' : 'border-border'}`}>
                                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                                        <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center text-[11px] font-black shrink-0 ${rankBadgeStyle}`}>#{index + 1}</div>
                                                        <div className="relative shrink-0">
                                                            <Avatar className="w-11 h-11 sm:w-12 sm:h-12 border border-border group-hover:border-primary/50 transition-colors">
                                                                <AvatarImage src={member.avatar} />
                                                                <AvatarFallback className="bg-muted">{member.name.charAt(0)}</AvatarFallback>
                                                            </Avatar>
                                                            {member.online && <span className="absolute bottom-0 right-0 w-3 h-3 bg-primary border-2 border-card rounded-full flex" style={{ boxShadow: "0 0 8px rgba(245,158,11,0.8)" }} />}
                                                        </div>
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <h4 className="font-bold text-sm truncate text-foreground">{member.name}</h4>
                                                                {isSelf && <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-primary/15 text-primary shrink-0">You</span>}
                                                                {member.isPrivate && <LockKeyhole className="w-3 h-3 text-muted-foreground shrink-0" />}
                                                            </div>
                                                            <p className={`text-xs font-medium truncate mt-0.5 tracking-wide ${member.online ? 'text-primary' : 'text-muted-foreground'}`}>{member.status}</p>
                                                            <div className="flex items-center gap-1.5 mt-1 text-muted-foreground min-w-0">
                                                                <MapPin className="w-3 h-3 shrink-0 opacity-80" />
                                                                <span className="text-[10px] uppercase font-semibold truncate">{member.location}</span>
                                                                <span className="text-[10px] opacity-40 shrink-0">•</span>
                                                                <span className="text-[10px] opacity-80 font-medium truncate">{member.profession}</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
                                                        <div className="text-center hidden sm:block">
                                                            <p className="text-xs font-bold text-foreground leading-tight">{nonNegNum(member.appAge)}D</p>
                                                            <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold">Age</p>
                                                        </div>
                                                        <div className="text-center hidden md:block">
                                                            <p className="text-xs font-bold text-foreground leading-tight">{nonNegNum(member.totalTasks)}</p>
                                                            <p className="text-[9px] uppercase tracking-widest text-muted-foreground font-bold">Tasks</p>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-xs font-bold text-amber-600 dark:text-amber-500 leading-tight">{nonNegNum(member.coins).toLocaleString()}</p>
                                                            <p className="text-[9px] uppercase tracking-widest text-amber-700/80 dark:text-amber-500/70 font-bold">Coins</p>
                                                        </div>
                                                        <div className="text-center border-l border-border/50 pl-2.5 sm:pl-4">
                                                            <p className="text-xs font-black text-foreground leading-tight">{nonNegNum(member.streak)}D</p>
                                                            <p className="text-[9px] uppercase tracking-widest text-primary font-bold">Streak</p>
                                                        </div>
                                                    </div>
                                                </div>
                                            </DialogTrigger>

                                            <DialogContent className="bg-card border-border text-foreground w-[96vw] max-w-[400px] max-h-[92vh] overflow-x-hidden overflow-y-auto p-0 rounded-2xl shadow-2xl">
                                                <DialogHeader className="hidden"><DialogTitle>Profile Actions</DialogTitle></DialogHeader>
                                                {chatMode ? (
                                                    <div className="flex flex-col h-[500px]">
                                                        <div className="bg-muted/50 p-4 border-b border-border flex items-center justify-between shadow-sm relative z-10">
                                                            <div className="flex items-center gap-3">
                                                                <Button variant="ghost" size="icon" className="hover:bg-muted hover:text-foreground" onClick={() => setChatMode(false)}><ArrowLeft className="w-4 h-4" /></Button>
                                                                <div className="flex items-center gap-2">
                                                                    <Avatar className="w-8 h-8 pointer-events-none"><AvatarImage src={member.avatar} /></Avatar>
                                                                    <div>
                                                                        <h3 className="font-bold text-sm leading-tight text-foreground">{member.name}</h3>
                                                                        <p className={`text-[10px] font-medium ${member.online ? 'text-primary' : 'text-muted-foreground'}`}>{member.online ? `Online: ${member.status}` : "Offline"}</p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-background">
                                                            {conversation.length === 0 ? (
                                                                <div className="text-center text-muted-foreground text-xs italic mt-8 bg-muted/30 p-4 rounded-xl inline-block mx-auto flex flex-col items-center gap-2 border border-border/50">
                                                                    <MessageSquare className="w-6 h-6 text-muted-foreground" /> No messages yet. Say hi and start holding each other accountable!
                                                                </div>
                                                            ) : conversation.map((msg) => {
                                                                const isMe = msg.senderId === user?.uid;
                                                                return (
                                                                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                                                        <div className={`max-w-[75%] p-3 rounded-2xl text-sm leading-snug shadow-sm ${isMe ? 'bg-primary text-primary-foreground rounded-tr-sm' : 'bg-muted text-foreground rounded-tl-sm border border-border'}`}>
                                                                            {msg.text}
                                                                            {msg.coOpSessionId && (
                                                                                <div className="mt-3 pt-3 border-t border-black/10">
                                                                                    <Button
                                                                                        size="sm"
                                                                                        className="w-full bg-background text-primary hover:bg-background/80 font-black text-[10px] uppercase tracking-tighter"
                                                                                        onClick={async () => {
                                                                                            await joinSession(msg.coOpSessionId);
                                                                                            const snap = await getDoc(doc(db, "coop_sessions", msg.coOpSessionId));
                                                                                            if (snap.exists()) {
                                                                                                const s = snap.data();
                                                                                                openTimerWithParams({ task: s.taskName, duration: s.initialDuration.toString(), coOpSessionId: msg.coOpSessionId, autoStart: "true", forceRestart: "true" });
                                                                                            }
                                                                                        }}
                                                                                    >
                                                                                        Join Live Session
                                                                                    </Button>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>

                                                        <div className="flex gap-2 p-2 bg-card border-t border-border overflow-x-auto no-scrollbar scroll-smooth">
                                                            {whatsappJoinLink && (
                                                                <Button onClick={() => window.open(whatsappJoinLink, "_blank")} variant="outline" size="sm" className="rounded-full bg-[#25D366]/10 border-[#25D366]/30 text-[#25D366] text-[10px] h-7 px-3 whitespace-nowrap hover:bg-[#25D366]/20 transition-all font-bold">
                                                                    <Phone className="w-3 h-3 mr-1" /> Join Group
                                                                </Button>
                                                            )}
                                                            <Button onClick={() => setMessageText(`🤝 Hey! Let's connect our schedules and work as Co-Workers. I'm focusing on ${activeTimer?.taskName || 'a task'} right now!`)} variant="outline" size="sm" className="rounded-full bg-blue-500/10 border-blue-500/30 text-blue-400 text-[10px] h-7 px-3 whitespace-nowrap hover:bg-blue-500/20 transition-all font-bold">
                                                                🤝 Work as Co-Reformer
                                                            </Button>
                                                            <Button onClick={() => setMessageText(`🔥 Just hit a streak of ${currentStreakLocal} days in my Logbook! Join me natively here to earn DM Coins together.`)} variant="outline" size="sm" className="rounded-full bg-amber-500/10 border-amber-500/30 text-amber-500 text-[10px] h-7 px-3 whitespace-nowrap hover:bg-amber-500/20 transition-all font-bold">
                                                                🔥 Share Streak
                                                            </Button>
                                                        </div>
                                                        <form onSubmit={handleSendMessage} className="p-3 border-t border-border flex gap-2 bg-card">
                                                            <Input value={messageText} onChange={(e) => setMessageText(e.target.value)} placeholder="Message securely..." className="bg-muted/50 border-border focus-visible:ring-1 focus-visible:ring-primary rounded-full h-10 px-4 placeholder:text-muted-foreground" />
                                                            <Button type="submit" size="icon" className="bg-primary hover:bg-primary/90 text-primary-foreground shrink-0 rounded-full h-10 w-10 shadow-[0_0_15px_rgba(245,158,11,0.3)]"><Send className="w-4 h-4 ml-0.5" /></Button>
                                                        </form>
                                                    </div>
                                                ) : (
                                                    <div className="p-6">
                                                        <div className="pt-4 text-center space-y-4">
                                                            <div className="relative inline-block mx-auto group">
                                                                <Avatar className="w-28 h-28 border-4 border-primary/30 mx-auto shadow-xl transition-transform hover:scale-105">
                                                                    <AvatarImage src={member.avatar} />
                                                                    <AvatarFallback className="bg-muted">{member.name.charAt(0)}</AvatarFallback>
                                                                </Avatar>
                                                                {member.online && <div className="absolute bottom-1 right-2 bg-primary w-5 h-5 border-[3px] border-card rounded-full shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                                                            </div>
                                                            <div>
                                                                <h2 className="text-2xl font-black text-foreground">{member.name}</h2>
                                                                <p className="text-sm font-medium text-primary tracking-wide uppercase mt-1">{member.profession} | {member.location}</p>
                                                            </div>
                                                            {member.isPrivate ? (
                                                                <div className="bg-muted/30 p-8 rounded-xl border border-border flex flex-col items-center">
                                                                    <LockKeyhole className="w-10 h-10 text-gray-500 mb-4" />
                                                                    <p className="text-muted-foreground text-sm font-medium leading-relaxed">This profile is strictly private. Metrics and social channels are masked securely.</p>
                                                                </div>
                                                            ) : (
                                                                <div className="space-y-5">
                                                                    <p className="text-sm text-muted-foreground dark:text-gray-300 italic bg-muted/30 p-4 rounded-xl border border-border/50 shadow-inner">"{member.bio}"</p>
                                                                    <div className="bg-muted/50 border border-border p-3 sm:p-4 rounded-xl grid grid-cols-2 md:grid-cols-3 gap-y-4 gap-x-2 items-start justify-items-center shadow-sm w-full">
                                                                        {memberDialogStats.map((st) => (
                                                                            <div key={st.label} className="text-center w-full">
                                                                                <div className="text-[10px] text-muted-foreground font-black uppercase tracking-wider mb-1 truncate">{st.label}</div>
                                                                                <div className={`text-base sm:text-lg font-black truncate ${st.cls}`}>{st.val}</div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                    <div className="flex items-center justify-center gap-3 pt-2">
                                                                        {member.permissions?.linkedin && member.socialUrls?.linkedin && (
                                                                            <Button variant="outline" size="icon" onClick={() => window.open(member.socialUrls.linkedin, "_blank")} className="rounded-full bg-[#0077b5]/10 border-[#0077b5]/30 hover:bg-[#0077b5]/20 text-[#0077b5] h-10 w-10"><Linkedin className="w-4 h-4" /></Button>
                                                                        )}
                                                                        {member.permissions?.meta && member.socialUrls?.meta && (
                                                                            <Button variant="outline" size="icon" onClick={() => window.open(member.socialUrls.meta, "_blank")} className="rounded-full bg-[#E1306C]/10 border-[#E1306C]/30 hover:bg-[#E1306C]/20 text-[#E1306C] h-10 w-10"><Instagram className="w-4 h-4" /></Button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {isMemberMe(member) || (selectedUser && isMemberMe(selectedUser)) ? (
                                                                <div className="pt-6 border-t border-border w-full flex flex-col items-center gap-3">
                                                                    <div className="w-full text-center text-xs font-bold py-3.5 px-4 text-primary bg-primary/10 rounded-2xl border border-primary/30 shadow-[0_0_20px_rgba(245,158,11,0.15)] flex items-center justify-center gap-2">
                                                                        <Sparkles className="w-4 h-4 text-primary" /> This is your Reformers profile
                                                                    </div>
                                                                    <Button onClick={() => { setSelectedUser(null); setSocialModalOpen(true); }} variant="outline" className="w-full font-bold text-xs h-10 border-border bg-card hover:bg-muted">Edit Your Profile</Button>
                                                                </div>
                                                            ) : (
                                                                <div className="grid grid-cols-2 gap-3 pt-6 border-t border-border w-full">
                                                                    <Button onClick={handleFollow} className={`w-full font-extrabold h-12 text-xs sm:text-sm shadow-md transition-all ${isFollowing ? 'bg-muted text-foreground hover:bg-muted/80 border border-border' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}>
                                                                        {isFollowing ? "Following" : "Follow"}
                                                                    </Button>
                                                                    {!member.isPrivate && <Button onClick={() => setChatMode(true)} variant="secondary" className="w-full bg-muted hover:bg-muted/80 text-foreground h-12 px-3 shadow-md border border-border text-xs sm:text-sm"><MessageSquare className="w-4 h-4 mr-2" /> Text</Button>}
                                                                    <div className="col-span-2 space-y-2">
                                                                        {profileData?.coWorkerId === member.id ? (
                                                                            <Button onClick={() => handleUnlinkCoWorker(member.id)} variant="outline" className="w-full font-extrabold h-12 text-sm bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 hover:bg-red-500/20 leading-tight">Unlink Co-Reformer</Button>
                                                                        ) : (peerLatestData?.pendingCoWorkerId === user?.uid || member.pendingCoWorkerId === user?.uid) ? (
                                                                            <Button onClick={() => handleAcceptCoWorker(member.id)} variant="default" className="w-full font-black h-14 text-sm bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_rgba(245,158,11,0.3)] leading-tight uppercase tracking-widest">🤝 Accept & Start Co-op</Button>
                                                                        ) : profileData?.pendingCoWorkerId === member.id ? (
                                                                            <div className="space-y-2">
                                                                                <Button variant="outline" disabled className="w-full font-extrabold h-12 text-xs sm:text-sm bg-amber-500/10 text-amber-700 dark:text-yellow-500 border-amber-500/30 opacity-70 leading-tight">Waiting for {member.name.split(' ')[0]} to Accept...</Button>
                                                                                <Button onClick={handleWithdrawRequest} variant="ghost" className="w-full text-[10px] uppercase font-bold text-red-400 hover:text-red-300">Withdraw Request</Button>
                                                                            </div>
                                                                        ) : (
                                                                            <Button onClick={() => handleConnectCoWorker(member.id)} variant="outline" className="w-full font-extrabold h-12 text-xs sm:text-sm bg-primary/10 text-primary border-primary/30 hover:bg-primary/20 leading-tight">Connect as Co-Reformer</Button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </DialogContent>
                                        </Dialog>
                                    );
                                })}
                            </div>
                        </div>
                    </TabsContent>

                    <TabsContent value="rewards"><RewardsContent /></TabsContent>
                    <TabsContent value="shared_routines" className="space-y-6">
                        <SharedRoutinesSection
                            currentRoutineVector={activeCustomProfile?.routineVector || profileData?.lifestyleVector}
                            onApplyRoutine={async (dm) => {
                                const imported = await importDMProfile(dm);
                                toast({ title: 'Routine Applied!', description: `"${dm.profileName}" is now active in your routine switcher.` });
                                return imported;
                            }}
                        />
                    </TabsContent>
                </Tabs>

                <Dialog open={showTunedPopup} onOpenChange={setShowTunedPopup}>
                    <DialogContent className="bg-card border-primary/50 text-foreground text-center p-12 rounded-[2.5rem] backdrop-blur-xl shadow-2xl sm:max-w-md">
                        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-6">
                            <div className="w-24 h-24 bg-primary/20 rounded-full flex items-center justify-center mx-auto border-2 border-primary/30"><Zap className="w-12 h-12 text-primary animate-pulse" /></div>
                            <h2 className="text-3xl font-black tracking-tight text-primary">REFORMER ACTIVATED!</h2>
                            <p className="text-muted-foreground leading-relaxed">
                                Welcome, Reformer. Your routine has been automatically aligned with the <span className="text-primary font-bold">MOVERS</span> protocol. Refresh your homescreen to see your new path.
                            </p>
                            <div className="pt-4 flex justify-center gap-2">
                                {['M', 'O', 'V', 'E', 'R', 'S'].map(l => (
                                    <div key={l} className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-black text-sm border border-primary/20">{l}</div>
                                ))}
                            </div>
                        </motion.div>
                    </DialogContent>
                </Dialog>

                <Dialog open={isMatchmakingModalOpen} onOpenChange={setIsMatchmakingModalOpen}>
                    <DialogContent className="bg-card border-primary/30 text-foreground w-[96vw] max-w-xl max-h-[92vh] overflow-y-auto p-6 rounded-2xl shadow-2xl">
                        <DialogHeader>
                            <DialogTitle className="text-xl font-black text-foreground flex items-center gap-2"><Users className="w-5 h-5 text-primary" /> Find Your Focus Partner</DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground">Connect with someone who works on a similar schedule and shares your daily goals so you can stay focused together.</DialogDescription>
                        </DialogHeader>

                        {isSearchingPartners ? (
                            <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
                                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                                <div>
                                    <p className="font-bold text-sm text-foreground">Finding matching focus partners...</p>
                                    <p className="text-xs text-muted-foreground mt-1">Checking routines and focus hours to find your best accountability partner.</p>
                                </div>
                            </div>
                        ) : matchedCandidates.length === 0 ? (
                            <div className="py-10 text-center space-y-3">
                                <p className="text-sm font-semibold text-muted-foreground">No active online reformers found for matchmaking at this moment.</p>
                                <p className="text-xs text-muted-foreground/80">Invite friends or check back when reformers start their focus rituals!</p>
                            </div>
                        ) : (
                            <div className="space-y-5 pt-2">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Recommended Focus Partners</label>
                                    <div className="grid grid-cols-1 gap-2">
                                        {matchedCandidates.map((c) => {
                                            const isSelected = selectedMatch?.userId === c.userId;
                                            return (
                                                <button key={c.userId} type="button" onClick={() => handleSelectCandidate(c)} className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${isSelected ? 'bg-primary/15 border-primary/50 ring-1 ring-primary/50' : 'bg-muted/40 border-border/60 hover:bg-muted/70'}`}>
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <Avatar className="w-10 h-10 shrink-0 border border-primary/30"><AvatarImage src={c.avatar} /><AvatarFallback>{c.name.charAt(0)}</AvatarFallback></Avatar>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2"><p className="font-bold text-sm truncate text-foreground">{c.name}</p><span className="w-2 h-2 rounded-full bg-primary animate-pulse" /></div>
                                                            <p className="text-[11px] text-muted-foreground truncate">{c.profession} • {(c.reformerPreference || 'morning_primer').replace('_', ' ')}</p>
                                                        </div>
                                                    </div>
                                                    <Badge className="bg-primary/20 text-primary border-primary/40 text-xs font-bold font-mono">
                                                        {Math.round(c.similarity * 100)}% Routine Match • {c.reformerPreference?.includes('morning') ? 'Morning Focus' : 'Evening Focus'}
                                                    </Badge>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {selectedMatch && (
                                    <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/10 via-background to-orange-500/10 border border-primary/30 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-extrabold uppercase tracking-wider text-primary flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" /> Focus Compatibility & Shared Routine</span>
                                            {isSynergyLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                                        </div>
                                        {isSynergyLoading ? (
                                            <p className="text-xs text-muted-foreground animate-pulse py-2">Calculating routine synergy and optimal sprint duration...</p>
                                        ) : synergyData ? (
                                            <div className="space-y-2.5">
                                                <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 text-xs"><p className="font-extrabold text-primary">{synergyData.compatibilityBadge}</p></div>
                                                <div className="grid grid-cols-2 gap-2 text-xs">
                                                    <div className="p-2.5 rounded-lg bg-muted/40 border border-border/40">
                                                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Recommended Topic</span>
                                                        <p className="font-semibold text-foreground mt-0.5">{synergyData.recommendedSprintTopic}</p>
                                                    </div>
                                                    <div className="p-2.5 rounded-lg bg-muted/40 border border-border/40">
                                                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Sprint Timer</span>
                                                        <p className="font-semibold text-foreground mt-0.5">{synergyData.recommendedDurationMinutes} Minutes</p>
                                                    </div>
                                                </div>
                                                <Button onClick={handleStartCoOpFromSynergy} className="w-full h-11 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-primary-foreground font-extrabold text-sm rounded-xl shadow-lg mt-2">
                                                    <Activity className="w-4 h-4 mr-2" /> Start Co-Op Session with {selectedMatch.name} ({synergyData.recommendedDurationMinutes}m)
                                                </Button>
                                            </div>
                                        ) : null}
                                    </div>
                                )}
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            </div>
        </div>
    );
}

export default function ReformersPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="w-12 h-12 animate-spin text-primary" /></div>}>
            <ReformersPageContent />
        </Suspense>
    );
}
