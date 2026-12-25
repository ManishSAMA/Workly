/**
 * The text of the Privacy Notice and the Terms, in English and Hindi.
 *
 * It describes what the code does today. When a feature changes what is stored, shown or deleted,
 * change this file in the same commit, and raise NOTICE_VERSION in the API (privacy/public.py) if
 * people have to accept it again. A lawyer has to check both texts before a public launch.
 */
export type Section = { title: string; body: string[] };
export type Policy = "privacy" | "terms";

export const UPDATED = "2026-12-25";

export const POLICIES: Record<Policy, Record<"en" | "hi", Section[]>> = {
  privacy: {
    en: [
      { title: "What we store", body: [
        "Your phone number, name and language.",
        "If you look for work: your trades, skills, wage, photos, working hours and the area you work in.",
        "If you hire: your hirer name, the jobs you post, their address and photos.",
        "Offers, applications, hires, reviews, reports, and the devices you are signed in on.",
      ] },
      { title: "Who sees your phone number", body: [
        "Nobody, until a hire is confirmed. Then the worker and the hirer see each other's number while the work is running. It disappears from the app when the work is finished or cancelled.",
      ] },
      { title: "Who sees where you are", body: [
        "We use the point you set on the map to measure distance. Other people see your area's name, a distance, and a point moved by up to about 500 metres. A job's street address is shown only to the worker who is hired for it.",
        "Workly does not follow your location in the background.",
      ] },
      { title: "What everybody can see", body: [
        "A published worker profile: name, photo, trades, skills, wage, past work, hours, verification badges and reviews. Pause the profile at any time to hide it.",
        "A hirer's first name, rating and number of finished jobs on the jobs they post.",
      ] },
      { title: "Who else handles your data", body: [
        "The companies that run our database, file storage, and text messages, only to run Workly. Map pictures come from OpenStreetMap servers, which receive your internet address, as with any website.",
        "We do not sell your data and we do not show advertising.",
      ] },
      { title: "Your choices", body: [
        "Download everything we hold about you in Settings, Privacy.",
        "Delete your account in the same place. It is hidden at once and erased after 14 days; until then you can change your mind. Finished hires and reviews you wrote stay, without your name or phone number, because the other person relies on them.",
        "Block anyone. They are not told.",
      ] },
      { title: "Cookies", body: ["Two, and only to keep you signed in. No tracking and no advertising cookies."] },
    ],
    hi: [
      { title: "हम क्या रखते हैं", body: [
        "आपका फ़ोन नंबर, नाम और भाषा।",
        "काम खोजने पर: आपके काम के प्रकार, हुनर, मज़दूरी, फ़ोटो, काम के घंटे और इलाका।",
        "भर्ती करने पर: आपका हायरर नाम, पोस्ट किए काम, उनका पता और फ़ोटो।",
        "ऑफ़र, आवेदन, भर्ती, रिव्यू, शिकायतें और जिन डिवाइस पर आप साइन इन हैं।",
      ] },
      { title: "आपका फ़ोन नंबर कौन देखता है", body: [
        "भर्ती पक्की होने तक कोई नहीं। उसके बाद काम चलने तक कामगार और हायरर एक-दूसरे का नंबर देखते हैं। काम पूरा या रद्द होने पर नंबर ऐप से हट जाता है।",
      ] },
      { title: "आपकी जगह कौन देखता है", body: [
        "दूरी नापने के लिए हम नक्शे पर आपकी चुनी जगह इस्तेमाल करते हैं। दूसरों को इलाके का नाम, दूरी और लगभग 500 मीटर तक खिसकाई हुई जगह दिखती है। काम का पूरा पता केवल रखे गए कामगार को दिखता है।",
        "Workly पीछे से आपकी जगह पर नज़र नहीं रखता।",
      ] },
      { title: "सबको क्या दिखता है", body: [
        "प्रकाशित कामगार प्रोफ़ाइल: नाम, फ़ोटो, काम, हुनर, मज़दूरी, पुराना काम, घंटे, सत्यापन बैज और रिव्यू। छिपाने के लिए प्रोफ़ाइल कभी भी रोकें।",
        "पोस्ट किए काम पर हायरर का पहला नाम, रेटिंग और पूरे हुए कामों की गिनती।",
      ] },
      { title: "आपका डेटा और कौन संभालता है", body: [
        "हमारा डेटाबेस, फ़ाइलें और मैसेज चलाने वाली कंपनियाँ, केवल Workly चलाने के लिए। नक्शे की तस्वीरें OpenStreetMap के सर्वर से आती हैं, जिन्हें किसी भी वेबसाइट की तरह आपका इंटरनेट पता मिलता है।",
        "हम आपका डेटा नहीं बेचते और विज्ञापन नहीं दिखाते।",
      ] },
      { title: "आपके विकल्प", body: [
        "सेटिंग्स, गोपनीयता में जाकर अपना सारा डेटा डाउनलोड करें।",
        "वहीं से खाता हटाएँ। खाता तुरंत छिप जाता है और 14 दिन बाद मिटा दिया जाता है; तब तक आप मन बदल सकते हैं। पूरे हुए काम और आपके लिखे रिव्यू आपके नाम और नंबर के बिना रहते हैं, क्योंकि दूसरा व्यक्ति उन पर निर्भर है।",
        "किसी को भी ब्लॉक करें। उन्हें बताया नहीं जाता।",
      ] },
      { title: "कुकी", body: ["केवल दो, आपको साइन इन रखने के लिए। ट्रैकिंग या विज्ञापन की कोई कुकी नहीं।"] },
    ],
  },
  terms: {
    en: [
      { title: "What Workly is", body: [
        "Workly helps people who need work done find skilled workers nearby. The agreement about the work is between the hirer and the worker. Workly is not the employer and not a party to it.",
      ] },
      { title: "Who can use it", body: ["You must be 18 or older, use your own phone number, and have one account."] },
      { title: "Payment", body: [
        "The hirer pays the worker directly, in cash or by UPI, for the amount shown on the job. Workly does not hold, move or guarantee money, and takes no commission in this version.",
        "Agree on any change of price before the extra work starts.",
      ] },
      { title: "If you hire", body: [
        "Describe the job honestly, give a safe place to work, and pay the agreed amount when the work is done.",
        "Check the finished work. If you do not answer, the work counts as confirmed after a while.",
      ] },
      { title: "If you work", body: [
        "Accept only work you can do, come on time, and hand in an honest photo of the finished work.",
        "Do not do work that needs a licence you do not have.",
      ] },
      { title: "Not allowed", body: [
        "Fake jobs, profiles or reviews, harassment, discrimination, work by children, anything against the law, and asking for money to give somebody a job.",
      ] },
      { title: "Badges and matching", body: [
        "The ranking looks at skill, distance, availability, experience, rating and wage. A badge marked \"Demo verified\" was approved by hand without documents, so check for yourself who you let into your home.",
      ] },
      { title: "If something goes wrong", body: [
        "Report it in the app. We can remove content, and pause or close accounts that break these terms. In danger, call 112 first.",
        "You can delete your account at any time in Settings, Privacy.",
      ] },
    ],
    hi: [
      { title: "Workly क्या है", body: [
        "Workly काम करवाने वालों को पास के हुनरमंद कामगारों से मिलाता है। काम का समझौता हायरर और कामगार के बीच होता है। Workly मालिक नहीं है और उस समझौते का हिस्सा नहीं है।",
      ] },
      { title: "कौन इस्तेमाल कर सकता है", body: ["आपकी उम्र 18 साल या ज़्यादा हो, फ़ोन नंबर आपका अपना हो, और खाता एक ही हो।"] },
      { title: "भुगतान", body: [
        "हायरर कामगार को सीधे नकद या UPI से, काम पर लिखी रकम देता है। Workly पैसा न रखता है, न भेजता है, न उसकी गारंटी देता है, और इस संस्करण में कोई कमीशन नहीं लेता।",
        "दाम में कोई भी बदलाव अतिरिक्त काम शुरू होने से पहले तय करें।",
      ] },
      { title: "अगर आप भर्ती करते हैं", body: [
        "काम का सही ब्योरा दें, काम की सुरक्षित जगह दें, और काम पूरा होने पर तय रकम दें।",
        "पूरा हुआ काम जाँचें। जवाब न देने पर कुछ समय बाद काम पक्का मान लिया जाता है।",
      ] },
      { title: "अगर आप काम करते हैं", body: [
        "वही काम लें जो आप कर सकते हैं, समय पर पहुँचें, और पूरे काम की सही फ़ोटो दें।",
        "जिस काम के लिए लाइसेंस चाहिए और आपके पास नहीं है, वह काम न करें।",
      ] },
      { title: "क्या मना है", body: [
        "नकली काम, प्रोफ़ाइल या रिव्यू, परेशान करना, भेदभाव, बच्चों से काम, कोई भी गैरकानूनी काम, और काम देने के बदले पैसे माँगना।",
      ] },
      { title: "बैज और मिलान", body: [
        "क्रम हुनर, दूरी, उपलब्धता, अनुभव, रेटिंग और मज़दूरी से बनता है। \"डेमो सत्यापित\" बैज बिना कागज़ात के हाथ से मंज़ूर हुआ है, इसलिए घर में बुलाने से पहले खुद जाँच लें।",
      ] },
      { title: "कुछ गलत हो तो", body: [
        "ऐप में शिकायत करें। हम सामग्री हटा सकते हैं और नियम तोड़ने वाले खाते रोक या बंद कर सकते हैं। खतरे में पहले 112 पर कॉल करें।",
        "सेटिंग्स, गोपनीयता में जाकर खाता कभी भी हटा सकते हैं।",
      ] },
    ],
  },
};
