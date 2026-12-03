/** Texts of this part of the app (filled by the translation pass). Keys: "ui.*". */
export const fr = {
  // Steps of a job Robi is doing (screen readers)
  "ui.steps.done": "{label} : terminé",
  "ui.steps.active": "{label} : en cours",
  "ui.steps.todo": "{label} : à venir",

  // Robi
  "ui.robot.typing": "Robi écrit",
  "ui.toast.a11y": "{message}. Toucher pour fermer",

  // Photo gallery
  "ui.photos.a11y": "Photos de votre voiture",
  "ui.photos.photo": "Photo",
  "ui.photos.photoAngle": "Photo {angle}",
  "ui.photos.angle.frontThreeQuarter": "Avant",
  "ui.photos.angle.side": "Profil",
  "ui.photos.angle.rearThreeQuarter": "Arrière",
  "ui.photos.angle.front": "Face avant",
  "ui.photos.angle.rear": "Face arrière",
  "ui.photos.credit": "Photo réelle de votre version : {author}, Wikimedia Commons",
  "ui.photos.creditLicense": "Photo réelle de votre version : {author} ({license}), Wikimedia Commons",

  // Paint colors
  "ui.paint.white": "Blanc",
  "ui.paint.black": "Noir",
  "ui.paint.grey": "Gris",
  "ui.paint.silver": "Argent",
  "ui.paint.blue": "Bleu",
  "ui.paint.red": "Rouge",
  "ui.paint.green": "Vert",
  "ui.paint.beige": "Beige",
  "ui.paint.brown": "Marron",
  "ui.paint.yellow": "Jaune",
  "ui.paint.orange": "Orange",

  // VIN check
  "ui.vin.noIOQ": "Le VIN ne contient jamais les lettres I, O ou Q.",
  "ui.vin.lettersDigitsOnly": "Uniquement des lettres et des chiffres.",
  "ui.vin.length": "{n}/17 caractères",

  // Network
  "ui.back": "Retour",
  "ui.api.networkError": "Pas de connexion au serveur. Vérifiez votre connexion et réessayez.",
  "ui.api.timeout": "Le serveur ne répond pas (connexion lente). Réessayez.",
  "ui.api.serverError": "Le serveur a rencontré un problème. Réessayez.",
} as const;

export const ar: { [K in keyof typeof fr]: string } = {
  "ui.steps.done": "{label}: تم",
  "ui.steps.active": "{label}: قيد التنفيذ",
  "ui.steps.todo": "{label}: في الانتظار",

  "ui.robot.typing": "روبي يكتب",
  "ui.toast.a11y": "{message}. المس للإغلاق",

  "ui.photos.a11y": "صور سيارتك",
  "ui.photos.photo": "صورة",
  "ui.photos.photoAngle": "صورة {angle}",
  "ui.photos.angle.frontThreeQuarter": "الأمام",
  "ui.photos.angle.side": "الجانب",
  "ui.photos.angle.rearThreeQuarter": "الخلف",
  "ui.photos.angle.front": "الواجهة الأمامية",
  "ui.photos.angle.rear": "الواجهة الخلفية",
  "ui.photos.credit": "صورة حقيقية لنسخة سيارتك: {author}، Wikimedia Commons",
  "ui.photos.creditLicense": "صورة حقيقية لنسخة سيارتك: {author} ({license})، Wikimedia Commons",

  "ui.paint.white": "أبيض",
  "ui.paint.black": "أسود",
  "ui.paint.grey": "رمادي",
  "ui.paint.silver": "فضي",
  "ui.paint.blue": "أزرق",
  "ui.paint.red": "أحمر",
  "ui.paint.green": "أخضر",
  "ui.paint.beige": "بيج",
  "ui.paint.brown": "بني",
  "ui.paint.yellow": "أصفر",
  "ui.paint.orange": "برتقالي",

  "ui.vin.noIOQ": "رقم الهيكل (VIN) لا يحتوي أبداً على الحروف I أو O أو Q.",
  "ui.vin.lettersDigitsOnly": "حروف وأرقام فقط.",
  "ui.vin.length": "{n}/17 رمزاً",

  "ui.back": "رجوع",
  "ui.api.networkError": "لا يوجد اتصال بالخادم. تحقّق من اتصالك وأعد المحاولة.",
  "ui.api.timeout": "الخادم لا يستجيب (اتصال بطيء). أعد المحاولة.",
  "ui.api.serverError": "حدث خلل في الخادم. أعد المحاولة.",
};
