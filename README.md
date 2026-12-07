# Casino Boula

Casino en ligne complet (Aviator multi-joueurs + 9 jeux), mobile-first, wallet
Mobile Money via **Yabetoo Pay**, authentification par **numéro de téléphone
(WhatsApp OTP)** et base **Supabase**.

## Stack

- **Next.js 16** (App Router, TypeScript, runtime Node)
- **Supabase** : Postgres + Auth OTP téléphone (WhatsApp via Send SMS Hook) + RLS
- **WhatsApp Cloud API (Meta)** : envoi direct des OTP, sans Twilio
- **Yabetoo Pay** : payment intents Mobile Money, disbursements, webhooks signés
- **Tailwind CSS v4**, design system sombre/or, navigation mobile (bottom bar)

## Démarrage rapide (mode démo)

```bash
bun install
cp .env.example .env.local   # laisse Supabase vide pour le mode démo
bun run dev
```

Ouvre http://127.0.0.1:3000, connecte-toi avec n'importe quel numéro et le code
`123456`. Le compte démo reçoit 25 000 FCFA. Les données sont en mémoire et se
réinitialisent au redémarrage du serveur.

## Passage en production

### 1. Supabase

1. Crée un projet sur [supabase.com](https://supabase.com).
2. SQL Editor → exécute dans l'ordre `supabase/migrations/0001_init.sql`
   puis `supabase/migrations/0002_wallet_hardening.sql` (manches Aviator +
   opérations wallet atomiques).
3. Authentication → Providers → **Phone** : active le provider téléphone.
4. Authentication → Hooks → **Send SMS** : ajoute l'URL
   `https://TON_DOMAINE/api/auth/send-sms-hook` et génère un secret
   (`v1,whsec_...`). Le hook envoie l'OTP par WhatsApp via la Cloud API de
   Meta, sans Twilio. L'application appelle `signInWithOtp({ phone })` sur le
   canal SMS pour déclencher ce hook.
5. Settings → API : récupère l'URL du projet, la clé `anon` et la clé
   `service_role`.

Renseigne `.env.local` :

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # jamais exposée au client
DEMO_SESSION_SECRET=<chaîne aléatoire longue>

# WhatsApp Cloud API (Meta) — OTP sans Twilio
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_OTP_TEMPLATE=authentication_code
WHATSAPP_OTP_TEMPLATE_LANG=fr
SEND_SMS_HOOK_SECRET=v1,whsec_...
```

#### Auth WhatsApp sans Twilio

1. Crée une app Meta et un compte WhatsApp Business sur
   [developers.facebook.com](https://developers.facebook.com) → WhatsApp →
   API Setup. Récupère le `Phone number ID` et un token permanent.
2. Crée un template d'authentification approuvé (catégorie
   `authentication`, bouton « copier le code »). Son nom et sa langue doivent
   correspondre à `WHATSAPP_OTP_TEMPLATE` et `WHATSAPP_OTP_TEMPLATE_LANG`.
3. Renseigne les variables `WHATSAPP_*` ci-dessus et le secret du hook.
4. Dans Supabase → Authentication → Hooks → Send SMS, pointe vers
   `https://TON_DOMAINE/api/auth/send-sms-hook` avec le même secret.
5. `src/app/api/auth/send-sms-hook/route.ts` vérifie la signature Standard
   Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`) puis
   envoie le template avec l'OTP. Le code de vérification reste géré par
   Supabase Auth (`verifyOtp({ type: "sms" })`).

Sans ces variables, l'OTP ne peut pas partir en production ; le mode démo
reste disponible avec le code `123456`.

Le schéma crée automatiquement un profil et un wallet à l'inscription
(trigger sur `auth.users`). Toutes les écritures passent par la clé service
role ; les RLS n'autorisent que la lecture de ses propres lignes.

### 2. Yabetoo Pay

1. Crée un compte sur [app.yabetoo.com](https://app.yabetoo.com).
2. Developers → API Keys : copie la clé `sk_test_…` (sandbox) ou `sk_live_…`.
3. Developers → Webhooks : ajoute `https://TON_DOMAINE/api/webhooks/yabetoo`
   avec les événements `intent.completed`, `disbursement.completed`,
   `disbursement.failed`, `disbursement.succeeded` et copie le secret.

```
YABETOO_SECRET_KEY=sk_test_...
YABETOO_BASE_URL=https://pay.sandbox.yabetoopay.com
YABETOO_WEBHOOK_SECRET=...
APP_URL=https://TON_DOMAINE
MIN_DEPOSIT=500
MIN_WITHDRAWAL=1000
```

Flux implémentés dans `src/lib/yabetoo.ts` :

- **Dépôt** : `POST /v1/payment-intents` puis
  `POST /v1/payment-intents/:id/confirm` avec `payment_method_data.momo`
  (MTN / Airtel). Si le paiement est `succeeded`, le wallet est crédité
  immédiatement ; sinon le webhook `intent.completed` finalise.
- **Retrait** : débit atomique du wallet puis `POST /v1/disbursements`.
  En cas de refus (403 `E_RISK_BLOCKED`) ou d'échec webhook, le montant est
  automatiquement remboursé.
- **Webhooks** : signature HMAC-SHA256 `timestamp.raw_body` vérifiée en
  temps constant, idempotence via `webhook_events(provider, event_id)`.

### 3. Build

```bash
bun run typecheck
bun run build
bun run start
```

> L'Aviator repose sur un moteur en mémoire dans le processus Next.js
> (`src/lib/aviator/engine.ts`) : une seule instance Node doit servir le trafic.
> Pour un déploiement multi-instances, déplace le moteur dans un service dédié
> (worker + Postgres/Redis) et conserve les mêmes endpoints.

### Reprise après redémarrage

Chaque manche Aviator est persistée (`aviator_rounds`) et les mises restent en
statut `pending` en base. Au démarrage, le moteur :

- **reprend** la manche en cours si elle est encore jouable (mises ouvertes ou
  avion en vol avant son point de crash) ; les joueurs peuvent encaisser
  normalement ;
- **règle** une manche dont le vol s'est terminé pendant l'arrêt : les
  encaissements automatiques sous le point de crash sont payés, les autres mises
  sont perdues (le point de crash est connu, la manche n'est pas rejouée) ;
- **rembourse** uniquement les mises qui n'ont jamais pu décoller (décollage
  manqué, manche orpheline) via `casino_refund_bet`, qui est idempotent.

Les encaissements écrivent le statut de la mise **avant** de créditer le gain :
une mise déjà réglée ne peut donc jamais être remboursée en plus du gain si le
serveur s'arrête entre les deux écritures. Si l'enregistrement d'une mise échoue
après le débit, la mise est restituée immédiatement.

En mode démo, l'état local est écrit dans `.data/demo-state.json` : le
comportement est donc identique après un redémarrage.

### Garanties wallet

- Chaque dépôt, remboursement et retrait échoué passe par une fonction Postgres
  atomique et idempotente (`casino_complete_deposit`,
  `casino_fail_withdrawal`, `casino_refund_bet`).
- Un webhook rejoué ne peut ni créditer deux fois, ni bloquer un paiement :
  l'événement n'est journalisé qu'après traitement réussi.
- **Réconciliation des retraits** : un retrait resté en `processing` n'immobilise
  pas les fonds indéfiniment. `reconcileWithdrawals`
  (`src/lib/wallet-reconcile.ts`) relit le disbursement chez Yabetoo
  (`GET /v1/disbursement/{id}`) : `succeeded` clôture le retrait, `failed`,
  `canceled` ou vérification rejetée restitue le montant (opération atomique),
  un statut toujours en cours est laissé tel quel. Elle tourne par lots de 5
  retraits vérifiés en parallèle à l'ouverture du wallet du joueur (donc au plus
  un délai d'appel), et par lots de 20 via `GET/POST /api/cron/reconcile` (header
  `x-cron-secret` ou `Authorization: Bearer $CRON_SECRET`). Un retrait sans
  référence prestataire (création interrompue par un timeout) est restitué
  après 24 h : sans identifiant, l'état réel ne peut pas être vérifié.
- Aucun client secret Yabetoo n'est stocké, les appels au prestataire ont un
  délai maximal de 20 s, et le mode démo ne peut jamais créditer un compte
  Supabase.

## Structure

```
src/app/(app)            lobby, jeux, wallet, historique, compte
src/app/api              auth OTP, wallet, webhooks, jeux, aviator (SSE)
src/components/games     un composant par jeu
src/lib/games/engine.ts  RNG provably fair + règlement atomique
src/lib/aviator/engine   manches Aviator multi-joueurs
src/lib/db               store Supabase / mémoire (interface commune)
supabase/migrations      schéma + fonctions wallet atomiques + RLS
```

## Jeux

Aviator (multi-joueurs, crash), Mines, Plinko, Dice, Limbo, Wheel, Coinflip,
Roulette européenne, Blackjack, Slots 3 rouleaux.

Tous les résultats sont calculés **côté serveur** à partir d'une graine
HMAC-SHA256. Aucune valeur envoyée par le client n'influence le tirage ; les
mises sont débitées et les gains crédités par des fonctions Postgres atomiques.

## Conformité

Ce dépôt fournit la plateforme technique, pas une licence. Avant d'accepter
de l'argent réel : vérifie la légalité du jeu en ligne dans ta juridiction,
obtiens la licence opérateur requise, mets en place le KYC / anti-blanchiment,
les limites de dépôt et l'auto-exclusion, et valide avec Yabetoo Pay que ton
compte marchand est autorisé pour les paiements de jeu.
