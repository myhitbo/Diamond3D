/**
 * Conditions générales de vente (`/fr/cgv`, `/en/terms`, `/he/terms`). Règles de rédaction : `types.ts`.
 *
 * Demandées le 5/12/2026 (remarque d'Alex : « lister les conditions dans la FAQ ne semble pas suffisant »), placées au-dessus
 * des questions fréquentes. Validité du devis et garantie : réponses de l'atelier du 29/11, ajoutées le 5/12 à la demande du
 * propriétaire. BROUILLON : n'y figure que ce que l'atelier a déjà dit et que publient la FAQ
 * (`src/content/faq.ts`) et le configurateur (délai, paiement, livraison, mise à taille, poids du métal ± 5 %). Tout le reste
 * (annulation, risque du transport, droit applicable) est une information `{…}` de
 * `src/config/business.ts` ; annulation, risque du transport et droit applicable rédigés le 6/12 à la demande du propriétaire
 * (`docs/juridique/DOSSIER_AVOCAT_IL.md`, questions 40, 44, 47 et section « conditions de vente »).
 */
import type { Locale } from '@/lib/configurator/schema';
import type { LegalPage } from './types';

/** Date de mise à jour des conditions, AAAA-MM-JJ : à changer à chaque modification. */
export const TERMS_UPDATED = '2026-12-06';

export const TERMS: Record<Locale, LegalPage> = {
  fr: {
    title: 'Conditions générales de vente',
    lede: 'Les règles qui s’appliquent à votre commande : devis, prix, paiement, fabrication, livraison, annulation, mise à taille et garantie.',
    badge: '',
    updated: (date) => `Conditions mises à jour le ${date}.`,
    sections: [
      {
        id: 'vendeur',
        title: 'Le vendeur',
        paragraphs: [
          'Les bijoux présentés sur le site JR Diamond sont vendus par {legalName}, {registrationNumber}, {address} (« l’atelier »).',
          'Pour nous joindre : {phone} (téléphone et WhatsApp).',
        ],
      },
      {
        id: 'champ',
        title: 'Champ d’application',
        paragraphs: [
          'Ces conditions s’appliquent à toute commande d’un bijou passée auprès de l’atelier à la suite d’un devis, que la demande soit faite depuis le site, par WhatsApp ou par téléphone. Le devis peut préciser des conditions propres à votre bijou ; il prévaut alors sur ces conditions générales.',
        ],
      },
      {
        id: 'bijoux',
        title: 'Les bijoux',
        list: [
          'Chaque bijou est fabriqué à la commande par l’atelier, selon la configuration que vous avez choisie (modèle, métal, pierres, taille).',
          'Le modèle en 3D du site est tiré du fichier de fabrication de l’atelier ; les couleurs et les reflets varient selon l’écran. Le poids du métal est indiqué à ± 5 %.',
          'L’origine de chaque diamant, naturel ou synthétique, est indiquée dans le devis. Un diamant synthétique n’est pas une imitation.',
          'Les caractéristiques qui engagent l’atelier sont celles du devis.',
        ],
      },
      {
        id: 'devis',
        title: 'Devis et commande',
        paragraphs: [
          'Le site n’affiche pas de prix : chaque prix est fixé par l’atelier dans un devis, envoyé en général sous 24 à 48 heures ouvrées après votre demande. Le devis est valable {quoteValidity} à compter de son envoi.',
          'La commande est passée quand vous acceptez le devis et réglez le prix (voir « Paiement »).',
        ],
      },
      {
        id: 'prix',
        title: 'Prix',
        paragraphs: ['Les prix sont indiqués en shekels (₪). {vatNotice} Les frais de livraison figurent dans le devis.'],
      },
      {
        id: 'paiement',
        title: 'Paiement',
        paragraphs: [
          'Une fois le devis accepté, le bijou se paie intégralement à la commande, sauf si un paiement en plusieurs fois a été convenu avec l’atelier.',
          'Moyens et modalités : {payment}.',
        ],
      },
      {
        id: 'fabrication',
        title: 'Fabrication et délai',
        paragraphs: [
          'La fabrication démarre au paiement. Délai : 14 jours ouvrés, du paiement à la bague prête à l’atelier, pour une pièce du catalogue ; la livraison s’y ajoute. Les jours ouvrés vont du dimanche au jeudi, hors fêtes juives. Une création entièrement sur mesure a son propre délai, indiqué dans le devis.',
          'Si le délai doit être dépassé, l’atelier vous prévient le jour même, avec la nouvelle date.',
        ],
      },
      {
        id: 'livraison',
        title: 'Livraison et retrait',
        paragraphs: ['Livraison : {delivery}.', 'Transport et risque de perte : {transportRisk}.'],
      },
      {
        id: 'annulation',
        title: 'Annulation et retour',
        paragraphs: [
          '{cancellation}.',
          'Vous pouvez annuler la commande sans aucuns frais si le bijou présente un défaut, s’il ne correspond pas au devis accepté, s’il n’est pas livré à la date convenue ou en cas de tout autre manquement de l’atelier. L’atelier vous rembourse alors dans les 14 jours suivant votre demande et reprend le bijou là où il vous a été remis.',
          'Pour une personne âgée (ezrah vatik), une personne en situation de handicap ou un nouvel immigrant, les délais prévus par la loi sont portés à quatre mois (article 14C1), dans les mêmes limites.',
          'Pour annuler : par téléphone ou WhatsApp au {phone}, ou par courrier recommandé à {address}, en indiquant votre nom et votre numéro d’identité.',
        ],
      },
      {
        id: 'taille',
        title: 'Mise à taille',
        paragraphs: [
          'La première mise à taille est offerte pendant la première année. Après un an, un rétrécissement coûte environ 100 ₪ ; un agrandissement, qui demande d’ajouter du métal, est chiffré sur devis.',
          'Certaines bagues, comme les alliances serties tout autour, se modifient difficilement : l’atelier vous le signale au moment de la commande.',
        ],
      },
      {
        id: 'garantie',
        title: 'Garantie',
        paragraphs: ['Garantie : {warranty}.', 'Cette garantie s’ajoute aux droits que vous donne la loi.'],
      },
      {
        id: 'reclamations',
        title: 'Questions et réclamations',
        paragraphs: ['Pour toute question ou réclamation sur une commande, contactez l’atelier : {phone} (téléphone et WhatsApp), ou par courrier à {address}.'],
      },
      {
        id: 'donnees',
        title: 'Données personnelles',
        paragraphs: ['L’usage de vos données est décrit dans notre politique de confidentialité, accessible en bas de chaque page.'],
      },
      {
        id: 'droit',
        title: 'Droit applicable et litiges',
        paragraphs: ['{governingLaw}.'],
      },
    ],
    linksTitle: 'Textes de référence',
    links: [{ label: 'Loi israélienne sur la protection du consommateur, 1981 (en hébreu)', url: 'https://he.wikisource.org/wiki/חוק_הגנת_הצרכן' }],
  },
  en: {
    title: 'Terms of sale',
    lede: 'The rules that apply to your order: quote, price, payment, production, delivery, cancellation, resizing and warranty.',
    badge: '',
    updated: (date) => `Terms updated on ${date}.`,
    sections: [
      {
        id: 'vendeur',
        title: 'The seller',
        paragraphs: [
          'The jewellery shown on the JR Diamond website is sold by {legalName}, {registrationNumber}, {address} (“the workshop”).',
          'To reach us: {phone} (phone and WhatsApp).',
        ],
      },
      {
        id: 'champ',
        title: 'Scope',
        paragraphs: [
          'These terms apply to every order for a piece placed with the workshop following a quote, whether the request is made on the website, by WhatsApp or by phone. The quote may set out terms specific to your piece; it then prevails over these general terms.',
        ],
      },
      {
        id: 'bijoux',
        title: 'The jewellery',
        list: [
          'Every piece is made to order by the workshop, to the configuration you chose (model, metal, stones, size).',
          'The 3D model on the website comes from the workshop’s production file; colours and reflections vary from screen to screen. The metal weight is given to within ± 5%.',
          'The origin of each diamond, natural or lab-grown, is stated in the quote. A lab-grown diamond is not an imitation.',
          'The characteristics the workshop commits to are those in the quote.',
        ],
      },
      {
        id: 'devis',
        title: 'Quote and order',
        paragraphs: [
          'The website shows no prices: each price is set by the workshop in a quote, usually sent within 24 to 48 business hours of your request. The quote is valid for {quoteValidity} from when it is sent.',
          'The order is placed when you accept the quote and pay the price (see “Payment”).',
        ],
      },
      {
        id: 'prix',
        title: 'Price',
        paragraphs: ['Prices are in shekels (₪). {vatNotice} The delivery fee is shown in the quote.'],
      },
      {
        id: 'paiement',
        title: 'Payment',
        paragraphs: [
          'Once you accept the quote, the piece is paid in full when you order, unless payment in instalments has been agreed with the workshop.',
          'Methods and terms: {payment}.',
        ],
      },
      {
        id: 'fabrication',
        title: 'Production and lead time',
        paragraphs: [
          'Production starts on payment. Lead time: 14 business days, from payment to the ring being ready at the workshop, for a piece from the catalogue; delivery comes on top. Business days run from Sunday to Thursday, excluding Jewish holidays. A fully bespoke design has its own lead time, given in the quote.',
          'If the lead time has to slip, the workshop tells you the same day, with the new date.',
        ],
      },
      {
        id: 'livraison',
        title: 'Delivery and collection',
        paragraphs: ['Delivery: {delivery}.', 'Transport and risk of loss: {transportRisk}.'],
      },
      {
        id: 'annulation',
        title: 'Cancellation and returns',
        paragraphs: [
          '{cancellation}.',
          'You may cancel the order free of charge if the piece is defective, does not match the accepted quote, is not delivered by the agreed date, or in case of any other breach by the workshop. The workshop then refunds you within 14 days of your request and collects the piece where it was handed to you.',
          'For senior citizens, people with disabilities and new immigrants, the periods set by law are extended to four months (section 14C1), within the same limits.',
          'To cancel: by phone or WhatsApp on {phone}, or by registered post to {address}, stating your name and ID number.',
        ],
      },
      {
        id: 'taille',
        title: 'Resizing',
        paragraphs: [
          'The first resizing is free during the first year. After one year, making a ring smaller costs about ₪100; making it larger needs added metal and is quoted separately.',
          'Some rings, such as full eternity bands, are hard to resize: the workshop tells you when you order.',
        ],
      },
      {
        id: 'garantie',
        title: 'Warranty',
        paragraphs: ['Warranty: {warranty}.', 'This warranty is in addition to your statutory rights.'],
      },
      {
        id: 'reclamations',
        title: 'Questions and complaints',
        paragraphs: ['For any question or complaint about an order, contact the workshop: {phone} (phone and WhatsApp), or by post at {address}.'],
      },
      {
        id: 'donnees',
        title: 'Personal data',
        paragraphs: ['How we use your data is described in our privacy policy, linked at the bottom of every page.'],
      },
      {
        id: 'droit',
        title: 'Governing law and disputes',
        paragraphs: ['{governingLaw}.'],
      },
    ],
    linksTitle: 'Reference texts',
    links: [{ label: 'Israeli Consumer Protection Law, 1981 (in Hebrew)', url: 'https://he.wikisource.org/wiki/חוק_הגנת_הצרכן' }],
  },
  he: {
    title: 'תנאי מכירה',
    lede: 'הכללים החלים על ההזמנה שלכם: הצעת מחיר, מחיר, תשלום, ייצור, משלוח, ביטול, התאמת מידה ואחריות.',
    badge: '',
    updated: (date) => `התנאים עודכנו ב־${date}.`,
    sections: [
      {
        id: 'vendeur',
        title: 'המוכר',
        paragraphs: ['התכשיטים המוצגים באתר JR Diamond נמכרים על ידי {legalName}, {registrationNumber}, {address} („הסדנה”).', 'ליצירת קשר: {phone} (טלפון ו־WhatsApp).'],
      },
      {
        id: 'champ',
        title: 'תחולה',
        paragraphs: [
          'תנאים אלה חלים על כל הזמנת תכשיט מהסדנה בעקבות הצעת מחיר, בין שהפנייה נעשתה באתר, ב־WhatsApp או בטלפון. הצעת המחיר יכולה לקבוע תנאים מיוחדים לתכשיט שלכם; במקרה כזה היא גוברת על תנאים כלליים אלה.',
        ],
      },
      {
        id: 'bijoux',
        title: 'התכשיטים',
        list: [
          'כל תכשיט מיוצר בהזמנה על ידי הסדנה, לפי התצורה שבחרתם (דגם, מתכת, אבנים, מידה).',
          'הדגם התלת־ממדי באתר לקוח מקובץ הייצור של הסדנה; הצבעים וההשתקפויות משתנים ממסך למסך. משקל המתכת מצוין בסטייה של ± 5%.',
          'מקור כל יהלום, טבעי או מעבדה, מצוין בהצעת המחיר. יהלום מעבדה אינו חיקוי.',
          'המאפיינים שהסדנה מתחייבת אליהם הם אלה שבהצעת המחיר.',
        ],
      },
      {
        id: 'devis',
        title: 'הצעת מחיר והזמנה',
        paragraphs: [
          'האתר אינו מציג מחירים: כל מחיר נקבע על ידי הסדנה בהצעת מחיר, שנשלחת בדרך כלל תוך 24 עד 48 שעות עבודה מהפנייה. הצעת המחיר תקפה {quoteValidity} ממועד שליחתה.',
          'ההזמנה נעשית כשאתם מאשרים את הצעת המחיר ומשלמים את המחיר (ראו „תשלום”).',
        ],
      },
      {
        id: 'prix',
        title: 'מחיר',
        paragraphs: ['המחירים בשקלים (₪). {vatNotice} עלות המשלוח מופיעה בהצעת המחיר.'],
      },
      {
        id: 'paiement',
        title: 'תשלום',
        paragraphs: ['לאחר אישור הצעת המחיר, התכשיט משולם במלואו בעת ההזמנה, אלא אם סוכם עם הסדנה על תשלום בכמה תשלומים.', 'אמצעים ותנאים: {payment}.'],
      },
      {
        id: 'fabrication',
        title: 'ייצור וזמן אספקה',
        paragraphs: [
          'הייצור מתחיל עם התשלום. זמן אספקה: 14 ימי עבודה, מהתשלום ועד שהטבעת מוכנה בסדנה, לתכשיט מהקטלוג; המשלוח מתווסף לכך. ימי העבודה הם ראשון עד חמישי, לא כולל חגים. לעיצוב אישי לגמרי יש זמן אספקה משלו, שמצוין בהצעת המחיר.',
          'אם זמן האספקה צריך להתארך, הסדנה תודיע לכם באותו יום, עם המועד החדש.',
        ],
      },
      {
        id: 'livraison',
        title: 'משלוח ואיסוף',
        paragraphs: ['משלוח: {delivery}.', 'הובלה וסיכון אובדן: {transportRisk}.'],
      },
      {
        id: 'annulation',
        title: 'ביטול והחזרה',
        paragraphs: [
          '{cancellation}.',
          'ניתן לבטל את ההזמנה ללא דמי ביטול אם בתכשיט יש פגם, אם הוא אינו תואם את הצעת המחיר שאושרה, אם לא סופק במועד שנקבע, או בשל כל הפרה אחרת מצד הסדנה. במקרה זה הסדנה תשיב לכם את הכסף בתוך 14 ימים מקבלת ההודעה ותאסוף את התכשיט מהמקום שבו נמסר לכם.',
          'לאזרח ותיק, לאדם עם מוגבלות ולעולה חדש, המועדים הקבועים בחוק מוארכים לארבעה חודשים (סעיף 14ג1), באותן מגבלות.',
          'לביטול: בטלפון או ב־WhatsApp במספר {phone}, או בדואר רשום לכתובת {address}, בציון שמכם ומספר תעודת הזהות.',
        ],
      },
      {
        id: 'taille',
        title: 'התאמת מידה',
        paragraphs: [
          'התאמת המידה הראשונה חינם במהלך השנה הראשונה. אחרי שנה, הקטנה עולה כ־100 ₪; הגדלה דורשת תוספת מתכת ומתומחרת בנפרד.',
          'יש טבעות, כמו טבעות משובצות מסביב, שקשה לשנות את מידתן: הסדנה תציין זאת בעת ההזמנה.',
        ],
      },
      {
        id: 'garantie',
        title: 'אחריות',
        paragraphs: ['אחריות: {warranty}.', 'אחריות זו נוספת על הזכויות שמעניק לכם החוק.'],
      },
      {
        id: 'reclamations',
        title: 'שאלות ותלונות',
        paragraphs: ['לכל שאלה או תלונה בנוגע להזמנה, פנו לסדנה: {phone} (טלפון ו־WhatsApp), או בדואר לכתובת {address}.'],
      },
      {
        id: 'donnees',
        title: 'מידע אישי',
        paragraphs: ['השימוש במידע שלכם מתואר במדיניות הפרטיות שלנו, שהקישור אליה נמצא בתחתית כל עמוד.'],
      },
      {
        id: 'droit',
        title: 'הדין החל ויישוב מחלוקות',
        paragraphs: ['{governingLaw}.'],
      },
    ],
    linksTitle: 'מקורות',
    links: [{ label: 'חוק הגנת הצרכן, התשמ״א–1981', url: 'https://he.wikisource.org/wiki/חוק_הגנת_הצרכן' }],
  },
};
