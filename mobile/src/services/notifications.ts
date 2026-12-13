/** Local notifications. All optional: a denied permission or a failure never interrupts the journey. */
import * as Notifications from 'expo-notifications'

export const OFFER_SCREEN = 'offer'

export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
  Notifications.setNotificationChannelAsync('default', {
    name: 'Paywise receipts',
    importance: Notifications.AndroidImportance.DEFAULT,
  }).catch(() => {})
}

export async function requestNotificationPermission(): Promise<void> {
  await Notifications.requestPermissionsAsync().catch(() => {})
}

/** Shows a notification now. `ask` requests permission first; otherwise only notifies if already granted. */
export async function notify(
  title: string,
  body: string,
  { ask = true, screen }: { ask?: boolean; screen?: string } = {},
) {
  try {
    const permission = ask ? await Notifications.requestPermissionsAsync() : await Notifications.getPermissionsAsync()
    if (!permission.granted) return
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: screen ? { screen } : {} },
      trigger: null,
    })
  } catch {
    /* notifications are optional */
  }
}

/** Calls `onOpen(screen)` when the user taps a PAYWISE notification. Returns an unsubscribe function. */
export function onNotificationOpened(onOpen: (screen: string) => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const screen = response.notification.request.content.data?.screen
    if (typeof screen === 'string') onOpen(screen)
  })
  return () => subscription.remove()
}
