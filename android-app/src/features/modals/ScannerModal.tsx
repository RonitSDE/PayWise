/** Camera QR scanner for PAYWISE offer codes. Asks for camera permission when opened. */
import React, { useEffect, useRef } from 'react'
import { Alert, Modal, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Button } from '../../components/ui'
import { parseOfferQr } from '../../domain/offerQr'
import { CLEARED_ASSESSMENT } from '../../state/appState'
import { useAppStore } from '../../state/AppStore'
import { colors, layout, text } from '../../theme/theme'

export function ScannerModal() {
  const { state, update } = useAppStore()
  const [permission, requestPermission] = useCameraPermissions()
  // Barcode callbacks fire repeatedly per frame; handle only the first one per opening.
  const handled = useRef(false)
  const open = state.scannerOpen
  const close = () => update({ scannerOpen: false })

  useEffect(() => {
    if (!open) return
    handled.current = false
    if (permission?.granted) return
    requestPermission().then((result) => {
      if (!result.granted) {
        update({ scannerOpen: false, notice: 'Allow camera access to scan a QR code.' })
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per opening
  }, [open])

  const onScanned = (data: string) => {
    if (handled.current) return
    handled.current = true
    try {
      const offer = parseOfferQr(data)
      update({ ...offer, ...CLEARED_ASSESSMENT, customMint: false, scannerOpen: false, tab: 'offer' })
    } catch (error) {
      close()
      Alert.alert("That QR code didn't work", (error as Error).message)
    }
  }

  return (
    <Modal visible={open} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={layout.safe}>
        <View style={layout.content}>
          <Text style={text.title}>Scan a payment offer</Text>
          <Text style={[text.body, { color: colors.muted }]}>
            Point your camera at the QR code from the person paying you.
          </Text>
          <View style={{ height: 340, borderRadius: 22, overflow: 'hidden' }}>
            {open && permission?.granted && (
              <CameraView
                style={{ flex: 1 }}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={(event) => onScanned(event.data)}
              />
            )}
          </View>
          <Button secondary title="Cancel" onPress={close} />
        </View>
      </SafeAreaView>
    </Modal>
  )
}
