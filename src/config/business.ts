import type { Locale } from '@/lib/configurator/schema';

/**
 * Informations sur l'entreprise affichées par les pages légales (déclaration d'accessibilité, politique de confidentialité).
 *
 * À REMPLIR AVANT LA VENTE (voir TODO.md et les questions 67 à 79 de `docs/QUESTIONS_ATELIER.md`). Remplis le 16/11 d'après
 * l'atelier : nom, numéro, téléphone, paiement, livraison ; le 1/12 : titulaire, adresse, contact d'accessibilité, accès au
 * local ; restent notamment l'e-mail et l'annulation. Tant qu'une valeur vaut
 * `null`, les pages affichent à sa place une marque visible : « [à compléter : …] », « [to be completed: …] », « [להשלמה: …] ».
 * Un seul endroit à remplir : les textes des pages (`src/content/legal/`) appellent ces valeurs par leur nom (`{legalName}`).
 *
 * Valeur : une chaîne (nom, numéro, téléphone, adresse e-mail : la même dans les trois langues) ou un texte par langue
 * (`{ fr, en, he }`) quand elle se traduit (adresse, accès au local, durée de conservation…). Les textes juridiques
 * (annulation, base du transfert hors d'Israël) sont à rédiger ou à valider par l'avocat.
 */
export type BusinessValue = string | Record<Locale, string> | null;

/**
 * Statut au regard de la TVA israélienne : le SEUL réglage à changer au passage en société.
 * - `exempt` : osek patour (עוסק פטור), qui ne facture pas de TVA (situation de l'atelier au 16/11/2026) ;
 * - `registered` : société ou osek mourché, prix TVA comprise.
 * Il décide de la mention de TVA de la FAQ (`prix`) et des pages légales (`{vatNotice}`). Au passage en société,
 * changer aussi `legalName` et `registrationNumber` (ח.פ.), et rouvrir le compte du prestataire de paiement au nom
 * de la société (voir TODO.md).
 */
export type VatStatus = 'exempt' | 'registered';
export const vatStatus: VatStatus = 'exempt';

/** TVA israélienne depuis le 1/1/2025 (18 %). */
export const VAT_RATE_PERCENT = 18;

/** Mention de TVA selon le statut, dans chaque langue. */
export const VAT_NOTICE: Record<VatStatus, Record<Locale, string>> = {
  exempt: {
    fr: 'L’atelier est osek patour (עוסק פטור) : il ne facture pas de TVA, aucune TVA ne s’ajoute au prix du devis.',
    en: 'The workshop is a VAT-exempt dealer (עוסק פטור): it does not charge VAT, and no VAT is added to the quoted price.',
    he: 'הסדנה היא עוסק פטור: היא אינה גובה מע״מ, ולא מתווסף מע״מ למחיר שבהצעת המחיר.',
  },
  registered: {
    fr: `Le prix du devis comprend la TVA (${VAT_RATE_PERCENT} %).`,
    en: `The quoted price includes VAT (${VAT_RATE_PERCENT}%).`,
    he: `המחיר שבהצעת המחיר כולל מע״מ (${VAT_RATE_PERCENT}%).`,
  },
};

export type BusinessField =
  | 'legalName'
  | 'registrationNumber'
  | 'address'
  | 'phone'
  | 'email'
  | 'accessibilityContactName'
  | 'accessibilityContactPhone'
  | 'accessibilityContactEmail'
  | 'premisesAccess'
  | 'emailProvider'
  | 'transferBasis'
  | 'retention'
  | 'hostLogRetention'
  | 'payment'
  | 'delivery'
  | 'vatNotice'
  | 'quoteValidity'
  | 'warranty'
  | 'cancellation';

export const BUSINESS: Record<BusinessField, BusinessValue> = {
  /**
   * Nom légal de l'exploitant du site : le titulaire de l'osek patour, « כהן יונתן » (réponse de l'atelier transmise le
   * 1/12, `docs/atelier/2026-12-01_reponses.md`). « Diamdor », nom donné le 16/11 (WhatsApp, 10 h 37), est tenu ici pour
   * son nom commercial [I] : à faire confirmer par l'avocat avec les autres mentions (questions 40 et 46 du dossier).
   */
  legalName: {
    fr: 'Yonathan Cohen (nom commercial : Diamdor)',
    en: 'Yonathan Cohen (trading as Diamdor)',
    he: 'יונתן כהן (שם מסחרי: Diamdor)',
  },
  /**
   * Numéro d'osek patour (עוסק פטור), donné le 16/11 (WhatsApp, 10 h 37). Yonathan l'a écrit « חפ », mais ce n'est pas un
   * ח.פ. (numéro de société) : un osek patour n'en a pas, son numéro est en principe celui de sa carte d'identité [I].
   * Au passage en société : numéro ח.פ. de la société (voir `vatStatus`). Publication du numéro : question 40 de
   * `docs/juridique/DOSSIER_AVOCAT_IL.md`.
   */
  registrationNumber: {
    fr: 'Osek patour (עוסק פטור) n° 345837116',
    en: 'Exempt dealer (עוסק פטור) No. 345837116',
    he: 'עוסק פטור מס׳ 345837116',
  },
  /**
   * Adresse donnée par l'atelier (transmise le 1/12) : « הרקון 11 רמת גן ». La rue HaRakon existe à Ramat Gan (vérifié le
   * 1/12 : Waze et une page de lieu la nomment « Harakon street »). Ni immeuble ni bureau n'ont été précisés.
   */
  address: {
    fr: '11, rue HaRakon, Ramat Gan, Israël',
    en: '11 HaRakon Street, Ramat Gan, Israel',
    he: 'הרקון 11, רמת גן',
  },
  /** Téléphone et WhatsApp de l'atelier (16/11), format international. */
  phone: '+972 55-255-0455',
  /** Adresse e-mail publique : questions, demandes d'accès et de rectification des données. */
  email: null,
  /**
   * Personne qui reçoit les signalements d'accessibilité (nommément) et ses coordonnées. Atelier (transmis le 1/12) :
   * « יונתן 0552550455 », « m'appeler pour accéder ». L'e-mail reste à compléter (boîte « en création »).
   */
  accessibilityContactName: { fr: 'Yonathan Cohen', en: 'Yonathan Cohen', he: 'יונתן כהן' },
  accessibilityContactPhone: '+972 55-255-0455',
  accessibilityContactEmail: null,
  /**
   * Accès au local. Atelier (transmis le 1/12) : l'appeler pour accéder. Rien n'a été dit de l'entrée, de l'ascenseur, des
   * toilettes ni du stationnement : à demander (question 71), le texte n'en dit donc rien.
   */
  premisesAccess: {
    fr: 'L’atelier reçoit sur appel : téléphonez à Yonathan au +972 55-255-0455 avant de venir, il vous indiquera comment accéder au local.',
    en: 'The workshop receives visitors by phone arrangement: call Yonathan on +972 55-255-0455 before coming, and he will tell you how to reach the premises.',
    he: 'הסדנה מקבלת מבקרים בתיאום טלפוני: התקשרו ליונתן, 055-255-0455, לפני ההגעה, והוא יסביר כיצד להגיע למקום.',
  },
  /** Fournisseur de la messagerie qui reçoit les demandes (QUOTE_TO) et envoie les e-mails (SMTP_HOST), et pays de ses serveurs. */
  emailProvider: null,
  /** Base juridique du transfert des données hors d'Israël (Vercel aux États-Unis, fournisseur d'e-mail) : à fixer par l'avocat. */
  transferBasis: null,
  /** Durée de conservation dans la messagerie de l'atelier : devis sans suite, commande, photos d'un bijou de famille. */
  retention: null,
  /**
   * Durée de conservation du journal des requêtes de Vercel, selon la formule souscrite (documentation « Runtime Logs », lue le
   * 15/11) : « 1 heure » en Hobby, « 1 jour » en Pro, « 3 jours » en Enterprise, « 30 jours » avec Observability Plus.
   * Formule du projet `jr-diamond` non vérifiée (le connecteur Vercel ne la donne pas) ; la formule Hobby est réservée à un
   * usage non commercial.
   */
  hostLogRetention: null,
  /**
   * Moyens de paiement (atelier, 16/11). Paiement en plusieurs fois (atelier, transmis le 1/12) : possible, à voir avec le
   * client ; un acompte de moitié et le solde à la réception seulement pour un client qu'il a eu au téléphone ou qui vient
   * déposer l'acompte. Le site n'en promet donc pas les modalités : « au cas par cas ».
   */
  payment: {
    fr: 'carte bancaire en ligne et Bit ; un paiement en plusieurs fois peut être convenu avec l’atelier, au cas par cas',
    en: 'bank card online and Bit; payment in instalments can be agreed with the workshop, case by case',
    he: 'כרטיס אשראי באתר ו־Bit; ניתן לסכם עם הסדנה תשלום בכמה תשלומים, בכל מקרה לגופו',
  },
  /** Livraison (atelier, 16/11) : Israël seulement ; rien sur l'étranger tant que l'atelier ne l'a pas confirmé. */
  delivery: {
    fr: 'en Israël, par coursier (frais selon la ville, en général 150 à 200 ₪, fixés dans le devis), ou retrait à l’atelier, à la Bourse du diamant de Ramat Gan',
    en: 'in Israel, by courier (fee depending on the city, usually ₪150 to ₪200, set in the quote), or collection from the workshop at the Diamond Exchange in Ramat Gan',
    he: 'בישראל, בשליח (העלות לפי העיר, בדרך כלל 150 עד 200 ₪, נקבעת בהצעת המחיר), או איסוף מהסדנה בבורסת היהלומים ברמת גן',
  },
  /** Mention de TVA : découle de `vatStatus`, ne pas la saisir ici. */
  vatNotice: VAT_NOTICE[vatStatus],
  /** Durée de validité d'un devis. */
  quoteValidity: null,
  /** Garantie : durée et couverture. */
  warranty: null,
  /** Droit d'annulation et ses exceptions (bijou fabriqué sur mesure) : rédaction de l'avocat. */
  cancellation: null,
};

/** Libellé de chaque information, affiché dans la marque « à compléter » tant qu'elle manque. */
export const BUSINESS_LABELS: Record<BusinessField, Record<Locale, string>> = {
  legalName: { fr: 'nom légal de l’entreprise', en: 'legal name of the business', he: 'שם העסק הרשמי' },
  registrationNumber: { fr: 'numéro d’osek (עוסק) ou de société (ח.פ.)', en: 'dealer (עוסק) or company (ח.פ.) number', he: 'מספר עוסק או ח.פ.' },
  address: { fr: 'adresse postale', en: 'postal address', he: 'כתובת למשלוח דואר' },
  phone: { fr: 'téléphone', en: 'phone', he: 'טלפון' },
  email: { fr: 'adresse e-mail', en: 'email address', he: 'כתובת דוא״ל' },
  accessibilityContactName: { fr: 'nom du responsable de l’accessibilité', en: 'name of the accessibility contact', he: 'שם האחראי על הנגישות' },
  accessibilityContactPhone: { fr: 'son téléphone', en: 'their phone', he: 'הטלפון שלו' },
  accessibilityContactEmail: { fr: 'son adresse e-mail', en: 'their email address', he: 'כתובת הדוא״ל שלו' },
  premisesAccess: {
    fr: 'accès au local de l’atelier (entrée et contrôle de sécurité, ascenseur, toilettes, stationnement, transports) ou absence d’accueil du public, et solution de remplacement',
    en: 'access to the workshop premises (entrance and security check, lift, toilets, parking, public transport) or no public reception, and the alternative offered',
    he: 'הגישה למשרדי הסדנה (כניסה ובדיקה ביטחונית, מעלית, שירותים, חניה, תחבורה ציבורית) או ציון שאין קבלת קהל, והחלופה המוצעת',
  },
  emailProvider: { fr: 'fournisseur de la messagerie de l’atelier et pays de ses serveurs', en: 'the workshop’s email provider and the country of its servers', he: 'ספק הדוא״ל של הסדנה והמדינה שבה נמצאים שרתיו' },
  transferBasis: { fr: 'base juridique du transfert hors d’Israël, à fixer avec l’avocat', en: 'legal basis for the transfer outside Israel, to be set with the lawyer', he: 'הבסיס המשפטי להעברה אל מחוץ לישראל, ייקבע עם עורך הדין' },
  retention: { fr: 'durée de conservation des demandes (devis sans suite, commandes, photos)', en: 'how long requests are kept (quotes not followed up, orders, photos)', he: 'משך שמירת הפניות (הצעות מחיר שלא מומשו, הזמנות, תמונות)' },
  hostLogRetention: {
    fr: 'durée de conservation du journal, selon la formule Vercel souscrite (1 heure à 30 jours)',
    en: 'how long the log is kept, depending on the Vercel plan (1 hour to 30 days)',
    he: 'משך שמירת היומן, לפי חבילת Vercel (שעה אחת עד 30 ימים)',
  },
  payment: { fr: 'moyens et modalités de paiement', en: 'payment methods and terms', he: 'אמצעי התשלום ותנאיו' },
  delivery: { fr: 'mode et délai de livraison', en: 'delivery method and time', he: 'אופן המשלוח ומועדו' },
  vatNotice: { fr: 'mention de TVA', en: 'VAT notice', he: 'ציון המע״מ' },
  quoteValidity: { fr: 'durée de validité d’un devis', en: 'how long a quote remains valid', he: 'תוקף הצעת המחיר' },
  warranty: { fr: 'garantie', en: 'warranty', he: 'אחריות' },
  cancellation: { fr: 'droit d’annulation, rédigé par l’avocat', en: 'cancellation rights, to be drafted by the lawyer', he: 'זכות הביטול, בנוסח עורך הדין' },
};

/** Marque visible d'une information manquante. */
export const TO_COMPLETE: Record<Locale, (label: string) => string> = {
  fr: (label) => `[à compléter : ${label}]`,
  en: (label) => `[to be completed: ${label}]`,
  he: (label) => `[להשלמה: ${label}]`,
};

export const isBusinessField = (name: string): name is BusinessField => Object.hasOwn(BUSINESS, name);

/** Valeur d'une information dans une langue, ou sa marque « à compléter » (`missing`). */
export function businessText(field: BusinessField, locale: Locale): { text: string; missing: boolean } {
  const value = BUSINESS[field];
  if (value === null) return { text: TO_COMPLETE[locale](BUSINESS_LABELS[field][locale]), missing: true };
  return { text: typeof value === 'string' ? value : value[locale], missing: false };
}

/** Informations encore manquantes (tests, liste de contrôle avant la vente). */
export const missingBusinessFields = (): BusinessField[] => (Object.keys(BUSINESS) as BusinessField[]).filter((f) => BUSINESS[f] === null);
