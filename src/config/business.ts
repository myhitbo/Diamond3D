import type { Locale } from '@/lib/configurator/schema';

/**
 * Informations sur l'entreprise affichées par les pages légales (déclaration d'accessibilité, politique de confidentialité,
 * conditions générales de vente).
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

/**
 * Plafond de chiffre d'affaires annuel de l'osek patour, en ₪ (définition de « עוסק פטור », article 1 de la loi sur la TVA),
 * revalorisé chaque 1er janvier selon l'indice des prix (article 126). 122 833 ₪ au 1/1/2026 (tableau « סכומים ושיעורים
 * במע״מ » de l'autorité fiscale, gov.il/he/pages/vat-rate-amount-new, et texte de l'article 1 sur Nevo, lus le 5/12/2026).
 * À METTRE À JOUR CHAQUE JANVIER, avec `VAT_EXEMPT_CEILING_YEAR`.
 */
export const VAT_EXEMPT_CEILING_ILS = 122_833;
export const VAT_EXEMPT_CEILING_YEAR = 2026;

const ceiling: Record<Locale, string> = {
  fr: new Intl.NumberFormat('fr-FR').format(VAT_EXEMPT_CEILING_ILS).replace(/\u202f/g, '\u00a0'),
  en: new Intl.NumberFormat('en-GB').format(VAT_EXEMPT_CEILING_ILS),
  he: new Intl.NumberFormat('he-IL').format(VAT_EXEMPT_CEILING_ILS),
};

/**
 * Mention de TVA selon le statut, dans chaque langue. Version « exempt » développée le 5/12 (remarque d'Alex : « expliquer
 * plus pourquoi il n'y a pas de TVA », « citer la loi ») ; textes vérifiés le 5/12/2026 :
 * - loi sur la TVA (חוק מס ערך מוסף, התשל״ו-1975), article 1 : « עוסק פטור – עוסק שמחזור העסקאות שלו בכל עסקיו אינו עולה
 *   על 122,833 שקלים חדשים לשנה » ; article 31 : « אלה עסקאות הפטורות ממס: […] (3) עסקאות של עוסק פטור » (sauf immeubles
 *   et certains équipements, sans objet ici) ;
 * - autorité fiscale, guide du nouveau commerçant (gov.il/he/pages/vat-to-the-new-dealer) : l'osek patour est dispensé de
 *   l'impôt, n'a pas le droit d'émettre de facture fiscale (חשבונית מס), seulement des reçus, et ne déduit pas la TVA de ses
 *   achats.
 */
export const VAT_NOTICE: Record<VatStatus, Record<Locale, string>> = {
  exempt: {
    fr: `Pourquoi il n’y a pas de TVA : l’atelier est osek patour (עוסק פטור) : il ne facture pas de TVA. C’est le statut que la loi israélienne de 1975 sur la TVA (חוק מס ערך מוסף) donne au commerçant dont le chiffre d’affaires annuel ne dépasse pas un plafond, ${ceiling.fr} ₪ en ${VAT_EXEMPT_CEILING_YEAR} (article 1 de la loi). Ses ventes sont exonérées de TVA (article 31, alinéa 3). Il n’émet donc pas de facture fiscale (חשבונית מס), seulement une facture et un reçu, et ne récupère pas non plus la TVA payée sur ses propres achats. Aucune TVA ne s’ajoute au prix du devis : c’est le prix final.`,
    en: `Why there is no VAT: the workshop is a VAT-exempt dealer (עוסק פטור): it does not charge VAT. This is the status Israel’s Value Added Tax Law of 1975 (חוק מס ערך מוסף) gives a trader whose annual turnover does not exceed a ceiling, ₪${ceiling.en} in ${VAT_EXEMPT_CEILING_YEAR} (section 1 of the Law). Its sales are exempt from VAT (section 31(3)). It therefore issues no tax invoice (חשבונית מס), only an invoice and a receipt, and it cannot reclaim the VAT it pays on its own purchases either. No VAT is added to the quoted price: it is the final price.`,
    he: `למה אין מע״מ: הסדנה היא עוסק פטור, ואינה גובה מע״מ. זה המעמד שחוק מס ערך מוסף, התשל״ו–1975, נותן לעוסק שמחזור העסקאות השנתי שלו אינו עולה על תקרה, ${ceiling.he} ₪ בשנת ${VAT_EXEMPT_CEILING_YEAR} (סעיף 1 לחוק). העסקאות שלו פטורות ממס (סעיף 31, פסקה 3). לכן הוא אינו מוציא חשבונית מס, אלא חשבונית עסקה וקבלה בלבד, וגם אינו מקזז את המע״מ ששילם על רכישותיו. לא מתווסף מע״מ למחיר שבהצעת המחיר: זהו המחיר הסופי.`,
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
  | 'cancellation'
  | 'transportRisk'
  | 'governingLaw';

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
    fr: 'en Israël, par coursier (frais selon la ville, en général 150 à 200 ₪, fixés dans le devis), ou retrait à l’atelier, sur rendez-vous, dans le quartier de la Bourse du diamant de Ramat Gan',
    en: 'in Israel, by courier (fee depending on the city, usually ₪150 to ₪200, set in the quote), or collection from the workshop, by appointment, in the Diamond Exchange district of Ramat Gan',
    he: 'בישראל, בשליח (העלות לפי העיר, בדרך כלל 150 עד 200 ₪, נקבעת בהצעת המחיר), או איסוף מהסדנה, בתיאום מראש, במתחם הבורסה ברמת גן',
  },
  /** Mention de TVA : découle de `vatStatus`, ne pas la saisir ici. */
  vatNotice: VAT_NOTICE[vatStatus],
  /** Durée de validité d'un devis : 7 jours (atelier, 29/11, question 97 ; reportée dans les CGV à la demande du propriétaire, 5/12). */
  quoteValidity: { fr: '7 jours', en: '7 days', he: '7 ימים' },
  /**
   * Garantie (atelier, 29/11, question 99 de `docs/QUESTIONS_ATELIER.md` : un an, fabrication et sertissage, réparation gratuite ;
   * exclus : choc, mauvais usage, intervention d'un autre bijoutier ; contrôle des griffes gratuit chaque année, question 100).
   * La formule de l'atelier, « dans la mesure du normal », est écrite « dans la limite d'un usage normal » : à faire valider par
   * l'avocat. Point de départ de l'année non précisé par l'atelier. Reportée dans les CGV à la demande du propriétaire (5/12).
   */
  warranty: {
    fr: 'un an sur la fabrication et le sertissage (pierre qui tombe, griffe qui casse, défaut de fonte), réparation gratuite, dans la limite d’un usage normal ; sont exclus les chocs, le mauvais usage et l’intervention d’un autre bijoutier. Le contrôle des griffes est gratuit chaque année',
    en: 'one year on workmanship and setting (a stone coming loose, a broken prong, a casting defect), repaired free of charge, within the limits of normal wear; impacts, misuse and work by another jeweller are excluded. A prong check is free every year',
    he: 'שנה אחת על הייצור והשיבוץ (אבן שנופלת, ציפורן שנשברת, פגם ביציקה), תיקון ללא תשלום, במסגרת שימוש רגיל; לא כלולים מכות, שימוש לא נכון ועבודה של צורף אחר. בדיקת הציפורניים ללא תשלום מדי שנה',
  },
  /** Droit d'annulation : bijou fabriqué sur mesure, exception de l'article 14ג(ד) (rédigé le 6/12 à la demande du propriétaire). */
  cancellation: {
    fr: 'chaque bijou est fabriqué spécialement pour vous, d’après la configuration que vous avez choisie (modèle, métal, pierres, taille). Pour ce type de bien, la loi israélienne sur la protection du consommateur exclut le droit d’annuler une vente à distance sans motif (article 14C(d) de la loi de 1981) : une commande payée n’est ni reprise ni échangée, sauf dans les cas ci-dessous',
    en: 'each piece is made especially for you, from the configuration you chose (design, metal, stones, size). For such goods, the Israeli Consumer Protection Law excludes the right to cancel a distance sale without cause (section 14C(d) of the 1981 Law): a paid order is neither taken back nor exchanged, except in the cases below',
    he: 'כל תכשיט מיוצר במיוחד עבורכם, לפי התצורה שבחרתם (דגם, מתכת, אבנים, מידה). לגבי טובין כאלה, חוק הגנת הצרכן, התשמ״א-1981, אינו מקנה זכות לבטל עסקת מכר מרחוק ללא סיבה (סעיף 14ג(ד) לחוק): הזמנה ששולמה אינה מוחזרת ואינה מוחלפת, למעט במקרים המפורטים להלן',
  },
  /**
   * Qui porte le risque de perte ou de vol pendant le transport vers le client, et l'assurance (conditions de vente, 5/12).
   * Atelier (16/11) : envoi organisé par le client, assurance à sa charge ; envoi international organisé par l'atelier, assuré
   * par lui. Pour le coursier en Israël, rien n'a été dit : question 47 de `docs/juridique/DOSSIER_AVOCAT_IL.md`.
   */
  transportRisk: {
    fr: 'quand l’atelier organise la livraison, il porte le risque de perte, de vol ou de dommage jusqu’à la remise du bijou, contre signature, à vous ou à la personne que vous avez désignée. Si vous organisez vous-même le transport, le risque vous est transféré dès la remise du bijou à votre transporteur, et l’assurance de cet envoi est à votre charge',
    en: 'when the workshop arranges delivery, it bears the risk of loss, theft or damage until the piece is handed, against signature, to you or to the person you designated. If you arrange transport yourself, the risk passes to you as soon as the piece is handed to your carrier, and insuring that shipment is your responsibility',
    he: 'כאשר הסדנה מארגנת את המשלוח, היא נושאת בסיכון של אובדן, גניבה או נזק עד למסירת התכשיט, כנגד חתימה, לידיכם או לידי מי שמיניתם. אם אתם מארגנים את ההובלה בעצמכם, הסיכון עובר אליכם עם מסירת התכשיט למוביל שלכם, וביטוח המשלוח חל עליכם',
  },
  /** Droit applicable, tribunal compétent et langue qui fait foi (rédigés le 6/12 à la demande du propriétaire). */
  governingLaw: {
    fr: 'ces conditions sont soumises au droit israélien. En cas de désaccord, l’atelier et le client cherchent d’abord une solution amiable ; à défaut, le litige est porté devant le tribunal israélien compétent selon la loi, y compris le tribunal des petites créances. Ces conditions sont publiées en hébreu, en français et en anglais ; en cas de différence entre les versions, la version hébraïque fait foi',
    en: 'these terms are governed by Israeli law. In case of disagreement, the workshop and the customer first seek an amicable solution; failing that, the dispute is brought before the Israeli court that has jurisdiction under the law, including the small claims court. These terms are published in Hebrew, French and English; if the versions differ, the Hebrew version prevails',
    he: 'תנאים אלה כפופים לדין הישראלי. במקרה של מחלוקת, הסדנה והלקוח ינסו תחילה להגיע לפתרון בהסכמה; אם לא, המחלוקת תובא בפני בית המשפט המוסמך בישראל על פי דין, לרבות בית המשפט לתביעות קטנות. תנאים אלה מתפרסמים בעברית, בצרפתית ובאנגלית; במקרה של סתירה בין הנוסחים, הנוסח העברי קובע',
  },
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
  transportRisk: {
    fr: 'qui porte le risque de perte pendant le transport, et l’assurance, à fixer avec l’avocat',
    en: 'who bears the risk of loss in transit, and insurance, to be set with the lawyer',
    he: 'מי נושא בסיכון אובדן במהלך ההובלה, והביטוח, ייקבע עם עורך הדין',
  },
  governingLaw: {
    fr: 'droit applicable, tribunal compétent et version linguistique qui fait foi, à fixer par l’avocat',
    en: 'governing law, competent court and which language version prevails, to be set by the lawyer',
    he: 'הדין החל, בית המשפט המוסמך ואיזה נוסח לשוני גובר, ייקבע על ידי עורך הדין',
  },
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
