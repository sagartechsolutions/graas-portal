import type { SeriesId } from "../lab";
import type { LabPack } from "./en";

/*
 * The languages of the Robo Lab. To add one (Gujarati, Kannada, Tamil…):
 *   1. copy en.ts to, say, gu.ts and translate every line (the build stops if a line is missing);
 *   2. add an entry to LANGS below, with the few words the student's first page needs.
 * Nothing else changes: the switch, the read-aloud voice and the share picture follow this list.
 * Certificates stay in English, because they are checked against GRAAS records.
 */
export type LangId = "en" | "mr" | "hi";
export type Card = {
  name: string; // the language's name in its own script
  voices: string[]; // voices that can read it aloud, the best first (a Hindi voice can read Marathi script)
  deva?: boolean; // written in Devanagari: more room between lines, no tightened letters
  titles: Record<SeriesId, string>;
  badges: Record<SeriesId, string>;
  badgeState: (name: string, earned: boolean) => string;
  done: string;
  waiting: (robot: string) => string;
  fresh: string;
  textDone: string;
  text: string;
  badgesEarned: (n: number) => string;
  choose: string;
  open: string;
  goOn: (title: string) => string;
  start: string;
  today: (streak: number) => string;
  opening: string;
  down: string;
  load: () => Promise<{ default: LabPack }>;
};

export const LANGS: Record<LangId, Card> = {
  en: {
    name: "English",
    voices: ["en-in", "en"],
    titles: { build: "Build your robot", sense: "Give it senses", power: "Power it up", code: "Code the robot", arm: "Work like a factory robot" },
    badges: { build: "Robot Builder", sense: "Sensor Scout", power: "Circuit Star", code: "Code Captain", arm: "Arm Operator" },
    badgeState: (n, e) => `${n}${e ? ", earned" : ", not earned yet"}`,
    done: "You finished the Robo Lab!",
    waiting: (r) => `${r} is waiting in the Robo Lab`,
    fresh: "Build a robot in the Robo Lab",
    textDone: "Your certificate is ready. Come back every day for a new question.",
    text: "Games, puzzles and quick questions about robots. Five badges give you a GRAAS certificate, and nobody can fail.",
    badgesEarned: (n) => `${n} of 5 badges earned`,
    choose: "Choose your language",
    open: "Open the lab",
    goOn: (t) => `Continue: ${t}`,
    start: "Start playing",
    today: (n) => `Today's question is open${n > 1 ? `. You have answered ${n} days in a row` : ""}`,
    opening: "Opening the lab",
    down: "The Robo Lab could not open just now. Check your internet and open this page again.",
    load: () => import("./en"),
  },
  mr: {
    name: "मराठी",
    voices: ["mr-in", "mr", "hi-in", "hi"],
    deva: true,
    titles: { build: "तुमचा रोबोट बनवा", sense: "रोबोटला सेन्सर द्या", power: "वीजजोडणी करा", code: "रोबोटला प्रोग्राम द्या", arm: "कारखान्यातील रोबोट चालवा" },
    badges: { build: "रोबोट निर्माता", sense: "सेन्सर शोधक", power: "सर्किट स्टार", code: "कोड कॅप्टन", arm: "रोबोटिक आर्म ऑपरेटर" },
    badgeState: (n, e) => `${n}${e ? ", मिळाला" : ", अजून मिळालेला नाही"}`,
    done: "तुम्ही रोबो लॅब पूर्ण केली!",
    waiting: (r) => `${r} रोबो लॅबमध्ये तुमची वाट पाहत आहे`,
    fresh: "रोबो लॅबमध्ये स्वतःचा रोबोट बनवा",
    textDone: "तुमचे प्रमाणपत्र तयार आहे. नवीन प्रश्नासाठी रोज या.",
    text: "रोबोटबद्दलचे खेळ, कोडी आणि छोटे प्रश्न. पाच बॅज मिळाले की GRAAS चे प्रमाणपत्र मिळते आणि इथे कोणीही नापास होत नाही.",
    badgesEarned: (n) => `5 पैकी ${n} बॅज ${n === 1 ? "मिळाला" : "मिळाले"}`,
    choose: "भाषा निवडा",
    open: "लॅब उघडा",
    goOn: (t) => `पुढे चला: ${t}`,
    start: "खेळायला सुरुवात करा",
    today: (n) => `आजचा प्रश्न तयार आहे${n > 1 ? `. तुम्ही सलग ${n} दिवस उत्तर दिले आहे` : ""}`,
    opening: "लॅब उघडत आहे",
    down: "रोबो लॅब आत्ता उघडता आली नाही. इंटरनेट तपासा आणि हे पान पुन्हा उघडा.",
    load: () => import("./mr"),
  },
  hi: {
    name: "हिन्दी",
    voices: ["hi-in", "hi"],
    deva: true,
    titles: { build: "अपना रोबोट बनाएँ", sense: "रोबोट को सेंसर दें", power: "बिजली जोड़ें", code: "रोबोट को प्रोग्राम दें", arm: "कारखाने का रोबोट चलाएँ" },
    badges: { build: "रोबोट निर्माता", sense: "सेंसर खोजी", power: "सर्किट स्टार", code: "कोड कैप्टन", arm: "रोबोटिक आर्म ऑपरेटर" },
    badgeState: (n, e) => `${n}${e ? ", मिल गया" : ", अभी नहीं मिला"}`,
    done: "आपने रोबो लैब पूरी कर ली!",
    waiting: (r) => `${r} रोबो लैब में आपका इंतज़ार कर रहा है`,
    fresh: "रोबो लैब में अपना रोबोट बनाएँ",
    textDone: "आपका प्रमाणपत्र तैयार है। नए सवाल के लिए रोज़ आएँ।",
    text: "रोबोट के बारे में खेल, पहेलियाँ और छोटे सवाल। पाँच बैज मिलने पर GRAAS का प्रमाणपत्र मिलता है और यहाँ कोई फेल नहीं होता।",
    badgesEarned: (n) => `5 में से ${n} बैज ${n === 1 ? "मिला" : "मिले"}`,
    choose: "भाषा चुनें",
    open: "लैब खोलें",
    goOn: (t) => `आगे बढ़ें: ${t}`,
    start: "खेलना शुरू करें",
    today: (n) => `आज का सवाल तैयार है${n > 1 ? `। आपने लगातार ${n} दिन जवाब दिया है` : ""}`,
    opening: "लैब खुल रही है",
    down: "रोबो लैब अभी नहीं खुल सकी। इंटरनेट जाँचें और यह पेज फिर से खोलें।",
    load: () => import("./hi"),
  },
};
export const LANG_IDS = Object.keys(LANGS) as LangId[];
