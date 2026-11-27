import { NextResponse } from 'next/server';
import { admin, verifyFirebaseAdminAccess } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      userId,
      userName,
      userEmail,
      rewardName,
      amount,
      creditsRedeemed,
      upiId,
      payoutMethod,
      payoutDetails,
      formattedPayout,
      trustScore,
      auditVerdict,
      auditReasoning,
    } = body;

    const verify = await verifyFirebaseAdminAccess();

    const formattedCredits = creditsRedeemed ? Number(creditsRedeemed).toLocaleString() : '0';
    const upiStr = upiId && upiId.trim() ? upiId.trim() : 'N/A';
    const destinationStr = formattedPayout || (upiStr !== 'N/A' ? `UPI: ${upiStr}` : 'N/A');
    const verdictTag = auditVerdict ? ` [${auditVerdict}]` : '';
    const title = `🎁 Redemption${verdictTag}: ${rewardName}`;
    const bodyText = `${userName || 'User'} redeemed ${rewardName} (${formattedCredits} DM Coins). ${destinationStr}`;
    const notificationMessage = `${userName || 'A user'} (${userEmail || 'No email'}) redeemed ${rewardName} for ${formattedCredits} DM Coins. Destination: ${destinationStr}`;

    let fcmSentCount = 0;

    if (verify.ok && admin.apps.length) {
      const db = admin.firestore();

      // Store single authoritative notification in admin_notifications collection
      await db.collection('admin_notifications').add({
        type: 'REDEMPTION_REQUEST',
        title,
        message: notificationMessage,
        userId: userId || null,
        userName: userName || 'Anonymous',
        userEmail: userEmail || null,
        rewardName: rewardName || 'Unknown Reward',
        creditsRedeemed: creditsRedeemed || 0,
        amount: amount || 0,
        upiId: upiStr,
        payoutMethod: payoutMethod || 'UPI',
        payoutDetails: payoutDetails || { upiId: upiStr },
        formattedPayout: destinationStr,
        ...(trustScore !== undefined ? { trustScore } : {}),
        ...(auditVerdict ? { auditVerdict } : {}),
        ...(auditReasoning ? { auditReasoning } : {}),
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
        read: false,
      });

      // Find admin user(s) (Shyam Pandey / shyamp028@gmail.com / isReformersAdmin)
      const usersSnap = await db.collection('users').get();
      const adminDocs: { id: string; fcmTokens: string[]; singleToken?: string }[] = [];

      usersSnap.forEach((uDoc) => {
        const data = uDoc.data();
        const emailMatch = data.email && data.email.toLowerCase() === 'shyamp028@gmail.com';
        const nameMatch = data.displayName && data.displayName.toLowerCase().includes('shyam pandey');
        const isAdminFlag = data.isReformersAdmin === true;

        if (emailMatch || nameMatch || isAdminFlag) {
          const tokens = Array.from(
            new Set([
              ...(Array.isArray(data.fcmTokens) ? data.fcmTokens : []),
              ...(typeof data.fcmToken === 'string' && data.fcmToken ? [data.fcmToken] : []),
            ])
          ).filter((t): t is string => typeof t === 'string' && t.trim().length > 0);

          adminDocs.push({
            id: uDoc.id,
            fcmTokens: tokens,
            singleToken: typeof data.fcmToken === 'string' ? data.fcmToken : undefined,
          });
        }
      });

      // Send direct message and rich high-urgency FCM push to each admin
      for (const adminUser of adminDocs) {
        await db.collection('messages').add({
          senderId: userId || 'system',
          receiverId: adminUser.id,
          text: notificationMessage,
          timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });

        if (adminUser.fcmTokens.length > 0) {
          try {
            const tag = `redemption-${Date.now()}`;
            const message: admin.messaging.MulticastMessage = {
              tokens: adminUser.fcmTokens,
              notification: {
                title,
                body: bodyText,
              },
              data: {
                title,
                body: bodyText,
                url: '/reformers',
                type: 'REDEMPTION_ALERT',
                tag,
                icon: '/icon-192.png',
                badge: '/badge-72.png',
                requireInteraction: 'true',
                rewardName: rewardName || '',
                userName: userName || '',
                upiId: upiStr,
                payoutDetails: destinationStr,
              },
              android: {
                priority: 'high',
                notification: {
                  title,
                  body: bodyText,
                  icon: 'icon_192',
                  tag,
                },
              },
              apns: {
                headers: { 'apns-priority': '10' },
                payload: {
                  aps: {
                    alert: { title, body: bodyText },
                    sound: 'default',
                  },
                },
              },
              webpush: {
                headers: {
                  Urgency: 'high',
                  TTL: '900',
                },
                notification: {
                  title,
                  body: bodyText,
                  icon: '/icon-192.png',
                  badge: '/badge-72.png',
                  tag,
                  requireInteraction: true,
                  vibrate: [200, 100, 200],
                  data: {
                    url: '/reformers',
                    type: 'REDEMPTION_ALERT',
                    tag,
                  },
                },
                fcmOptions: {
                  link: '/reformers',
                },
              },
            };

            const response = await admin.messaging().sendEachForMulticast(message);
            fcmSentCount += response.successCount;

            if (response.failureCount > 0) {
              const badTokens: string[] = [];
              response.responses.forEach((resp, idx) => {
                if (!resp.success) {
                  const errCode = resp.error?.code || '';
                  if (
                    errCode === 'messaging/registration-token-not-registered' ||
                    errCode === 'messaging/invalid-registration-token'
                  ) {
                    badTokens.push(adminUser.fcmTokens[idx]);
                  }
                }
              });
              if (badTokens.length > 0) {
                const cleanup: Record<string, any> = {
                  fcmTokens: admin.firestore.FieldValue.arrayRemove(...badTokens),
                };
                if (adminUser.singleToken && badTokens.includes(adminUser.singleToken)) {
                  cleanup.fcmToken = admin.firestore.FieldValue.delete();
                }
                await db.collection('users').doc(adminUser.id).update(cleanup).catch(() => {});
              }
            }
          } catch (fcmErr) {
            console.error('Failed to send FCM push to admin:', fcmErr);
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Admin notification processed',
      fcmSentCount,
    });
  } catch (error: any) {
    console.error('Error in notify-admin-redemption route:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
