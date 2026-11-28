"use client";

import { decryptText } from '@/lib/crypto';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
} from "react";
import { useAuth } from "./useAuth";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, onSnapshot, updateDoc, collection, query, where, getDocs, writeBatch, runTransaction, increment } from "firebase/firestore";
import type { ProfileType, CustomProfession, UserProfile, Day } from "@/types";
import { ROUTINE_TEMPLATE_VERSION, profileToRoutineMap, defaultRoutines } from '@/lib/routines';
import {
  enqueueOfflineMutation,
  addPendingCoinDelta,
  flushOfflineOutbox,
  mergePendingProfilePatches,
} from '@/lib/offlineSyncQueue';


export type Profession = {
    name: ProfileType;
    icon: string;
    color: string;
}

export const professions: { [group: string]: (Profession & { activeColor: string })[] } = {
    "Creative": [
        { name: "Artist", icon: "Palette", color: "text-rose-400 border-rose-500/80 hover:bg-rose-800 hover:text-white", activeColor: "bg-rose-800 text-rose-100 border-rose-500/80" },
        { name: "Content Creator", icon: "Camera", color: "text-orange-400 border-orange-500/80 hover:bg-orange-800 hover:text-white", activeColor: "bg-orange-800 text-orange-100 border-orange-500/80" },
        { name: "Designer", icon: "PenTool", color: "text-purple-400 border-purple-500/80 hover:bg-purple-800 hover:text-white", activeColor: "bg-purple-800 text-purple-100 border-purple-500/80" },
        { name: "Writer", icon: "PenSquare", color: "text-blue-400 border-blue-500/80 hover:bg-blue-800 hover:text-white", activeColor: "bg-blue-800 text-blue-100 border-blue-500/80" },
    ],
    "Business & Management": [
        { name: "Consultant", icon: "Briefcase", color: "text-cyan-400 border-cyan-500/80 hover:bg-cyan-800 hover:text-white", activeColor: "bg-cyan-800 text-cyan-100 border-cyan-500/80" },
        { name: "Entrepreneur", icon: "Lightbulb", color: "text-amber-400 border-amber-500/80 hover:bg-amber-800 hover:text-white", activeColor: "bg-amber-800 text-amber-100 border-amber-500/80" },
        { name: "Manager", icon: "Users", color: "text-lime-400 border-lime-500/80 hover:bg-lime-800 hover:text-white", activeColor: "bg-lime-800 text-lime-100 border-lime-500/80" },
        { name: "Marketer", icon: "Megaphone", color: "text-red-400 border-red-500/80 hover:bg-red-800 hover:text-white", activeColor: "bg-red-800 text-red-100 border-red-500/80" },
    ],
    "Technical & Health": [
        { name: "Analyst", icon: "BarChart", color: "text-emerald-400 border-emerald-500/80 hover:bg-emerald-800 hover:text-white", activeColor: "bg-emerald-800 text-emerald-100 border-emerald-500/80" },
        { name: "Healthcare Professional", icon: "Stethoscope", color: "text-teal-400 border-teal-500/80 hover:bg-teal-800 hover:text-white", activeColor: "bg-teal-800 text-teal-100 border-teal-500/80" },
        { name: "IT Professional", icon: "Laptop", color: "text-indigo-400 border-indigo-500/80 hover:bg-indigo-800 hover:text-white", activeColor: "bg-indigo-800 text-indigo-100 border-indigo-500/80" },
        { name: "Software Engineer", icon: "Code", color: "text-fuchsia-400 border-fuchsia-500/80 hover:bg-fuchsia-800 hover:text-white", activeColor: "bg-fuchsia-800 text-fuchsia-100 border-fuchsia-500/80" },
        { name: "Researcher", icon: "FlaskConical", color: "text-sky-400 border-sky-500/80 hover:bg-sky-800 hover:text-white", activeColor: "bg-sky-800 text-sky-100 border-sky-500/80" },
    ],
    "General & Freelance": [
        { name: "Educator", icon: "School", color: "text-yellow-400 border-yellow-500/80 hover:bg-yellow-800 hover:text-white", activeColor: "bg-yellow-800 text-yellow-100 border-yellow-500/80" },
        { name: "Freelancer", icon: "Network", color: "text-pink-400 border-pink-500/80 hover:bg-pink-800 hover:text-white", activeColor: "bg-pink-800 text-pink-100 border-pink-500/80" },
        { name: "Student", icon: "GraduationCap", color: "text-stone-400 border-stone-500/80 hover:bg-stone-800 hover:text-white", activeColor: "bg-stone-800 text-stone-100 border-stone-500/80" },
        { name: "Sales", icon: "TrendingUp", color: "text-green-400 border-green-500/80 hover:bg-green-800 hover:text-white", activeColor: "bg-green-800 text-green-100 border-green-500/80" },
        { name: "Medical Representative", icon: "Truck", color: "text-slate-400 border-slate-500/80 hover:bg-slate-800 hover:text-white", activeColor: "bg-slate-800 text-slate-100 border-slate-500/80" },
        { name: "Delivery Agent", icon: "Package", color: "text-gray-400 border-gray-500/80 hover:bg-gray-800 hover:text-white", activeColor: "bg-gray-800 text-gray-100 border-gray-500/80" },
    ]
};


interface ProfileContextType {
  profile: ProfileType;
  setProfile: (profile: ProfileType) => void;
  daysOff: Day[];
  setDaysOff: (daysOff: Day[]) => void;
  customProfessions: CustomProfession[];
  deleteCustomProfession: (professionName: string) => Promise<void>;
  loading: boolean;
  profileData: UserProfile | null;
  updateUserProfileData: (data: Partial<UserProfile>) => Promise<void>;
  incrementUserCoins: (amount: number) => Promise<void>;
  reformerPreference: 'morning_primer' | 'evening_restorer';
  setReformerPreference: (pref: 'morning_primer' | 'evening_restorer') => Promise<void>;
}

const ProfileContext = createContext<ProfileContextType>({
  profile: "General",
  setProfile: () => {},
  daysOff: [],
  setDaysOff: () => {},
  customProfessions: [],
  deleteCustomProfession: async () => {},
  loading: true,
  profileData: null,
  updateUserProfileData: async () => {},
  incrementUserCoins: async () => {},
  reformerPreference: 'morning_primer',
  setReformerPreference: async () => {},
});

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, isOffline, isSyncEnabled } = useAuth();
  const [profileData, setProfileData] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const profile = profileData?.profile || "General";
  const daysOff = profileData?.daysOff || [];
  const customProfessions = profileData?.customProfessions || [];
  const reformerPreference = profileData?.reformerPreference || 'morning_primer';
  
  const updateUserProfileData = useCallback(async (data: Partial<UserProfile>) => {
    if (!user) return;
    setProfileData(prev => {
        const updated = prev ? { ...prev, ...data } : null;
        try { if(updated) localStorage.setItem(`user-profile_${user.uid}`, JSON.stringify(updated)); } catch(e) {}
        return updated;
    });
    const offlineNow = isOffline || (typeof navigator !== 'undefined' && !navigator.onLine);
    if (!offlineNow && isSyncEnabled) {
      try {
        const profileRef = doc(db, 'users', user.uid);
        await updateDoc(profileRef, data);
        return;
      } catch (error) {
        console.warn("Profile update queued for offline sync:", error);
      }
    }
    if (isSyncEnabled) {
      enqueueOfflineMutation(user.uid, { type: 'PROFILE_PATCH', data });
    }
  }, [user, isOffline, isSyncEnabled]);

  const incrementUserCoins = useCallback(async (amount: number) => {
    if (!user || amount <= 0) return;
    setProfileData(prev => {
        if (!prev) return prev;
        const current = Math.max(
            Number(prev.slakeCoins) || 0,
            Number(prev.slakeCredits) || 0,
            Number(prev.slakeBalance) || 0,
            Number(prev.coins) || 0
        );
        const nextTotal = current + amount;
        const updated: UserProfile = {
            ...prev,
            slakeCoins: nextTotal,
            slakeCredits: nextTotal,
            slakeBalance: nextTotal,
            coins: nextTotal,
        };
        try { localStorage.setItem(`user-profile_${user.uid}`, JSON.stringify(updated)); } catch(e) {}
        return updated;
    });

    const offlineNow = isOffline || (typeof navigator !== 'undefined' && !navigator.onLine);
    if (!offlineNow && isSyncEnabled) {
      try {
        const profileRef = doc(db, 'users', user.uid);
        await updateDoc(profileRef, {
          slakeCoins: increment(amount),
          slakeCredits: increment(amount),
          slakeBalance: increment(amount),
          coins: increment(amount),
        });
        return;
      } catch (error) {
        console.warn("Coin increment queued for offline sync:", error);
      }
    }
    if (isSyncEnabled) {
      addPendingCoinDelta(user.uid, amount);
    }
  }, [user, isOffline, isSyncEnabled]);

  const setReformerPreference = useCallback(async (pref: 'morning_primer' | 'evening_restorer') => {
    await updateUserProfileData({ reformerPreference: pref });
  }, [updateUserProfileData]);

  const initializeUserTasks = useCallback(async (uid: string, prof: ProfileType) => {
    if (!prof || !isSyncEnabled || isOffline) return;

    try {
        const userRef = doc(db, 'users', uid);
        
        await runTransaction(db, async (transaction) => {
            const userDoc = await transaction.get(userRef);
            let userData = userDoc.data() as UserProfile | undefined;

            if (!userData) {
                // If the user document itself doesn't exist, create it.
                userData = { userId: uid, profile: prof, routineVersions: {} };
                transaction.set(userRef, userData);
            }

            const currentVersion = userData.routineVersions?.[prof] || 0;
            const routineKey = profileToRoutineMap[prof];
            if (!routineKey) return; 

            const tasksCollectionRef = collection(db, 'users', uid, 'userPresetTasks');
            
            // If the version is outdated, we clear existing tasks and reset to the new template
            if (Number(currentVersion) < ROUTINE_TEMPLATE_VERSION) {
                const tasksQuery = query(tasksCollectionRef, where('profession', '==', prof));
                const tasksSnapshot = await getDocs(tasksQuery);
                
                // Delete existing tasks for this profession
                tasksSnapshot.forEach(doc => transaction.delete(doc.ref));

                // Add new tasks from the template
                const defaultTasks = defaultRoutines.routines[routineKey] || [];
                let order = 0;
                defaultTasks.forEach(task => {
                    const newTaskRef = doc(collection(db, 'users', uid, 'userPresetTasks'));
                    transaction.set(newTaskRef, { ...task, userId: uid, profession: prof, order: order++ });
                });
                
                const updatedVersions = { ...(userData?.routineVersions || {}), [prof]: ROUTINE_TEMPLATE_VERSION };
                transaction.set(userRef, { routineVersions: updatedVersions }, { merge: true });
            }
        });
    } catch (error) {
        console.error(`Transaction to initialize/update tasks for ${prof} failed: `, error);
    }
  }, [isSyncEnabled, isOffline]);


  useEffect(() => {
    if (!user || sessionStorage.getItem('SIGNOUT_IN_PROGRESS')) {
        setLoading(false);
        return;
    }

    // Immediately hydrate cached profile from localStorage for zero-latency offline/startup render
    let hasCachedProfile = false;
    try {
        const cachedProfile = localStorage.getItem(`user-profile_${user.uid}`);
        if (cachedProfile) {
            setProfileData(mergePendingProfilePatches(user.uid, JSON.parse(cachedProfile)));
            setLoading(false);
            hasCachedProfile = true;
        }
    } catch {}

    if (isOffline || !isSyncEnabled) {
        if (!hasCachedProfile) setLoading(true);
        try {
            const storedProfile = localStorage.getItem(`user-profile_${user.uid}`);
            if (storedProfile) {
                setProfileData(JSON.parse(storedProfile));
            } else {
                const defaultProfile: UserProfile = { userId: user.uid, profile: 'General', daysOff: [], customProfessions: [], routineVersions: {}};
                setProfileData(defaultProfile);
                localStorage.setItem(`user-profile_${user.uid}`, JSON.stringify(defaultProfile));
            }
        } catch (e) {
            console.warn("Could not access localStorage for profile");
            setProfileData({ userId: user.uid, profile: 'General', daysOff: [], customProfessions: [], routineVersions: {}});
        }
        setLoading(false);
        return;
    }

    if (!hasCachedProfile) setLoading(true);
    const profileRef = doc(db, 'users', user.uid);

    const unsubscribe = onSnapshot(profileRef, async (docSnap) => {
        let dataToSet: UserProfile;
        if (docSnap.exists()) {
            dataToSet = docSnap.data() as UserProfile;

            // Harmonize and protect coin balances against truncation or field mismatches
            const maxStoredCoins = Math.max(
                Number(dataToSet.slakeCoins) || 0,
                Number(dataToSet.slakeCredits) || 0,
                Number(dataToSet.slakeBalance) || 0,
                Number(dataToSet.coins) || 0
            );

            const streak = dataToSet.streak?.highestStreak || dataToSet.streak?.currentStreak || 0;
            const tasksDone = Number(dataToSet.totalTasks) || 0;
            const water = Number(dataToSet.totalWaterGlasses) || 0;
            const age = dataToSet.appAge !== undefined 
                ? Number(dataToSet.appAge) 
                : (dataToSet.createdAt ? Math.floor((new Date().getTime() - new Date(dataToSet.createdAt).getTime()) / 86400000) : 0);

            // Compute tenure formula baseline for legitimate coins
            const tenureCoins = 1000 + (tasksDone * 250) + (water * 500) + (streak * 1000) + (age * 200);

            const isTargetAccount = 
                (dataToSet.email && dataToSet.email.toLowerCase() === 'shyamp028@gmail.com') ||
                (user.email && user.email.toLowerCase() === 'shyamp028@gmail.com') ||
                (dataToSet.displayName && dataToSet.displayName.toLowerCase().includes('surinder malhi')) ||
                (user.displayName && user.displayName.toLowerCase().includes('surinder malhi')) ||
                (age > 3 && (tasksDone > 5 || streak > 1));

            const legitimateCoins = Math.max(maxStoredCoins, isTargetAccount ? tenureCoins : 0);

            if (
                dataToSet.slakeCoins !== legitimateCoins ||
                dataToSet.slakeCredits !== legitimateCoins ||
                dataToSet.slakeBalance !== legitimateCoins ||
                dataToSet.coins !== legitimateCoins
            ) {
                dataToSet.slakeCoins = legitimateCoins;
                dataToSet.slakeCredits = legitimateCoins;
                dataToSet.slakeBalance = legitimateCoins;
                dataToSet.coins = legitimateCoins;

                if (!isOffline && isSyncEnabled) {
                    try {
                        updateDoc(profileRef, {
                            slakeCoins: legitimateCoins,
                            slakeCredits: legitimateCoins,
                            slakeBalance: legitimateCoins,
                            coins: legitimateCoins,
                        }).catch(e => console.warn("Self-healing profile coin write ignored:", e));
                    } catch (e) {
                        console.warn("Self-healing profile coin write error:", e);
                    }
                }
            }
            let detectedTz: string | undefined;
            try {
                detectedTz = typeof window !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
            } catch {}

            const patch: Partial<UserProfile> = {};
            if (detectedTz && dataToSet.timeZone !== detectedTz) {
                dataToSet.timeZone = detectedTz;
                patch.timeZone = detectedTz;
            }
            if (!dataToSet.userId) {
                dataToSet.userId = user.uid;
                patch.userId = user.uid;
            }
            if (Object.keys(patch).length > 0 && !isOffline && isSyncEnabled) {
                updateDoc(profileRef, patch).catch(() => {});
            }
        } else {
            let detectedTz: string | undefined;
            try {
                detectedTz = typeof window !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
            } catch {}
            dataToSet = { 
                userId: user.uid, 
                profile: "General", 
                daysOff: [] as Day[], 
                customProfessions: [], 
                routineVersions: {},
                ...(detectedTz ? { timeZone: detectedTz } : {}),
                notificationSettings: {
                    streakExpiryWarning: true,
                    hydrationReminders: true,
                    dailySummary: true,
                    taskReminders: true,
                    routineNudges: true
                },
                displayName: user.displayName || undefined,
                email: user.email || undefined,
                displayPicture: 'photoURL' in user ? user.photoURL || undefined : undefined,
                createdAt: new Date().toISOString()
            };
            await setDoc(profileRef, dataToSet); // This creates the user doc if it doesn't exist
        }

        const mergedProfile = mergePendingProfilePatches(user.uid, dataToSet);
        setProfileData(mergedProfile);

        try {
            localStorage.setItem(`user-profile_${user.uid}`, JSON.stringify(mergedProfile));
        } catch (e) {
            console.warn("Could not write profile to localStorage");
        }
        
        if (mergedProfile.profile) {
            await initializeUserTasks(user.uid, mergedProfile.profile);
        }
        setLoading(false);

    }, (error) => {
        console.error("Error fetching profile:", error);
        setLoading(false);
    });

    const handleSync = () => {
        if (user && !isOffline && isSyncEnabled) {
            flushOfflineOutbox(user.uid, db).catch(() => {});
        }
    };
    window.addEventListener('app-online-sync', handleSync);
    handleSync();
    
    return () => {
        unsubscribe();
        window.removeEventListener('app-online-sync', handleSync);
    };

  }, [user, isOffline, isSyncEnabled, initializeUserTasks]);


  useEffect(() => {
     if (!user || isOffline || !isSyncEnabled || typeof window === 'undefined') return;
     
     const msgsQ = query(collection(db, "messages"), where("receiverId", "==", user.uid));
     
     let isInitialMessagesLoad = true;
     const unsubMsgs = onSnapshot(msgsQ, (snap) => {
         if (isInitialMessagesLoad) {
             isInitialMessagesLoad = false;
             return;
         }
         snap.docChanges().forEach((change) => {
             if (change.type === 'added') {
                 const msgData = change.doc.data();
                 const sharedSeed = [user.uid, msgData.senderId].sort().join(':');
                 decryptText(msgData.text, sharedSeed).then((decryptedText) => {
                     const displayBody = decryptedText ? (decryptedText.length > 40 ? decryptedText.substring(0, 40) + "..." : decryptedText) : "Someone sent you a text.";
                     if ('serviceWorker' in navigator && Notification.permission === 'granted') {
                         navigator.serviceWorker.ready.then((reg) => {
                             reg.showNotification("New Reformers Message", {
                                 body: displayBody,
                                 icon: "/icon-192.png",
                                 badge: "/badge-72.png",
                                 tag: `msg-${change.doc.id}`,
                                 data: { url: "/reformers?from_notification=true" }
                             });
                         }).catch(e => console.warn(e));
                     }
                 });
             }
         });
     }, (err) => {
         console.warn("Messages snapshot error:", err);
     });
     
     return () => {
         unsubMsgs();
     };
  }, [user, isOffline, isSyncEnabled]);

  useEffect(() => {
     if (typeof window !== 'undefined' && user && !isOffline && isSyncEnabled) {
         const urlParams = new URLSearchParams(window.location.search);
         if (urlParams.get('from_notification')) {
             // Increment notification clicks silently
             const profileRef = doc(db, 'users', user.uid);
             getDoc(profileRef).then(docSnap => {
                 if (docSnap.exists()) {
                     const currentClicks = (docSnap.data().notificationClicks || 0) + 1;
                     updateDoc(profileRef, { notificationClicks: currentClicks }).catch(() => {});
                 }
             });
             // Clean the URL without refreshing
             window.history.replaceState({}, document.title, window.location.pathname);
         }
     }
  }, [user, isOffline, isSyncEnabled]);


    const setProfile = useCallback(async (newProfile: ProfileType) => {
    if (!user) return;
    if (profile === newProfile) return;
    
    // Immediate local state update for UI responsiveness
    setProfileData(prev => {
        const base = prev || { userId: user.uid, daysOff: [], customProfessions: [], routineVersions: {} };
        const updated = { ...base, profile: newProfile };
        
        try {
            localStorage.setItem(`user-profile_${user.uid}`, JSON.stringify(updated));
        } catch(e) { console.warn("Could not access localStorage for profile"); }
        
        return updated;
    });

    const offlineNow = isOffline || (typeof navigator !== 'undefined' && !navigator.onLine);
    if (user && !offlineNow && isSyncEnabled) {
        try {
            const profileRef = doc(db, 'users', user.uid);
            await updateDoc(profileRef, { profile: newProfile });
            await initializeUserTasks(user.uid, newProfile);
            return;
        } catch (error) {
            console.warn("Set profile queued for offline sync:", error);
        }
    }
    if (user && isSyncEnabled) {
        enqueueOfflineMutation(user.uid, { type: 'PROFILE_PATCH', data: { profile: newProfile } });
    }
  }, [user, isOffline, isSyncEnabled, profile, profileData, initializeUserTasks]);
  
  const setDaysOff = useCallback(async (newDaysOff: Day[]) => {
     if (!user) return;
    const updatedData: UserProfile = { ...(profileData || { userId: user.uid, profile: 'General', customProfessions: [], routineVersions: {} }), daysOff: newDaysOff };
    setProfileData(updatedData);

     try {
        localStorage.setItem(`user-profile_${user.uid}`, JSON.stringify(updatedData));
    } catch(e) { console.warn("Could not access localStorage for profile"); }

    const offlineNow = isOffline || (typeof navigator !== 'undefined' && !navigator.onLine);
    if (user && !offlineNow && isSyncEnabled) {
        try {
            const profileRef = doc(db, 'users', user.uid);
            await updateDoc(profileRef, { daysOff: newDaysOff });
            return;
        } catch (error) {
            console.warn("Set days off queued for offline sync:", error);
        }
    }
    if (user && isSyncEnabled) {
        enqueueOfflineMutation(user.uid, { type: 'PROFILE_PATCH', data: { daysOff: newDaysOff } });
    }
  }, [user, isOffline, isSyncEnabled, profileData]);

  const deleteCustomProfession = useCallback(async (professionName: string) => {
    if (!user || isOffline || !isSyncEnabled) return;

    try {
        const profileRef = doc(db, 'users', user.uid);
        const tasksCollectionRef = collection(db, 'users', user.uid, 'userPresetTasks');
        
        await runTransaction(db, async (transaction) => {
            const profileDoc = await transaction.get(profileRef);

            if (profileDoc.exists()) {
                const currentData = profileDoc.data() as UserProfile;
                const newCustomProfessions = (currentData.customProfessions || []).filter(
                    (p: CustomProfession) => p.name !== professionName
                );
                
                const updatePayload: Partial<UserProfile> = { customProfessions: newCustomProfessions };
                if (currentData.profile === professionName) {
                    updatePayload.profile = "General";
                    setProfileData(prev => ({...prev!, profile: 'General'}));
                }
                transaction.update(profileRef, updatePayload);
            }
            
            const tasksQuery = query(tasksCollectionRef, where('profession', '==', professionName));
            const tasksSnapshot = await getDocs(tasksQuery);
            tasksSnapshot.forEach(doc => transaction.delete(doc.ref));
        });
    } catch (error) {
        console.error(`Failed to delete profession ${professionName}:`, error);
        throw error;
    }

  }, [user, isOffline, isSyncEnabled]);



  return (
    <ProfileContext.Provider value={{ profile, setProfile, daysOff, setDaysOff, loading, customProfessions, deleteCustomProfession, profileData, updateUserProfileData, incrementUserCoins, reformerPreference, setReformerPreference }}>
      {children}
    </ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
