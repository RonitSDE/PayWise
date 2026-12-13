/**
 * Root component: store provider, app-wide effects and the gate.
 * Live mode shows nothing but the connect screen until a wallet is connected; demo mode is the only way in without one.
 */
import React, { useEffect, useRef } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  View,
} from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ActivityScreen } from '../features/activity/ActivityScreen'
import { HomeScreen } from '../features/home/HomeScreen'
import { BillFormModal } from '../features/modals/BillFormModal'
import { ScannerModal } from '../features/modals/ScannerModal'
import { OfferScreen } from '../features/offer/OfferScreen'
import { ReserveScreen } from '../features/reserve/ReserveScreen'
import { WelcomeScreen } from '../features/welcome/WelcomeScreen'
import { useAppLifecycle, useClock, usePaydayRadar, useWidgetSync } from '../hooks/useAppLifecycle'
import { useReserveActions } from '../hooks/useReserveActions'
import type { Tab } from '../state/appState'
import { AppStoreProvider, useAppStore } from '../state/AppStore'
import { isLive } from '../state/selectors'
import { colors, layout } from '../theme/theme'
import { BusyBar, DemoBanner, Header, Notices, TabBar } from './chrome'

function ActiveTab({ tab, now }: { tab: Tab; now: number }) {
  switch (tab) {
    case 'home':
      return <HomeScreen now={now} />
    case 'offer':
      return <OfferScreen />
    case 'reserve':
      return <ReserveScreen />
    case 'activity':
      return <ActivityScreen />
  }
}

function Shell() {
  const { state } = useAppStore()
  const { refreshPlan } = useReserveActions()
  const now = useClock()
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null)

  useAppLifecycle()
  usePaydayRadar()
  useWidgetSync()

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [state.tab])

  if (!state.ready)
    return (
      <View style={[layout.safe, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  if (isLive(state) && !state.owner) return <WelcomeScreen />

  return (
    <View style={layout.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Header now={now} />
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={layout.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => {
                if (isLive(state) && state.payment && state.reserve) refreshPlan()
              }}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        >
          <DemoBanner />
          <Notices />
          <ActiveTab tab={state.tab} now={now} />
        </ScrollView>
        <BusyBar />
        <TabBar />
      </KeyboardAvoidingView>
      <ScannerModal />
      <BillFormModal />
    </View>
  )
}

export default function PaywiseApp() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <AppStoreProvider>
        <Shell />
      </AppStoreProvider>
    </SafeAreaProvider>
  )
}
