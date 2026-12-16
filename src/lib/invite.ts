/** Remembers an invite while a visitor looks around before joining. Kept in this browser tab only. */
const KEY = "graas-invite";
export function keepInvite(code: string | null | undefined) {
  const c = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  try {
    if (c) sessionStorage.setItem(KEY, c);
    return c || sessionStorage.getItem(KEY) || "";
  } catch {
    return c;
  }
}
export function clearInvite() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}
export const inviteLink = (code: string) => `${typeof window === "undefined" ? "https://graas.org.in" : window.location.origin}/r/${code}`;

/** Where an invite for each kind of person opens. Used by /r/[code]/[to]. */
export const INVITE_PATH: Record<string, string> = {
  professional: "/join?plan=professional-annual",
  college: "/chapters/apply?kind=college",
  school: "/chapters/apply?kind=school",
  company: "/join?plan=industry-annual",
  expert: "/studio",
};

export type InviteFor = "student" | "professional" | "college" | "school" | "company" | "expert";
export type InviteLang = "en" | "mr" | "hi";
export const INVITE_FOR: { id: InviteFor; label: string }[] = [
  { id: "student", label: "College student" },
  { id: "professional", label: "Professional or faculty" },
  { id: "college", label: "College, for a chapter" },
  { id: "school", label: "School, for a chapter" },
  { id: "company", label: "Company" },
  { id: "expert", label: "Expert or trainer" },
];
export const INVITE_LANG: { id: InviteLang; label: string }[] = [{ id: "en", label: "English" }, { id: "mr", label: "मराठी" }, { id: "hi", label: "हिन्दी" }];

/* The words for WhatsApp. *Stars* make bold text there. Only what a person can check on graas.org.in, and no prices
   except what is free. Only signs that every phone and WhatsApp Web shows correctly. */
type Words = { title: string; lead: string; points: string[]; ask: string; end?: string };
const OPEN: Record<InviteLang, { member: string; staff: string; reply: string }> = {
  en: { member: "I am part of GRAAS, and I think it will be useful for you too.", staff: "This is an invitation from the GRAAS team.", reply: "Any question? Just reply here." },
  mr: { member: "मी GRAAS चा भाग आहे. तुम्हालाही याचा नक्की उपयोग होईल.", staff: "GRAAS टीमकडून तुम्हाला हे आमंत्रण.", reply: "काही विचारायचे असेल तर इथेच मेसेज करा." },
  hi: { member: "मैं GRAAS का हिस्सा हूँ। यह आपके लिए भी उपयोगी रहेगा।", staff: "GRAAS टीम की ओर से आपको यह आमंत्रण।", reply: "कोई सवाल हो तो यहीं मैसेज करें।" },
};
const WORDS: Record<InviteLang, Record<InviteFor, Words>> = {
  en: {
    student: { title: "You are invited to join GRAAS", lead: "What you get as a student member:", points: ["A verified member ID and a membership certificate", "GRAAS Robo Lab: work a robot arm, a motor and a PLC on your phone, and earn a certificate", "Quizzes and a Skill Series, with certificates", "Internships, jobs and projects from companies, and a one-click resume"], ask: "Join with my invite:" },
    professional: { title: "You are invited to join GRAAS", lead: "What you get as a professional member:", points: ["A verified member ID and a membership certificate", "Live sessions on PLC, SCADA, robotics and machine vision", "GRAAS Robo Lab at professional level, with a certificate", "Host your own sessions as a GRAAS expert, free or paid"], ask: "Join with my invite:" },
    college: { title: "Start a GRAAS chapter in your department", lead: "What your college gets:", points: ["No fee to form the chapter, and the first 15 student memberships are free", "Member ID, Robo Lab, quizzes, certificates and internships for every student", "An online console: add students from Excel, hold events, mark attendance", "A chapter certificate, and a certificate for the coordinator"], ask: "Register the chapter here:", end: "You need a faculty coordinator, a letter from the principal and 10 students of the branch." },
    school: { title: "Start a GRAAS robotics chapter in your school", lead: "What your school gets:", points: ["Free for every school student", "GRAAS Robo Lab: students build their own robot and learn in English, Marathi or Hindi", "A member ID and certificates in each student's own name", "Safe: only the school or GRAAS adds students, never a public sign-up"], ask: "Register your school here:", end: "You need a teacher as coordinator and a letter from the principal." },
    company: { title: "Meet robotics and automation talent on GRAAS", lead: "What a member company can do:", points: ["Post jobs, internships, projects and problem statements", "Get matching member profiles suggested for each post", "See resumes and certificates that can be verified", "Give guest lectures, host visits and sponsor events"], ask: "Apply as a company here:" },
    expert: { title: "Teach robotics and automation as a GRAAS expert", lead: "How it works:", points: ["Host your own live sessions and workshops, free or paid", "GRAAS looks after registration, payments and reminders", "Participants receive GRAAS certificates", "Your audience: students, professionals and college chapters"], ask: "Apply as an expert here:" },
  },
  mr: {
    student: { title: "GRAAS मध्ये सहभागी होण्याचे आमंत्रण", lead: "विद्यार्थी सदस्याला काय मिळते:", points: ["पडताळणी करता येणारे सदस्य ओळखपत्र आणि सदस्यत्व प्रमाणपत्र", "GRAAS Robo Lab: रोबोट आर्म, मोटर आणि PLC मोबाईलवर स्वतः चालवून शिका आणि प्रमाणपत्र मिळवा", "क्विझ आणि Skill Series, प्रमाणपत्रांसह", "कंपन्यांकडून इंटर्नशिप, नोकऱ्या व प्रोजेक्ट, आणि एका क्लिकमध्ये रेझ्युमे"], ask: "माझ्या आमंत्रणावरून सहभागी व्हा:" },
    professional: { title: "GRAAS मध्ये सहभागी होण्याचे आमंत्रण", lead: "प्रोफेशनल सदस्याला काय मिळते:", points: ["पडताळणी करता येणारे सदस्य ओळखपत्र आणि सदस्यत्व प्रमाणपत्र", "PLC, SCADA, रोबोटिक्स आणि मशीन व्हिजनवर लाईव्ह सत्रे", "प्रोफेशनल पातळीची GRAAS Robo Lab, प्रमाणपत्रासह", "GRAAS एक्स्पर्ट म्हणून स्वतःची सत्रे घ्या, मोफत किंवा सशुल्क"], ask: "माझ्या आमंत्रणावरून सहभागी व्हा:" },
    college: { title: "तुमच्या विभागात GRAAS चॅप्टर सुरू करा", lead: "कॉलेजला काय मिळते:", points: ["चॅप्टर सुरू करण्यासाठी शुल्क नाही, आणि पहिल्या 15 विद्यार्थ्यांचे सदस्यत्व मोफत", "प्रत्येक विद्यार्थ्याला ओळखपत्र, Robo Lab, क्विझ, प्रमाणपत्रे आणि इंटर्नशिपची संधी", "ऑनलाईन कन्सोल: Excel मधून विद्यार्थी जोडा, कार्यक्रम घ्या, उपस्थिती नोंदवा", "चॅप्टरसाठी प्रमाणपत्र आणि समन्वयकांसाठी स्वतंत्र प्रमाणपत्र"], ask: "चॅप्टरची नोंदणी येथे करा:", end: "यासाठी एक प्राध्यापक समन्वयक, प्राचार्यांचे पत्र आणि त्या शाखेचे 10 विद्यार्थी लागतात." },
    school: { title: "तुमच्या शाळेत GRAAS रोबोटिक्स चॅप्टर सुरू करा", lead: "शाळेला काय मिळते:", points: ["प्रत्येक शालेय विद्यार्थ्यासाठी मोफत", "GRAAS Robo Lab: विद्यार्थी स्वतःचा रोबोट बनवतात आणि मराठी, हिंदी किंवा इंग्रजीत शिकतात", "प्रत्येक विद्यार्थ्याच्या नावाने ओळखपत्र आणि प्रमाणपत्रे", "सुरक्षित: विद्यार्थ्यांना फक्त शाळा किंवा GRAAS जोडते"], ask: "शाळेची नोंदणी येथे करा:", end: "यासाठी एक शिक्षक समन्वयक आणि मुख्याध्यापकांचे पत्र लागते." },
    company: { title: "रोबोटिक्स आणि ऑटोमेशनचे कुशल तरुण GRAAS वर भेटा", lead: "सदस्य कंपनी काय करू शकते:", points: ["नोकऱ्या, इंटर्नशिप, प्रोजेक्ट आणि प्रत्यक्ष समस्या पोस्ट करा", "प्रत्येक पोस्टसाठी जुळणारे सदस्य सुचवले जातात", "पडताळणी करता येणारे रेझ्युमे आणि प्रमाणपत्रे पाहा", "व्याख्याने, औद्योगिक भेटी आणि कार्यक्रमांना प्रायोजकत्व"], ask: "कंपनी म्हणून अर्ज येथे करा:" },
    expert: { title: "GRAAS एक्स्पर्ट म्हणून रोबोटिक्स आणि ऑटोमेशन शिकवा", lead: "हे कसे चालते:", points: ["स्वतःची लाईव्ह सत्रे आणि कार्यशाळा घ्या, मोफत किंवा सशुल्क", "नोंदणी, पेमेंट आणि आठवणीचे मेसेज GRAAS सांभाळते", "सहभागी व्यक्तींना GRAAS प्रमाणपत्रे मिळतात", "तुमचे श्रोते: विद्यार्थी, प्रोफेशनल आणि कॉलेज चॅप्टर"], ask: "एक्स्पर्ट म्हणून अर्ज येथे करा:" },
  },
  hi: {
    student: { title: "GRAAS से जुड़ने का आमंत्रण", lead: "छात्र सदस्य को क्या मिलता है:", points: ["जाँचा जा सकने वाला सदस्य पहचान पत्र और सदस्यता प्रमाणपत्र", "GRAAS Robo Lab: रोबोट आर्म, मोटर और PLC को मोबाइल पर खुद चलाकर सीखें और प्रमाणपत्र पाएँ", "क्विज़ और Skill Series, प्रमाणपत्रों के साथ", "कंपनियों से इंटर्नशिप, नौकरियाँ और प्रोजेक्ट, और एक क्लिक में रिज़्यूमे"], ask: "मेरे आमंत्रण से जुड़ें:" },
    professional: { title: "GRAAS से जुड़ने का आमंत्रण", lead: "प्रोफेशनल सदस्य को क्या मिलता है:", points: ["जाँचा जा सकने वाला सदस्य पहचान पत्र और सदस्यता प्रमाणपत्र", "PLC, SCADA, रोबोटिक्स और मशीन विज़न पर लाइव सत्र", "प्रोफेशनल स्तर की GRAAS Robo Lab, प्रमाणपत्र के साथ", "GRAAS एक्सपर्ट के रूप में अपने सत्र लें, मुफ़्त या सशुल्क"], ask: "मेरे आमंत्रण से जुड़ें:" },
    college: { title: "अपने विभाग में GRAAS चैप्टर शुरू करें", lead: "कॉलेज को क्या मिलता है:", points: ["चैप्टर शुरू करने का कोई शुल्क नहीं, और पहले 15 छात्रों की सदस्यता मुफ़्त", "हर छात्र को पहचान पत्र, Robo Lab, क्विज़, प्रमाणपत्र और इंटर्नशिप के अवसर", "ऑनलाइन कंसोल: Excel से छात्र जोड़ें, कार्यक्रम करें, उपस्थिति दर्ज करें", "चैप्टर के लिए प्रमाणपत्र और समन्वयक के लिए अलग प्रमाणपत्र"], ask: "चैप्टर का पंजीकरण यहाँ करें:", end: "इसके लिए एक प्राध्यापक समन्वयक, प्राचार्य का पत्र और उस शाखा के 10 छात्र चाहिए।" },
    school: { title: "अपने स्कूल में GRAAS रोबोटिक्स चैप्टर शुरू करें", lead: "स्कूल को क्या मिलता है:", points: ["हर स्कूली छात्र के लिए मुफ़्त", "GRAAS Robo Lab: छात्र अपना रोबोट बनाते हैं और हिंदी, मराठी या अंग्रेज़ी में सीखते हैं", "हर छात्र के नाम से पहचान पत्र और प्रमाणपत्र", "सुरक्षित: छात्रों को केवल स्कूल या GRAAS जोड़ता है"], ask: "स्कूल का पंजीकरण यहाँ करें:", end: "इसके लिए एक शिक्षक समन्वयक और प्रधानाचार्य का पत्र चाहिए।" },
    company: { title: "रोबोटिक्स और ऑटोमेशन की प्रतिभा से GRAAS पर मिलें", lead: "सदस्य कंपनी क्या कर सकती है:", points: ["नौकरियाँ, इंटर्नशिप, प्रोजेक्ट और वास्तविक समस्याएँ पोस्ट करें", "हर पोस्ट के लिए मेल खाते सदस्य सुझाए जाते हैं", "जाँचे जा सकने वाले रिज़्यूमे और प्रमाणपत्र देखें", "व्याख्यान दें, औद्योगिक भ्रमण कराएँ और कार्यक्रम प्रायोजित करें"], ask: "कंपनी के रूप में आवेदन यहाँ करें:" },
    expert: { title: "GRAAS एक्सपर्ट के रूप में रोबोटिक्स और ऑटोमेशन सिखाएँ", lead: "यह कैसे काम करता है:", points: ["अपने लाइव सत्र और कार्यशालाएँ लें, मुफ़्त या सशुल्क", "पंजीकरण, भुगतान और रिमाइंडर GRAAS सँभालता है", "प्रतिभागियों को GRAAS प्रमाणपत्र मिलते हैं", "आपके श्रोता: छात्र, प्रोफेशनल और कॉलेज चैप्टर"], ask: "एक्सपर्ट के रूप में आवेदन यहाँ करें:" },
  },
};
export const inviteLinkFor = (code: string, who: InviteFor) => `${inviteLink(code)}${who === "student" ? "" : `/${who}`}`;
export function inviteMessage(code: string, who: InviteFor, lang: InviteLang, staff = false) {
  const w = WORDS[lang][who], o = OPEN[lang];
  return [`*${w.title}*`, "Global Robotics And Automation Society", "", staff ? o.staff : o.member, "", `*${w.lead}*`, ...w.points.map((p) => `✅ ${p}`), "", `*${w.ask}*`, inviteLinkFor(code, who), "", ...(w.end ? [w.end] : []), o.reply].join("\n");
}
