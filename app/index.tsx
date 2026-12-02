import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdSlot } from '../src/components/AdSlot';
import { EmptyState } from '../src/components/EmptyState';
import { GlassButton } from '../src/components/GlassButton';
import { ShipmentCard } from '../src/components/ShipmentCard';
import { LIVE_TRACKING_AVAILABLE } from '../src/config/carriers';
import { deleteShipment, getAllShipments, getShipmentById, setDelivered } from '../src/db/shipmentsRepository';
import { emitShipmentsChanged, onShipmentsChanged } from '../src/events/shipmentEvents';
import { cancelDeliveryReminder, refreshDeliveryReminder } from '../src/reminders/deliveryReminder';
import { syncShipments } from '../src/sync/syncEngine';
import { colors, radii, spacing, typography } from '../src/theme/theme';
import type { Shipment } from '../src/types/shipment';

type Tab = 'active' | 'delivered';

/** In arrivo: soonest expected delivery first (overdue on top), undated ones after, newest first. */
function sortActive(a: Shipment, b: Shipment): number {
  if (a.expectedDeliveryDate && b.expectedDeliveryDate) {
    return a.expectedDeliveryDate.localeCompare(b.expectedDeliveryDate);
  }
  if (a.expectedDeliveryDate) return -1;
  if (b.expectedDeliveryDate) return 1;
  return b.createdAt - a.createdAt;
}

function sortDelivered(a: Shipment, b: Shipment): number {
  return (b.deliveredAt ?? 0) - (a.deliveredAt ?? 0);
}

export default function HomeScreen() {
  const router = useRouter();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('active');

  const loadShipments = useCallback(async () => {
    const all = await getAllShipments();
    setShipments(all);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadShipments().catch((error) => console.warn('Caricamento spedizioni fallito:', error));
    }, [loadShipments]),
  );

  // Picks up changes made outside this screen's own handlers (add/edit form,
  // detail screen, background sync while the app is open).
  useEffect(
    () =>
      onShipmentsChanged(() => {
        loadShipments().catch((error) => console.warn('Caricamento spedizioni fallito:', error));
      }),
    [loadShipments],
  );

  const { active, delivered } = useMemo(
    () => ({
      active: shipments.filter((s) => s.deliveredAt === null).sort(sortActive),
      delivered: shipments.filter((s) => s.deliveredAt !== null).sort(sortDelivered),
    }),
    [shipments],
  );
  const visible = tab === 'active' ? active : delivered;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const current = await getAllShipments();
      await syncShipments(current, { notify: true });
    } catch (error) {
      console.warn('Aggiornamento spedizioni fallito:', error);
    } finally {
      await loadShipments();
      setRefreshing(false);
    }
  }, [loadShipments]);

  const handleDelete = useCallback(async (shipment: Shipment) => {
    await cancelDeliveryReminder(shipment);
    await deleteShipment(shipment.id);
    setShipments((prev) => prev.filter((item) => item.id !== shipment.id));
  }, []);

  const handleToggleDelivered = useCallback(async (shipment: Shipment) => {
    await setDelivered(shipment.id, shipment.deliveredAt === null ? Date.now() : null);
    const updated = await getShipmentById(shipment.id);
    if (updated) {
      await refreshDeliveryReminder(updated).catch((error) => console.warn('Promemoria non aggiornato:', error));
    }
    emitShipmentsChanged();
  }, []);

  return (
    <View style={styles.flex}>
      <LinearGradient colors={[colors.backgroundTop, colors.backgroundBottom]} style={StyleSheet.absoluteFill} />
      <Stack.Screen
        options={{
          headerLeft: () => (
            <GlassButton onPress={() => router.push('/info')} shape="circle" size={34} tone="neutral" hitSlop={8}>
              <Ionicons name="information" size={16} color={colors.textSecondary} />
            </GlassButton>
          ),
          headerRight: () => (
            <GlassButton onPress={() => router.push('/add')} shape="circle" size={36} tone="accent" hitSlop={8}>
              <Ionicons name="add" size={20} color={colors.white} />
            </GlassButton>
          ),
        }}
      />
      <SafeAreaView style={styles.flex} edges={['left', 'right']}>
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            shipments.length > 0 ? (
              <View style={styles.tabs} accessibilityRole="tablist">
                {(
                  [
                    ['active', `In arrivo (${active.length})`],
                    ['delivered', `Consegnate (${delivered.length})`],
                  ] as const
                ).map(([key, text]) => (
                  <Pressable
                    key={key}
                    onPress={() => setTab(key)}
                    style={[styles.tab, tab === key && styles.tabSelected]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: tab === key }}
                  >
                    <Text style={[styles.tabText, tab === key && styles.tabTextSelected]}>{text}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <ShipmentCard
              shipment={item}
              onPress={() => router.push(`/shipment/${item.id}`)}
              onDelete={() => handleDelete(item)}
              onToggleDelivered={() => handleToggleDelivered(item)}
            />
          )}
          ListEmptyComponent={
            loading ? null : shipments.length === 0 ? (
              <EmptyState />
            ) : (
              <Text style={styles.emptyTab}>
                {tab === 'active'
                  ? 'Nessuna spedizione in arrivo. Tutto consegnato!'
                  : 'Nessuna spedizione consegnata. Scorri una spedizione verso sinistra per segnarla come consegnata.'}
              </Text>
            )
          }
          ListFooterComponent={<AdSlot />}
          refreshControl={
            LIVE_TRACKING_AVAILABLE ? (
              <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.accent} />
            ) : undefined
          }
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listContent: {
    padding: spacing.lg,
    flexGrow: 1,
  },
  tabs: {
    flexDirection: 'row',
    padding: 3,
    marginBottom: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(120,120,128,0.12)',
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm - 3,
    alignItems: 'center',
  },
  tabSelected: {
    backgroundColor: colors.white,
  },
  tabText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  tabTextSelected: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  emptyTab: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingTop: spacing.xxl,
    paddingHorizontal: spacing.xl,
  },
});
