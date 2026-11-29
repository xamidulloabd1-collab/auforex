-- Forex Knowledge Challenge — the platform's first official challenge (data only, idempotent).
-- Generated from content/forex-knowledge-challenge.json: 30 questions, 2 per video lesson 1–15,
-- each linked to its lesson by course title and lesson number (NULL where the lesson does not exist).
-- Runs once: nothing happens if a challenge with this slug already exists (an admin may have edited it).
-- startsAt = now + 10 minutes, so the challenge opens only after the deployment that serves the timed
-- quiz is live (the previous deployment keeps serving while this migration runs during the build).

INSERT INTO "Achievement" ("id", "code", "title", "description", "icon", "createdAt") VALUES
  ('ach_first_challenge', 'FIRST_CHALLENGE', $fkc$Challenge ishtirokchisi$fkc$, $fkc$Birinchi challenge topshirig‘ini yubordingiz$fkc$, 'flag', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  ('ach_perfect_quiz', 'PERFECT_QUIZ', $fkc$Bilimdon$fkc$, $fkc$Bilim testida maksimal ball oldingiz$fkc$, 'target', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  ('ach_challenge_passed', 'CHALLENGE_PASSED', $fkc$Muvaffaqiyatli natija$fkc$, $fkc$Challenge’ni muvaffaqiyatli yakunladingiz$fkc$, 'badge-check', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
ON CONFLICT ("code") DO NOTHING;

DO $migration$
DECLARE
  cid text := 'ch_forex_knowledge_challenge';
  course_title text := $fkc$Forex trading: noldan natijagacha$fkc$;
BEGIN
  IF EXISTS (SELECT 1 FROM "Challenge" WHERE "slug" = $fkc$forex-knowledge-challenge$fkc$) THEN
    RETURN;
  END IF;

  INSERT INTO "Challenge" ("id", "slug", "title", "summary", "description", "type", "status", "objectives", "requirements",
    "startsAt", "endsAt", "maxScore", "passingScore", "allowAttachment", "showLeaderboard", "coverKey", "level", "isFree",
    "timeLimitMinutes", "xpPerCorrect", "createdAt", "updatedAt")
  VALUES (cid, $fkc$forex-knowledge-challenge$fkc$, $fkc$Forex Knowledge Challenge$fkc$, $fkc$Birinchi 15 ta video dars asosida moliyaviy bozorlar va tahliliy bilimlaringizni sinovdan o‘tkazing.$fkc$,
    $fkc$AU Forex Academy’ning birinchi rasmiy challenge’i. Test «Forex trading: noldan natijagacha» kursining 1–15-video darslari asosida tuzilgan: har bir darsdan 2 tadan, jami 30 ta savol.

Test yakunlangach har bir savolning to‘g‘ri javobi, tushuntirishi va takrorlash uchun tavsiya etilgan video darslar ko‘rsatiladi.$fkc$,
    'QUIZ', 'PUBLISHED', ARRAY[$fkc$1–15-darslardagi asosiy tushunchalarni mustahkamlash$fkc$, $fkc$Texnik va fundamental tahlil atamalarini to‘g‘ri tushunish$fkc$, $fkc$Risk va savdo intizomi qoidalarini anglash$fkc$]::text[],
    ARRAY[$fkc$Ro‘yxatdan o‘tgan bo‘lish (bepul)$fkc$, $fkc$1–15-video darslarni oldindan ko‘rib chiqish tavsiya etiladi$fkc$, $fkc$Real pul, depozit yoki real savdo talab qilinmaydi$fkc$]::text[],
    (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + interval '10 minutes', TIMESTAMP '2027-12-31 18:59:00', 100, 70, false, false,
    $fkc$bundled/covers/forex-knowledge-challenge.jpg$fkc$, 'BEGINNER', true, 20, 10,
    CURRENT_TIMESTAMP AT TIME ZONE 'UTC', CURRENT_TIMESTAMP AT TIME ZONE 'UTC');

  INSERT INTO "ChallengeQuestion" ("id", "challengeId", "order", "prompt", "options", "correctIndex", "explanation", "points", "lessonId", "createdAt", "updatedAt")
  SELECT 'chq_fkc_' || lpad(v.n::text, 2, '0'), cid, v.n - 1, v.prompt, v.options, v.correct, v.explanation, 1,
    (SELECT l."id" FROM "Lesson" l JOIN "Course" c ON c."id" = l."courseId" WHERE c."title" = course_title AND l."order" = v.lesson LIMIT 1),
    CURRENT_TIMESTAMP AT TIME ZONE 'UTC', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
  FROM (VALUES
    (1, 1, $fkc$1-darsga ko‘ra, EUR/USD juftligida narx 1 pipsga o‘zgarsa, 0.1 lot hajmli bitim natijasi qanchaga o‘zgaradi?$fkc$,
      ARRAY[$fkc$1 $$fkc$, $fkc$10 $$fkc$, $fkc$0.1 $$fkc$, $fkc$100 $$fkc$]::text[], 0,
      $fkc$Darsdagi jadval bo‘yicha EUR/USD’da 1 pips harakatda 1 lot = 10 $, 0.1 lot = 1 $, 0.01 lot = 0.1 $. Lot hajmi qancha katta bo‘lsa, har bir pipsdagi foyda yoki zarar ham shuncha katta bo‘ladi — shuning uchun bitim hajmi risk bilan birga tanlanadi.$fkc$),
    (2, 1, $fkc$1-darsdagi ta’rifga ko‘ra, spred nima?$fkc$,
      ARRAY[$fkc$Sotib olish va sotish narxlari yig‘indisi — bitim ochilganda hisobga qo‘shiladigan bonus$fkc$, $fkc$Sotib olish va sotish narxlari orasidagi farq — broker har bir bitimdan oladigan haq$fkc$, $fkc$Bitim yopilganda broker qaytarib beradigan kafolatlangan foyda$fkc$, $fkc$Kun davomidagi eng yuqori va eng past narx orasidagi farq$fkc$]::text[], 1,
      $fkc$Spred — sotib olish va sotish narxlari orasidagi farq. Darsdagi misolda 1.2614 va 1.2612 narxlari orasidagi farq 2 pips. Bu broker har bir bitimdan oladigan haq bo‘lib, har bir savdoning xarajatiga kiradi.$fkc$),
    (3, 2, $fkc$Yapon shami qaysi to‘rt narxni ko‘rsatadi?$fkc$,
      ARRAY[$fkc$Faqat ochilish va yopilish — maksimum va minimum shamda ko‘rinmaydi$fkc$, $fkc$Spred, lot, pips va kredit yelkasi qiymatlari$fkc$, $fkc$Ochilish, yopilish, maksimum va minimum$fkc$, $fkc$O‘rtacha narx, savdo hajmi, foiz o‘zgarishi va vaqt$fkc$]::text[], 2,
      $fkc$Darsdagi slaydda har bir sham to‘rt narxdan tuzilishi ko‘rsatilgan: ochilish, yopilish, maksimum va minimum. Shamning tanasi ochilish va yopilish orasini, uchlari esa davr ichidagi maksimum va minimumni ko‘rsatadi.$fkc$),
    (4, 2, $fkc$2-darsda sham modellari va darajalar haqida qaysi fikr ta’kidlandi?$fkc$,
      ARRAY[$fkc$To‘g‘ri topilgan sham modeli har doim foyda keltiradi, shuning uchun riskni hisoblash shart emas$fkc$, $fkc$Trend chizig‘i to‘g‘ri chizilsa, stop loss qo‘yish kerak bo‘lmaydi$fkc$, $fkc$Sham modellari faqat kunlik grafikda ishlaydi, kichik taymfreymlarda ahamiyatsiz$fkc$, $fkc$Bozorda hech narsa 100% aniq emas — shoshmasdan, qoidalarga amal qilib ishlash kerak$fkc$]::text[], 3,
      $fkc$Darsda bozorda hech narsa 100% aniq emasligi aytiladi: sham modellari va darajalar faqat ehtimolni ko‘rsatadi. Shuning uchun shoshmasdan, qoidalarga amal qilib va riskni nazorat qilib ishlash kerak.$fkc$),
    (5, 3, $fkc$SELL (sotish) bitimi ochilgandan keyin qachon foyda keltiradi?$fkc$,
      ARRAY[$fkc$Narx bitim ochilgan joydan pastga tushganda$fkc$, $fkc$Narx bitim ochilgan joydan yuqoriga ko‘tarilganda$fkc$, $fkc$Narx bitim ochilgan joyda o‘zgarmay turganda$fkc$, $fkc$Faqat savdo sessiyasi yopilganda, narxdan qat’i nazar$fkc$]::text[], 0,
      $fkc$3-darsda tushuntirilganidek, BUY (sotib olish) bitimi narx ko‘tarilganda, SELL (sotish) bitimi esa narx pastga tushganda foyda keltiradi. Narx kutilganiga teskari yo‘nalsa, bitim zararga ishlaydi.$fkc$),
    (6, 3, $fkc$Uchburchak (siqilish) modelida narx qanday harakatlanadi?$fkc$,
      ARRAY[$fkc$Narx doim bir xil kenglikdagi kanalda qoladi va undan hech qachon chiqmaydi$fkc$, $fkc$Tebranishlar tobora torayadi, so‘ng narx bir tomonga kuchli chiqib ketadi$fkc$, $fkc$Tebranishlar kengayib boradi, narx esa faqat yuqoriga chiqadi$fkc$, $fkc$Model faqat yangilik vaqtida paydo bo‘ladi va darhol yo‘qoladi$fkc$]::text[], 1,
      $fkc$Uchburchakda narx tebranishi torayib boradi. Darsdagi misolda narx qisilib-qisilib borib, oxirida uchburchakni pastga yorib o‘tgan va kuchli harakat qilgan.$fkc$),
    (7, 4, $fkc$4-darsga ko‘ra, stop loss nima uchun har bir bitimda qo‘yilishi kerak?$fkc$,
      ARRAY[$fkc$Bitim albatta foyda bilan yopilishini kafolatlash va zararni nolga tushirish uchun$fkc$, $fkc$Bitim ochilish narxini pasaytirib, spredni kamaytirish uchun$fkc$, $fkc$Bitim zararga ketsa, zararni oldindan belgilangan darajada cheklash uchun$fkc$, $fkc$Broker bitimni tezroq ochishi uchun majburiy to‘lov sifatida$fkc$]::text[], 2,
      $fkc$Har qanday bitim zararga ketishi mumkin. Stop loss belgilangan darajada bitimni avtomatik yopib, katta zararning oldini oladi. Take profit esa narx maqsadga yetganda bitimni foyda bilan avtomatik yopadi.$fkc$),
    (8, 4, $fkc$RSI indikatorida darsda qaysi ikki daraja asosiy chegaralar sifatida ko‘rsatildi?$fkc$,
      ARRAY[$fkc$100 va 0$fkc$, $fkc$61.8 va 38.2$fkc$, $fkc$90 va 10$fkc$, $fkc$70 va 30$fkc$]::text[], 3,
      $fkc$Darsda RSI’da 70 va 30 darajalari belgilanib, narx shu chegaralarga yetganda e’tibor berish ko‘rsatildi. Shu bilan birga faqat indikatorga 100% tayanib bo‘lmasligi ham ta’kidlandi.$fkc$),
    (9, 5, $fkc$5-darsdagi trend strategiyasida yo‘nalish (trend) qayerda aniqlanadi va savdo qaysi grafikda olib boriladi?$fkc$,
      ARRAY[$fkc$Trend katta taymfreymda aniqlanadi, savdo 1 soatlik grafikda olib boriladi$fkc$, $fkc$Trend 1 daqiqalik grafikda aniqlanadi, savdo oylik grafikda olib boriladi$fkc$, $fkc$Trend aniqlanmaydi — kirish faqat yangiliklar bo‘yicha qilinadi$fkc$, $fkc$Ikkalasi ham faqat 5 daqiqalik grafikda, katta taymfreymga qaralmaydi$fkc$]::text[], 0,
      $fkc$Strategiyada avval bozor yo‘nalishi katta taymfreymda aniqlanadi, kirish nuqtasi esa 1 soatlik grafikda qidiriladi. Shunday qilib savdo katta trend yo‘nalishida ochiladi.$fkc$),
    (10, 5, $fkc$Trend strategiyasida trendga qarshi kamida nechta bir xil rangli sham ketma-ket hosil bo‘lishi kerak?$fkc$,
      ARRAY[$fkc$Bitta sham yetarli — trendga qarshi birinchi shamda kiriladi$fkc$, $fkc$Kamida uchta$fkc$, $fkc$Kamida o‘nta — undan kam bo‘lsa signal hisoblanmaydi$fkc$, $fkc$Shamlar soni ahamiyatsiz, faqat rangi muhim$fkc$]::text[], 1,
      $fkc$Darsdagi qoida bo‘yicha trendga qarshi kamida uchta bir xil rangli sham ketma-ket kelishi kerak (beshta yoki undan ko‘p bo‘lsa ham hisoblanadi). Shundan keyin kirish signali kutiladi; stop loss va take profit oldindan belgilanadi.$fkc$),
    (11, 6, $fkc$«Power of Three» modelida bozor harakatining uch bosqichi qaysi tartibda keladi?$fkc$,
      ARRAY[$fkc$Distributsiya → konsolidatsiya → manipulyatsiya$fkc$, $fkc$Manipulyatsiya → distributsiya → konsolidatsiya$fkc$, $fkc$Konsolidatsiya → manipulyatsiya → distributsiya$fkc$, $fkc$Konsolidatsiya → distributsiya → manipulyatsiya$fkc$]::text[], 2,
      $fkc$Avval bozor konsolidatsiyada (flat) turadi, so‘ng yolg‘on harakat — manipulyatsiya bo‘ladi, undan keyin asosiy yo‘nalishdagi harakat — distributsiya boshlanadi. Shuning uchun birinchi chiqishga shoshilib kirish xavfli bo‘lishi mumkin.$fkc$),
    (12, 6, $fkc$6-darsda Fibonacci vositasi asosan qaysi maqsadda ishlatildi?$fkc$,
      ARRAY[$fkc$Brokerni tanlash va savdo hisobining turini aniqlash uchun$fkc$, $fkc$Spred va komissiya miqdorini oldindan hisoblash uchun$fkc$, $fkc$Iqtisodiy yangiliklar chiqadigan vaqtni aniqlash uchun$fkc$, $fkc$Yorib o‘tishdan keyin take profit darajalarini topish uchun$fkc$]::text[], 3,
      $fkc$Darsda daraja yorib o‘tilib, narx ko‘tarilganidan keyin take profitni qayerga qo‘yish masalasi Fibonacci yordamida hal qilindi: Fibonacci harakatga tortilib, uning darajalari maqsad sifatida ishlatildi.$fkc$),
    (13, 7, $fkc$Iqtisodiy kalendarda yangilikning muhimlik darajasi qanday ko‘rsatiladi?$fkc$,
      ARRAY[$fkc$Yulduzchalar bilan — uch yulduzcha eng muhim yangilikni bildiradi$fkc$, $fkc$Shrift rangi bilan — qizil rangdagi yangilik har doim narxni tushiradi$fkc$, $fkc$Yangilik matnining uzunligi bilan — uzun matn muhimroq$fkc$, $fkc$Muhimlik ko‘rsatilmaydi, barcha yangiliklar bir xil ta’sir qiladi$fkc$]::text[], 0,
      $fkc$Investing.com kalendarida har bir yangilikning muhimligi yulduzchalar bilan belgilanadi; darsda uch yulduzchali yangiliklarga alohida e’tibor berish kerakligi aytildi. Kalendarda Actual (haqiqiy), Forecast (prognoz) va Previous (oldingi) ko‘rsatkichlar ham bor.$fkc$),
    (14, 7, $fkc$7-darsga ko‘ra, yangilikka qarab savdo qilishda nimani yodda tutish kerak?$fkc$,
      ARRAY[$fkc$Yangilik chiqishi bilan narx har doim prognoz tomonga ketadi, shuning uchun stop loss shart emas$fkc$, $fkc$Bozor kutilganga qarshi ketishi mumkin — stop loss va take profit bilan puxta kirish kerak$fkc$, $fkc$Uch yulduzchali yangilikda kafolatlangan foyda bor — hajmni oshirish kerak$fkc$, $fkc$Yangilik vaqtida bozor yopiq bo‘ladi, shuning uchun savdo qilib bo‘lmaydi$fkc$]::text[], 1,
      $fkc$Darsda yangilik bo‘yicha savdoning xavfli tomoni aytildi: kutilgan tahlilga qaramay narx kun bo‘yi qarshi tomonga ketishi mumkin. Shuning uchun savdoga puxta kirish, stop loss va take profitni o‘z joyiga qo‘yish kerak.$fkc$),
    (15, 8, $fkc$8-darsdagi «2–3 savdosi»da kirish zonasi qanday aniqlanadi?$fkc$,
      ARRAY[$fkc$1–2 to‘lqiniga Fibonacci tortilib, 2.618 darajasida kiriladi$fkc$, $fkc$RSI 70 dan oshgan zahoti, to‘lqinlarga qaramasdan kiriladi$fkc$, $fkc$0–1 to‘lqiniga Fibonacci tortiladi, 0.618 darajasi kirish zonasi bo‘ladi$fkc$, $fkc$Kunlik shamning ochilish narxida, Fibonacci’siz kiriladi$fkc$]::text[], 2,
      $fkc$Darsdagi qoida: 0–1 to‘lqiniga Fibonacci tortiladi va 0.618 darajasi kirish zonasi bo‘ladi. Bu 2-to‘lqindagi qaytishda trend yo‘nalishida kirish imkonini beradi.$fkc$),
    (16, 8, $fkc$«2–3 savdosi»da take profit maqsadlari qayerda belgilanadi?$fkc$,
      ARRAY[$fkc$0–1 to‘lqiniga tortilgan Fibonacci’ning 0.236 va 0.382 darajalarida$fkc$, $fkc$Faqat bitim ochilgan narxda, foyda bosqichma-bosqich olinmaydi$fkc$, $fkc$Stop loss bilan bir xil darajada, ya’ni 0.786 da$fkc$, $fkc$1–2 to‘lqiniga tortilgan Fibonacci’ning 1; 1.618 va 2.618 darajalarida$fkc$]::text[], 3,
      $fkc$Ekrandagi qoida bo‘yicha maqsadlar 1–2 to‘lqiniga tortilgan Fibonacci’ning 1; 1.618 va 2.618 darajalarida bosqichma-bosqich belgilanadi.$fkc$),
    (17, 9, $fkc$9-darsga ko‘ra, likvidlik hali olinmagan (yechilmagan) bo‘lsa, nima qilish tavsiya etildi?$fkc$,
      ARRAY[$fkc$Likvidlik olinmaguncha savdoga kirmaslik$fkc$, $fkc$Darhol eng katta hajmda kirish — likvidlik keyin ahamiyatsiz$fkc$, $fkc$Stop lossni olib tashlash, chunki likvidlik uni urib ketadi$fkc$, $fkc$Grafikni yopib, faqat yangiliklarga qarab kirish$fkc$]::text[], 0,
      $fkc$Bir necha marta tegilgan cho‘qqi va tublar ortida stop buyurtmalar — likvidlik to‘planadi. Narx ko‘pincha avval shu likvidlikni olib o‘tadi, shuning uchun darsda likvidlik yechilmaguncha savdoga shoshilmaslik tavsiya etildi.$fkc$),
    (18, 9, $fkc$9-darsga ko‘ra, daraja qachon buzilgan hisoblanadi?$fkc$,
      ARRAY[$fkc$Shamning soyasi darajaga tegishi yoki undan o‘tishi bilan$fkc$, $fkc$Sham tanasi bilan daraja ortida yopilganda$fkc$, $fkc$Narx darajaga bir necha pips yaqinlashishi bilan$fkc$, $fkc$Daraja chizilganidan bir soat o‘tgach, narxdan qat’i nazar$fkc$]::text[], 1,
      $fkc$Darsda daraja faqat sham tanasi bilan buzib o‘tilganda buzilgan hisoblanishi aytildi; tanasi bilan buzmasa (faqat soyasi o‘tsa), daraja buzilmagan hisoblanadi.$fkc$),
    (19, 10, $fkc$10-darsga ko‘ra, narx order blok hududiga qaytib kelganda nima kutiladi?$fkc$,
      ARRAY[$fkc$Narx order blokni albatta yorib o‘tib, qaytmasdan ketishi$fkc$, $fkc$Bozorning to‘xtab qolishi va savdo vaqtincha yopilishi$fkc$, $fkc$Bo‘shliqni to‘ldirib, order blokdan reaksiya berishi$fkc$, $fkc$Spredning nolga tushishi va komissiya olinmasligi$fkc$]::text[], 2,
      $fkc$Order blok — kuchli impuls boshlangan hudud. Darsda narx keyinchalik shu hududga qaytib, qoldirilgan bo‘shliqni qoplagach order blokdan reaksiya olishi ko‘rsatildi; bir marta ishlatilgan order blokdan qayta foydalanilmaydi.$fkc$),
    (20, 10, $fkc$Bozor strukturasida BOS va CHoCH qisqartmalari nimani bildiradi?$fkc$,
      ARRAY[$fkc$BOS — sotib olish signali, CHoCH — sotish signali$fkc$, $fkc$BOS — broker xizmati, CHoCH — bitim uchun olinadigan komissiya$fkc$, $fkc$Ikkalasi ham RSI kabi indikatorlarning qisqa nomi$fkc$, $fkc$BOS — struktura buzilishi, CHoCH — xarakter o‘zgarishi$fkc$]::text[], 3,
      $fkc$Darsda BOS (Break of Structure) — struktura buzilishi, CHoCH (Change of Character) — bozor xarakterining o‘zgarishi sifatida ko‘rsatildi. Ular bozor strukturasini o‘qishda ishlatiladi.$fkc$),
    (21, 11, $fkc$11-darsda iqtisodiy yangiliklarni kuzatish uchun qaysi kalendarlar ko‘rsatildi?$fkc$,
      ARRAY[$fkc$Investing.com va Forex Factory$fkc$, $fkc$Faqat TradingView’ning yangiliklar lentasi$fkc$, $fkc$Telegram’dagi signal kanallari$fkc$, $fkc$Brokerning reklama va bonus sahifasi$fkc$]::text[], 0,
      $fkc$Amaliy darsda haftaning muhim yangiliklari Investing.com va Forex Factory iqtisodiy kalendarlarida topildi va yangilik chiqishidan oldin va keyin narx harakati muhokama qilindi.$fkc$),
    (22, 11, $fkc$11-darsdagi XAU/USD amaliy tahlilida qaysi vositalar birgalikda qo‘llandi?$fkc$,
      ARRAY[$fkc$Faqat RSI indikatori va uning 70/30 darajalari$fkc$, $fkc$Order blok zonasi va Fibonacci darajalari$fkc$, $fkc$Faqat yangiliklar — grafikka qaralmadi$fkc$, $fkc$Hech qanday vosita ishlatilmadi, faqat taxmin qilindi$fkc$]::text[], 1,
      $fkc$Grafikda order blok zonasi belgilanib, Fibonacci darajalari bilan birga ko‘rib chiqildi. Bir nechta vosita bir joyda mos kelsa, tahlil kuchliroq bo‘ladi.$fkc$),
    (23, 12, $fkc$12-darsdagi misolda ketma-ket uchta order blok hosil bo‘lganda qaysi biri ishlatildi?$fkc$,
      ARRAY[$fkc$Eng pastdagisi$fkc$, $fkc$O‘rtadagisi$fkc$, $fkc$Eng yuqoridagisi$fkc$, $fkc$Ulardan hech biri$fkc$]::text[], 2,
      $fkc$Darsdagi qoida bo‘yicha ketma-ket uchta order blok kelsa, eng yuqoridagisi olinadi. Order blokdan foydalanishdan oldin uning qoidalarini yaxshilab tushunib olish kerakligi ham aytildi.$fkc$),
    (24, 12, $fkc$12-darsga ko‘ra, tublar ostidagi likvidlik olingandan (yechilgandan) keyin narxdan nima kutish mumkin?$fkc$,
      ARRAY[$fkc$Narx har doim pasayishda davom etadi va qaytmaydi$fkc$, $fkc$Narx o‘sha joyda to‘xtab, kun oxirigacha harakatlanmaydi$fkc$, $fkc$Likvidlik narxga hech qanday ta’sir qilmaydi$fkc$, $fkc$Yuqoriga reaksiya berib ko‘tarilishi ehtimoli$fkc$]::text[], 3,
      $fkc$Darsdagi misolda likvidlik yechilgach narx pastdan ko‘tarilib ketishi ehtimoli ko‘rsatildi. Bu faqat ehtimol: tasdiqsiz kirmaslik va stop lossni oldindan belgilash kerak.$fkc$),
    (25, 13, $fkc$13-darsda savdoga kirish uchun qanday qoida aytildi?$fkc$,
      ARRAY[$fkc$Kamida ikkita sabab (tasdiq) bo‘lmasa, savdoga kirilmaydi$fkc$, $fkc$Har kuni kamida o‘nta bitim ochish kerak, aks holda tajriba oshmaydi$fkc$, $fkc$Bitta signal yetarli — qo‘shimcha tasdiq vaqtni yo‘qotadi$fkc$, $fkc$Boshqalar tavsiya qilgan signal bo‘yicha darhol kirish kerak$fkc$]::text[], 0,
      $fkc$Darsda savdo intizomi haqida gap borib, savdoga kirish uchun kamida ikkita sabab bo‘lmasa kirmaslik qoidasi aytildi. Bir nechta usulning bir joyda mos kelishi kirishni tasdiqlaydi va ortiqcha bitimlardan saqlaydi.$fkc$),
    (26, 13, $fkc$13-darsda BOS (struktura buzilishi) dan keyin kirish nuqtasi qachon qidirildi?$fkc$,
      ARRAY[$fkc$Struktura buzilgan zahoti, narx qaytishini kutmasdan va tasdiqsiz$fkc$, $fkc$Narx orqaga qaytganda (otkat), Fibonacci va trend chizig‘i bilan tasdiqlanib$fkc$, $fkc$Faqat bir hafta o‘tgandan keyin, narx qayerda bo‘lishidan qat’i nazar$fkc$, $fkc$BOS’dan keyin savdo qilinmaydi — struktura buzilishi har doim yomon belgi$fkc$]::text[], 1,
      $fkc$Struktura buzilgandan keyin narx orqaga qaytganda (otkat) kirish nuqtasi qidiriladi; darsda kirish Fibonacci darajalari va trend chizig‘ining buzilishi bilan tasdiqlandi.$fkc$),
    (27, 14, $fkc$14-darsga ko‘ra, Fibonacci bilan ishlashdan oldin grafikda birinchi navbatda nima belgilanadi?$fkc$,
      ARRAY[$fkc$RSI indikatori va uning 70/30 darajalari$fkc$, $fkc$Spred, komissiya va lot hajmi$fkc$, $fkc$Buy-side va sell-side likvidlik (BSL va SSL)$fkc$, $fkc$Savdo sessiyalarining ochilish vaqtlari$fkc$]::text[], 2,
      $fkc$Darsda birinchi o‘rinda buy-side (BSL) va sell-side (SSL) likvidlik darajalarini topib olish kerakligi aytildi; Fibonacci bilan ishlash shundan keyin boshlanadi.$fkc$),
    (28, 14, $fkc$Grafikda BSL (buy-side likvidlik) odatda qayerda joylashadi?$fkc$,
      ARRAY[$fkc$Tublar (minimumlar) ostida$fkc$, $fkc$Grafikning aynan o‘rtasida, o‘rtacha narxda$fkc$, $fkc$Faqat yangilik chiqqan shamning ichida$fkc$, $fkc$Cho‘qqilar (maksimumlar) ustida$fkc$]::text[], 3,
      $fkc$BSL — cho‘qqilar ustidagi likvidlik, SSL — tublar ostidagi likvidlik. 14-darsdagi GBP/USD misolida BSL yuqoridagi, SSL esa pastdagi darajada belgilangan.$fkc$),
    (29, 15, $fkc$15-darsda narx zonaga yetib kelgach, savdoga kirishdan oldin tasdiq qayerda qidirildi?$fkc$,
      ARRAY[$fkc$Kichik taymfreymga o‘tib$fkc$, $fkc$Faqat oylik grafikda, kichik taymfreymga o‘tmasdan$fkc$, $fkc$Iqtisodiy kalendarda, grafikka qaramasdan$fkc$, $fkc$Tasdiq qidirilmadi — narx zonaga tegishi bilan kirildi$fkc$]::text[], 0,
      $fkc$Darsda zona ishlagach kichik taymfreymga o‘tib, u yerda tasdiq olingandan keyin savdoga kirish ko‘rsatildi.$fkc$),
    (30, 15, $fkc$15-darsga ko‘ra, narx zonaga yetib kelishi bilan darhol savdoga kirish to‘g‘rimi?$fkc$,
      ARRAY[$fkc$Ha — zona har doim ishlaydi, tasdiq kutish shart emas$fkc$, $fkc$Yo‘q — zona tasdiqlanganidan keyingina savdoga kiriladi$fkc$, $fkc$Ha — faqat lot hajmini oshirib kirish kerak$fkc$, $fkc$Yo‘q — zonalar umuman ishlatilmaydi, faqat yangilikka qaraladi$fkc$]::text[], 1,
      $fkc$Darsda zona tasdiqlanganidan keyingina savdoga kirish kerakligi ta’kidlandi. Tasdiqsiz kirish narx zonani yorib o‘tgan holatlarda ortiqcha zararga olib kelishi mumkin.$fkc$)
  ) AS v(n, lesson, prompt, options, correct, explanation);
END
$migration$;
