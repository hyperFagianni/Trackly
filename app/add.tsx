import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { fetchTrackingForShipment } from '../src/api/trackingClient';
import { CarrierPicker } from '../src/components/CarrierPicker';
import { DeliveryDatePicker } from '../src/components/DeliveryDatePicker';
import { GlassButton } from '../src/components/GlassButton';
import { GlassCard } from '../src/components/GlassCard';
import { getCarrierById, isApiCarrier } from '../src/config/carriers';
import {
  findShipmentByTracking,
  getShipmentById,
  insertShipment,
  setShipmentError,
  updateShipmentDetails,
  updateTrackingResult,
} from '../src/db/shipmentsRepository';
import { emitShipmentsChanged } from '../src/events/shipmentEvents';
import { requestNotificationPermission } from '../src/notifications/notificationService';
import { refreshDeliveryReminder } from '../src/reminders/deliveryReminder';
import { colors, spacing, typography } from '../src/theme/theme';
import { showAlert } from '../src/utils/confirm';

/** Add form, also used to edit an existing shipment when opened as /add?id=<shipmentId>. */
export default function AddShipmentScreen() {
  const router = useRouter();
  const { id: editId } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(editId);

  const [trackingNumber, setTrackingNumber] = useState('');
  const [label, setLabel] = useState('');
  const [carrierId, setCarrierId] = useState<string | null>(null);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(!isEdit);

  useEffect(() => {
    if (!editId) return;
    getShipmentById(editId)
      .then((shipment) => {
        if (!shipment) return;
        setTrackingNumber(shipment.trackingNumber);
        setLabel(shipment.label ?? '');
        setCarrierId(shipment.carrierId);
        setExpectedDeliveryDate(shipment.expectedDeliveryDate);
        setNotes(shipment.notes ?? '');
      })
      .catch((error) => console.warn('Caricamento spedizione fallito:', error))
      .finally(() => setLoaded(true));
  }, [editId]);

  const canSave = loaded && trackingNumber.trim().length > 0 && carrierId !== null && !saving;

  const handleSave = async () => {
    if (!canSave || !carrierId) return;
    setSaving(true);
    try {
      const existing = await findShipmentByTracking(trackingNumber, carrierId);
      if (existing && existing.id !== editId) {
        setSaving(false);
        showAlert(
          'Spedizione già presente',
          `Stai già seguendo questa spedizione${existing.label ? ` ("${existing.label}")` : ''}.`,
        );
        return;
      }

      const input = { trackingNumber, carrierId, label, expectedDeliveryDate, notes };
      let shipmentId: string;
      if (editId) {
        await updateShipmentDetails(editId, input);
        shipmentId = editId;
      } else {
        shipmentId = (await insertShipment(input)).id;
      }

      const saved = await getShipmentById(shipmentId);
      if (saved) {
        await refreshDeliveryReminder(saved).catch((error) => console.warn('Promemoria non programmato:', error));
      }
      emitShipmentsChanged();
      router.back();

      // Best-effort first fetch for carriers with live tracking (none at the
      // moment — see src/config/carriers.ts); everyone else skips this.
      const carrier = getCarrierById(carrierId);
      if (!isEdit && saved && carrier && isApiCarrier(carrier)) {
        requestNotificationPermission().catch(() => {});
        fetchTrackingForShipment(carrier, saved.trackingNumber)
          .then((result) =>
            updateTrackingResult(saved.id, {
              status: result.status,
              statusDescription: result.statusDescription,
              lastEventAt: result.lastEventAt,
              events: result.events,
            }),
          )
          .catch((error) => {
            console.warn('Primo recupero tracking fallito:', error);
            const message = error instanceof Error ? error.message : 'Errore sconosciuto durante l\'aggiornamento.';
            return setShipmentError(saved.id, message).catch(() => {});
          })
          .finally(emitShipmentsChanged);
      }
    } catch (error) {
      console.warn('Salvataggio spedizione fallito:', error);
      showAlert('Errore', 'Non è stato possibile salvare la spedizione. Riprova.');
      setSaving(false);
    }
  };

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: isEdit ? 'Modifica spedizione' : 'Nuova spedizione' }} />
      <LinearGradient colors={[colors.backgroundTop, colors.backgroundBottom]} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <GlassCard contentStyle={styles.card}>
            <Text style={styles.sectionLabel}>Numero di tracking</Text>
            <TextInput
              value={trackingNumber}
              onChangeText={setTrackingNumber}
              placeholder="Es. 1Z999AA10123456784"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              spellCheck={false}
              style={styles.input}
            />

            <Text style={[styles.sectionLabel, styles.spaced]}>Nome (opzionale)</Text>
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder="Es. Scarpe nuove"
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
            />
          </GlassCard>

          <Text style={styles.sectionTitle}>Corriere</Text>
          <CarrierPicker selectedId={carrierId} onSelect={setCarrierId} />

          <View style={styles.titleBlock}>
            <Text style={styles.sectionTitle}>Consegna prevista (opzionale)</Text>
            <Text style={styles.hint}>
              La trovi nell'email dell'ordine o sul sito del corriere. Ti ricordiamo la consegna alle 9:00 di quel
              giorno.
            </Text>
          </View>
          <DeliveryDatePicker value={expectedDeliveryDate} onChange={setExpectedDeliveryDate} />

          <GlassCard contentStyle={styles.card}>
            <Text style={styles.sectionLabel}>Note (opzionale)</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Es. Ritiro al locker sotto casa, codice 1234"
              placeholderTextColor={colors.textTertiary}
              multiline
              maxLength={500}
              style={[styles.input, styles.notesInput]}
            />
          </GlassCard>
        </ScrollView>

        <View style={styles.footer}>
          <GlassButton onPress={handleSave} disabled={!canSave}>
            <Text style={styles.saveButtonText}>
              {saving ? 'Salvataggio…' : isEdit ? 'Salva modifiche' : 'Aggiungi spedizione'}
            </Text>
          </GlassButton>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  card: {
    padding: spacing.lg,
  },
  sectionLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  spaced: {
    marginTop: spacing.md,
  },
  input: {
    ...typography.headline,
    color: colors.textPrimary,
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
    paddingVertical: spacing.sm,
  },
  notesInput: {
    ...typography.body,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  titleBlock: {
    gap: spacing.xs,
  },
  sectionTitle: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  footer: {
    padding: spacing.lg,
  },
  saveButtonText: {
    ...typography.headline,
    color: colors.white,
  },
});
