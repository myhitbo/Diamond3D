'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ErrorSummary, FieldMessages, collectErrors, commonFieldError, fieldAria, photoFiles, scrollBehavior, useFieldErrors } from '@/components/site/FormFeedback';
import type { Dict } from '@/i18n/dictionaries';
import type { Locale } from '@/lib/configurator/schema';
import { getQuotableModel } from '@/models';
import { shareLink, type AnyConfig } from '@/lib/configurator/share';
import { checkPhotos, PHOTO_LIMITS, type QuoteError } from '@/lib/quote/request';
import { buildWhatsAppLink, buildWhatsAppMessage, isWhatsAppOnly, normalizeWhatsAppNumber } from '@/lib/quote/whatsapp';
import { privacyPath } from '@/lib/routes';
import styles from './Configurator.module.css';

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string };

export const QUOTE_ENDPOINT = '/api/devis';

// Numéro WhatsApp de l'atelier (variable publique, fixée au build). Absent : le bouton WhatsApp n'apparaît pas.
const WHATSAPP = normalizeWhatsAppNumber(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);

function errorMessage(t: Dict['quote'], e: (QuoteError | { code: string }) | undefined): string {
  if (!e) return t.errors.send_failed;
  if (e.code === 'photos' && 'reason' in e) return t.errors.photos[e.reason];
  if (e.code === 'invalid' && 'fields' in e && e.fields.length) {
    const names = e.fields.map((f) => t.fieldNames[f as keyof Dict['quote']['fieldNames']]).filter(Boolean);
    if (names.length) return t.errors.invalidFields(names.join(', '));
  }
  return t.errors[e.code as keyof Omit<Dict['quote']['errors'], 'photos' | 'invalidFields'>] ?? t.errors.send_failed;
}

const PREFIX = 'quote';

export default function QuoteForm({
  modelId,
  locale,
  state,
  t,
  suggestedMessage,
  scrollRequest = 0,
  emailEnabled = true,
  onClose,
}: {
  modelId: string;
  locale: Locale;
  /** Configuration d'une bague d'atelier ou d'une bague assemblée : le serveur la rejoue sur la définition (DVS-01). */
  state: AnyConfig;
  t: Dict['quote'];
  /** Texte proposé pour le message (ex. forme de pierre demandée). N'écrase jamais ce que la personne a écrit. */
  suggestedMessage?: string;
  /**
   * Faux quand aucune boîte e-mail n'est branchée (SMTP absent). Avec un numéro WhatsApp, le formulaire n'envoie alors que
   * par WhatsApp (décision du propriétaire, 1/12/2026) : il ne garde que les champs repris dans le message WhatsApp, et
   * plus aucun bouton ne répond « indisponible ». Sans numéro WhatsApp non plus, le formulaire d'origine reste.
   */
  emailEnabled?: boolean;
  /**
   * Compteur des demandes explicites d'affichage du formulaire (bouton « sur demande ») : chaque nouvelle valeur le fait défiler
   * à l'écran. Le texte proposé, lui, peut changer sans action sur le formulaire (origine du diamant, réinitialisation) : il ne
   * déplace jamais la page, sinon la personne perdrait de vue le contrôle qu'elle manipule (WCAG 3.2.2).
   */
  scrollRequest?: number;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const { errors, summary, attempt, formRef, check, recheck } = useFieldErrors((form) => {
    const photoError = checkPhotos(photoFiles(form).map((f) => ({ name: f.name, type: f.type, size: f.size })));
    return collectErrors(form, (name, reason) => commonFieldError(t, name, reason) ?? t.errors.invalid, { photos: photoError ? errorMessage(t, photoError) : undefined });
  });
  const first = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const message = useRef<HTMLTextAreaElement>(null);
  const lastSuggestion = useRef('');

  // Pose le texte proposé si le champ est vide ou contient encore la proposition précédente ; l'efface si la proposition
  // disparaît (composition sans pierre centrale) et que la personne n'y a pas touché. Ne fait pas défiler la page.
  useEffect(() => {
    const field = message.current;
    if (!field) return;
    const next = suggestedMessage ?? '';
    if (field.value === '' || field.value === lastSuggestion.current) field.value = next;
    lastSuggestion.current = next;
  }, [suggestedMessage]);

  // Demande explicite (bouton « sur demande » alors que le formulaire est déjà ouvert) : le ramener à l'écran.
  useEffect(() => {
    if (scrollRequest > 0) message.current?.closest('section')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, [scrollRequest]);

  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    first.current?.closest('section')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, []);
  useEffect(() => {
    if (status.kind === 'sent') done.current?.focus();
  }, [status.kind]);

  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    if (!check(form)) return setStatus({ kind: 'idle' });
    const data = new FormData(form);
    data.set('modelId', modelId);
    data.set('locale', locale);
    data.set('config', JSON.stringify(state));
    setStatus({ kind: 'sending' });
    try {
      const res = await fetch(QUOTE_ENDPOINT, { method: 'POST', body: data });
      const body = (await res.json().catch(() => null)) as { ok: boolean; error?: QuoteError } | null;
      if (res.ok && body?.ok) {
        form.reset();
        setStatus({ kind: 'sent' });
      } else setStatus({ kind: 'error', message: errorMessage(t, body?.error) });
    } catch {
      setStatus({ kind: 'error', message: t.errors.network });
    }
  }

  /** Ouvre WhatsApp avec la configuration et les champs déjà saisis ; l'envoi reste à la main de la personne. */
  function openWhatsApp(form: HTMLFormElement) {
    const model = getQuotableModel(modelId);
    if (!WHATSAPP || !model) return;
    const data = new FormData(form);
    const get = (k: string) => String(data.get(k) ?? '');
    const text = buildWhatsAppMessage(model, state, { name: get('name'), ringSize: get('ringSize'), wantedDate: get('wantedDate'), budget: get('budget'), surprise: get('surprise') === 'on', message: get('message') }, shareLink(locale, model, state, window.location.href));
    window.open(buildWhatsAppLink(WHATSAPP, text), '_blank', 'noopener');
  }

  const whatsAppOnly = isWhatsAppOnly(emailEnabled, WHATSAPP);

  if (status.kind === 'sent') {
    return (
      <section className={styles.quote} aria-labelledby="quote-title">
        <h2 id="quote-title" className={styles.summaryTitle}>
          {t.successTitle}
        </h2>
        <p ref={done} tabIndex={-1} role="status" className={styles.value}>
          {t.successText}
        </p>
        <button type="button" className={styles.textButton} onClick={onClose}>
          {t.close}
        </button>
      </section>
    );
  }

  const sending = status.kind === 'sending';
  const mb = (n: number) => Math.round(n / 1024 / 1024);
  return (
    <section className={styles.quote} aria-labelledby="quote-title">
      <h2 id="quote-title" className={styles.summaryTitle}>
        {t.title}
      </h2>
      <p className={styles.note}>{t.intro}</p>
      {!whatsAppOnly && <p className={styles.note}>{t.requiredNote}</p>}
      <form
        ref={formRef}
        className={styles.form}
        onSubmit={
          whatsAppOnly
            ? (ev) => {
                ev.preventDefault();
                openWhatsApp(ev.currentTarget);
              }
            : submit
        }
        onChange={whatsAppOnly ? undefined : recheck}
        noValidate
      >
        <div className={styles.fieldGroup}>
          <label className={styles.label}>
            {t.fieldNames.name}
            {whatsAppOnly ? '' : ' *'}
            <input
              ref={first}
              className={styles.input}
              name="name"
              autoComplete="name"
              required={!whatsAppOnly}
              minLength={2}
              maxLength={100}
              {...fieldAria(PREFIX, 'name', errors)}
            />
          </label>
          <FieldMessages prefix={PREFIX} name="name" errors={errors} />
        </div>
        {!whatsAppOnly && (
          <>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                {t.fieldNames.email} *
                <input className={styles.input} name="email" type="email" autoComplete="email" required maxLength={200} {...fieldAria(PREFIX, 'email', errors)} />
              </label>
              <FieldMessages prefix={PREFIX} name="email" errors={errors} />
            </div>
            <label className={styles.label}>
              {t.fieldNames.phone}
              <input className={styles.input} name="phone" type="tel" autoComplete="tel" maxLength={40} />
            </label>
          </>
        )}
        {/* Demande en mariage surprise : l'atelier est prévenu de ne joindre la personne que par les coordonnées saisies. */}
        <label className={styles.check}>
          <input name="surprise" type="checkbox" />
          <span>{whatsAppOnly ? t.surpriseWhatsApp : t.fieldNames.surprise}</span>
        </label>
        <label className={styles.label}>
          {t.fieldNames.ringSize}
          <input className={styles.input} name="ringSize" maxLength={40} placeholder={t.ringSizePlaceholder} />
        </label>
        <label className={styles.label}>
          {t.fieldNames.wantedDate}
          <input className={styles.input} name="wantedDate" maxLength={80} placeholder={t.wantedDatePlaceholder} />
        </label>
        <label className={styles.label}>
          {t.fieldNames.budget}
          <input className={styles.input} name="budget" maxLength={60} placeholder={t.budgetPlaceholder} />
        </label>
        <label className={styles.label}>
          {t.fieldNames.message}
          <textarea ref={message} className={styles.input} name="message" rows={4} maxLength={3000} placeholder={t.messagePlaceholder} />
        </label>
        {!whatsAppOnly && (
          <div className={styles.fieldGroup}>
            <label className={styles.label}>
              {t.fieldNames.photos}
              <input
                className={styles.file}
                name="photos"
                type="file"
                multiple
                accept={PHOTO_LIMITS.types.join(',')}
                {...fieldAria(PREFIX, 'photos', errors, true)}
              />
            </label>
            <FieldMessages
              prefix={PREFIX}
              name="photos"
              errors={errors}
              hint={t.photosHint(PHOTO_LIMITS.maxCount, mb(PHOTO_LIMITS.maxBytesEach), mb(PHOTO_LIMITS.maxBytesTotal))}
            />
          </div>
        )}
        {/* Champ piège : invisible pour les personnes, rempli par les robots. */}
        {!whatsAppOnly && (
          <label className={styles.trap} aria-hidden="true">
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        )}
        {!whatsAppOnly && (
          <div className={styles.fieldGroup}>
            <label className={styles.check}>
              <input name="consent" type="checkbox" required {...fieldAria(PREFIX, 'consent', errors)} />
              <span>{t.fieldNames.consent} *</span>
            </label>
            <FieldMessages prefix={PREFIX} name="consent" errors={errors} />
          </div>
        )}
        {!whatsAppOnly && (
          <label className={styles.check}>
            <input name="publishConsent" type="checkbox" />
            <span>{t.fieldNames.publishConsent}</span>
          </label>
        )}
        {/* Nouvel onglet : la saisie en cours reste dans le formulaire. */}
        <p className={styles.note}>
          {t.privacyNote}{' '}
          <a href={privacyPath(locale)} target="_blank" rel="noopener">
            {t.privacyLink}
          </a>
        </p>
        {/* Une seule alerte à la fois : erreurs de saisie (avant envoi) ou erreur d'envoi (réponse du serveur). */}
        <ErrorSummary key={attempt} title={t.errorSummary} errors={summary} />
        {status.kind === 'error' && (
          <p className={styles.error} role="alert">
            {status.message}
          </p>
        )}
        {whatsAppOnly ? (
          <>
            <button type="submit" className={styles.primary}>
              {t.sendWhatsApp}
            </button>
            <p className={styles.note}>{t.whatsAppNote}</p>
          </>
        ) : (
          <>
            <button type="submit" className={styles.primary} disabled={sending} aria-busy={sending}>
              {sending ? t.sending : t.send}
            </button>
            {WHATSAPP && (
              <>
                <button type="button" className={styles.secondary} onClick={(ev) => openWhatsApp(ev.currentTarget.form!)} disabled={sending}>
                  {t.sendWhatsApp}
                </button>
                <p className={styles.note}>{t.whatsAppNote}</p>
              </>
            )}
          </>
        )}
        <button type="button" className={styles.textButton} onClick={onClose} disabled={sending}>
          {t.cancel}
        </button>
      </form>
    </section>
  );
}
