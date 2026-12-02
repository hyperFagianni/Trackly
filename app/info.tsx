import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { CARRIERS, LIVE_TRACKING_AVAILABLE } from '../src/config/carriers';
import { STATUS_META } from '../src/config/statusMeta';
import { GlassCard } from '../src/components/GlassCard';
import { colors, radii, spacing, typography } from '../src/theme/theme';

function Section({ icon, title, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; children: React.ReactNode }) {
  return (
    <GlassCard contentStyle={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon} size={20} color={colors.accent} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </GlassCard>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <Text style={styles.paragraph}>{children}</Text>;
}

export default function InfoScreen() {
  return (
    <View style={styles.flex}>
      <LinearGradient colors={[colors.backgroundTop, colors.backgroundBottom]} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={styles.content}>
        <Section icon="cube-outline" title="Cos'è Trackly">
          <P>
            Trackly raccoglie in un'unica home tutte le tue spedizioni, anche di corrieri diversi, così non devi
            più aprire un sito o un'app per ognuno.
          </P>
        </Section>

        <Section icon="add-circle-outline" title="Aggiungere una spedizione">
          <P>
            Tocca “+” in alto a destra, inserisci il numero di tracking e scegli il corriere dall'elenco. Puoi
            anche dare un nome alla spedizione (es. “Scarpe nuove”), indicare la data di consegna prevista e
            aggiungere delle note (es. il codice del locker).
          </P>
          <P>
            Per correggere qualcosa apri la spedizione e tocca la matita in alto a destra.
          </P>
        </Section>

        <Section icon="calendar-outline" title="Consegna prevista e promemoria">
          <P>
            La data di consegna prevista la scegli tu: di solito è scritta nell'email di conferma dell'ordine o
            sul sito del corriere. La mattina di quel giorno, alle 9:00, ricevi un promemoria.
          </P>
          <P>
            Le spedizioni “In arrivo” sono ordinate per data prevista; quelle con la data già passata sono
            segnate in rosso come “in ritardo”. Toccando il promemoria si apre direttamente la spedizione.
          </P>
        </Section>

        <Section icon="checkmark-done-outline" title="Consegnate">
          <P>
            Quando il pacco arriva, segnalo come consegnato: scorri la spedizione verso sinistra oppure aprila
            e tocca “Consegnata”. Si sposta nella scheda “Consegnate” e il promemoria viene annullato. Puoi
            sempre riportarla “In arrivo”.
          </P>
        </Section>

        <Section icon="hand-left-outline" title="Gesture sulla home">
          <P>
            <Text style={styles.bold}>Scorri verso destra</Text> su una spedizione per rivelare il cestino ed
            eliminarla (con conferma).
          </P>
          <P>
            <Text style={styles.bold}>Scorri verso sinistra</Text> per segnarla come consegnata (o riportarla in
            arrivo).
          </P>
        </Section>

        <Section icon="open-outline" title="Vedere lo stato di una spedizione">
          <P>
            Tocca una spedizione e poi “Apri il sito”: Trackly apre la pagina di tracciamento ufficiale del
            corriere, già sulla tua spedizione quando il sito del corriere lo permette.
          </P>
          <P>
            Con “Condividi” puoi mandare corriere, numero e link a chi vuoi tramite le app del telefono.
          </P>
          <P>
            I corrieri non offrono a sviluppatori indipendenti un accesso gratuito ai loro dati di
            tracciamento, quindi Trackly non legge lo stato da solo: lo vedi sempre aggiornato direttamente
            sul sito ufficiale.
          </P>
        </Section>

        {LIVE_TRACKING_AVAILABLE && (
          <>
            <Section icon="flag-outline" title="Stati di una spedizione (tracking live)">
              {Object.values(STATUS_META).map((meta) => (
                <View key={meta.label} style={styles.statusRow}>
                  <View style={[styles.statusDot, { backgroundColor: meta.color }]} />
                  <Text style={styles.statusLabel}>{meta.label}</Text>
                </View>
              ))}
            </Section>

            <Section icon="notifications-outline" title="Notifiche">
              <P>
                Per i corrieri con tracking live l'app controlla periodicamente lo stato, anche quando è chiusa,
                e ti avvisa con una notifica generata sul telefono stesso. Il sistema operativo decide quando
                far partire il controllo: può volerci da qualche minuto a qualche ora. Trascina verso il basso
                nella home per aggiornare subito.
              </P>
            </Section>
          </>
        )}

        <Section icon="lock-closed-outline" title="I tuoi dati">
          <P>
            Le spedizioni che aggiungi (con date e note) restano solo sul tuo dispositivo: nessun account, nessun
            server, nessuna copia altrove. Anche i promemoria sono generati sul telefono. Se disinstalli l'app
            vengono cancellate. Non c'è pubblicità e non c'è alcun tracciamento.
          </P>
        </Section>

        <Section icon="business-outline" title="Corrieri supportati">
          <P>{CARRIERS.map((carrier) => carrier.name).join(' · ')}</P>
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  section: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.headline,
    color: colors.textPrimary,
  },
  sectionBody: {
    gap: spacing.xs,
  },
  paragraph: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 21,
  },
  bold: {
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subheading: {
    ...typography.caption,
    color: colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  spaced: {
    marginTop: spacing.xs,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  statusLabel: {
    ...typography.body,
    color: colors.textPrimary,
  },
});
