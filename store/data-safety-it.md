# Data Safety (Google Play Console) — come rispondere

Il modulo "Sicurezza dei dati" va compilato direttamente in Play Console (non è automatizzabile da fuori) — questa pagina ti dà le risposte corrette e il perché, così lo compili in pochi minuti senza dubbi.

## Riepilogo
**"Questa app raccoglie o condivide nessuno dei tipi di dati richiesti?"** → **Sì, puoi selezionare "Nessun dato raccolto"** per praticamente tutte le categorie, per questo motivo:

- Le spedizioni (numero, corriere, nome, stato) sono salvate **solo nel database locale del telefono** (SQLite) — non arrivano mai a un server dello sviluppatore.
- L'app non contatta alcun server: per vedere lo stato apre nel browser la pagina pubblica del sito del corriere.
- Nessun SDK di analytics, crash reporting, advertising o attribution è integrato.
- Nessun account, nessun login, nessun identificativo pubblicitario raccolto.

## Come compilare, categoria per categoria

| Categoria Play Console | Risposta | Perché |
|---|---|---|
| Posizione | Non raccolta | L'app non richiede né usa mai la posizione del dispositivo |
| Informazioni personali | Non raccolta | Nessun nome, email, indirizzo richiesto dall'app stessa |
| Informazioni finanziarie | Non raccolta | Nessun pagamento in-app, nessuna carta richiesta |
| Salute e fitness | Non raccolta | Non applicabile |
| Messaggi | Non raccolta | Non applicabile |
| Foto e video | Non raccolta | Non applicabile |
| File audio | Non raccolta | Non applicabile |
| File e documenti | Non raccolta | Non applicabile |
| Calendario | Non raccolta | Non applicabile |
| Contatti | Non raccolta | Non applicabile |
| Attività dell'app | Non raccolta | Nessun analytics/tracciamento dell'uso |
| Informazioni sul dispositivo o altri ID | Non raccolta | Nessun identificativo pubblicitario o device ID raccolto/inviato a te come sviluppatore |


## Sicurezza in transito
L'app non trasmette dati: se Play Console lo chiede, rispondi che non ci sono dati raccolti o condivisi.

## Richiesta di eliminazione dei dati
Poiché non c'è alcun dato lato server, puoi rispondere che l'utente può eliminare i propri dati **direttamente nell'app** in qualsiasi momento (elimina la singola spedizione, o disinstalla l'app per rimuovere tutto).
