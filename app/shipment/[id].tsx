import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { CarrierLogo } from '../../src/components/CarrierLogo';
import { EventTimeline } from '../../src/components/EventTimeline';
import { GlassButton } from '../../src/components/GlassButton';
import { GlassCard } from '../../src/components/GlassCard';
import { StatusBadge } from '../../src/components/StatusBadge';
import { getCarrierById, isApiCarrier } from '../../src/config/carriers';
import { deleteShipment, getShipmentById, setDelivered, setNotificationsEnabled } from '../../src/db/shipmentsRepository';
import { emitShipmentsChanged } from '../../src/events/shipmentEvents';
import { cancelDeliveryReminder, refreshDeliveryReminder } from '../../src/reminders/deliveryReminder';
import { requestNotificationPermissionInteractive } from '../../src/notifications/notificationService';
import { syncShipments } from '../../src/sync/syncEngine';
import { colors, spacing, typography } from '../../src/theme/theme';
import type { Shipment } from '../../src/types/shipment';
import { confirmAction, showAlert } from '../../src/utils/confirm';
import { describeExpectedDelivery, formatLongDay } from '../../src/utils/dates';
import { formatDate, formatRelativeTime } from '../../src/utils/format';

export default function ShipmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const carrier = shipment ? getCarrierById(shipment.carrierId) : undefined;
  const live = carrier ? isApiCarrier(carrier) : false;
  const delivered = shipment?.deliveredAt != null;
  const expected =
    shipment?.expectedDeliveryDate && !delivered ? describeExpectedDelivery(shipment.expectedDeliveryDate) : null;

  const load = useCallback(async () => {
    if (!id) return;
    const found = await getShipmentById(id);
    setShipment(found);
    setNotFound(found === null);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load().catch((error) => console.warn('Caricamento spedizione fallito:', error));
    }, [load]),
  );

  const handleRefresh = async () => {
    if (!shipment) return;
    setRefreshing(true);
    try {
      await syncShipments([shipment], { notify: true });
    } catch (error) {
      console.warn('Aggiornamento spedizione fallito:', error);
    } finally {
      await load();
      setRefreshing(false);
    }
  };

  const handleToggleNotifications = async (value: boolean) => {
    if (!shipment) return;
    if (value) {
      const granted = await requestNotificationPermissionInteractive();
      if (!granted) return;
    }
    await setNotificationsEnabled(shipment.id, value);
    setShipment({ ...shipment, notificationsEnabled: value });
  };

  // Opened from a notification on a cold start there's no screen to go back to.
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const handleOpenExternalTracking = async () => {
    if (!shipment || !carrier) return;
    try {
      await Linking.openURL(carrier.buildTrackingUrl(shipment.trackingNumber));
    } catch (error) {
      console.warn('Apertura sito corriere fallita:', error);
      showAlert('Impossibile aprire il sito', 'Riprova più tardi.');
    }
  };

  const handleToggleDelivered = async () => {
    if (!shipment) return;
    await setDelivered(shipment.id, shipment.deliveredAt === null ? Date.now() : null);
    const updated = await getShipmentById(shipment.id);
    if (updated) {
      setShipment(updated);
      await refreshDeliveryReminder(updated).catch((error) => console.warn('Promemoria non aggiornato:', error));
    }
    emitShipmentsChanged();
  };

  // Only ever runs when the user taps "Condividi": opens the system share
  // sheet, nothing is copied or sent anywhere automatically.
  const handleShare = async () => {
    if (!shipment || !carrier) return;
    const lines = [
      shipment.label,
      `${carrier.name}: ${shipment.trackingNumber}`,
      carrier.deepLinkSupported ? carrier.buildTrackingUrl(shipment.trackingNumber) : null,
    ].filter(Boolean);
    try {
      await Share.share({ message: lines.join('\n') });
    } catch (error) {
      console.warn('Condivisione non riuscita:', error);
    }
  };

  const handleDelete = () => {
    if (!shipment) return;
    confirmAction(
      {
        title: 'Eliminare la spedizione?',
        message: `${carrier?.name ?? shipment.carrierId} · ${shipment.trackingNumber}`,
        confirmLabel: 'Elimina',
        destructive: true,
      },
      async () => {
        await cancelDeliveryReminder(shipment);
        await deleteShipment(shipment.id);
        emitShipmentsChanged();
        goBack();
      },
    );
  };

  if (!shipment) {
    return (
      <View style={styles.flex}>
        <LinearGradient colors={[colors.backgroundTop, colors.backgroundBottom]} style={StyleSheet.absoluteFill} />
        {notFound && (
          <View style={styles.notFound}>
            <Ionicons name="cube-outline" size={40} color={colors.textTertiary} />
            <Text style={styles.externalTitle}>Spedizione non trovata</Text>
            <Text style={styles.externalBody}>Potrebbe essere stata eliminata.</Text>
            <GlassButton onPress={() => router.replace('/')} style={styles.externalButtonWrap}>
              <Text style={styles.externalButtonText}>Torna alla home</Text>
            </GlassButton>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <LinearGradient colors={[colors.backgroundTop, colors.backgroundBottom]} style={StyleSheet.absoluteFill} />
      <Stack.Screen
        options={{
          title: shipment.label || shipment.trackingNumber,
          headerRight: () => (
            <View style={styles.headerButtons}>
              <GlassButton
                onPress={() => router.push({ pathname: '/add', params: { id: shipment.id } })}
                shape="circle"
                size={34}
                tone="neutral"
                hitSlop={8}
              >
                <Ionicons name="pencil" size={16} color={colors.textSecondary} />
              </GlassButton>
              <GlassButton onPress={handleDelete} shape="circle" size={34} tone="danger" hitSlop={8}>
                <Ionicons name="trash-outline" size={17} color={colors.white} />
              </GlassButton>
            </View>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          live ? <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.accent} /> : undefined
        }
      >
        <GlassCard contentStyle={styles.headerCard}>
          <CarrierLogo carrierId={shipment.carrierId} size={56} />
          <View style={styles.headerInfo}>
            <Text style={styles.trackingNumber}>{shipment.trackingNumber}</Text>
            <Text style={styles.carrierName}>{carrier?.name ?? shipment.carrierId}</Text>
            {live && <StatusBadge status={shipment.status} />}
          </View>
        </GlassCard>

        {live ? (
          <>
            <Pressable onPress={handleOpenExternalTracking}>
              <GlassCard contentStyle={styles.row}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Apri sul sito di {carrier?.name ?? 'corriere'}</Text>
                  <Text style={styles.rowSubtitle}>Verifica lo stato direttamente sul sito ufficiale</Text>
                </View>
                <Ionicons name="open-outline" size={20} color={colors.textSecondary} />
              </GlassCard>
            </Pressable>

            {shipment.lastError && (
              <GlassCard contentStyle={styles.errorCard}>
                <Ionicons name="warning-outline" size={20} color={colors.danger} />
                <View style={styles.errorInfo}>
                  <Text style={styles.errorTitle}>Ultimo aggiornamento non riuscito</Text>
                  <Text style={styles.errorBody}>{shipment.lastError}</Text>
                </View>
              </GlassCard>
            )}

            <GlassCard contentStyle={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowTitle}>Notifiche</Text>
                <Text style={styles.rowSubtitle}>Avvisami quando lo stato cambia</Text>
              </View>
              <Switch
                value={shipment.notificationsEnabled}
                onValueChange={handleToggleNotifications}
                trackColor={{ true: colors.accent }}
              />
            </GlassCard>

            <Text style={styles.lastChecked}>Ultimo controllo: {formatRelativeTime(shipment.lastCheckedAt)}</Text>

            <GlassCard contentStyle={styles.timelineCard}>
              <Text style={styles.sectionTitle}>Storico</Text>
              <EventTimeline events={shipment.events} />
            </GlassCard>
          </>
        ) : (
          <GlassCard contentStyle={styles.externalCard}>
            <Ionicons name="information-circle-outline" size={22} color={colors.textSecondary} />
            <Text style={styles.externalTitle}>Stato della spedizione</Text>
            <Text style={styles.externalBody}>
              {carrier && 'note' in carrier && carrier.note
                ? carrier.note
                : `Lo stato aggiornato si trova sul sito ufficiale di ${carrier?.name ?? shipment.carrierId}.`}
            </Text>
            <GlassButton onPress={handleOpenExternalTracking} style={styles.externalButtonWrap}>
              <Ionicons name="open-outline" size={18} color={colors.white} />
              <Text style={styles.externalButtonText}>Apri il sito di {carrier?.name ?? 'il corriere'}</Text>
            </GlassButton>
            <Text style={styles.externalHint}>
              {carrier && !isApiCarrier(carrier) && carrier.deepLinkSupported
                ? 'Si aprirà direttamente la pagina della tua spedizione.'
                : 'Il sito di questo corriere non permette di aprire direttamente una spedizione: inserisci il numero di tracking nella pagina di ricerca.'}
            </Text>
          </GlassCard>
        )}

        <GlassCard contentStyle={styles.row}>
          <Ionicons
            name={delivered ? 'checkmark-circle' : 'calendar-outline'}
            size={22}
            color={delivered ? colors.success : colors.accent}
          />
          <View style={styles.rowInfo}>
            {delivered ? (
              <>
                <Text style={styles.rowTitle}>Consegnata</Text>
                <Text style={styles.rowSubtitle}>Il {formatDate(shipment.deliveredAt!)}</Text>
              </>
            ) : shipment.expectedDeliveryDate ? (
              <>
                <Text style={styles.rowTitle}>{expected?.text ?? 'Consegna prevista'}</Text>
                <Text style={styles.rowSubtitle}>
                  {formatLongDay(shipment.expectedDeliveryDate)}
                  {shipment.reminderId ? ' · promemoria alle 9:00' : ''}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.rowTitle}>Consegna prevista</Text>
                <Pressable onPress={() => router.push({ pathname: '/add', params: { id: shipment.id } })}>
                  <Text style={styles.link}>Aggiungi una data per ricevere un promemoria</Text>
                </Pressable>
              </>
            )}
          </View>
        </GlassCard>

        {shipment.notes ? (
          <GlassCard contentStyle={styles.notesCard}>
            <Text style={styles.notesLabel}>Note</Text>
            <Text style={styles.notesBody}>{shipment.notes}</Text>
          </GlassCard>
        ) : null}

        <View style={styles.actions}>
          <GlassButton onPress={handleToggleDelivered} tone={delivered ? 'neutral' : 'accent'} style={styles.actionFlex}>
            <Ionicons
              name={delivered ? 'arrow-undo' : 'checkmark-done'}
              size={18}
              color={delivered ? colors.textPrimary : colors.white}
            />
            <Text style={delivered ? styles.actionTextDark : styles.externalButtonText}>
              {delivered ? 'Riporta in arrivo' : 'Consegnata'}
            </Text>
          </GlassButton>
          <GlassButton onPress={handleShare} tone="neutral" style={styles.actionFlex}>
            <Ionicons name="share-outline" size={18} color={colors.textPrimary} />
            <Text style={styles.actionTextDark}>Condividi</Text>
          </GlassButton>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  link: {
    ...typography.caption,
    color: colors.accent,
  },
  notesCard: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  notesLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  notesBody: {
    ...typography.body,
    color: colors.textPrimary,
    lineHeight: 21,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionFlex: {
    flex: 1,
  },
  actionTextDark: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerInfo: {
    flex: 1,
    gap: 4,
  },
  trackingNumber: {
    ...typography.title,
    color: colors.textPrimary,
  },
  carrierName: {
    ...typography.body,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  errorInfo: {
    flex: 1,
    gap: 2,
  },
  errorTitle: {
    ...typography.headline,
    color: colors.danger,
  },
  errorBody: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  rowSubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  lastChecked: {
    ...typography.small,
    color: colors.textTertiary,
    alignSelf: 'center',
  },
  timelineCard: {
    padding: spacing.lg,
  },
  sectionTitle: {
    ...typography.headline,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  externalCard: {
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  externalTitle: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  externalBody: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  externalButtonWrap: {
    marginTop: spacing.xs,
  },
  externalButtonText: {
    ...typography.headline,
    color: colors.white,
  },
  externalHint: {
    ...typography.small,
    color: colors.textTertiary,
    textAlign: 'center',
  },
});
