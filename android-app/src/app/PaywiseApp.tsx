/** Root component: store provider, app-wide effects, onboarding gate and the tabbed shell. */
import React, { useEffect, useRef } from 'react'
import { KeyboardAvoidingView, Platform, RefreshControl, SafeAreaView, ScrollView, StatusBar, Text } from 'react-native'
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
import { colors, layout, text } from '../theme/theme'
import { BusyBar, Header, Notices, TabBar } from './chrome'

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

  if (state.ready && !state.onboarded) return <WelcomeScreen />

  return (
    <SafeAreaView style={layout.safe}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
            />
          }
        >
          <Notices />
          <ActiveTab tab={state.tab} now={now} />
          <Text style={text.footer}>PAYWISE / Non-custodial · USD-denominated planning</Text>
        </ScrollView>
        <BusyBar />
        <TabBar />
        <ScannerModal />
        <BillFormModal />
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export default function PaywiseApp() {
  return (
    <AppStoreProvider>
      <Shell />
    </AppStoreProvider>
  )
}
