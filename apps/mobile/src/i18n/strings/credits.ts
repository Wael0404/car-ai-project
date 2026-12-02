/** Texts of the tokens (jetons): balance, rewarded videos, locked prices. Keys: "credits.*". */
export const fr = {
  "credits.title": "Mes jetons",
  "credits.badgeA11y": "Mes jetons : {count}",
  "credits.balanceLabel": "Votre solde",
  "credits.count_one": "{count} jeton",
  "credits.count_two": "{count} jetons",
  "credits.count_few": "{count} jetons",
  "credits.count_many": "{count} jetons",
  "credits.count_other": "{count} jetons",
  "credits.intro": "Les jetons paient le travail de Robi, l'intelligence artificielle. Tout le reste de l'application est gratuit.",
  "credits.loadError": "Je n'arrive pas à charger vos jetons. Vérifiez votre connexion internet.",

  // Rewarded videos
  "credits.earn.title": "Gagner des jetons",
  "credits.earn.text": "Regardez une courte vidéo jusqu'au bout : le jeton est ajouté tout de suite.",
  "credits.earn.button_one": "Regarder une vidéo (+{count} jeton)",
  "credits.earn.button_two": "Regarder une vidéo (+{count} jetons)",
  "credits.earn.button_few": "Regarder une vidéo (+{count} jetons)",
  "credits.earn.button_many": "Regarder une vidéo (+{count} jetons)",
  "credits.earn.button_other": "Regarder une vidéo (+{count} jetons)",
  "credits.earn.today": "{done} / {max} vidéos aujourd'hui",
  "credits.earn.limit": "Vous avez regardé toutes les vidéos d'aujourd'hui. Revenez demain !",
  "credits.earn.waiting": "Vidéo terminée, j'ajoute votre jeton…",
  "credits.earned.title": "Merci !",
  "credits.earned.text_one": "+{count} jeton. Votre solde : {balance}.",
  "credits.earned.text_two": "+{count} jetons. Votre solde : {balance}.",
  "credits.earned.text_few": "+{count} jetons. Votre solde : {balance}.",
  "credits.earned.text_many": "+{count} jetons. Votre solde : {balance}.",
  "credits.earned.text_other": "+{count} jetons. Votre solde : {balance}.",
  "credits.ad.dismissed": "La vidéo a été fermée avant la fin : pas de jeton cette fois.",
  "credits.ad.unavailable": "Aucune vidéo disponible pour le moment. Réessayez dans quelques minutes.",
  "credits.ad.needApp": "Les vidéos s'affichent dans l'application installée depuis le store.",
  "credits.ad.late": "Votre jeton arrive dans quelques instants.",
  "credits.ad.error": "Je n'ai pas pu ajouter votre jeton. Réessayez dans un moment.",

  // Simulated video (development server, Expo Go)
  "credits.sim.title": "Publicité simulée",
  "credits.sim.text":
    "Mode développement : dans l'application publiée, une vraie vidéo de 15 à 30 secondes s'affiche ici.",
  "credits.sim.countdown": "Encore {s} s",
  "credits.sim.claim": "Recevoir mon jeton",
  "credits.sim.close": "Fermer sans jeton",

  // What tokens are for
  "credits.uses.title": "À quoi servent les jetons",
  "credits.uses.vehicle": "Chaque analyse d'une voiture : ajout, nouvelle analyse ou réponse « Essence ou diesel ? ».",
  "credits.uses.prices": "Chaque recherche des prix des pièces d'un entretien (« Voir les prix »).",
  "credits.uses.free": "Gratuit : carnet d'entretien, rappels, historique et garages proches.",
  "credits.uses.refund": "Si Robi n'y arrive pas, vos jetons vous sont rendus automatiquement.",

  // History
  "credits.history.title": "Historique",
  "credits.history.empty": "Aucun mouvement pour l'instant.",
  "credits.reason.signup_bonus": "Cadeau de bienvenue",
  "credits.reason.ad_reward": "Vidéo regardée",
  "credits.reason.dev_reward": "Vidéo (test)",
  "credits.reason.vehicle_analysis": "Analyse d'une voiture",
  "credits.reason.price_unlock": "Prix des pièces",
  "credits.reason.fuel_update": "Essence ou diesel",
  "credits.reason.refund": "Remboursement",
  "credits.reason.admin": "Ajustement",

  // Not enough tokens
  "credits.missing.title": "Pas assez de jetons",
  "credits.missing.text": "Il faut {needed}, vous avez {balance}. Chaque vidéo regardée jusqu'au bout rapporte {reward}.",

  // Locked prices (maintenance item screen)
  "credits.locked.title": "Je compare les prix pour vous",
  "credits.locked.text":
    "Je cherche les pièces de votre {car} dans les boutiques tunisiennes, avec photos et références. Coût : {cost} à chaque recherche.",
  "credits.locked.unlock": "Voir les prix ({cost})",
  "credits.locked.balance": "Votre solde : {balance}",

  // Cost notes
  "credits.addVehicle.cost": "L'analyse par Robi coûte {cost}. Votre solde : {balance}.",
  "credits.research.cost": "Nouvelle analyse : {cost}. Remboursement automatique si elle échoue.",
  "credits.fuel.cost": "Chaque réponse coûte {cost} : Robi refait le plan d'entretien.",
} as const;

export const ar: { [K in keyof typeof fr]: string } = {
  "credits.title": "نقاطي",
  "credits.badgeA11y": "نقاطي: {count}",
  "credits.balanceLabel": "رصيدك",
  "credits.count_one": "نقطة واحدة",
  "credits.count_two": "نقطتان",
  "credits.count_few": "{count} نقاط",
  "credits.count_many": "{count} نقطة",
  "credits.count_other": "{count} نقطة",
  "credits.intro": "النقاط تدفع عمل روبي، الذكاء الاصطناعي. كل ما تبقّى في التطبيق مجاني.",
  "credits.loadError": "لم أتمكّن من تحميل نقاطك. تحقّق من اتصالك بالإنترنت.",

  "credits.earn.title": "اربح نقاطاً",
  "credits.earn.text": "شاهد فيديو قصيراً حتى النهاية: تُضاف النقطة فوراً.",
  "credits.earn.button_one": "شاهد فيديو (+نقطة واحدة)",
  "credits.earn.button_two": "شاهد فيديو (+نقطتان)",
  "credits.earn.button_few": "شاهد فيديو (+{count} نقاط)",
  "credits.earn.button_many": "شاهد فيديو (+{count} نقطة)",
  "credits.earn.button_other": "شاهد فيديو (+{count} نقطة)",
  "credits.earn.today": "{done} / {max} فيديو اليوم",
  "credits.earn.limit": "شاهدت كل فيديوهات اليوم. عُد غداً!",
  "credits.earn.waiting": "انتهى الفيديو، أُضيف نقطتك…",
  "credits.earned.title": "شكراً!",
  "credits.earned.text_one": "+نقطة واحدة. رصيدك: {balance}.",
  "credits.earned.text_two": "+نقطتان. رصيدك: {balance}.",
  "credits.earned.text_few": "+{count} نقاط. رصيدك: {balance}.",
  "credits.earned.text_many": "+{count} نقطة. رصيدك: {balance}.",
  "credits.earned.text_other": "+{count} نقطة. رصيدك: {balance}.",
  "credits.ad.dismissed": "أُغلق الفيديو قبل النهاية: لا نقطة هذه المرة.",
  "credits.ad.unavailable": "لا يوجد فيديو متاح حالياً. أعد المحاولة بعد بضع دقائق.",
  "credits.ad.needApp": "تظهر الفيديوهات في التطبيق المثبّت من المتجر.",
  "credits.ad.late": "ستصل نقطتك بعد لحظات.",
  "credits.ad.error": "لم أتمكّن من إضافة نقطتك. أعد المحاولة بعد قليل.",

  "credits.sim.title": "إعلان تجريبي",
  "credits.sim.text": "وضع التطوير: في التطبيق المنشور، يظهر هنا فيديو حقيقي مدته من 15 إلى 30 ثانية.",
  "credits.sim.countdown": "بقي {s} ث",
  "credits.sim.claim": "استلم نقطتي",
  "credits.sim.close": "إغلاق بدون نقطة",

  "credits.uses.title": "فيمَ تُستعمل النقاط",
  "credits.uses.vehicle": "كل تحليل لسيارة: الإضافة، أو تحليل جديد، أو الإجابة عن «بنزين أو ديزل؟».",
  "credits.uses.prices": "كل بحث عن أسعار قطع الصيانة («عرض الأسعار»).",
  "credits.uses.free": "مجاناً: دفتر الصيانة، التذكيرات، السجلّ والورشات القريبة.",
  "credits.uses.refund": "إذا لم ينجح روبي، تُعاد إليك نقاطك تلقائياً.",

  "credits.history.title": "السجلّ",
  "credits.history.empty": "لا توجد حركة حتى الآن.",
  "credits.reason.signup_bonus": "هدية الترحيب",
  "credits.reason.ad_reward": "فيديو تمّت مشاهدته",
  "credits.reason.dev_reward": "فيديو (تجربة)",
  "credits.reason.vehicle_analysis": "تحليل سيارة",
  "credits.reason.price_unlock": "أسعار القطع",
  "credits.reason.fuel_update": "بنزين أو ديزل",
  "credits.reason.refund": "استرجاع",
  "credits.reason.admin": "تعديل",

  "credits.missing.title": "نقاطك غير كافية",
  "credits.missing.text": "تحتاج إلى {needed}، ولديك {balance}. كل فيديو تشاهده حتى النهاية يمنحك {reward}.",

  "credits.locked.title": "أقارن الأسعار من أجلك",
  "credits.locked.text":
    "أبحث عن قطع سيارتك {car} في المتاجر التونسية، مع الصور والمراجع. الكلفة: {cost} في كل بحث.",
  "credits.locked.unlock": "عرض الأسعار ({cost})",
  "credits.locked.balance": "رصيدك: {balance}",

  "credits.addVehicle.cost": "تحليل روبي يكلّف {cost}. رصيدك: {balance}.",
  "credits.research.cost": "تحليل جديد: {cost}. استرجاع تلقائي إذا فشل.",
  "credits.fuel.cost": "كل إجابة تكلّف {cost}: يعيد روبي إعداد خطة الصيانة.",
};
