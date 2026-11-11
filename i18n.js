// Resident form in Boston's threshold languages (City of Boston LCA report, 2023), plus English.
// Draft translations: have native speakers or the City's Office of Language and Communications Access review them.
const LANGS = [
  ["en", "English"], ["es", "Español"], ["ht", "Kreyòl ayisyen"], ["zh-Hans", "简体中文"], ["zh-Hant", "繁體中文"],
  ["vi", "Tiếng Việt"], ["pt", "Português"], ["kea", "Kriolu (Kabuverdianu)"], ["ru", "Русский"], ["fr", "Français"],
  ["ar", "العربية"], ["so", "Soomaali"],
];
const LANG_NAMES = { en: "English", es: "Spanish", ht: "Haitian Creole", "zh-Hans": "Chinese (Simplified)", "zh-Hant": "Chinese (Traditional)",
  vi: "Vietnamese", pt: "Portuguese", kea: "Cabo Verdean Creole", ru: "Russian", fr: "French", ar: "Arabic", so: "Somali" };
const I18N = {
  en: { lang: "Language", title: "Report a problem", examples: "Try an example:", problem: "What's the problem?", where: "Where is it?",
    whereNote: "(optional if it's in your message)", msgPh: "e.g. Big pothole in front of 1500 Dorchester Ave, it's been there two weeks.",
    wherePh: "e.g. 1500 Dorchester Ave, Centre St and South St, or outside Ruggles station", take: "Take photo", upload: "Upload photo",
    remove: "Remove photo", send: "Send report", empty: "Write a message or add a photo first.", working: "The agent is checking your report…",
    thanks: "Thanks, we've got it. Your report number is {id}. A volunteer coordinator will review it. If anyone is in danger, call 911.",
    foot: "If anyone is in danger right now, call 911. We cover the City of Boston.", mine: "Your reports", mineNote: "Reports sent from this device. Messages from the coordinator appear here.", st_todo: "Received", st_in_progress: "Being worked on", st_sent: "Sent to the city", st_done: "Done", you: "You", coord: "Coordinator", replyPh: "Write a reply to the coordinator", sendReply: "Send reply", noMsgs: "No messages yet. The coordinator will write to you here.", newMsg: "New message", contactLabel: "Your name and phone or email", contactNote: "(optional, only if you'd like a reply)", sending: "Sending…", badPhoto: "That photo can't be used. Try a JPEG or PNG.", linkNote: "Save this private link to follow your report on another device:", limit: "We've reached today's limit. For emergencies, call 911.", failed: "Sorry, that didn't send. Please try again." },
  es: { lang: "Idioma", title: "Reportar un problema", examples: "Pruebe un ejemplo:", problem: "¿Cuál es el problema?", where: "¿Dónde está?",
    whereNote: "(opcional si ya está en su mensaje)", msgPh: "p. ej., Un bache grande frente al 1500 Dorchester Ave, lleva dos semanas.",
    wherePh: "p. ej., 1500 Dorchester Ave, la esquina de Centre St y South St, o afuera de la estación Ruggles", take: "Tomar foto", upload: "Subir foto",
    remove: "Quitar foto", send: "Enviar reporte", empty: "Primero escriba un mensaje o agregue una foto.", working: "El agente está revisando su reporte…",
    thanks: "Gracias, lo recibimos. Su número de reporte es {id}. Un coordinador voluntario lo revisará. Si alguien está en peligro, llame al 911.",
    foot: "Si alguien está en peligro ahora mismo, llame al 911. Cubrimos la ciudad de Boston.", mine: "Sus reportes", mineNote: "Reportes enviados desde este dispositivo. Los mensajes del coordinador aparecen aquí.", st_todo: "Recibido", st_in_progress: "En proceso", st_sent: "Enviado a la ciudad", st_done: "Terminado", you: "Usted", coord: "Coordinador", replyPh: "Escriba una respuesta al coordinador", sendReply: "Enviar respuesta", noMsgs: "Aún no hay mensajes. El coordinador le escribirá aquí.", newMsg: "Mensaje nuevo", contactLabel: "Su nombre y teléfono o correo", contactNote: "(opcional, solo si desea una respuesta)", sending: "Enviando…", badPhoto: "No se puede usar esa foto. Pruebe con JPEG o PNG.", linkNote: "Guarde este enlace privado para seguir su reporte en otro dispositivo:", limit: "Llegamos al límite de hoy. Para emergencias, llame al 911.", failed: "Lo sentimos, no se envió. Inténtelo de nuevo." },
  ht: { lang: "Lang", title: "Rapòte yon pwoblèm", examples: "Eseye yon egzanp:", problem: "Ki pwoblèm nan?", where: "Ki kote li ye?",
    whereNote: "(opsyonèl si li deja nan mesaj ou a)", msgPh: "pa egzanp, Gen yon gwo twou nan lari a devan 1500 Dorchester Ave, li la depi de semèn.",
    wherePh: "pa egzanp, 1500 Dorchester Ave, kwen Centre St ak South St, oswa deyò estasyon Ruggles", take: "Pran foto", upload: "Voye foto",
    remove: "Retire foto", send: "Voye rapò a", empty: "Ekri yon mesaj oswa ajoute yon foto anvan.", working: "Ajan an ap tcheke rapò ou a…",
    thanks: "Mèsi, nou resevwa l. Nimewo rapò ou se {id}. Yon kowòdonatè volontè pral gade l. Si gen moun ki an danje, rele 911.",
    foot: "Si gen moun ki an danje kounye a, rele 911. Nou kouvri Vil Boston.", mine: "Rapò ou yo", mineNote: "Rapò ou voye sou aparèy sa a. Mesaj kowòdonatè a parèt isit la.", st_todo: "Resevwa", st_in_progress: "N ap travay sou li", st_sent: "Voye bay vil la", st_done: "Fini", you: "Ou menm", coord: "Kowòdonatè", replyPh: "Ekri yon repons pou kowòdonatè a", sendReply: "Voye repons", noMsgs: "Poko gen mesaj. Kowòdonatè a pral ekri w isit la.", newMsg: "Nouvo mesaj", contactLabel: "Non ou ak telefòn oswa imèl ou", contactNote: "(si ou vle, sèlman si ou vle yon repons)", sending: "N ap voye…", badPhoto: "Nou pa ka itilize foto sa a. Eseye yon JPEG oswa PNG.", linkNote: "Sere lyen prive sa a pou swiv rapò ou sou yon lòt aparèy:", limit: "Nou rive nan limit jodi a. Pou ijans, rele 911.", failed: "Padon, li pa voye. Tanpri eseye ankò." },
  "zh-Hans": { lang: "语言", title: "报告问题", examples: "试试示例：", problem: "是什么问题？", where: "在哪里？",
    whereNote: "（如果消息中已写明，可不填）", msgPh: "例如：1500 Dorchester Ave 门前有个大坑，已经两周了。",
    wherePh: "例如：1500 Dorchester Ave、Centre St 和 South St 路口，或 Ruggles 站外面", take: "拍照", upload: "上传照片",
    remove: "删除照片", send: "提交报告", empty: "请先写下信息或添加照片。", working: "代理正在检查您的报告…",
    thanks: "谢谢，我们已收到。您的报告编号是 {id}。志愿协调员会进行审核。如果有人身处危险，请拨打 911。",
    foot: "如果现在有人身处危险，请拨打 911。我们的服务范围是波士顿市。", mine: "您的报告", mineNote: "从此设备发送的报告。协调员的消息会显示在这里。", st_todo: "已收到", st_in_progress: "处理中", st_sent: "已提交给市政府", st_done: "已完成", you: "您", coord: "协调员", replyPh: "给协调员写回复", sendReply: "发送回复", noMsgs: "还没有消息。协调员会在这里给您留言。", newMsg: "新消息", contactLabel: "您的姓名和电话或电子邮件", contactNote: "（可选，仅在您希望收到回复时填写）", sending: "正在发送…", badPhoto: "无法使用这张照片。请尝试 JPEG 或 PNG。", linkNote: "保存此私人链接，以便在其他设备上查看您的报告：", limit: "今天的数量已达上限。如有紧急情况，请拨打 911。", failed: "抱歉，发送失败。请重试。" },
  "zh-Hant": { lang: "語言", title: "回報問題", examples: "試試範例：", problem: "是什麼問題？", where: "在哪裡？",
    whereNote: "（如果訊息中已寫明，可不填）", msgPh: "例如：1500 Dorchester Ave 門前有個大坑洞，已經兩週了。",
    wherePh: "例如：1500 Dorchester Ave、Centre St 和 South St 路口，或 Ruggles 站外面", take: "拍照", upload: "上傳照片",
    remove: "刪除照片", send: "送出回報", empty: "請先寫下訊息或加上照片。", working: "代理正在檢查您的回報…",
    thanks: "謝謝，我們已收到。您的回報編號是 {id}。志工協調員會進行審核。如果有人身處危險，請撥打 911。",
    foot: "如果現在有人身處危險，請撥打 911。我們的服務範圍是波士頓市。", mine: "您的回報", mineNote: "從此裝置傳送的回報。協調員的訊息會顯示在這裡。", st_todo: "已收到", st_in_progress: "處理中", st_sent: "已提交給市政府", st_done: "已完成", you: "您", coord: "協調員", replyPh: "給協調員寫回覆", sendReply: "傳送回覆", noMsgs: "還沒有訊息。協調員會在這裡給您留言。", newMsg: "新訊息", contactLabel: "您的姓名和電話或電子郵件", contactNote: "（選填，僅在您希望收到回覆時填寫）", sending: "正在傳送…", badPhoto: "無法使用這張照片。請嘗試 JPEG 或 PNG。", linkNote: "儲存此私人連結，以便在其他裝置上查看您的回報：", limit: "今天的數量已達上限。如有緊急情況，請撥打 911。", failed: "抱歉，傳送失敗。請重試。" },
  vi: { lang: "Ngôn ngữ", title: "Báo cáo sự cố", examples: "Thử một ví dụ:", problem: "Sự cố là gì?", where: "Ở đâu?",
    whereNote: "(không bắt buộc nếu đã ghi trong tin nhắn)", msgPh: "ví dụ: Có một ổ gà lớn trước số 1500 Dorchester Ave, đã hai tuần rồi.",
    wherePh: "ví dụ: 1500 Dorchester Ave, góc Centre St và South St, hoặc bên ngoài ga Ruggles", take: "Chụp ảnh", upload: "Tải ảnh lên",
    remove: "Xóa ảnh", send: "Gửi báo cáo", empty: "Vui lòng viết tin nhắn hoặc thêm ảnh trước.", working: "Trợ lý đang kiểm tra báo cáo của bạn…",
    thanks: "Cảm ơn, chúng tôi đã nhận được. Mã số báo cáo của bạn là {id}. Một điều phối viên tình nguyện sẽ xem xét. Nếu có ai đang gặp nguy hiểm, hãy gọi 911.",
    foot: "Nếu có ai đang gặp nguy hiểm ngay bây giờ, hãy gọi 911. Chúng tôi phục vụ Thành phố Boston.", mine: "Báo cáo của bạn", mineNote: "Các báo cáo gửi từ thiết bị này. Tin nhắn của điều phối viên sẽ hiện ở đây.", st_todo: "Đã nhận", st_in_progress: "Đang xử lý", st_sent: "Đã gửi cho thành phố", st_done: "Hoàn tất", you: "Bạn", coord: "Điều phối viên", replyPh: "Viết trả lời cho điều phối viên", sendReply: "Gửi trả lời", noMsgs: "Chưa có tin nhắn. Điều phối viên sẽ nhắn cho bạn ở đây.", newMsg: "Tin nhắn mới", contactLabel: "Tên và số điện thoại hoặc email của bạn", contactNote: "(không bắt buộc, chỉ khi bạn muốn được trả lời)", sending: "Đang gửi…", badPhoto: "Không dùng được ảnh này. Hãy thử JPEG hoặc PNG.", linkNote: "Lưu liên kết riêng này để theo dõi báo cáo trên thiết bị khác:", limit: "Hôm nay đã đạt giới hạn. Khi khẩn cấp, hãy gọi 911.", failed: "Xin lỗi, chưa gửi được. Vui lòng thử lại." },
  pt: { lang: "Idioma", title: "Relatar um problema", examples: "Experimente um exemplo:", problem: "Qual é o problema?", where: "Onde fica?",
    whereNote: "(opcional se já estiver na sua mensagem)", msgPh: "ex.: Buraco grande em frente ao 1500 Dorchester Ave, está lá há duas semanas.",
    wherePh: "ex.: 1500 Dorchester Ave, a esquina da Centre St com a South St, ou em frente à estação Ruggles", take: "Tirar foto", upload: "Enviar foto",
    remove: "Remover foto", send: "Enviar relato", empty: "Escreva uma mensagem ou adicione uma foto primeiro.", working: "O agente está verificando o seu relato…",
    thanks: "Obrigado, recebemos. O número do seu relato é {id}. Um coordenador voluntário vai analisá-lo. Se alguém estiver em perigo, ligue para o 911.",
    foot: "Se alguém estiver em perigo agora, ligue para o 911. Atendemos a cidade de Boston.", mine: "Seus relatos", mineNote: "Relatos enviados deste aparelho. As mensagens do coordenador aparecem aqui.", st_todo: "Recebido", st_in_progress: "Em andamento", st_sent: "Enviado à cidade", st_done: "Concluído", you: "Você", coord: "Coordenador", replyPh: "Escreva uma resposta ao coordenador", sendReply: "Enviar resposta", noMsgs: "Ainda não há mensagens. O coordenador vai escrever para você aqui.", newMsg: "Nova mensagem", contactLabel: "Seu nome e telefone ou e-mail", contactNote: "(opcional, só se quiser uma resposta)", sending: "Enviando…", badPhoto: "Não é possível usar essa foto. Tente JPEG ou PNG.", linkNote: "Guarde este link privado para acompanhar seu relato em outro aparelho:", limit: "Chegamos ao limite de hoje. Em emergências, ligue para o 911.", failed: "Desculpe, não foi enviado. Tente de novo." },
  kea: { lang: "Lingua", title: "Fla-nu un prubléma", examples: "Djobe un izénplu:", problem: "Kal ki é prubléma?", where: "Undi ki e sta?",
    whereNote: "(opsional si dja sta na bu mensajen)", msgPh: "pur izénplu: Un buraku grandi na frenti di 1500 Dorchester Ave, dja tem dôs simana.",
    wherePh: "pur izénplu: 1500 Dorchester Ave, kantu di Centre St ku South St, o fora di stason Ruggles", take: "Tira fotu", upload: "Manda fotu",
    remove: "Tra fotu", send: "Manda rilatóriu", empty: "Skrebe un mensajen o pô un fotu purmeru.", working: "Ajenti sta ta odja bu rilatóriu…",
    thanks: "Obrigadu, nu rasebe-l. Númeru di bu rilatóriu é {id}. Un kordenador voluntáriu ta odja-l. Si algen sta na perigu, liga 911.",
    foot: "Si algen sta na perigu gosi, liga 911. Nu ta trabadja na Sidadi di Boston.", mine: "Bus raportu", mineNote: "Raportu ki bu manda di es aparelhu li. Mensajen di kordenador ta parse li.", st_todo: "Resebidu", st_in_progress: "Na trabadju", st_sent: "Mandadu pa sidadi", st_done: "Kabadu", you: "Bo", coord: "Kordenador", replyPh: "Skrebe un resposta pa kordenador", sendReply: "Manda resposta", noMsgs: "Inda ka ten mensajen. Kordenador ta skrebe-bu li.", newMsg: "Mensajen nobu", contactLabel: "Bu nomi i telefóni o email", contactNote: "(opsional, só si bu kre un resposta)", sending: "Ta manda…", badPhoto: "Ka ta da pa uza es foto. Djobe un JPEG o PNG.", linkNote: "Guarda es link privadu pa sigi bu raportu na otu aparelhu:", limit: "Nu txiga limiti di oji. Pa emerjénsia, liga 911.", failed: "Diskulpa, ka manda. Favor tenta otu bês." },
  ru: { lang: "Язык", title: "Сообщить о проблеме", examples: "Попробуйте пример:", problem: "В чём проблема?", where: "Где это?",
    whereNote: "(необязательно, если указано в сообщении)", msgPh: "например: Большая выбоина напротив 1500 Dorchester Ave, уже две недели.",
    wherePh: "например: 1500 Dorchester Ave, угол Centre St и South St или у станции Ruggles", take: "Сделать фото", upload: "Загрузить фото",
    remove: "Удалить фото", send: "Отправить", empty: "Сначала напишите сообщение или добавьте фото.", working: "Агент проверяет ваше обращение…",
    thanks: "Спасибо, мы получили ваше сообщение. Номер вашего обращения: {id}. Координатор-волонтёр рассмотрит его. Если кто-то в опасности, звоните 911.",
    foot: "Если кто-то в опасности прямо сейчас, звоните 911. Мы работаем в городе Бостон.", mine: "Ваши сообщения", mineNote: "Сообщения, отправленные с этого устройства. Здесь появятся ответы координатора.", st_todo: "Получено", st_in_progress: "В работе", st_sent: "Отправлено в город", st_done: "Готово", you: "Вы", coord: "Координатор", replyPh: "Напишите ответ координатору", sendReply: "Отправить ответ", noMsgs: "Сообщений пока нет. Координатор напишет вам здесь.", newMsg: "Новое сообщение", contactLabel: "Ваше имя и телефон или email", contactNote: "(необязательно, только если хотите получить ответ)", sending: "Отправка…", badPhoto: "Эту фотографию нельзя использовать. Попробуйте JPEG или PNG.", linkNote: "Сохраните эту личную ссылку, чтобы следить за сообщением с другого устройства:", limit: "Сегодняшний лимит исчерпан. В экстренных случаях звоните 911.", failed: "Не удалось отправить. Попробуйте ещё раз." },
  fr: { lang: "Langue", title: "Signaler un problème", examples: "Essayez un exemple :", problem: "Quel est le problème ?", where: "Où est-ce ?",
    whereNote: "(facultatif si c'est déjà dans votre message)", msgPh: "ex. : Gros nid-de-poule devant le 1500 Dorchester Ave, depuis deux semaines.",
    wherePh: "ex. : 1500 Dorchester Ave, le coin de Centre St et South St, ou devant la station Ruggles", take: "Prendre une photo", upload: "Envoyer une photo",
    remove: "Retirer la photo", send: "Envoyer le signalement", empty: "Écrivez d'abord un message ou ajoutez une photo.", working: "L'agent vérifie votre signalement…",
    thanks: "Merci, nous l'avons bien reçu. Votre numéro de signalement est {id}. Un coordinateur bénévole va l'examiner. Si quelqu'un est en danger, appelez le 911.",
    foot: "Si quelqu'un est en danger en ce moment, appelez le 911. Nous couvrons la ville de Boston.", mine: "Vos signalements", mineNote: "Signalements envoyés depuis cet appareil. Les messages du coordinateur s'affichent ici.", st_todo: "Reçu", st_in_progress: "En cours", st_sent: "Transmis à la ville", st_done: "Terminé", you: "Vous", coord: "Coordinateur", replyPh: "Écrivez une réponse au coordinateur", sendReply: "Envoyer la réponse", noMsgs: "Pas encore de message. Le coordinateur vous écrira ici.", newMsg: "Nouveau message", contactLabel: "Votre nom et téléphone ou e-mail", contactNote: "(facultatif, seulement si vous souhaitez une réponse)", sending: "Envoi…", badPhoto: "Cette photo ne peut pas être utilisée. Essayez un JPEG ou un PNG.", linkNote: "Gardez ce lien privé pour suivre votre signalement sur un autre appareil :", limit: "La limite du jour est atteinte. En cas d'urgence, appelez le 911.", failed: "Désolé, l'envoi a échoué. Veuillez réessayer." },
  ar: { lang: "اللغة", title: "الإبلاغ عن مشكلة", examples: "جرّب مثالاً:", problem: "ما هي المشكلة؟", where: "أين هي؟",
    whereNote: "(اختياري إذا كان مذكوراً في رسالتك)", msgPh: "مثال: حفرة كبيرة أمام 1500 Dorchester Ave منذ أسبوعين.",
    wherePh: "مثال: 1500 Dorchester Ave، أو تقاطع Centre St وSouth St، أو خارج محطة Ruggles", take: "التقط صورة", upload: "حمّل صورة",
    remove: "احذف الصورة", send: "أرسل البلاغ", empty: "اكتب رسالة أو أضف صورة أولاً.", working: "يقوم الوكيل بمراجعة بلاغك…",
    thanks: "شكراً، لقد استلمنا بلاغك. رقم بلاغك هو {id}. سيراجعه منسق متطوع. إذا كان أي شخص في خطر، اتصل بالرقم 911.",
    foot: "إذا كان أي شخص في خطر الآن، اتصل بالرقم 911. نحن نخدم مدينة بوسطن.", mine: "بلاغاتك", mineNote: "البلاغات المرسلة من هذا الجهاز. تظهر رسائل المنسق هنا.", st_todo: "تم الاستلام", st_in_progress: "قيد المعالجة", st_sent: "أُرسل إلى المدينة", st_done: "تم", you: "أنت", coord: "المنسق", replyPh: "اكتب ردًا للمنسق", sendReply: "إرسال الرد", noMsgs: "لا توجد رسائل بعد. سيكتب لك المنسق هنا.", newMsg: "رسالة جديدة", contactLabel: "اسمك ورقم هاتفك أو بريدك الإلكتروني", contactNote: "(اختياري، فقط إذا كنت تريد ردًا)", sending: "جارٍ الإرسال…", badPhoto: "لا يمكن استخدام هذه الصورة. جرّب JPEG أو PNG.", linkNote: "احفظ هذا الرابط الخاص لمتابعة بلاغك من جهاز آخر:", limit: "وصلنا إلى حد اليوم. في حالات الطوارئ، اتصل بالرقم 911.", failed: "عذرًا، لم يتم الإرسال. حاول مرة أخرى." },
  so: { lang: "Luqadda", title: "Soo sheeg dhibaato", examples: "Isku day tusaale:", problem: "Waa maxay dhibaatadu?", where: "Xaggee ayay ku taal?",
    whereNote: "(ikhtiyaari haddii ay fariintaada ku jirto)", msgPh: "tusaale: God weyn oo ku yaal 1500 Dorchester Ave hortiisa, laba toddobaad ayuu jiray.",
    wherePh: "tusaale: 1500 Dorchester Ave, geeska Centre St iyo South St, ama meesha ka baxsan saldhigga Ruggles", take: "Sawir qaad", upload: "Soo geli sawir",
    remove: "Ka saar sawirka", send: "Dir warbixinta", empty: "Marka hore qor fariin ama ku dar sawir.", working: "Wakiilku wuxuu hubinayaa warbixintaada…",
    thanks: "Mahadsanid, waan helnay. Lambarka warbixintaadu waa {id}. Iskuduwe tabaruc ah ayaa dib u eegi doona. Haddii qof khatar ku jiro, wac 911.",
    foot: "Haddii qof hadda khatar ku jiro, wac 911. Waxaan u adeegnaa Magaalada Boston.", mine: "Warbixinnadaada", mineNote: "Warbixinnada laga diray qalabkan. Fariimaha isku-duwaha halkan ayay ka muuqdaan.", st_todo: "Waa la helay", st_in_progress: "Waa la shaqeynayaa", st_sent: "Waxaa loo diray magaalada", st_done: "Waa dhammaatay", you: "Adiga", coord: "Isku-duwaha", replyPh: "U qor jawaab isku-duwaha", sendReply: "Dir jawaabta", noMsgs: "Weli fariin ma jirto. Isku-duwaha ayaa halkan kuugu soo qori doona.", newMsg: "Fariin cusub", contactLabel: "Magacaaga iyo taleefankaaga ama iimaylkaaga", contactNote: "(ikhtiyaari, kaliya haddii aad rabto jawaab)", sending: "Waa la dirayaa…", badPhoto: "Sawirkaas lama isticmaali karo. Isku day JPEG ama PNG.", linkNote: "Kaydi xiriirkan gaarka ah si aad warbixintaada ugala socoto qalab kale:", limit: "Waxaan gaarnay xadka maanta. Xaaladaha degdegga ah, wac 911.", failed: "Waan ka xunnahay, lama dirin. Fadlan isku day mar kale." },
};
let formLang = "en";
try { const saved = localStorage.getItem("agent-tester-lang"); if (saved && I18N[saved]) formLang = saved; } catch (e) {}
function T(k) { return (I18N[formLang] && I18N[formLang][k]) || I18N.en[k]; }
function applyLang() {
  const sec = document.getElementById("resident");
  sec.setAttribute("lang", formLang); sec.dir = formLang === "ar" ? "rtl" : "ltr";
  for (const el of sec.querySelectorAll("[data-i18n]")) el.textContent = T(el.dataset.i18n);
  document.getElementById("msg").placeholder = T("msgPh");
  document.getElementById("where").placeholder = T("wherePh");
  document.getElementById("takePhoto").textContent = T("take");
  document.getElementById("uploadPhoto").textContent = T("upload");
  document.getElementById("removePhoto").textContent = T("remove");
  if (typeof renderMine === "function") renderMine();
  document.getElementById("send").textContent = T("send");
}
function setupLang() {
  const sel = document.getElementById("lang");
  for (const [code, name] of LANGS) sel.append(new Option(name, code));
  sel.value = formLang;
  sel.onchange = () => { formLang = sel.value; try { localStorage.setItem("agent-tester-lang", formLang); } catch (e) {} applyLang(); };
  applyLang();
}
