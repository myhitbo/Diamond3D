import { VAT_NOTICE, vatStatus, type VatStatus } from '@/config/business';
import type { Locale } from '@/lib/configurator/schema';

/**
 * FAQ du site.
 *
 * Chaque réponse indique sa base :
 * - `atelier` : donnée communiquée par l'atelier (date dans `basis`) ;
 * - `source`  : fait vérifié, sources affichées sous la réponse ;
 * - `toConfirm` : formulation provisoire, à valider par l'atelier (ou un juriste) avant publication.
 * Aucun montant de prix : chaque prix est fixé à la main par l'atelier dans un devis (décision du 16/11).
 */

type L = Record<Locale, string>;
export type FaqStatus = 'atelier' | 'source' | 'toConfirm';
export type FaqItem = {
  id: string;
  q: L;
  /** Paragraphes de la réponse. */
  a: Record<Locale, string[]>;
  status: FaqStatus;
  /** Origine de l'information (usage interne, non affiché). */
  basis: string;
  sources?: { label: string; url: string }[];
};
export type FaqCategory = { id: string; title: L; items: FaqItem[] };

/**
 * Réponse « Comment le prix est-il fixé ? » : la mention de TVA suit le statut de l'atelier (`vatStatus`,
 * `src/config/business.ts`) ; osek patour au 16/11, TVA comprise après le passage en société.
 */
export function prixAnswer(status: VatStatus): Record<Locale, string[]> {
  return {
    fr: [
      'Chaque prix est fixé par l’atelier pour la pièce, dans un devis. Il dépend du métal et de son poids, de la ou des pierres (nature, poids, qualité) et de la façon : le modèle 3D, la fonte, le polissage et le sertissage.',
      `Nous vendons directement depuis l’atelier, sans intermédiaire. ${VAT_NOTICE[status].fr}`,
    ],
    en: [
      'Each price is set by the workshop for the piece, in a quote. It depends on the metal and its weight, the stone or stones (type, weight, quality) and the workmanship: the 3D model, casting, polishing and setting.',
      `We sell directly from the workshop, with no middleman. ${VAT_NOTICE[status].en}`,
    ],
    he: [
      'כל מחיר נקבע על ידי הסדנה עבור התכשיט, בהצעת מחיר. הוא תלוי במתכת ובמשקלה, באבן או באבנים (סוג, משקל ואיכות) ובעבודה: הדגם התלת־ממדי, היציקה, הליטוש והשיבוץ.',
      `אנחנו מוכרים ישירות מהסדנה, בלי מתווכים. ${VAT_NOTICE[status].he}`,
    ],
  };
}

const GIA_LGD = {
  label: 'GIA, simulants, moissanite and lab-grown diamonds',
  url: 'https://4cs.gia.edu/en-us/simulants-moissanite-and-lab-grown-diamonds/',
};
const GIA_DIFF = {
  label: 'GIA, natural vs laboratory-grown',
  url: 'https://my.gia.edu/gia-news-research/difference-between-natural-laboratory-grown-diamonds',
};
const IGI_LGD = {
  label: 'IGI, Laboratory Grown Diamond Report',
  url: 'https://www.igi.org/lab-grown-diamond-report',
};
const SA_EH31 = {
  label: 'Choulhan Aroukh, Even HaEzer 31',
  url: 'https://www.sefaria.org/Shulchan_Arukh,_Even_HaEzer.31',
};
const HOTD = {
  label: 'Halakha of the Day, gold, silver and stones',
  url: 'https://halakhaoftheday.org/2012/06/18/jewish-wedding-gold-silver-and-stones/',
};
const MJL = {
  label: 'My Jewish Learning, Jewish wedding rings',
  url: 'https://www.myjewishlearning.com/article/all-about-jewish-wedding-rings/',
};
const IDE = {
  label: 'Wikipedia, Israel Diamond Exchange',
  url: 'https://en.wikipedia.org/wiki/Israel_Diamond_Exchange',
};
const KNOT = {
  label: 'The Knot, engagement ring replating',
  url: 'https://www.theknot.com/content/engagement-ring-replating',
};
const WITH_CLARITY = {
  label: 'With Clarity, ring dipping',
  url: 'https://www.withclarity.com/blogs/metal/ring-dipping',
};

export const FAQ: FaqCategory[] = [
  {
    id: 'atelier',
    title: {
      fr: 'L’atelier et la méthode',
      en: 'The workshop and how we work',
      he: 'הסדנה ושיטת העבודה',
    },
    items: [
      {
        id: 'qui',
        q: {
          fr: 'Qui fabrique les bijoux ?',
          en: 'Who makes the jewellery?',
          he: 'מי מייצר את התכשיטים?',
        },
        a: {
          fr: [
            'Notre propre atelier, installé rue HaRakon, dans le quartier de la Bourse du diamant de Ramat Gan. La Bourse abrite la plus grande salle de négoce de diamants au monde. C’est notre atelier qui fabrique le bijou que vous configurez, et c’est lui qui vous répond : vous traitez avec lui directement, sans intermédiaire.',
          ],
          en: [
            'Our own workshop, on HaRakon Street, in the Diamond Exchange district of Ramat Gan. The Exchange houses the world’s largest diamond trading floor. Our workshop makes the piece you configure and answers you itself: you deal with it directly, with no middleman.',
          ],
          he: [
            'הסדנה שלנו, ברחוב הרקון, במתחם הבורסה ברמת גן. בבורסת היהלומים נמצא אולם המסחר ביהלומים הגדול בעולם. הסדנה שלנו מייצרת את התכשיט שאתם מעצבים והיא שעונה לכם: אתם עובדים איתה ישירות, בלי מתווכים.',
          ],
        },
        status: 'source',
        basis: 'atelier (adresse) ; salle de négoce : Wikipedia ; pas de « sur place » : étapes confiées à d’autres non précisées (question 80)',
        sources: [IDE],
      },
      {
        id: '3d-fidele',
        q: {
          fr: 'Le bijou en 3D est-il fidèle à la pièce que je recevrai ?',
          en: 'Is the 3D model faithful to the piece I will receive?',
          he: 'האם התכשיט בתלת־ממד נאמן לתכשיט שאקבל?',
        },
        a: {
          fr: [
            'Oui, pour la forme : le modèle 3D est tiré du fichier de fabrication de l’atelier, celui qui sert à imprimer le modèle avant la fonte. Il n’est pas redessiné pour le web. Seuls quelques détails invisibles une fois porté sont simplifiés pour l’écran.',
            'Pour les couleurs, un écran ne rend jamais exactement l’or ni le feu d’un diamant. C’est pour cela que nous filmons votre pierre et vous envoyons des photos de votre bijou pendant sa fabrication.',
          ],
          en: [
            'Yes, for the shape: the 3D model comes from the workshop’s production file, the one used to print the model before casting. It is not redrawn for the web. Only a few details that are invisible when worn are simplified for the screen.',
            'For colour, no screen renders gold or a diamond’s fire exactly. That is why we film your stone and send you photos of your piece while it is being made.',
          ],
          he: [
            'כן, מבחינת הצורה: המודל התלת־ממדי נלקח מקובץ הייצור של הסדנה, אותו קובץ שממנו מדפיסים את הדגם לפני היציקה. הוא לא משורטט מחדש לאתר. רק כמה פרטים שאינם נראים בעת הענידה פושטו לתצוגה.',
            'מבחינת הצבעים, אף מסך לא מציג בדיוק את גוון הזהב או את הניצוץ של יהלום. לכן אנחנו מצלמים את האבן שלכם בווידאו ושולחים לכם תמונות של התכשיט בזמן הייצור.',
          ],
        },
        status: 'atelier',
        basis: 'pipeline du projet ; retouche web validée par l’atelier (3/11)',
      },
      {
        id: 'voir-pierre',
        q: {
          fr: 'Puis-je voir ma vraie pierre avant d’acheter ?',
          en: 'Can I see my actual stone before buying?',
          he: 'האם אפשר לראות את האבן האמיתית לפני הקנייה?',
        },
        a: {
          fr: [
            'Oui. L’atelier filme la pierre proposée sur un plateau tournant et vous envoie la vidéo, une photo de la table et le certificat. Vous validez la pierre, pas une photo de catalogue.',
          ],
          en: [
            'Yes. The workshop films the proposed stone on a turntable and sends you the video, a photo of the table and the certificate. You approve the stone itself, not a catalogue photo.',
          ],
          he: ['כן. הסדנה מצלמת את האבן המוצעת על משטח מסתובב ושולחת לכם את הסרטון, תמונה של פני האבן ואת התעודה. אתם מאשרים את האבן עצמה, לא תמונה מקטלוג.'],
        },
        status: 'toConfirm',
        basis: 'accord du propriétaire, 4/11 ; procédure docs/PROCEDURE_PHOTO_ATELIER.md envoyée à l’atelier, mise en pratique non confirmée (question 84)',
      },
      {
        id: 'suivi',
        q: {
          fr: 'Puis-je suivre la fabrication ?',
          en: 'Can I follow the making of my piece?',
          he: 'האם אפשר לעקוב אחרי הייצור?',
        },
        a: {
          fr: [
            'C’est prévu : nous voulons vous envoyer des photos des étapes (modèle imprimé, fonte, polissage, sertissage, gravure, pièce finie) et de courtes vidéos des moments clés, comme la coulée du métal et le sertissage. Les modalités ne sont pas encore fixées : si vous y tenez, dites-le dans votre demande de devis.',
            'Rien n’est publié sans votre accord.',
          ],
          en: [
            'It is planned: we want to send you photos of the stages (printed model, casting, polishing, setting, engraving, finished piece) and short videos of the key moments, such as pouring the metal and setting the stones. The details are not settled yet: if it matters to you, say so in your quote request.',
            'Nothing is published without your consent.',
          ],
          he: [
            'זה מתוכנן: אנחנו רוצים לשלוח לכם תמונות של שלבי הייצור (דגם מודפס, יציקה, ליטוש, שיבוץ, חריטה, תכשיט מוגמר) וסרטונים קצרים של הרגעים החשובים, כמו יציקת המתכת והשיבוץ. הפרטים עדיין לא נקבעו: אם זה חשוב לכם, ציינו זאת בבקשת הצעת המחיר.',
            'שום דבר לא יפורסם בלי הסכמתכם.',
          ],
        },
        status: 'toConfirm',
        basis: 'accord du propriétaire, 4/11 (photos et vidéos) ; modalités non fixées, comme le dit l’accueil (question 82)',
      },
      {
        id: 'delai',
        q: {
          fr: 'Quel est le délai de fabrication ?',
          en: 'How long does it take?',
          he: 'כמה זמן לוקח הייצור?',
        },
        a: {
          fr: [
            '14 jours ouvrés, du paiement à la bague prête à l’atelier, pour une pièce de notre catalogue ; la livraison s’y ajoute. Les jours ouvrés vont du dimanche au jeudi, hors fêtes juives. Si le délai doit glisser, l’atelier vous prévient le jour même, avec la nouvelle date. Une création entièrement sur mesure demande un délai propre, indiqué dans le devis.',
          ],
          en: ['14 business days, from payment to the ring being ready at the workshop, for a piece from our catalogue; delivery comes on top. Business days run from Sunday to Thursday, excluding Jewish holidays. If the lead time has to slip, the workshop tells you the same day, with the new date. A fully bespoke design has its own timeline, given in the quote.'],
          he: ['14 ימי עבודה, מהתשלום ועד שהטבעת מוכנה בסדנה, לתכשיט מהקטלוג שלנו; המשלוח מתווסף לכך. ימי העבודה הם ראשון עד חמישי, לא כולל חגים. אם זמן האספקה צריך להתארך, הסדנה תודיע לכם באותו יום, עם המועד החדש. לעיצוב אישי לגמרי יש לוח זמנים משלו, שמצוין בהצעת המחיר.'],
        },
        status: 'atelier',
        basis: 'atelier, 3/11 (14 jours ouvrés, sans express) ; point de départ, jours ouvrés et prévenance : atelier 29/11 (questions 92, 93, 95) ; sur mesure : déduit',
      },
    ],
  },
  {
    id: 'diamants',
    title: {
      fr: 'Diamants et pierres',
      en: 'Diamonds and gemstones',
      he: 'יהלומים ואבנים',
    },
    items: [
      {
        id: 'synthetique-imitation',
        q: {
          fr: 'Un diamant synthétique est-il une imitation ?',
          en: 'Is a lab-grown diamond an imitation?',
          he: 'האם יהלום מעבדה הוא חיקוי?',
        },
        a: {
          fr: [
            'Non. Il est fait de carbone cristallisé, exactement comme un diamant naturel : même composition, même dureté, même éclat. La seule différence est son origine : il a été créé en laboratoire en quelques semaines, au lieu de se former sous terre en des millions d’années.',
            'À l’œil nu, et même à la loupe, personne ne peut les distinguer. Seul un laboratoire équipé le peut.',
            'Nous employons le mot « synthétique », celui qu’impose la loi française ; elle interdit aussi de le dire « vrai » ou « véritable ». Une imitation, comme le verre ou l’oxyde de zirconium, n’est pas du diamant.',
          ],
          en: [
            'No. It is crystallised carbon, exactly like a natural diamond: same composition, same hardness, same sparkle. The only difference is its origin: it was grown in a laboratory in a few weeks rather than formed underground over millions of years.',
            'With the naked eye, or even a loupe, no one can tell them apart. Only an equipped laboratory can.',
            'An imitation, such as glass or cubic zirconia, is not diamond at all.',
          ],
          he: [
            'לא. הוא עשוי מפחמן מגובש, בדיוק כמו יהלום טבעי: אותו הרכב, אותה קשיות, אותו ברק. ההבדל היחיד הוא המקור: הוא נוצר במעבדה בתוך כמה שבועות, במקום להיווצר באדמה במשך מיליוני שנים.',
            'בעין, ואפילו בזכוכית מגדלת, אי אפשר להבחין ביניהם. רק מעבדה מאובזרת יכולה.',
            'חיקוי, כמו זכוכית או זירקון מעובד (קוביק זירקוניה), אינו יהלום כלל.',
          ],
        },
        status: 'source',
        basis: 'GIA ; décret français 2002-65, article 4 (terme « synthétique » ; « vrai », « véritable » interdits)',
        sources: [GIA_LGD, GIA_DIFF],
      },
      {
        id: 'naturel-ou-synthetique',
        q: {
          fr: 'Naturel ou synthétique : comment choisir ?',
          en: 'Natural or lab-grown: how do I choose?',
          he: 'טבעי או מעבדה: איך לבחור?',
        },
        a: {
          fr: [
            'Le synthétique permet une pierre bien plus grosse pour le même budget. Le naturel est rare, et c’est ce qui fait son prix.',
            'Soyons honnêtes sur la revente : un diamant naturel se revend mieux. Un synthétique se revend peu, car on peut en produire sans limite et son prix baisse. Achetez un synthétique pour le porter, pas comme placement.',
            'Dans le configurateur, les deux s’affichent à l’identique à l’écran. Seuls le certificat et le prix changent.',
          ],
          en: [
            'Lab-grown gives you a much larger stone for the same budget. Natural is rare, and that is what you pay for.',
            'To be honest about resale: a natural diamond resells better. A lab-grown one resells for little, because supply is unlimited and prices keep falling. Buy lab-grown to wear it, not as an investment.',
            'In the configurator, both look identical on screen. Only the certificate and the price change.',
          ],
          he: [
            'יהלום מעבדה מאפשר אבן גדולה בהרבה באותו תקציב. היהלום הטבעי נדיר, ועל זה משלמים.',
            'בכנות לגבי מכירה חוזרת: יהלום טבעי נמכר מחדש טוב יותר. יהלום מעבדה נמכר מחדש בסכום נמוך, כי אפשר לייצר אותו ללא הגבלה ומחירו יורד. קנו יהלום מעבדה כדי לענוד אותו, לא כהשקעה.',
            'במעצב התכשיטים שניהם נראים זהים על המסך. רק התעודה והמחיר משתנים.',
          ],
        },
        status: 'source',
        basis: 'revente : sources commerciales concordantes sur le sens, pas sur les chiffres (aucun chiffre donné)',
        sources: [GIA_DIFF],
      },
      {
        id: 'certificat',
        q: {
          fr: 'Ma pierre aura-t-elle un certificat ?',
          en: 'Will my stone come with a certificate?',
          he: 'האם לאבן שלי תהיה תעודה?',
        },
        a: {
          fr: [
            'Oui, à partir de 0,50 carat : GIA pour les diamants naturels, IGI pour les diamants synthétiques. Ce sont deux laboratoires indépendants reconnus dans le monde entier.',
            'Sous 0,50 carat, il n’y a pas de certificat systématique : la couleur et la pureté de la pierre sont définies avec vous dans le devis.',
            'Le numéro du certificat est en général gravé au laser sur la tranche de la pierre, lisible à la loupe. Vous pouvez le vérifier sur le site du laboratoire.',
          ],
          en: [
            'Yes, from 0.50 carat: GIA for natural diamonds, IGI for lab-grown diamonds. Both are independent laboratories recognised worldwide.',
            'Below 0.50 carat, a certificate is not automatic: the colour and clarity of the stone are agreed with you in the quote.',
            'The report number is usually laser-inscribed on the girdle of the stone, readable with a loupe. You can check it on the laboratory’s website.',
          ],
          he: [
            'כן, החל מ־0.50 קראט: GIA ליהלומים טבעיים, IGI ליהלומי מעבדה. שתיהן מעבדות עצמאיות המוכרות בכל העולם.',
            'מתחת ל־0.50 קראט אין תעודה באופן קבוע: הצבע והניקיון של האבן נקבעים איתכם בהצעת המחיר.',
            'מספר התעודה בדרך כלל חרוט בלייזר על שפת האבן וניתן לקריאה בזכוכית מגדלת. אפשר לאמת אותו באתר המעבדה.',
          ],
        },
        status: 'source',
        basis: 'atelier, 3/11 (seuil et laboratoires) ; sous 0,50 ct, pas de certificat systématique, couleur et pureté au devis : atelier 16/11 ; inscription : IGI',
        sources: [IGI_LGD],
      },
      {
        id: 'pierres-couleur',
        q: {
          fr: 'Proposez-vous des pierres de couleur ?',
          en: 'Do you offer coloured stones?',
          he: 'האם אתם מציעים אבנים צבעוניות?',
        },
        a: {
          fr: [
            'Oui : diamants de couleur (noirs, roses, bleus et d’autres teintes), émeraudes, saphirs et rubis naturels. Pour chaque pierre, nous indiquons clairement si elle est naturelle, traitée ou synthétique.',
          ],
          en: [
            'Yes: coloured diamonds (black, pink, blue and other shades), and natural emeralds, sapphires and rubies. For every stone we state clearly whether it is natural, treated or lab-grown.',
          ],
          he: [
            'כן: יהלומים צבעוניים (שחורים, ורודים, כחולים ובגוונים נוספים), וכן אזמרגד, ספיר ואודם טבעיים. לכל אבן אנחנו מציינים בבירור אם היא טבעית, מטופלת או מעבדה.',
          ],
        },
        status: 'atelier',
        basis: 'atelier, 22/10 et 3/11 ; mention « traitée » : point de vigilance REPONSES_ATELIER.md',
      },
      {
        id: 'carat',
        q: {
          fr: 'Puis-je choisir une pierre plus grosse que celle affichée ?',
          en: 'Can I choose a larger stone than the one shown?',
          he: 'האם אפשר לבחור אבן גדולה מזו שמוצגת?',
        },
        a: {
          fr: [
            'Sur un solitaire, en général oui : la monture s’adapte à la pierre. Sur un modèle où la pierre centrale touche d’autres pierres, comme un halo, changer sa taille change tout le dessin du bijou. L’atelier l’étudie alors sur demande.',
          ],
          en: [
            'On a solitaire, usually yes: the setting adapts to the stone. On a design where the centre stone touches others, such as a halo, changing its size changes the whole design. The workshop then studies it on request.',
          ],
          he: [
            'בטבעת סוליטר, בדרך כלל כן: המשבצת מותאמת לאבן. בעיצוב שבו האבן המרכזית נוגעת באבנים אחרות, כמו הילה, שינוי הגודל משנה את כל העיצוב. במקרה כזה הסדנה בוחנת זאת לפי בקשה.',
          ],
        },
        status: 'atelier',
        basis: 'analyse ring-001 (halo touchant la marquise) ; solitaire : en attente du sélecteur de carat',
      },
    ],
  },
  {
    id: 'metaux',
    title: { fr: 'Or et platine', en: 'Gold and platinum', he: 'זהב ופלטינה' },
    items: [
      {
        id: '14-ou-18',
        q: {
          fr: 'Or 14 carats ou 18 carats ?',
          en: '14 karat or 18 karat gold?',
          he: 'זהב 14 קראט או 18 קראט?',
        },
        a: {
          fr: [
            'Le 18 carats contient 75 % d’or (poinçon 750), le 14 carats 58,5 % (poinçon 585). Le 18 carats a une couleur plus riche, il est plus lourd et plus cher. On dit souvent le 14 carats plus dur : en réalité, la dureté dépend surtout de la recette de l’alliage.',
            'Les deux sont de l’or véritable, et tous deux conviennent à une bague portée tous les jours. Les bagues de l’atelier sont poinçonnées 585 ou 750.',
          ],
          en: [
            '18 karat is 75% gold (hallmark 750), 14 karat is 58.5% (hallmark 585). 18 karat has a richer colour, is heavier and costs more. 14 karat is often said to be harder: in fact, hardness depends mostly on the alloy recipe.',
            'Both are real gold, and both suit a ring worn every day. The workshop’s rings are hallmarked 585 or 750.',
          ],
          he: [
            'ב־18 קראט יש 75% זהב (חותמת 750), ב־14 קראט 58.5% (חותמת 585). ל־18 קראט צבע עשיר יותר, והוא כבד ויקר יותר. נהוג לומר ש־14 קראט קשיח יותר; בפועל, הקשיות תלויה בעיקר בהרכב הסגסוגת.',
            'שניהם זהב אמיתי, ושניהם מתאימים לטבעת שעונדים כל יום. הטבעות של הסדנה מוטבעות בחותמת 585 או 750.',
          ],
        },
        status: 'source',
        basis:
          'titres : Engineering ToolBox ; dureté (revue le 14/11) : fiches de fondeur Cooksongold, alliages recuits, 14 k jaune ≈ 100 HV, 18 k jaune ≈ 135 HV, 18 k blanc au nickel ≈ 220 HV ; d’autres tableaux donnent l’inverse : pas de règle générale ; métaux : atelier 3/11',
        sources: [
          {
            label: 'Engineering ToolBox, karat fineness',
            url: 'https://www.engineeringtoolbox.com/carat-fineness-precious-metals-d_1749.html',
          },
          {
            label: 'Cooksongold, or jaune 14 carats (fiche technique)',
            url: 'https://www.cooksongold.com/downloads/files/bullion/14ctAY_properties_sheet.pdf',
          },
          {
            label: 'Cooksongold, or jaune 18 carats (fiche technique)',
            url: 'https://www.cooksongold.com/downloads/files/bullion/18ctKK_properties_sheet.pdf',
          },
        ],
      },
      {
        id: 'or-blanc',
        q: {
          fr: 'L’or blanc jaunit-il ?',
          en: 'Does white gold turn yellow?',
          he: 'האם זהב לבן מצהיב?',
        },
        a: {
          fr: [
            'L’or blanc est un alliage légèrement teinté, recouvert d’une fine couche de rhodium qui lui donne son blanc éclatant. Avec le temps, cette couche s’use et une nuance chaude peut réapparaître.',
            'Il suffit de refaire le rhodiage quand la nuance réapparaît. Le rythme dépend du port : selon les joailliers, d’un à cinq ans pour une bague portée tous les jours. L’atelier s’en charge.',
            'L’or blanc de l’atelier ne contient pas de nickel. Le platine, lui, est naturellement blanc et n’a pas besoin de rhodiage.',
          ],
          en: [
            'White gold is a slightly tinted alloy covered with a thin layer of rhodium that gives it its bright white. Over time the layer wears and a warm tint can show through.',
            'It simply needs replating when the tint shows. How often depends on wear: jewellers suggest anywhere from one to five years for a ring worn daily. The workshop does it.',
            'The workshop’s white gold contains no nickel. Platinum is naturally white and does not need rhodium plating.',
          ],
          he: [
            'זהב לבן הוא סגסוגת בגוון עדין, המצופה בשכבה דקה של רודיום שמעניקה לו את הלובן הבוהק. עם הזמן השכבה נשחקת וגוון חם יותר עלול להופיע.',
            'מספיק לצפות מחדש ברודיום כשהגוון חוזר. התדירות תלויה בשימוש: לפי צורפים, בין שנה לחמש שנים לטבעת שעונדים כל יום. הסדנה עושה זאת.',
            'הזהב הלבן של הסדנה אינו מכיל ניקל. פלטינה לבנה מטבעה ואינה צריכה ציפוי רודיום.',
          ],
        },
        status: 'source',
        basis: 'fréquence (revue le 15/11) : les sources divergent, The Knot (joailliers interrogés) ≈ 5 ans ou dès que la couleur change, With Clarity 1 à 3 ans ; l’ancienne réponse « 1 à 2 ans » ne correspondait pas à The Knot ; rhodiage par l’atelier : 3/11 ; or blanc sans nickel : atelier 16/11',
        sources: [KNOT, WITH_CLARITY],
      },
      {
        id: 'argent',
        q: {
          fr: 'Travaillez-vous l’argent ?',
          en: 'Do you work in silver?',
          he: 'האם אתם עובדים בכסף?',
        },
        a: {
          fr: ['Non. L’atelier travaille l’or 14 et 18 carats (jaune, blanc et rose) et le platine.'],
          en: ['No. The workshop works in 14 and 18 karat gold (yellow, white and rose) and platinum.'],
          he: ['לא. הסדנה עובדת בזהב 14 ו־18 קראט (צהוב, לבן ואדום) ובפלטינה.'],
        },
        status: 'atelier',
        basis: 'atelier, 3/11',
      },
    ],
  },
  {
    id: 'occasions',
    title: {
      fr: 'Occasions et créations',
      en: 'Occasions and commissions',
      he: 'אירועים ועיצובים',
    },
    items: [
      {
        id: 'kiddouchin',
        q: {
          fr: 'Pourquoi l’alliance de kiddouchin est-elle sans pierre ?',
          en: 'Why is a kiddushin ring plain, without stones?',
          he: 'למה טבעת הקידושין חלקה, בלי אבן?',
        },
        a: {
          fr: [
            'Sous la houppa, la mariée doit pouvoir connaître la valeur de l’anneau qu’elle reçoit. Celle d’un métal simple se voit, celle d’une pierre ne s’estime pas à l’œil. La coutume veut donc un anneau uni, sans pierre, qui appartient au marié.',
            'Certains décisionnaires étendent cette réserve aux gravures. D’autres sont plus souples. Demandez à votre rabbin, puis choisissez : nous fabriquons des alliances unies, et nous pouvons graver l’intérieur après la cérémonie si vous le souhaitez.',
          ],
          en: [
            'Under the chuppah, the bride must be able to know the value of the ring she receives. A plain metal’s value can be seen, a stone’s cannot be judged by eye. Custom therefore calls for a plain ring without stones, owned by the groom.',
            'Some authorities extend this caution to engravings, others are more lenient. Ask your rabbi, then choose: we make plain bands and can engrave the inside after the ceremony if you wish.',
          ],
          he: [
            'תחת החופה, הכלה צריכה לדעת את שוויה של הטבעת שהיא מקבלת. את שוויה של מתכת פשוטה רואים, ואת שוויה של אבן אי אפשר להעריך בעין. לכן נוהגים בטבעת חלקה, בלי אבן, השייכת לחתן.',
            'יש פוסקים שמחמירים גם לגבי חריטה, ויש המקלים. שאלו את הרב שלכם ואז בחרו: אנחנו מייצרים טבעות חלקות, ואם תרצו נוכל לחרוט את פנים הטבעת אחרי החתונה.',
          ],
        },
        status: 'source',
        basis: 'atelier fait des alliances de kiddouchin (4/11) ; règle : sources ; gravure après cérémonie : déduit, à confirmer avec l’atelier',
        sources: [SA_EH31, HOTD, MJL],
      },
      {
        id: 'transformation',
        q: {
          fr: 'Pouvez-vous transformer un bijou de famille ?',
          en: 'Can you remake a family heirloom?',
          he: 'האם אפשר לעצב מחדש תכשיט משפחתי?',
        },
        a: {
          fr: [
            'Oui. Nous pouvons refondre l’or d’un ancien bijou et dessertir ses pierres pour les placer dans une nouvelle création. Une bague de grand-mère peut ainsi devenir une bague de fiançailles.',
            'Envoyez-nous des photos du bijou. L’atelier vérifie le titre de l’or et l’état des pierres, puis vous propose un dessin et un devis.',
          ],
          en: [
            'Yes. We can melt down the gold of an old piece and unset its stones to place them in a new design. A grandmother’s ring can become an engagement ring.',
            'Send us photos of the piece. The workshop checks the gold’s karat and the condition of the stones, then proposes a design and a quote.',
          ],
          he: [
            'כן. אפשר להתיך את הזהב של תכשיט ישן ולהוציא את אבניו כדי לשבץ אותן בעיצוב חדש. כך טבעת של סבתא יכולה להפוך לטבעת אירוסין.',
            'שלחו לנו תמונות של התכשיט. הסדנה בודקת את קראט הזהב ואת מצב האבנים, ואז מציעה עיצוב והצעת מחיר.',
          ],
        },
        status: 'atelier',
        basis: 'accord du propriétaire, 4/11 ; contrôle du titre et des pierres : déduit, à préciser avec l’atelier',
      },
      {
        id: 'gravure',
        q: {
          fr: 'Peut-on graver un texte, en hébreu par exemple ?',
          en: 'Can you engrave text, in Hebrew for instance?',
          he: 'האם אפשר לחרוט טקסט, למשל בעברית?',
        },
        a: {
          fr: [
            'Oui. La gravure se fait au laser, avec une vingtaine de polices, en hébreu, en français, en anglais et dans d’autres alphabets. Un prénom, une date ou un verset court tiennent à l’intérieur d’un anneau.',
          ],
          en: [
            'Yes. Engraving is done by laser, in some twenty fonts, in Hebrew, English, French and other scripts. A name, a date or a short verse fits inside a band.',
          ],
          he: ['כן. החריטה נעשית בלייזר, בכעשרים גופנים, בעברית, באנגלית, בצרפתית ובכתבים נוספים. שם, תאריך או פסוק קצר נכנסים בפנים הטבעת.'],
        },
        status: 'atelier',
        basis: 'atelier, 3/11 (laser, 20 à 25 polices, hébreu, anglais, chinois…)',
      },
      {
        id: 'sur-mesure',
        q: {
          fr: 'Pouvez-vous réaliser un modèle qui n’est pas sur le site ?',
          en: 'Can you make a design that is not on the site?',
          he: 'האם אפשר להכין עיצוב שאינו באתר?',
        },
        a: {
          fr: [
            'Oui. Envoyez une photo, un croquis ou une idée. L’atelier dessine le modèle en 3D et vous le montre avant toute fabrication.',
            'Nous ne copions pas les créations protégées des grandes maisons. Nous pouvons en revanche créer une pièce dans le même esprit.',
          ],
          en: [
            'Yes. Send a photo, a sketch or an idea. The workshop models the design in 3D and shows it to you before anything is made.',
            'We do not copy protected designs from major houses, but we can create a piece in the same spirit.',
          ],
          he: [
            'כן. שלחו תמונה, סקיצה או רעיון. הסדנה מעצבת את הדגם בתלת־ממד ומציגה לכם אותו לפני תחילת הייצור.',
            'איננו מעתיקים עיצובים מוגנים של בתי תכשיטים גדולים, אבל נוכל ליצור תכשיט באותה רוח.',
          ],
        },
        status: 'atelier',
        basis: 'validée par l’atelier le 16/11 ; maquette 3D au tarif atelier : 3/11 ; refus des copies : règle du projet (PIP-7)',
      },
    ],
  },
  {
    id: 'commande',
    title: {
      fr: 'Prix, commande et paiement',
      en: 'Price, ordering and payment',
      he: 'מחיר, הזמנה ותשלום',
    },
    items: [
      {
        id: 'prix',
        q: {
          fr: 'Comment le prix est-il fixé ?',
          en: 'How is the price set?',
          he: 'איך נקבע המחיר?',
        },
        a: prixAnswer(vatStatus),
        // Sources de la mention de TVA (osek patour) ; liens vérifiés le 5/12/2026 par la recherche web (le proxy de la session
        // refuse curl vers ces trois sites). Sans objet après le passage en société : à retirer avec `vatStatus`.
        ...(vatStatus === 'exempt' && {
          sources: [
            { label: 'Israel VAT Law 1975, sections 1 and 31 (Hebrew)', url: 'https://he.wikisource.org/wiki/חוק_מס_ערך_מוסף' },
            { label: 'Israel Tax Authority, VAT amounts and rates (Hebrew)', url: 'https://www.gov.il/he/pages/vat-rate-amount-new' },
            { label: 'Israel Tax Authority, guide for new dealers: exempt dealer (Hebrew)', url: 'https://www.gov.il/he/pages/vat-to-the-new-dealer' },
          ],
        }),
        status: 'atelier',
        basis: 'atelier 16/11 : aucun prix automatique, chaque prix fixé à la main pour la pièce ; postes : atelier 3/11 ; TVA : `vatStatus` (osek patour, 16/11), explication et articles de loi ajoutés le 5/12 (remarque d’Alex)',
      },
      {
        id: 'paiement',
        q: {
          fr: 'Comment se passe le paiement ?',
          en: 'How does payment work?',
          he: 'איך מתבצע התשלום?',
        },
        a: {
          fr: [
            'Une fois le devis accepté, le bijou se paie intégralement à la commande. La fabrication démarre aussitôt ; le bijou est livré, ou retiré à l’atelier, une fois terminé.',
            'Moyens de paiement acceptés : carte bancaire en ligne et Bit.',
            'Un paiement en plusieurs fois peut être convenu avec l’atelier, au cas par cas : parlez-en au moment du devis.',
          ],
          en: [
            'Once you accept the quote, the piece is paid in full when you order. Production starts at once; the piece is delivered, or collected from the workshop, when finished.',
            'Accepted payment methods: bank card online and Bit.',
            'Payment in instalments can be agreed with the workshop, case by case: raise it when you ask for your quote.',
          ],
          he: [
            'לאחר אישור הצעת המחיר, התכשיט משולם במלואו בעת ההזמנה. הייצור מתחיל מיד, והתכשיט נשלח או נאסף מהסדנה כשהוא מוכן.',
            'אמצעי התשלום: כרטיס אשראי באתר ו־Bit.',
            'ניתן לסכם עם הסדנה תשלום בכמה תשלומים, בכל מקרה לגופו: העלו זאת בעת בקשת הצעת המחיר.',
          ],
        },
        status: 'atelier',
        basis: 'validée par l’atelier le 16/11 ; paiement intégral : 3/11 ; carte en ligne et Bit : 16/11 ; « une fois le devis accepté » : déduit de « pas de prix automatique » (16/11) ; paiement en plusieurs fois : « possible, on verra avec le client », acompte de moitié et solde à la réception seulement pour un client connu ou eu au téléphone (réponse transmise le 1/12), d’où « au cas par cas » sans modalités',
      },
      {
        id: 'annulation',
        q: {
          fr: 'Puis-je annuler ou retourner un bijou ?',
          en: 'Can I cancel or return a piece?',
          he: 'האם אפשר לבטל או להחזיר תכשיט?',
        },
        a: {
          fr: [
            'Nos bijoux sont fabriqués pour vous, à votre configuration : un bijou sur mesure n’est ni repris ni échangé, sauf défaut de fabrication. La première mise à taille est offerte.',
            'Les conditions exactes d’annulation et de retour seront précisées dans nos conditions de vente, conformément à la loi israélienne de protection du consommateur.',
          ],
          en: [
            'Our pieces are made for you, to your configuration: a made-to-order piece is not taken back or exchanged, except for a manufacturing defect. The first resizing is free.',
            'The exact cancellation and return terms will be set out in our terms of sale, in line with Israeli consumer protection law.',
          ],
          he: [
            'התכשיטים שלנו מיוצרים במיוחד עבורכם, לפי התצורה שבחרתם: תכשיט בהזמנה אישית אינו מוחזר ואינו מוחלף, למעט פגם בייצור. התאמת המידה הראשונה חינם.',
            'תנאי הביטול וההחזרה המדויקים יפורטו בתנאי המכירה, בהתאם לחוק הגנת הצרכן.',
          ],
        },
        status: 'toConfirm',
        basis: 'validée par l’atelier le 16/11 (pas de retour sauf défaut, première mise à taille offerte) ; reste « À confirmer » jusqu’à l’avis de l’avocat sur l’exception « fabriqué sur mesure » (DOSSIER_AVOCAT_IL.md)',
      },
      {
        id: 'livraison',
        q: {
          fr: 'Comment se passe la livraison ?',
          en: 'How does delivery work?',
          he: 'איך מתבצע המשלוח?',
        },
        a: {
          fr: [
            'Nous livrons en Israël, par coursier. Les frais dépendent de la ville, en général 150 à 200 ₪, et figurent dans le devis.',
            'Vous pouvez aussi retirer votre bijou à l’atelier, sur rendez-vous, dans le quartier de la Bourse du diamant de Ramat Gan.',
          ],
          en: [
            'We deliver in Israel, by courier. The fee depends on the city, usually ₪150 to ₪200, and is shown in the quote.',
            'You can also collect your piece from the workshop, by appointment, in the Diamond Exchange district of Ramat Gan.',
          ],
          he: ['אנחנו שולחים בישראל, באמצעות שליח. העלות תלויה בעיר, בדרך כלל 150 עד 200 ₪, ומופיעה בהצעת המחיר.', 'אפשר גם לאסוף את התכשיט מהסדנה, בתיאום מראש, במתחם הבורסה ברמת גן.'],
        },
        status: 'atelier',
        basis: 'atelier 16/11 (coursier, frais selon la ville, retrait à la Bourse) ; 29/11 : l’atelier n’est pas dans les immeubles de la Bourse, retrait sur rendez-vous (questions 40 et 41), corrigé le 5/12 ; livraison à l’étranger retirée : non confirmée par l’atelier (question 12 du 14/11)',
      },
    ],
  },
  {
    id: 'apres',
    title: {
      fr: 'Taille et après-vente',
      en: 'Sizing and aftercare',
      he: 'מידה ושירות לאחר מכירה',
    },
    items: [
      {
        id: 'taille',
        q: {
          fr: 'Comment connaître ma taille de doigt ?',
          en: 'How do I find my ring size?',
          he: 'איך יודעים מה מידת הטבעת שלי?',
        },
        a: {
          fr: [
            'L’atelier travaille en tailles européennes : le tour du doigt en millimètres (50, 51, 52…), aussi utilisé en Israël. Donnez-nous cette taille, ou son équivalent américain.',
            'Le plus fiable : prenez une bague que vous portez au même doigt et mesurez son diamètre intérieur en millimètres. Faites la mesure en fin de journée, quand les doigts sont un peu plus gros.',
            'Pour une demande en mariage surprise, empruntez discrètement une de ses bagues. Pas de panique en cas d’erreur : la première mise à taille est offerte pendant la première année.',
          ],
          en: [
            'The workshop works in European sizes: the finger’s circumference in millimetres (50, 51, 52…), also used in Israel. Give us that size, or its US equivalent.',
            'The most reliable way: take a ring worn on the same finger and measure its inner diameter in millimetres. Measure at the end of the day, when fingers are slightly larger.',
            'For a surprise proposal, discreetly borrow one of their rings. Don’t worry if it is off: the first resizing is free during the first year.',
          ],
          he: [
            'הסדנה עובדת במידות אירופאיות: היקף האצבע במילימטרים (50, 51, 52…), שמקובלות גם בישראל. מסרו לנו את המידה הזו, או את המידה האמריקאית המקבילה.',
            'הדרך האמינה ביותר: קחו טבעת שאתם עונדים על אותה אצבע ומדדו את הקוטר הפנימי שלה במילימטרים. מדדו בסוף היום, כשהאצבעות מעט גדולות יותר.',
            'להצעת נישואין בהפתעה, שאלו בשקט אחת מהטבעות שלה. אל דאגה אם המידה לא מדויקת: התאמת המידה הראשונה חינם במהלך השנה הראשונה.',
          ],
        },
        status: 'atelier',
        basis: 'première mise à taille offerte, payante après un an : atelier 3/11 (point de départ de l’année : question 81) ; tailles européennes, « aussi utilisées en Israël » : atelier 16/11 ; méthode : pratique courante',
      },
      {
        id: 'mise-a-taille',
        q: {
          fr: 'Et si la bague n’est pas à la bonne taille ?',
          en: 'What if the ring does not fit?',
          he: 'ומה אם הטבעת לא במידה?',
        },
        a: {
          fr: [
            'La première mise à taille est offerte pendant la première année. Après un an, un rétrécissement coûte environ 100 ₪. Un agrandissement demande d’ajouter du métal : il est chiffré sur devis.',
            'Certaines bagues, comme les alliances serties tout autour, se modifient difficilement. Nous vous le signalons au moment de la commande.',
          ],
          en: [
            'The first resizing is free during the first year. After one year, making a ring smaller costs about ₪100. Making it larger needs added metal and is quoted separately.',
            'Some rings, such as full eternity bands, are hard to resize. We tell you when you order.',
          ],
          he: [
            'התאמת המידה הראשונה חינם במהלך השנה הראשונה. אחרי שנה, הקטנה עולה כ־100 ₪. הגדלה דורשת תוספת מתכת ומתומחרת בנפרד.',
            'יש טבעות, כמו טבעות משובצות מסביב, שקשה לשנות את מידתן. נציין זאת בעת ההזמנה.',
          ],
        },
        status: 'atelier',
        basis: 'atelier, 3/11 (« Après un an, payante » ; point de départ de l’année : question 81) ; alliances serties tout autour difficiles à mettre à taille : GIA (vérifié le 14/11), à confirmer avec l’atelier',
      },
      {
        id: 'entretien',
        q: {
          fr: 'Comment entretenir mon bijou ?',
          en: 'How do I care for my piece?',
          he: 'איך שומרים על התכשיט?',
        },
        a: {
          fr: [
            'Retirez-le pour le sport, la piscine et les produits ménagers. Nettoyez-le à l’eau tiède savonneuse avec une brosse douce.',
            'Faites contrôler les griffes environ une fois par an : une griffe usée peut laisser partir une pierre. L’atelier assure l’entretien et les réparations.',
          ],
          en: [
            'Take it off for sport, swimming pools and household cleaning products. Clean it with warm soapy water and a soft brush.',
            'Have the prongs checked about once a year: a worn prong can lose a stone. The workshop handles maintenance and repairs.',
          ],
          he: [
            'הסירו אותו בזמן ספורט, בבריכה ובשימוש בחומרי ניקוי. נקו אותו במים פושרים עם סבון ומברשת רכה.',
            'בדקו את הציפורניים בערך פעם בשנה: ציפורן שחוקה עלולה לשחרר אבן. הסדנה מטפלת בתחזוקה ובתיקונים.',
          ],
        },
        status: 'atelier',
        basis: 'validée par l’atelier le 16/11 ; réparations et entretien par l’atelier : 3/11 ; conseils : pratique courante',
      },
    ],
  },
];

export const allFaqItems = () => FAQ.flatMap((c) => c.items);
