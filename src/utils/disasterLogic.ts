import { DEFAULT_PHOTO_RECOGNITION_PROMPT } from './imageLogic';

export type LanguageMode = 'auto' | 'hinglish' | 'hindi' | 'english';

export type HazardCategory =
  | 'flood'
  | 'earthquake'
  | 'fire'
  | 'rain_storm'
  | 'weather'
  | 'gomti_river'
  | 'helpline'
  | 'greeting'
  | 'general';

export interface VoiceOption {
  voice_id: string;
  name: string;
  tone: string;
  prebuiltVoice: string;
  stylePrompt: string;
}

export interface EmergencyTopic {
  id: HazardCategory;
  label: string;
  sublabel: string;
  prompt: string;
}

export interface HelplineEntry {
  number: string;
  service: string;
  scope: string;
  urgent?: boolean;
}

export interface GroundedSourceLink {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  category?: HazardCategory;
  source?: 'gemini' | 'offline';
  timestamp: string;
  uploadAction?: {
    trackId: string;
    trackTitle: string;
  };
  youtubeAuthAction?: {
    songQuery?: string;
  };
  imagePreviewUrl?: string;
  imageName?: string;
  sources?: GroundedSourceLink[];
}

export const INITIAL_WELCOME_MESSAGE =
  'Namaste!\n\nMain ICONIC AI hoon — mujhe Akarshit Dixit ne banaya hai.\n\nAap mujhse Gomti River & baaki rivers ka live water flow/flood status, live weather, disaster safety, photo recognition, ya kisi bhi topic ke baare mein pooch sakte hain.';

export const OFFICIAL_DATA_NOTICE =
  'Live weather (Open-Meteo Forecast Model) aur live river discharge/flood watch including Gomti River (Open-Meteo GloFAS v4) connected hain. Official IMD alerts ke liye server IMD credentials aur CWC gauge meters ke liye live search bulletins use kiye jaate hain.';

export const DEFAULT_VOICE_ID = 'Charon';

export const VOICE_CATALOG: VoiceOption[] = [
  {
    voice_id: 'Charon',
    name: 'Charon — Warm Indian Male Baritone',
    tone: 'Deep, calm & reassuring guidance',
    prebuiltVoice: 'Charon',
    stylePrompt:
      'Natural, deep, warm and confident Indian male voice with clear Indian Hindi, Hinglish, and English pronunciation, speaking at a steady medium pace with natural pauses between sentences and a calm yet urgent tone in emergencies.',
  },
  {
    voice_id: 'Kore',
    name: 'Kore — Clear & Steady',
    tone: 'Balanced emergency briefing',
    prebuiltVoice: 'Kore',
    stylePrompt:
      'Clear, calm, reassuring disaster emergency responder with natural Indian pronunciation across Hindi, Hinglish, and English at a comfortable medium pace.',
  },
  {
    voice_id: 'Puck',
    name: 'Puck — Bright & Responsive',
    tone: 'Conversational guidance',
    prebuiltVoice: 'Puck',
    stylePrompt:
      'Warm, conversational, articulate multilingual safety assistant with clear Indian accent and natural sentence pauses.',
  },
  {
    voice_id: 'Fenrir',
    name: 'Fenrir — Firm & Urgent',
    tone: 'High-priority dispatch',
    prebuiltVoice: 'Fenrir',
    stylePrompt:
      'Calm, authoritative and urgent Indian male emergency dispatch voice with crisp Hindi and English diction at a steady pace.',
  },
  {
    voice_id: 'Zephyr',
    name: 'Zephyr — Warm & Reassuring',
    tone: 'Supportive assistance',
    prebuiltVoice: 'Zephyr',
    stylePrompt:
      'Warm, soothing, reassuring emergency guidance voice supporting natural Hindi, Hinglish, and English at a comfortable pace.',
  },
];

export function resolveVoiceOption(voiceId?: string): VoiceOption {
  return VOICE_CATALOG.find((v) => v.voice_id === voiceId) ?? VOICE_CATALOG[0];
}

export const EMERGENCY_TOPICS: EmergencyTopic[] = [
  {
    id: 'flood',
    label: 'Flood Safety',
    sublabel: 'Baadh · बाढ़',
    prompt: 'Flood ya baadh aane par turant kya safety steps lene chahiye?',
  },
  {
    id: 'earthquake',
    label: 'Earthquake',
    sublabel: 'Bhukamp · भूकंप',
    prompt: 'Earthquake ya bhukamp aane par kya karna chahiye?',
  },
  {
    id: 'fire',
    label: 'Fire Emergency',
    sublabel: 'Aag · आग',
    prompt: 'Fire lagne par building se surakshit kaise niklein?',
  },
  {
    id: 'weather',
    label: 'Today Weather',
    sublabel: 'Aaj ka Mausam',
    prompt: 'Aaj ka mausam kaisa hai?',
  },
  {
    id: 'rain_storm',
    label: 'Rain & Lightning',
    sublabel: 'Baarish · बिजली',
    prompt: 'Tez baarish aur lightning storm mein kya savdhani rakhein?',
  },
  {
    id: 'gomti_river',
    label: 'Gomti River Live',
    sublabel: 'Flow & Watch',
    prompt: 'Gomti River ka live water flow, discharge aur flood status kya hai?',
  },
  {
    id: 'helpline',
    label: 'Emergency 112',
    sublabel: 'Helplines',
    prompt: 'India emergency helpline 112 aur madad ke number batayein.',
  },
];

export const HELPLINE_DIRECTORY: HelplineEntry[] = [
  { number: '112', service: 'National Emergency Response', scope: 'Police, Fire & Medical (All India)', urgent: true },
  { number: '101', service: 'Fire Brigade', scope: 'Fire & Rescue Operations' },
  { number: '108', service: 'Emergency Ambulance', scope: 'Medical & Disaster Trauma' },
  { number: '1078', service: 'NDRF Disaster Helpline', scope: 'National Disaster Response Force' },
  { number: '1070', service: 'State Disaster Control', scope: 'State Relief Commissioner Office' },
];

export function validatePrompt(
  raw: string,
  hasAttachment = false,
): { valid: boolean; text: string; error?: string } {
  const text = raw.trim();
  if (!text) {
    if (hasAttachment) {
      return { valid: true, text: DEFAULT_PHOTO_RECOGNITION_PROMPT };
    }
    return { valid: false, text: '', error: 'Please enter an emergency question first.' };
  }
  if (text.length > 1200) {
    return {
      valid: false,
      text: text.slice(0, 1200),
      error: 'Please keep your message under 1,200 characters.',
    };
  }
  return { valid: true, text };
}

export function classifyDisasterQuery(question: string): HazardCategory {
  const q = question.toLowerCase();

  if (q.includes('gomti')) {
    return 'gomti_river';
  }
  if (q.includes('flood') || q.includes('baadh') || q.includes('badh') || q.includes('बाढ़')) {
    return 'flood';
  }
  if (q.includes('earthquake') || q.includes('bhukamp') || q.includes('quake') || q.includes('भूकंप')) {
    return 'earthquake';
  }
  if (q.includes('fire') || q.includes('aag') || q.includes('आग') || q.includes('smoke')) {
    return 'fire';
  }
  if (
    q.includes('rain') ||
    q.includes('baarish') ||
    q.includes('barish') ||
    q.includes('बारिश') ||
    q.includes('lightning') ||
    q.includes('storm') ||
    q.includes('toofan') ||
    q.includes('आंधी')
  ) {
    return 'rain_storm';
  }
  if (
    q.includes('mausam') ||
    q.includes('weather') ||
    q.includes('temperature') ||
    q.includes('forecast') ||
    q.includes('मौसम') ||
    q.includes('तापमान')
  ) {
    return 'weather';
  }
  if (
    q.includes('112') ||
    q.includes('helpline') ||
    q.includes('madad') ||
    (q.includes('emergency') && !q.includes('kit') && !q.includes('bag'))
  ) {
    return 'helpline';
  }
  if (
    q.includes('hello') ||
    q.includes('hi') ||
    q.includes('namaste') ||
    q.includes('namaskar') ||
    q.includes('नमस्ते')
  ) {
    return 'greeting';
  }
  return 'general';
}

export function getOfflineSafetyProtocol(
  question: string,
  language: LanguageMode = 'auto',
): string {
  const category = classifyDisasterQuery(question);

  if (language === 'english') {
    switch (category) {
      case 'flood':
        return 'FLOOD SAFETY ALERT:\n1. Move immediately to higher, safe ground.\n2. Do not walk or drive through fast-moving floodwater.\n3. Stay away from downed power lines and wet electrical panels.\n4. Follow official NDMA/local authority instructions.\nEmergency Helpline: 112';
      case 'earthquake':
        return 'EARTHQUAKE SAFETY:\n1. Drop, Cover, and Hold On.\n2. Take shelter under a sturdy table or desk away from glass.\n3. Stay clear of windows, mirrors, and heavy shelves.\n4. Do not use elevators during or right after shaking.\nEmergency Helpline: 112';
      case 'fire':
        return 'FIRE SAFETY:\n1. Evacuate the building immediately using stairs.\n2. Never use elevators during a fire.\n3. Stay low beneath smoke while moving toward an exit.\n4. Call 112 or 101 as soon as you reach safety.';
      case 'rain_storm':
        return 'RAIN AND LIGHTNING SAFETY:\n1. Stay indoors inside a concrete or sturdy enclosed building.\n2. Avoid open fields, metal poles, and isolated trees.\n3. Do not cross flooded roads or open drains.\n4. Monitor verified IMD weather advisories.\nEmergency Helpline: 112';
      case 'gomti_river':
        return 'Live Gomti River water-level readings are not connected right now. I cannot report real-time river levels without verified official telemetry. For local alerts, follow district administration advisories and call 112 in an emergency.';
      case 'helpline':
        return 'India National Emergency Helpline is 112 (Police, Fire, Medical). Fire: 101, Ambulance: 108, NDRF Disaster Helpline: 1078. If you are in immediate danger, move to safety and dial 112.';
      case 'greeting':
        return 'Namaste! I am Iconic AI, created by Akarshit Dixit. How can I help you with flood, earthquake, fire, or emergency safety today?';
      default:
        return 'I can help with disaster preparedness and emergency safety steps (flood, earthquake, fire, storm). Please share more details about your situation. Note: live weather and river telemetry are currently not connected. Dial 112 in an emergency.';
    }
  }

  switch (category) {
    case 'flood':
      return 'FLOOD SAFETY ALERT:\n1. Unchi aur surakshit jagah par jaayein.\n2. Tez paani mein paidal ya gaadi se na jaayein.\n3. Bijli ke taaron aur khambon se door rahein.\n4. Official instructions follow karein.\nEmergency: 112';
    case 'earthquake':
      return 'EARTHQUAKE SAFETY:\n1. Drop, Cover and Hold On.\n2. Majboot table ke neeche jaayein.\n3. Khidkiyon aur bhari samaan se door rahein.\n4. Lift ka use na karein.\nEmergency: 112';
    case 'fire':
      return 'FIRE SAFETY:\n1. Seedhiyon se turant building ke bahar niklein.\n2. Lift ka use na karein.\n3. Dhuein mein neeche jhukkar chalein.\n4. Emergency mein 112 ya 101 par call karein.';
    case 'rain_storm':
      return 'RAIN AND LIGHTNING SAFETY:\n1. Pakki building ke andar rahein.\n2. Pedon, bijli ke khambon aur khule maidan se door rahein.\n3. Paani bhari sadak se na guzrein.\n4. Official IMD weather updates dekhein.\nEmergency: 112';
    case 'gomti_river':
      return 'Gomti River ki live water-level readings abhi connected nahi hain. Main bina official verified data ke water level nahi bataunga. Suraksha ke liye local administration ke alerts dekhein aur emergency mein 112 call karein.';
    case 'helpline':
      return 'India Emergency Helpline 112 hai (Police, Fire, Medical). Fire: 101, Ambulance: 108, NDRF: 1078. Agar turant khatra hai, safe jagah par jaayein aur 112 par call karein.';
    case 'greeting':
      return 'Namaste! Main ICONIC AI hoon — mujhe Akarshit Dixit ne banaya hai. Aapki kya madad kar sakta hoon?';
    default:
      return 'Main disaster safety mein madad kar sakta hoon. Apna sawaal thoda detail mein poochhiye. Dhyan rahe, mere paas abhi live weather aur river data nahi hai. Emergency mein 112 call karein.';
  }
}

export function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[*_`~#>-]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1000);
}
